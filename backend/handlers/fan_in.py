"""Step Functions Stage 4 (Fan-In): Verdict, PDFs, Polly Hindi audio, Object Lock Vault, SES, Costs."""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import json
from typing import Any

from common.aws_clients import current_xray_trace_id, get_client
from common.coercion import compute_verdict
from common.config import (
    CONTENT_TYPE_BY_EXT,
    DEMO_GUARDIAN_EMAIL,
    POLLY_FALLBACK_ENGINE,
    POLLY_FALLBACK_VOICE,
    POLLY_PRIMARY_ENGINE,
    POLLY_PRIMARY_VOICE,
    SES_SENDER_EMAIL,
    UPLOADS_BUCKET,
    VAULT_BUCKET,
)
from common.costing import calculate_run_cost
from common.dynamo_trace import now_ms, record_step, update_case_fields
from common.pdf_generator import (
    generate_1930_complaint_pdf,
    generate_bank_hold_letter_pdf,
)


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _content_md5_b64(data: bytes) -> str:
    return base64.b64encode(hashlib.md5(data).digest()).decode("ascii")


def _synthesize_polly_hindi(
    verdict: str, quick_read: dict[str, Any]
) -> tuple[bytes, str, str, str]:
    """Generate Hindi action or calm confirmation audio via Polly Kajal (or fallback voice)."""
    amount = quick_read.get("amount_inr") or "अज्ञात राशि"
    utr = quick_read.get("utr_rrn") or "उपलब्ध नहीं"

    if verdict in ("HIGH", "MEDIUM"):
        script = (
            f"तुरंत कार्रवाई करें। संदिग्ध भुगतान राशि {amount} रुपये और यूटीआर {utr} की रिपोर्ट करने के लिए "
            "अभी 1930 पर कॉल करें। किसी भी वीडियो कॉल या अनजान व्यक्ति से बात तुरंत बंद करें। "
            "cybercrime.gov.in पर शिकायत दर्ज करें और डाउनलोड किया गया बैंक होल्ड पत्र अपनी बैंक शाखा में भेजें। "
            "सबूत और स्क्रीनशॉट सुरक्षित रखें।"
        )
    else:
        script = (
            "जांच पूरी हो गई है। इस लेन-देन में कोई स्कैम संकेतक नहीं मिला है। "
            "यह स्वचालित जांच केवल जानकारी के लिए है। यदि आपको किसी भी प्रकार का संदेह हो, "
            "तो तुरंत राष्ट्रीय साइबर हेल्पलाइन 1930 पर कॉल करें या cybercrime.gov.in पर रिपोर्ट करें।"
        )

    polly = get_client("polly")
    for voice_id, engine in (
        (POLLY_PRIMARY_VOICE, POLLY_PRIMARY_ENGINE),
        (POLLY_FALLBACK_VOICE, POLLY_FALLBACK_ENGINE),
    ):
        try:
            resp = polly.synthesize_speech(
                Text=script,
                OutputFormat="mp3",
                VoiceId=voice_id,
                Engine=engine,
                LanguageCode="hi-IN",
            )
            audio_bytes = resp["AudioStream"].read()
            return audio_bytes, script, voice_id, engine
        except Exception:
            continue

    raise RuntimeError("Amazon Polly failed for both primary and fallback Hindi voices")


def _put_vault_object(key: str, data: bytes, content_type: str, retain_until: dt.datetime) -> str:
    s3 = get_client("s3")
    s3.put_object(
        Bucket=VAULT_BUCKET,
        Key=key,
        Body=data,
        ContentType=content_type,
        ContentMD5=_content_md5_b64(data),
        ObjectLockMode="GOVERNANCE",
        ObjectLockRetainUntilDate=retain_until,
    )
    return _sha256_hex(data)


