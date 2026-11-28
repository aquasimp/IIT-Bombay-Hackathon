"""Step Functions State: ValidateInput. Initializes case item with empty steps={}."""

from __future__ import annotations

from typing import Any

from common.aws_clients import get_client
from common.config import (
    ALLOWED_AUDIO_EXTENSIONS,
    ALLOWED_IMAGE_EXTENSIONS,
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    UPLOADS_BUCKET,
)
from common.dynamo_trace import init_case_item, now_ms, record_step
from common.response import validate_s3_key


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Compute has_image / has_audio, reject empty cases, and create the DynamoDB case item."""
    start_ms = now_ms()
    execution_id = str(event.get("executionId") or "").strip()
    if not execution_id:
        raise ValueError("executionId is required")

    image_key = (event.get("imageKey") or "").strip() or None
    audio_key = (event.get("audioKey") or "").strip() or None
    has_image = bool(image_key)
    has_audio = bool(audio_key)

    if not has_image and not has_audio:
        raise ValueError("At least one of imageKey or audioKey is required")

    ok_img, err_img = validate_s3_key(image_key, ALLOWED_IMAGE_EXTENSIONS)
    if not ok_img:
        raise ValueError(f"Invalid imageKey: {err_img}")

    ok_aud, err_aud = validate_s3_key(audio_key, ALLOWED_AUDIO_EXTENSIONS)
    if not ok_aud:
        raise ValueError(f"Invalid audioKey: {err_aud}")

    s3 = get_client("s3")
    if image_key:
        head_img = s3.head_object(Bucket=UPLOADS_BUCKET, Key=image_key)
        if int(head_img.get("ContentLength", 0)) > MAX_IMAGE_BYTES:
            raise ValueError("imageKey exceeds maximum image size limit")
    if audio_key:
        head_aud = s3.head_object(Bucket=UPLOADS_BUCKET, Key=audio_key)
        if int(head_aud.get("ContentLength", 0)) > MAX_AUDIO_BYTES:
            raise ValueError("audioKey exceeds maximum audio size limit")

    normalized_input = {
        "executionId": execution_id,
        "imageKey": image_key,
        "audioKey": audio_key,
        "has_image": has_image,
        "has_audio": has_audio,
        "language": str(event.get("language") or "en").lower(),
        "guardianEmail": event.get("guardianEmail"),
        "scenarioId": event.get("scenarioId"),
        "apiRequestTimeMs": event.get("apiRequestTimeMs") or start_ms,
    }

    init_case_item(execution_id, normalized_input)
    end_ms = now_ms()
    record_step(
        execution_id,
        "validate_input",
        "done",
        start_ms,
        end_ms,
        details={"has_image": has_image, "has_audio": has_audio},
    )

    normalized_input["validate_lambda_ms"] = max(1, end_ms - start_ms)
    return normalized_input
