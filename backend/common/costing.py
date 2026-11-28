"""Metered AWS usage accumulator and exact ap-south-1 cost calculation."""

from __future__ import annotations

from typing import Any

from common.config import (
    AP_SOUTH_1_RATES,
    BEDROCK_FALLBACK_MODEL,
    BEDROCK_PRIMARY_MODEL,
    LAMBDA_DEFAULT_MEMORY_MB,
    POLLY_PRIMARY_ENGINE,
)


def calculate_run_cost(usage: dict[str, Any]) -> dict[str, Any]:
    """Compute exact per-run USD cost and projected cost per 1,000 runs for ap-south-1."""
    textract_pages = int(usage.get("textract_pages", 0) or 0)
    transcribe_seconds = float(usage.get("transcribe_seconds", 0) or 0.0)
    bedrock_input_tokens = int(usage.get("bedrock_input_tokens", 0) or 0)
    bedrock_output_tokens = int(usage.get("bedrock_output_tokens", 0) or 0)
    bedrock_model = str(usage.get("bedrock_model") or BEDROCK_PRIMARY_MODEL)
    polly_characters = int(usage.get("polly_characters", 0) or 0)
    polly_engine = str(usage.get("polly_engine") or POLLY_PRIMARY_ENGINE)
    lambda_ms = float(usage.get("lambda_ms", 0) or 0.0)
    lambda_invocations = int(usage.get("lambda_invocations", 5) or 0)
    lambda_memory_mb = int(usage.get("lambda_memory_mb") or LAMBDA_DEFAULT_MEMORY_MB)
    sfn_transitions = int(usage.get("sfn_transitions", 12) or 0)
    ddb_wru = int(usage.get("dynamodb_wru", 8) or 0)
    ddb_rru = int(usage.get("dynamodb_rru", 5) or 0)
    s3_puts = int(usage.get("s3_puts", 6) or 0)
    s3_gets = int(usage.get("s3_gets", 6) or 0)
    api_requests = int(usage.get("api_requests", 15) or 0)
    ses_emails = int(usage.get("ses_emails", 0) or 0)
    xray_traces = int(usage.get("xray_traces", 1) or 0)

    is_lite = BEDROCK_FALLBACK_MODEL in bedrock_model or "nova-lite" in bedrock_model
    in_rate = (
        AP_SOUTH_1_RATES["bedrock_nova_lite_input_1k_usd"]
        if is_lite
        else AP_SOUTH_1_RATES["bedrock_nova_micro_input_1k_usd"]
    )
    out_rate = (
        AP_SOUTH_1_RATES["bedrock_nova_lite_output_1k_usd"]
        if is_lite
        else AP_SOUTH_1_RATES["bedrock_nova_micro_output_1k_usd"]
    )
    polly_rate = (
        AP_SOUTH_1_RATES["polly_neural_char_usd"]
        if polly_engine == "neural"
        else AP_SOUTH_1_RATES["polly_standard_char_usd"]
    )

    lambda_gb_sec = (lambda_ms / 1000.0) * (lambda_memory_mb / 1024.0)

    breakdown = {
        "textract_usd": round(textract_pages * AP_SOUTH_1_RATES["textract_detect_page_usd"], 8),
        "transcribe_usd": round(transcribe_seconds * AP_SOUTH_1_RATES["transcribe_second_usd"], 8),
        "bedrock_usd": round(
            (bedrock_input_tokens / 1000.0) * in_rate
            + (bedrock_output_tokens / 1000.0) * out_rate,
            8,
        ),
        "polly_usd": round(polly_characters * polly_rate, 8),
        "lambda_usd": round(
            lambda_invocations * AP_SOUTH_1_RATES["lambda_request_usd"]
            + lambda_gb_sec * AP_SOUTH_1_RATES["lambda_gb_second_usd"],
            8,
        ),
        "step_functions_usd": round(
            sfn_transitions * AP_SOUTH_1_RATES["step_functions_transition_usd"], 8
        ),
        "dynamodb_usd": round(
            ddb_wru * AP_SOUTH_1_RATES["dynamodb_wru_usd"]
            + ddb_rru * AP_SOUTH_1_RATES["dynamodb_rru_usd"],
            8,
        ),
        "s3_usd": round(
            s3_puts * AP_SOUTH_1_RATES["s3_put_req_usd"]
            + s3_gets * AP_SOUTH_1_RATES["s3_get_req_usd"],
            8,
        ),
        "api_gateway_usd": round(
            api_requests * AP_SOUTH_1_RATES["api_gateway_rest_req_usd"], 8
        ),
        "ses_usd": round(ses_emails * AP_SOUTH_1_RATES["ses_outbound_email_usd"], 8),
        "xray_usd": round(xray_traces * AP_SOUTH_1_RATES["xray_trace_stored_usd"], 8),
    }
    total_run_usd = round(sum(breakdown.values()), 8)
    per_1000_usd = round(total_run_usd * 1000.0, 4)

    return {
        "region": "ap-south-1",
        "currency": "USD",
        "per_run_usd": total_run_usd,
        "per_1000_runs_usd": per_1000_usd,
        "breakdown_usd": breakdown,
    }
