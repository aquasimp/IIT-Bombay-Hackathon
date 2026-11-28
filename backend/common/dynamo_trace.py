"""Atomic DynamoDB trace and state helpers for concurrent Step Functions branches."""

from __future__ import annotations

import time
from decimal import Decimal
from typing import Any

from common.aws_clients import current_xray_trace_id, get_dynamodb_resource
from common.config import CASES_TABLE, CASE_TTL_SECONDS


def now_ms() -> int:
    """Return current Unix epoch milliseconds."""
    return int(time.time() * 1000)


def to_dynamo_value(value: Any) -> Any:
    """Recursively convert floats to Decimal for DynamoDB compatibility."""
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(round(value, 10)))
    if isinstance(value, dict):
        return {str(k): to_dynamo_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_dynamo_value(v) for v in value]
    return value


def from_dynamo_value(value: Any) -> Any:
    """Recursively convert DynamoDB Decimal values into Python int/float."""
    if isinstance(value, Decimal):
        if value == value.to_integral_value():
            return int(value)
        return float(value)
    if isinstance(value, dict):
        return {k: from_dynamo_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [from_dynamo_value(v) for v in value]
    return value


def init_case_item(
    execution_id: str,
    input_payload: dict[str, Any],
    table_name: str | None = None,
) -> dict[str, Any]:
    """Create the initial case record with an empty `steps` map (called by Validate Input)."""
    created_ms = now_ms()
    item = {
        "executionId": execution_id,
        "status": "RUNNING",
        "created_at_ms": created_ms,
        "ttl": int(created_ms / 1000) + CASE_TTL_SECONDS,
        "xray_trace_id": current_xray_trace_id(),
        "input": to_dynamo_value(input_payload),
        "steps": {},
    }
    table = get_dynamodb_resource().Table(table_name or CASES_TABLE)
    table.put_item(Item=item)
    return from_dynamo_value(item)


def record_step(
    execution_id: str,
    step_name: str,
    status: str,
    start_ms: int,
    end_ms: int | None = None,
    details: dict[str, Any] | None = None,
    table_name: str | None = None,
) -> dict[str, Any]:
    """Atomically write `steps.<step_name>` via DynamoDB update_item (`SET steps.#step = :v`)."""
    finished_ms = end_ms if end_ms is not None else now_ms()
    step_payload: dict[str, Any] = {
        "step": step_name,
        "status": status,
        "start_ms": int(start_ms),
        "end_ms": int(finished_ms),
        "duration_ms": max(0, int(finished_ms) - int(start_ms)),
        "xray_trace_id": current_xray_trace_id(),
    }
    if details:
        step_payload["details"] = details

    table = get_dynamodb_resource().Table(table_name or CASES_TABLE)
    table.update_item(
        Key={"executionId": execution_id},
        UpdateExpression="SET steps.#step = :val",
        ExpressionAttributeNames={"#step": step_name},
        ExpressionAttributeValues={":val": to_dynamo_value(step_payload)},
    )
    return step_payload


def update_case_fields(
    execution_id: str,
    fields: dict[str, Any],
    table_name: str | None = None,
) -> None:
    """Atomically update top-level case attributes without overwriting `steps`."""
    if not fields:
        return
    expr_parts: list[str] = []
    names: dict[str, str] = {}
    values: dict[str, Any] = {}
    for idx, (key, val) in enumerate(fields.items()):
        nk = f"#k{idx}"
        vk = f":v{idx}"
        expr_parts.append(f"{nk} = {vk}")
        names[nk] = key
        values[vk] = to_dynamo_value(val)

    table = get_dynamodb_resource().Table(table_name or CASES_TABLE)
    table.update_item(
        Key={"executionId": execution_id},
        UpdateExpression="SET " + ", ".join(expr_parts),
        ExpressionAttributeNames=names,
        ExpressionAttributeValues=values,
    )
