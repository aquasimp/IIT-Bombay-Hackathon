"""Unit tests for payment OCR extraction (Bedrock fallback + deterministic regex)."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.extractors import extract_payment_fields, extract_payment_regex


def test_regex_extracts_standard_upi_receipt():
    ocr = """
    PhonePe
    Transaction Successful
    Amount Debited
    Rs. 48,500.00
    From: victim.user@okaxis
    To: rbi.verify.desk@okaxis
    IFSC: UTIB0000421
    UPI Transaction ID: 433219847512
    28 Nov 2026, 10:42 AM
    """
    fields = extract_payment_regex(ocr)
    assert fields["utr_rrn"] == "433219847512"
    assert fields["vpa_or_account"] == "rbi.verify.desk@okaxis"
    assert fields["ifsc"] == "UTIB0000421"
    assert fields["amount"] == 48500.0
    assert fields["timestamp"] == "28 Nov 2026, 10:42 AM"
    assert fields["app_name"] == "PhonePe"


def test_regex_extracts_bank_account_when_no_vpa():
    ocr = """
    SBI YONO
    IMPS Transfer
    INR 1,25,000.00
    Beneficiary A/c: 918020044118201
    IFSC: UTIB0000421
    IMPS Ref No: 433100293847
    24 Nov 2026, 16:40
    """
    fields = extract_payment_regex(ocr)
    assert fields["utr_rrn"] == "433100293847"
    assert fields["vpa_or_account"] == "918020044118201"
    assert fields["ifsc"] == "UTIB0000421"
    assert fields["amount"] == 125000.0
    assert fields["app_name"] == "SBI YONO"


def test_bedrock_primary_success_and_fallback_chain():
    mock_bedrock = MagicMock()
    mock_bedrock.converse.side_effect = [
        RuntimeError("Nova micro throttled"),
        {
            "output": {
                "message": {
                    "content": [
                        {
                            "text": json.dumps(
                                {
                                    "utr_rrn": "433219882109",
                                    "vpa_or_account": "kyc.update.helpdesk@ybl",
                                    "ifsc": "ICIC0000104",
                                    "amount": 29999,
                                    "timestamp": "28 Nov 2026, 11:05 AM",
                                    "app_name": "Google Pay",
                                }
                            )
                        }
                    ]
                }
            },
            "usage": {"inputTokens": 120, "outputTokens": 45},
        },
    ]

    with patch("common.extractors.get_client", return_value=mock_bedrock):
        res = extract_payment_fields("Google Pay Rs. 29,999 UTR 433219882109", use_bedrock=True)

    assert res["extractor_used"] == "apac.amazon.nova-lite-v1:0"
    assert res["bedrock_input_tokens"] == 120
    assert res["bedrock_output_tokens"] == 45
    assert len(res["bedrock_errors"]) == 1
    assert res["fields"]["utr_rrn"] == "433219882109"


def test_bedrock_total_failure_uses_deterministic_regex():
    mock_bedrock = MagicMock()
    mock_bedrock.converse.side_effect = RuntimeError("Bedrock unavailable")

    ocr = "Paytm Paid INR 5000 to scam@paytm UTR: 998877665544 28 Nov 2026, 09:00 AM"
    with patch("common.extractors.get_client", return_value=mock_bedrock):
        res = extract_payment_fields(ocr, use_bedrock=True)

    assert res["extractor_used"] == "regex_fallback"
    assert len(res["bedrock_errors"]) == 2
    assert res["fields"]["utr_rrn"] == "998877665544"
    assert res["fields"]["vpa_or_account"] == "scam@paytm"
    assert res["fields"]["amount"] == 5000.0
