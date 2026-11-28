"""POST /cases handler: validates S3 keys and launches Step Functions asynchronously (202)."""

from __future__ import annotations

import json
import re
import time
import uuid
from typing import Any

from botocore.exceptions import ClientError

from common.aws_clients import get_client
from common.config import (
    ALLOWED_AUDIO_EXTENSIONS,
    ALLOWED_IMAGE_EXTENSIONS,
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    STATE_MACHINE_ARN,
    UPLOADS_BUCKET,
)
from common.response import json_response, parse_json_body, validate_s3_key

_FORBIDDEN_BASE64_KEYS = {
    "imageBase64",
    "audioBase64",
    "imageData",
    "audioData",
    "fileBase64",
    "payloadBase64",
}
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Validate S3 keys and trigger asynchronous Step Functions execution."""
    try:
        body = parse_json_body(event)
    except Exception:
        return json_response(400, {"error": "Invalid JSON body"})

    for bad_key in _FORBIDDEN_BASE64_KEYS:
        if body.get(bad_key):
            return json_response(
                400,
                {"error": "Base64 file payloads are not accepted. Upload via /uploads/presign and pass S3 keys."},
            )

    image_key = (body.get("imageKey") or "").strip() or None
    audio_key = (body.get("audioKey") or "").strip() or None
    if not image_key and not audio_key:
        return json_response(400, {"error": "At least one of imageKey or audioKey is required"})

    ok_img, err_img = validate_s3_key(image_key, ALLOWED_IMAGE_EXTENSIONS)
    if not ok_img:
        return json_response(400, {"error": f"Invalid imageKey: {err_img}"})

    ok_aud, err_aud = validate_s3_key(audio_key, ALLOWED_AUDIO_EXTENSIONS)
    if not ok_aud:
        return json_response(400, {"error": f"Invalid audioKey: {err_aud}"})

    guardian_email = (body.get("guardianEmail") or "").strip() or None
    if guardian_email and not _EMAIL_RE.match(guardian_email):
        return json_response(400, {"error": "Invalid guardianEmail format"})

    s3 = get_client("s3")
    for key, cap, label in (
        (image_key, MAX_IMAGE_BYTES, "imageKey"),
        (audio_key, MAX_AUDIO_BYTES, "audioKey"),
    ):
        if not key:
            continue
        try:
            head = s3.head_object(Bucket=UPLOADS_BUCKET, Key=key)
        except ClientError as exc:
            return json_response(400, {"error": f"{label} not found in uploads bucket ({exc.response.get('Error', {}).get('Code', 'Error')})"})
        if int(head.get("ContentLength", 0)) > cap:
            return json_response(400, {"error": f"{label} exceeds maximum allowed size of {cap} bytes"})

    execution_id = f"gh-{int(time.time())}-{uuid.uuid4().hex[:8]}"
    sfn_input = {
        "executionId": execution_id,
        "imageKey": image_key,
        "audioKey": audio_key,
        "language": str(body.get("language") or "en").lower(),
        "guardianEmail": guardian_email,
        "scenarioId": (body.get("scenarioId") or "").strip() or None,
        "apiRequestTimeMs": int(time.time() * 1000),
    }

    sfn = get_client("stepfunctions")
    resp = sfn.start_execution(
        stateMachineArn=STATE_MACHINE_ARN,
        name=execution_id,
        input=json.dumps(sfn_input),
    )

    return json_response(
        202,
        {
            "executionId": execution_id,
            "executionArn": resp.get("executionArn"),
            "status": "RUNNING",
            "pollUrl": f"/cases/{execution_id}",
        },
    )
