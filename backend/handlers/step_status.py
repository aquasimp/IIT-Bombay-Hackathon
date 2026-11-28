"""Step Functions helper: atomically record skipped or failed stage status in DynamoDB."""

from __future__ import annotations

from typing import Any

from common.dynamo_trace import now_ms, record_step, update_case_fields


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Write skipped/failed state atomically to `cases.steps.<step>` and return safe partial payload."""
    t0 = now_ms()
    execution_id = event["executionId"]
    step_name = event["step"]
    status = event.get("status", "failed")
    error = event.get("error")
    start_ms = int(event.get("start_ms") or t0)

    details: dict[str, Any] = {}
    if error:
        details["error"] = str(error)[:500]
    if event.get("reason"):
        details["reason"] = str(event["reason"])

    record_step(
        execution_id,
        step_name,
        status,
        start_ms,
        now_ms(),
        details=details or None,
    )

    if step_name == "fan_in" and status == "failed":
        update_case_fields(
            execution_id,
            {"status": "FAILED", "error": str(error or "Fan-in processing failed")},
        )

    return {
        "branch": step_name,
        "status": status,
        "payment": {},
        "coercion": {
            "analysis_method": "transcript_plus_deterministic_rules_only",
            "transcript": "",
            "matched_rules": [],
            "matched_rule_count": 0,
            "extracted_entities": {"phones": [], "vpas": [], "accounts": []},
        },
        "mule_graph": {
            "status": status,
            "matched": False,
            "syndicate_ring": False,
            "matches": [],
        },
        "error": error,
    }
