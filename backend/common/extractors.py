"""Payment evidence extraction via Amazon Bedrock Nova (with deterministic regex fallback)."""

from __future__ import annotations

import json
import re
from typing import Any

from common.aws_clients import get_client
from common.config import BEDROCK_FALLBACK_MODEL, BEDROCK_PRIMARY_MODEL

PAYMENT_FIELDS = (
    "utr_rrn",
    "vpa_or_account",
    "ifsc",
    "amount",
    "timestamp",
    "app_name",
)

_IFSC_RE = re.compile(r"\b([A-Z]{4}0[A-Z0-9]{6})\b", re.IGNORECASE)
_VPA_RE = re.compile(
    r"\b([a-zA-Z0-9][a-zA-Z0-9.\-_]{1,63}@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|icici|hdfcbank|sbi|oksbi|okaxis|okicici|okhdfcbank|apl|pingpay|fbl|kotak|federal|barodampay|indus|aubank|yesbank|bandhan|jio|waicici|wahdfcbank|wasbi|airtel|[a-z]{2,15}))\b",
    re.IGNORECASE,
)
_EMAIL_DOMAINS = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "proton.me", "icloud.com"}

_LABELED_UTR_RE = re.compile(
    r"(?:utr(?:\s*(?:no\.?|number|id|ref))?|rrn|(?:upi\s*)?(?:transaction|txn)\s*(?:id|ref(?:erence)?(?:\s*no\.?)?)|imps\s*ref(?:erence)?(?:\s*no\.?)?|ref(?:erence)?\s*(?:no\.?|number|id))(?:\s*/\s*(?:utr|rrn|ref))?\s*[:\-#\n\r ]*([A-Z0-9]{10,22})",
    re.IGNORECASE,
)
_TWELVE_DIGIT_RE = re.compile(r"(?<!\d)(\d{12})(?!\d)")

_LABELED_ACCT_RE = re.compile(
    r"(?:to\s*a/c|beneficiary\s*a/c|a/c\s*(?:no\.?|number)?|account\s*(?:no\.?|number)?|acct\s*(?:no\.?)?)\s*[:\-#]?\s*([X*\d]{6,18}\d{2,4})",
    re.IGNORECASE,
)

_AMOUNT_RE = re.compile(
    r"(?:(?:paid|debited|sent|transferred|amount|amt)\s*[:\-]?\s*)?(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
    re.IGNORECASE,
)

_TIMESTAMP_PATTERNS = [
    re.compile(
        r"\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2}(?:[,\s]+(?:at\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2}(?:[,\s]+(?:at\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(\d{1,2}[/-]\d{1,2}[/-]20\d{2}(?:[,\s]+(?:at\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(20\d{2}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)\b"),
]

_APP_KEYWORDS = [
    ("Google Pay", ("google pay", "gpay", "tez")),
    ("PhonePe", ("phonepe", "phone pe")),
    ("Paytm", ("paytm",)),
    ("BHIM", ("bhim", "bhim upi")),
    ("Amazon Pay", ("amazon pay",)),
    ("SBI YONO", ("yono", "sbi pay")),
    ("HDFC PayZapp", ("payzapp", "hdfc bank")),
    ("ICICI iMobile", ("imobile",)),
    ("CRED", ("cred pay", "cred upi")),
]


def _empty_payment() -> dict[str, Any]:
    return {field: None for field in PAYMENT_FIELDS}


def _clean_str(val: Any) -> str | None:
    if val is None:
        return None
    s = str(val).strip()
    return s if s and s.lower() not in {"null", "none", "n/a", "na", ""} else None


def _normalize_amount(raw: Any) -> float | None:
    s = _clean_str(raw)
    if not s:
        return None
    cleaned = re.sub(r"[^\d.]", "", s)
    if not cleaned:
        return None
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return None


