"""Step Functions Branch 2: Poll Amazon Transcribe status with max-iteration guard."""

from __future__ import annotations

from typing import Any

from common.aws_clients import get_client
from common.dynamo_trace import now_ms

MAX_POLL_ITERATIONS = 18  # 18 * 10s Wait = 180s guard


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Check Transcribe job status and increment iteration counter."""
    t0 = now_ms()
    job_name = event["jobName"]
    iteration = int(event.get("iteration", 0)) + 1

    transcribe = get_client("transcribe")
    resp = transcribe.get_transcription_job(TranscriptionJobName=job_name)
    job = resp.get("TranscriptionJob", {})
    status = job.get("TranscriptionJobStatus", "IN_PROGRESS")

    timed_out = status not in {"COMPLETED", "FAILED"} and iteration >= MAX_POLL_ITERATIONS
    transcript_uri = (job.get("Transcript") or {}).get("TranscriptFileUri")
    poll_ms = max(1, now_ms() - t0)

    return {
        "executionId": event["executionId"],
        "audioKey": event["audioKey"],
        "jobName": job_name,
        "outputKey": event["outputKey"],
        "iteration": iteration,
        "start_ms": event["start_ms"],
        "start_lambda_ms": int(event.get("start_lambda_ms", 0)) + poll_ms,
        "jobStatus": status,
        "timedOut": timed_out,
        "failureReason": job.get("FailureReason") or "",
        "transcriptFileUri": transcript_uri or "",
    }
