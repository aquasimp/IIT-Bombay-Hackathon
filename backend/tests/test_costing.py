"""Unit tests for ap-south-1 metered cost calculation."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.costing import calculate_run_cost


def test_cost_calculation_ap_south_1_rates():
    usage = {
        "textract_pages": 1,
        "transcribe_seconds": 30.0,
        "bedrock_input_tokens": 500,
        "bedrock_output_tokens": 100,
        "bedrock_model": "apac.amazon.nova-micro-v1:0",
        "polly_characters": 300,
        "polly_engine": "neural",
        "lambda_ms": 2000,
        "lambda_invocations": 5,
        "lambda_memory_mb": 512,
        "sfn_transitions": 12,
        "dynamodb_wru": 8,
        "dynamodb_rru": 6,
        "s3_puts": 6,
        "s3_gets": 4,
        "api_requests": 15,
        "ses_emails": 1,
        "xray_traces": 1,
    }
    cost = calculate_run_cost(usage)
    assert cost["region"] == "ap-south-1"
    assert cost["breakdown_usd"]["textract_usd"] == 0.0015
    assert cost["breakdown_usd"]["transcribe_usd"] == 0.003
    assert cost["breakdown_usd"]["polly_usd"] == 0.0048
    assert cost["breakdown_usd"]["ses_usd"] == 0.0001
    assert abs(cost["per_1000_runs_usd"] - cost["per_run_usd"] * 1000.0) < 1e-3
    assert 5.0 < cost["per_1000_runs_usd"] < 15.0