def extract_payment_regex(ocr_text: str) -> dict[str, Any]:
    """Deterministically extract UPI payment fields from OCR text."""
    result = _empty_payment()
    text = ocr_text or ""
    if not text.strip():
        return result

    acct = None
    m_acct = _LABELED_ACCT_RE.search(text)
    if m_acct:
        acct = m_acct.group(1).strip()

    # 1. UTR / RRN (avoid picking 10-digit phone numbers or beneficiary account numbers)
    utr = None
    for m in _LABELED_UTR_RE.finditer(text):
        cand = m.group(1).strip()
        if len(cand) >= 10 and any(ch.isdigit() for ch in cand) and cand != acct:
            utr = cand.upper()
            break
    if not utr:
        for m in _TWELVE_DIGIT_RE.finditer(text):
            if m.group(1) != acct:
                utr = m.group(1)
                break
    result["utr_rrn"] = utr

    # 2. VPA or Beneficiary Account
    vpa = None
    for m in _VPA_RE.finditer(text):
        cand = m.group(1).lower()
        domain = cand.split("@", 1)[1]
        if domain in _EMAIL_DOMAINS or "." in domain:
            continue
        # Prefer payee/receiver VPA over sender if multiple appear by checking surrounding line context
        line_start = text.rfind("\n", 0, m.start()) + 1
        line_prefix = text[line_start : m.start()].lower()
        if any(k in line_prefix for k in ("from", "sender", "payer", "your upi")):
            if vpa is None:
                vpa = cand
            continue
        vpa = cand
        break

    result["vpa_or_account"] = vpa or acct

    # 3. IFSC
    m_ifsc = _IFSC_RE.search(text)
    if m_ifsc:
        result["ifsc"] = m_ifsc.group(1).upper()

    # 4. Amount
    amounts = [_normalize_amount(m.group(1)) for m in _AMOUNT_RE.finditer(text)]
    amounts = [a for a in amounts if a is not None and a > 0]
    if amounts:
        result["amount"] = amounts[0]

    # 5. Timestamp
    for pat in _TIMESTAMP_PATTERNS:
        m_ts = pat.search(text)
        if m_ts:
            result["timestamp"] = re.sub(r"\s+", " ", m_ts.group(1)).strip()
            break

    # 6. App Name
    lowered = text.lower()
    for app_label, needles in _APP_KEYWORDS:
        if any(needle in lowered for needle in needles):
            result["app_name"] = app_label
            break

    return result


def _parse_json_object(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    if "```" in cleaned:
        m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.S)
        if m:
            cleaned = m.group(1)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def _invoke_nova(model_id: str, ocr_text: str) -> tuple[dict[str, Any], int, int]:
    bedrock = get_client("bedrock-runtime")
    prompt = (
        "Extract Indian UPI / bank payment receipt fields from the OCR text below. "
        "Return ONLY valid JSON with exact keys: "
        '{"utr_rrn": string|null, "vpa_or_account": string|null, "ifsc": string|null, '
        '"amount": number|null, "timestamp": string|null, "app_name": string|null}. '
        "Prefer beneficiary/payee VPA or account, 12-digit UTR/RRN, and IFSC. Do not invent values.\n\n"
        f"OCR_TEXT:\n{ocr_text[:6000]}"
    )
    resp = bedrock.converse(
        modelId=model_id,
        messages=[{"role": "user", "content": [{"text": prompt}]}],
        inferenceConfig={"maxTokens": 300, "temperature": 0.0},
    )
    blocks = resp.get("output", {}).get("message", {}).get("content", [])
    text_out = "".join(b.get("text", "") for b in blocks if isinstance(b, dict))
    usage = resp.get("usage", {})
    parsed = _parse_json_object(text_out)
    normalized = {
        "utr_rrn": _clean_str(parsed.get("utr_rrn")),
        "vpa_or_account": _clean_str(parsed.get("vpa_or_account")),
        "ifsc": _clean_str(parsed.get("ifsc")),
        "amount": _normalize_amount(parsed.get("amount")),
        "timestamp": _clean_str(parsed.get("timestamp")),
        "app_name": _clean_str(parsed.get("app_name")),
    }
    if normalized["ifsc"]:
        normalized["ifsc"] = normalized["ifsc"].upper()
    return (
        normalized,
        int(usage.get("inputTokens", 0) or 0),
        int(usage.get("outputTokens", 0) or 0),
    )


def extract_payment_fields(ocr_text: str, use_bedrock: bool = True) -> dict[str, Any]:
    """Extract strict payment JSON using Nova Micro -> Nova Lite -> deterministic regex fallback."""
    regex_fields = extract_payment_regex(ocr_text)
    if not use_bedrock or not (ocr_text or "").strip():
        return {
            "fields": regex_fields,
            "extractor_used": "regex_fallback",
            "bedrock_input_tokens": 0,
            "bedrock_output_tokens": 0,
            "bedrock_errors": [],
        }

    errors: list[str] = []
    for model_id in (BEDROCK_PRIMARY_MODEL, BEDROCK_FALLBACK_MODEL):
        try:
            llm_fields, in_tok, out_tok = _invoke_nova(model_id, ocr_text)
            merged = {
                k: llm_fields.get(k) if llm_fields.get(k) is not None else regex_fields.get(k)
                for k in PAYMENT_FIELDS
            }
            return {
                "fields": merged,
                "extractor_used": model_id,
                "bedrock_input_tokens": in_tok,
                "bedrock_output_tokens": out_tok,
                "bedrock_errors": errors,
            }
        except Exception as exc:
            errors.append(f"{model_id}: {type(exc).__name__}: {exc}")

    return {
        "fields": regex_fields,
        "extractor_used": "regex_fallback",
        "bedrock_input_tokens": 0,
        "bedrock_output_tokens": 0,
        "bedrock_errors": errors,
    }
