"""Unit tests for PDF generation and regulatory wording guards."""

from __future__ import annotations

import io
import sys
from pathlib import Path

from pypdf import PdfReader

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.pdf_generator import (
    generate_1930_complaint_pdf,
    generate_bank_hold_letter_pdf,
)


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def test_1930_pdf_contains_portal_verification_notice_and_fields():
    summary = {
        "executionId": "gh-test-101",
        "verdict": "HIGH",
        "generated_at_iso": "2026-11-28 06:30:00 UTC",
        "vault_manifest_key": "vault/gh-test-101/manifest.json",
        "quick_read_1930": {
            "mobile": "+919876501234",
            "bank_or_app": "PhonePe",
            "amount_inr": 48500.0,
            "timestamp": "28 Nov 2026, 10:42 AM",
            "utr_rrn": "433219847512",
            "fraudster_vpa_or_account": "rbi.verify.desk@okaxis",
            "ifsc": "UTIB0000421",
        },
        "coercion": {
            "matched_rules": [
                {
                    "rule_id": "IMPERSONATION_LAW_ENFORCEMENT",
                    "title": "Law Enforcement Impersonation",
                    "advisory_url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2020570&reg=48&lang=2",
                }
            ]
        },
        "mule_graph": {"matched": True, "syndicate_ring": True},
    }
    pdf = generate_1930_complaint_pdf(summary)
    assert pdf.startswith(b"%PDF")
    text = _extract_pdf_text(pdf)
    assert "Verify field order against the live portal" in text
    assert "433219847512" in text
    assert "rbi.verify.desk@okaxis" in text


def test_bank_hold_letter_disclaims_rbi_zero_liability_for_coerced_transfers():
    summary = {
        "executionId": "gh-test-101",
        "generated_at_iso": "2026-11-28 06:30:00 UTC",
        "quick_read_1930": {
            "bank_or_app": "PhonePe",
            "amount_inr": 48500.0,
            "timestamp": "28 Nov 2026, 10:42 AM",
            "utr_rrn": "433219847512",
            "fraudster_vpa_or_account": "rbi.verify.desk@okaxis",
            "ifsc": "UTIB0000421",
        },
    }
    pdf = generate_bank_hold_letter_pdf(summary)
    assert pdf.startswith(b"%PDF")
    text = _extract_pdf_text(pdf)
    assert "433219847512" in text
    assert "does not assert automatic zero-liability" in text
