"""Step Functions Branch 2: Start Amazon Transcribe hi-IN job without sleeping."""

from __future__ import annotations

from typing import Any

from common.aws_clients import get_client
from common.config import UPLOADS_BUCKET
from common.dynamo_trace import now_ms, record_step


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Start async Amazon Transcribe job (hi-IN) and return polling state for ASL loop."""
    start_ms = now_ms()
    execution_id = event["executionId"]
    audio_key = event["audioKey"]
    ext = audio_key.rsplit(".", 1)[1].lower()
    media_format_map = {"mp3": "mp3", "wav": "wav", "m4a": "mp4"}
    if ext not in media_format_map:
        raise ValueError(f"Unsupported audio format: {ext}")
    media_format = media_format_map[ext]

    job_name = f"gh-{execution_id}"
    output_key = f"transcribe-outputs/{execution_id}/transcript.json"

    transcribe = get_client("transcribe")
    transcribe.start_transcription_job(
        TranscriptionJobName=job_name,
        LanguageCode="hi-IN",
        MediaFormat=media_format,
        Media={"MediaFileUri": f"s3://{UPLOADS_BUCKET}/{audio_key}"},
        OutputBucketName=UPLOADS_BUCKET,
        OutputKey=output_key,
    )

    end_ms = now_ms()
    record_step(
        execution_id,
        "call_audio",
        "running",
        start_ms,
        end_ms,
        details={"transcribe_job": job_name, "phase": "started"},
    )

    return {
        "executionId": execution_id,
        "audioKey": audio_key,
        "jobName": job_name,
        "outputKey": output_key,
        "iteration": 0,
        "start_ms": start_ms,
        "start_lambda_ms": max(1, end_ms - start_ms),
        "jobStatus": "IN_PROGRESS",
        "timedOut": False,
    }
