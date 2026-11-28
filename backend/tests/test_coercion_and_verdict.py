"""Unit tests for coercion rules, entity extraction, and verdict gating."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.coercion import compute_verdict, evaluate_coercion_playbook


def test_digital_arrest_hindi_transcript_hits_multiple_rules_and_entities():
    transcript = (
        "मैं मुंबई क्राइम ब्रांच से सीबीआई ऑफिसर बोल रहा हूं। "
        "आपके आधार कार्ड से भेजे गए पार्सल में ड्रग्स मिले हैं। "
        "अभी आप डिजिटल अरेस्ट में हैं। कैमरा ऑन रखो और घर वालों को मत बताना। "
        "वेरिफिकेशन के लिए तुरंत आरबीआई सुरक्षित खाते में पैसे ट्रांसफर करो, जांच के बाद रिफंड हो जाएगा। "
        "नंबर 9876501234 पर कॉल करें।"
    )
    res = evaluate_coercion_playbook(transcript)
    assert res["analysis_method"] == "transcript_plus_deterministic_rules_only"
    assert res["matched_rule_count"] >= 4
    rule_ids = {r["rule_id"] for r in res["matched_rules"]}
    assert "IMPERSONATION_LAW_ENFORCEMENT" in rule_ids
    assert "VIRTUAL_CONFINEMENT_CAMERA_ON" in rule_ids
    assert "SECRECY_ISOLATION_DEMAND" in rule_ids
    assert "VERIFICATION_SETTLEMENT_TRANSFER" in rule_ids
    assert "+919876501234" in res["extracted_entities"]["phones"]
    assert all(r["advisory_url"].startswith("https://") for r in res["matched_rules"])


def test_benign_transcript_has_zero_hits():
    res = evaluate_coercion_playbook(
        "Hello Maa, I paid the canteen bill of 185 rupees via BHIM UPI. Calling you tonight."
    )
    assert res["matched_rule_count"] == 0
    assert compute_verdict(mule_match=False, matched_rule_count=0) == "LOW"


def test_verdict_gating_matrix():
    assert compute_verdict(mule_match=False, matched_rule_count=0) == "LOW"
    assert compute_verdict(mule_match=False, matched_rule_count=1) == "MEDIUM"
    assert compute_verdict(mule_match=False, matched_rule_count=2) == "HIGH"
    assert compute_verdict(mule_match=True, matched_rule_count=0) == "HIGH"
    assert compute_verdict(mule_match=True, matched_rule_count=1) == "HIGH"
