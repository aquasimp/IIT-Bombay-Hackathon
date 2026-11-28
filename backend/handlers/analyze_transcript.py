"""Step Functions Branch 2: Fetch Transcribe output and run deterministic coercion rules."""

from __future__ import annotations

import json
from typing import Any

from common.aws_clients import get_client
from common.coercion import evaluate_coercion_playbook
from common.config import UPLOADS_BUCKET
from common.dynamo_trace import now_ms, record_step


def _estimate_duration_seconds(payload: dict[str, Any]) -> float:
    results = payload.get("results") or {}
    segments = results.get("audio_segments") or []
    max_end = 0.0
    for seg in segments:
        try:
            max_end = max(max_end, float(seg.get("end_time", 0.0)))
        except (TypeError, ValueError):
            pass
    if max_end > 0:
        return round(max_end, 2)
    for item in reversed(results.get("items") or []):
        if "end_time" in item:
            try:
                return round(float(item["end_time"]), 2)
            except (TypeError, ValueError):
                pass
    return 0.0


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Read Transcribe JSON from S3, match coercion playbook rules, and record call_audio step."""
    t0 = now_ms()
    execution_id = event["executionId"]
    output_key = event["outputKey"]
    branch_start_ms = int(event.get("start_ms") or t0)

    s3 = get_client("s3")
    obj = s3.get_object(Bucket=UPLOADS_BUCKET, Key=output_key)
    raw_json = json.loads(obj["Body"].read().decode("utf-8"))

    results = raw_json.get("results") or {}
    transcripts = results.get("transcripts") or []
    transcript_text = " ".join(
        t.get("transcript", "") for t in transcripts if isinstance(t, dict)
    ).strip()

    duration_sec = _estimate_duration_seconds(raw_json)
    coercion = evaluate_coercion_playbook(transcript_text)

    end_ms = now_ms()
    total_lambda_ms = int(event.get("start_lambda_ms", 0)) + max(1, end_ms - t0)

    record_step(
        execution_id,
        "call_audio",
        "done",
        branch_start_ms,
        end_ms,
        details={
            "matched_rule_count": coercion["matched_rule_count"],
            "transcribe_seconds": duration_sec,
            "iterations": int(event.get("iteration", 1)),
        },
    )

    return {
        "branch": "call_audio",
        "status": "done",
        "coercion": coercion,
        "metered": {
            "transcribe_seconds": duration_sec,
            "lambda_ms": total_lambda_ms,
        },
    }