def _send_guardian_alert(
    execution_id: str,
    verdict: str,
    quick_read: dict[str, Any],
    recipient: str | None,
) -> dict[str, Any]:
    target = (recipient or DEMO_GUARDIAN_EMAIL or "").strip()
    subject = f"[GoldenHour Alert - {verdict}] Urgent Post-Debit Cyber Recovery ({execution_id})"
    text_body = (
        f"GoldenHour Post-Debit Recovery Alert ({verdict} RISK)\n"
        f"Case ID: {execution_id}\n"
        f"Amount (INR): {quick_read.get('amount_inr') or 'N/A'}\n"
        f"UTR / RRN: {quick_read.get('utr_rrn') or 'N/A'}\n"
        f"Beneficiary VPA/Account: {quick_read.get('fraudster_vpa_or_account') or 'N/A'}\n"
        f"App / Bank: {quick_read.get('bank_or_app') or 'N/A'}\n"
        f"Timestamp: {quick_read.get('timestamp') or 'N/A'}\n\n"
        "Immediate Action:\n"
        "1. Call National Cyber Helpline 1930 immediately.\n"
        "2. File report at https://cybercrime.gov.in/\n"
        "3. Submit Bank Hold / Lien Request Letter to remitting bank.\n"
    )
    html_body = (
        f"<h2>GoldenHour Post-Debit Alert ({verdict} Risk)</h2>"
        f"<p><b>Case ID:</b> {execution_id}</p>"
        f"<ul>"
        f"<li><b>Amount (INR):</b> {quick_read.get('amount_inr') or 'N/A'}</li>"
        f"<li><b>UTR / RRN:</b> {quick_read.get('utr_rrn') or 'N/A'}</li>"
        f"<li><b>Beneficiary VPA/Account:</b> {quick_read.get('fraudster_vpa_or_account') or 'N/A'}</li>"
        f"<li><b>App / Bank:</b> {quick_read.get('bank_or_app') or 'N/A'}</li>"
        f"</ul>"
        f"<p><b>Next Steps:</b> Call <b>1930</b> immediately, file at "
        f"<a href='https://cybercrime.gov.in/'>cybercrime.gov.in</a>, and send the bank lien letter.</p>"
    )

    if verdict == "LOW":
        return {
            "sent": False,
            "skipped_reason": "verdict_low",
            "recipient": target or None,
            "message_id": None,
            "preview_subject": subject,
            "preview_text": text_body,
            "preview_html": html_body,
        }

    if not SES_SENDER_EMAIL or not target:
        return {
            "sent": False,
            "skipped_reason": "ses_email_not_configured",
            "recipient": target or None,
            "message_id": None,
            "preview_subject": subject,
            "preview_text": text_body,
            "preview_html": html_body,
        }

    ses = get_client("ses")
    try:
        resp = ses.send_email(
            Source=SES_SENDER_EMAIL,
            Destination={"ToAddresses": [target]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {
                    "Text": {"Data": text_body, "Charset": "UTF-8"},
                    "Html": {"Data": html_body, "Charset": "UTF-8"},
                },
            },
        )
        return {
            "sent": True,
            "skipped_reason": None,
            "recipient": target,
            "message_id": resp.get("MessageId"),
            "preview_subject": subject,
            "preview_text": text_body,
            "preview_html": html_body,
        }
    except Exception as exc:
        return {
            "sent": False,
            "skipped_reason": f"ses_error: {type(exc).__name__}",
            "error": str(exc)[:300],
            "recipient": target,
            "message_id": None,
            "preview_subject": subject,
            "preview_text": text_body,
            "preview_html": html_body,
        }


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Assemble final case report, generate PDFs & Polly audio, seal Object Lock vault, send SES, log costs."""
    start_ms = now_ms()
    execution_id = event["executionId"]
    parallel_results = event.get("parallel_results") or []
    payment_branch = parallel_results[0] if len(parallel_results) > 0 else {}
    audio_branch = parallel_results[1] if len(parallel_results) > 1 else {}
    mule_result = event.get("mule_result") or {
        "status": "no_entities",
        "matched": False,
        "syndicate_ring": False,
        "matches": [],
    }

    payment = payment_branch.get("payment") or {}
    ocr_raw = payment_branch.get("ocr_raw") or {}
    coercion = audio_branch.get("coercion") or {
        "analysis_method": "transcript_plus_deterministic_rules_only",
        "transcript": "",
        "matched_rules": [],
        "matched_rule_count": 0,
        "extracted_entities": {"phones": [], "vpas": [], "accounts": []},
    }

    matched_rule_count = int(coercion.get("matched_rule_count", 0) or 0)
    mule_matched = bool(mule_result.get("matched", False))
    verdict = compute_verdict(mule_matched, matched_rule_count)

    phones = coercion.get("extracted_entities", {}).get("phones") or []
    quick_read_1930 = {
        "mobile": phones[0] if phones else None,
        "bank_or_app": payment.get("app_name"),
        "amount_inr": payment.get("amount"),
        "timestamp": payment.get("timestamp"),
        "utr_rrn": payment.get("utr_rrn"),
        "fraudster_vpa_or_account": payment.get("vpa_or_account"),
        "ifsc": payment.get("ifsc"),
    }

    now_utc = dt.datetime.now(dt.timezone.utc)
    retain_until = now_utc + dt.timedelta(days=1)
    generated_iso = now_utc.strftime("%Y-%m-%d %H:%M:%S UTC")

    vault_prefix = f"vault/{execution_id}"
    manifest_key = f"{vault_prefix}/manifest.json"
    complaint_pdf_key = f"{vault_prefix}/1930_complaint_packet.pdf"
    bank_letter_pdf_key = f"{vault_prefix}/bank_hold_lien_letter.pdf"
    polly_audio_key = f"{vault_prefix}/action_guidance_hi.mp3"
    report_json_key = f"{vault_prefix}/case_report.json"

    case_summary = {
        "executionId": execution_id,
        "verdict": verdict,
        "generated_at_iso": generated_iso,
        "quick_read_1930": quick_read_1930,
        "coercion": coercion,
        "mule_graph": mule_result,
        "vault_manifest_key": manifest_key,
    }

    complaint_pdf_bytes = generate_1930_complaint_pdf(case_summary)
    bank_letter_bytes = generate_bank_hold_letter_pdf(case_summary)
    polly_bytes, polly_script, polly_voice, polly_engine = _synthesize_polly_hindi(
        verdict, quick_read_1930
    )

    ses_alert = _send_guardian_alert(
        execution_id, verdict, quick_read_1930, event.get("guardianEmail")
    )

    # Seal original uploaded files (best-effort copy) + generated artifacts into Object Lock Vault
    s3 = get_client("s3")
    sealed_hashes: dict[str, str] = {}
    s3_gets = 0
    s3_puts = 0

    for label, src_key, default_ctype in (
        ("source_image", event.get("imageKey"), "image/png"),
        ("source_audio", event.get("audioKey"), "audio/mpeg"),
    ):
        if not src_key:
            continue
        try:
            obj = s3.get_object(Bucket=UPLOADS_BUCKET, Key=src_key)
            s3_gets += 1
            raw_bytes = obj["Body"].read()
            ext = src_key.rsplit(".", 1)[1].lower()
            ctype = CONTENT_TYPE_BY_EXT.get(ext, default_ctype)
            dest_key = f"{vault_prefix}/{label}.{ext}"
            sealed_hashes[dest_key] = _put_vault_object(dest_key, raw_bytes, ctype, retain_until)
            s3_puts += 1
        except Exception:
            pass

    sealed_hashes[complaint_pdf_key] = _put_vault_object(
        complaint_pdf_key, complaint_pdf_bytes, "application/pdf", retain_until
    )
    sealed_hashes[bank_letter_pdf_key] = _put_vault_object(
        bank_letter_pdf_key, bank_letter_bytes, "application/pdf", retain_until
    )
    sealed_hashes[polly_audio_key] = _put_vault_object(
        polly_audio_key, polly_bytes, "audio/mpeg", retain_until
    )
    s3_puts += 3

    report_payload = {
        "executionId": execution_id,
        "verdict": verdict,
        "generated_at_iso": generated_iso,
        "xray_trace_id": current_xray_trace_id(),
        "payment": payment,
        "ocr_raw": ocr_raw,
        "coercion": coercion,
        "mule_graph": mule_result,
        "quick_read_1930": quick_read_1930,
        "polly": {"voice": polly_voice, "engine": polly_engine, "script": polly_script},
        "ses_alert": ses_alert,
    }
    report_bytes = json.dumps(report_payload, indent=2, ensure_ascii=False).encode("utf-8")
    sealed_hashes[report_json_key] = _put_vault_object(
        report_json_key, report_bytes, "application/json", retain_until
    )
    s3_puts += 1

    manifest_obj = {
        "executionId": execution_id,
        "sealed_at_utc": generated_iso,
        "object_lock_mode": "GOVERNANCE",
        "retain_until_utc": retain_until.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "algorithm": "SHA-256",
        "artifacts": sealed_hashes,
    }
    manifest_bytes = json.dumps(manifest_obj, indent=2).encode("utf-8")
    manifest_sha256 = _put_vault_object(
        manifest_key, manifest_bytes, "application/json", retain_until
    )
    s3_puts += 1

    # Aggregate metered usage across branches + fan-in
    p_meter = payment_branch.get("metered") or {}
    a_meter = audio_branch.get("metered") or {}
    m_meter = mule_result.get("metered") or {}

    end_ms = now_ms()
    fan_in_lambda_ms = max(1, end_ms - start_ms)
    total_lambda_ms = (
        int(event.get("validate_lambda_ms", 0))
        + int(p_meter.get("lambda_ms", 0))
        + int(a_meter.get("lambda_ms", 0))
        + int(m_meter.get("lambda_ms", 0))
        + fan_in_lambda_ms
    )

    ran_audio = audio_branch.get("status") == "done"
    metered_usage = {
        "textract_pages": int(p_meter.get("textract_pages", 0) or 0),
        "transcribe_seconds": float(a_meter.get("transcribe_seconds", 0) or 0.0),
        "bedrock_input_tokens": int(p_meter.get("bedrock_input_tokens", 0) or 0),
        "bedrock_output_tokens": int(p_meter.get("bedrock_output_tokens", 0) or 0),
        "bedrock_model": p_meter.get("bedrock_model") or payment_branch.get("extractor_used") or "regex_fallback",
        "polly_characters": len(polly_script),
        "polly_voice": polly_voice,
        "polly_engine": polly_engine,
        "lambda_ms": total_lambda_ms,
        "lambda_invocations": 6 if ran_audio else 5,
        "sfn_transitions": 12 if ran_audio else 8,
        "dynamodb_wru": 8 if ran_audio else 7,
        "dynamodb_rru": int(m_meter.get("dynamodb_rru", 0) or 0) + (5 if ran_audio else 4),
        "s3_puts": s3_puts,
        "s3_gets": s3_gets + (1 if ran_audio else 0),
        "api_requests": 15 if ran_audio else 10,
        "ses_emails": 1 if ses_alert.get("sent") else 0,
        "xray_traces": 1,
    }
    cost = calculate_run_cost(metered_usage)

    record_step(
        execution_id,
        "fan_in",
        "done",
        start_ms,
        end_ms,
        details={
            "verdict": verdict,
            "ses_sent": bool(ses_alert.get("sent")),
            "polly_voice": polly_voice,
            "per_run_usd": cost["per_run_usd"],
        },
    )

    update_case_fields(
        execution_id,
        {
            "status": "COMPLETED",
            "verdict": verdict,
            "pdfs_optional": verdict == "LOW",
            "payment": payment,
            "extractor_used": payment_branch.get("extractor_used"),
            "ocr_raw": ocr_raw,
            "coercion": coercion,
            "mule_graph": mule_result,
            "quick_read_1930": quick_read_1930,
            "polly": {
                "voice": polly_voice,
                "engine": polly_engine,
                "characters": len(polly_script),
                "script": polly_script,
            },
            "ses_alert": ses_alert,
            "vault": {
                "bucket": VAULT_BUCKET,
                "prefix": vault_prefix,
                "object_lock_mode": "GOVERNANCE",
                "retention_days": 1,
                "retain_until_utc": manifest_obj["retain_until_utc"],
                "manifest_key": manifest_key,
                "manifest_sha256": manifest_sha256,
                "sha256_manifest": sealed_hashes,
            },
            "vault_artifacts": {
                "complaint_pdf_key": complaint_pdf_key,
                "bank_letter_pdf_key": bank_letter_pdf_key,
                "polly_audio_key": polly_audio_key,
                "manifest_key": manifest_key,
                "report_json_key": report_json_key,
            },
            "metered_usage": metered_usage,
            "cost": cost,
            "completed_at_ms": end_ms,
        },
    )

    return {
        "executionId": execution_id,
        "status": "COMPLETED",
        "verdict": verdict,
        "cost": cost,
    }
