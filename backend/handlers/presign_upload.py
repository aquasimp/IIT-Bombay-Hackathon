"""POST /uploads/presign handler returning S3 presigned POST for user uploads."""

from __future__ import annotations

import re
import uuid
from typing import Any

from common.aws_clients import get_client
from common.config import (
    ALLOWED_AUDIO_EXTENSIONS,
    ALLOWED_EXTENSIONS,
    ALLOWED_IMAGE_EXTENSIONS,
    CONTENT_TYPE_BY_EXT,
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    PRESIGN_UPLOAD_TTL_SECONDS,
    UPLOADS_BUCKET,
)
from common.response import json_response, parse_json_body

_SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._\-]")


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Generate a size-capped, short-lived S3 presigned POST URL under user-uploads/."""
    try:
        body = parse_json_body(event)
    except Exception:
        return json_response(400, {"error": "Invalid JSON body"})

    filename = str(body.get("filename") or "").strip()
    if not filename or "." not in filename:
        return json_response(400, {"error": "filename with extension is required"})

    ext = filename.rsplit(".", 1)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        return json_response(
            400,
            {"error": f"Unsupported file extension '.{ext}'. Allowed: png, jpg, jpeg, mp3, wav, m4a"},
        )

    kind = str(body.get("kind") or "").strip().lower()
    if not kind:
        kind = "image" if ext in ALLOWED_IMAGE_EXTENSIONS else "audio"

    if kind == "image" and ext not in ALLOWED_IMAGE_EXTENSIONS:
        return json_response(400, {"error": "Image uploads must be png, jpg, or jpeg"})
    if kind == "audio" and ext not in ALLOWED_AUDIO_EXTENSIONS:
        return json_response(400, {"error": "Audio uploads must be mp3, wav, or m4a"})

    max_bytes = MAX_IMAGE_BYTES if kind == "image" else MAX_AUDIO_BYTES
    try:
        size_bytes = int(body.get("sizeBytes") or 0)
    except (TypeError, ValueError):
        return json_response(400, {"error": "sizeBytes must be an integer"})

    if size_bytes <= 0 or size_bytes > max_bytes:
        return json_response(
            400,
            {"error": f"File size must be between 1 and {max_bytes} bytes for {kind}"},
        )

    safe_name = _SAFE_NAME_RE.sub("_", filename)[:80]
    key = f"user-uploads/{uuid.uuid4().hex}/{safe_name}"
    content_type = CONTENT_TYPE_BY_EXT[ext]

    s3 = get_client("s3")
    post = s3.generate_presigned_post(
        Bucket=UPLOADS_BUCKET,
        Key=key,
        Fields={"Content-Type": content_type},
        Conditions=[
            {"Content-Type": content_type},
            ["content-length-range", 1, max_bytes],
        ],
        ExpiresIn=PRESIGN_UPLOAD_TTL_SECONDS,
    )

    return json_response(
        200,
        {
            "key": key,
            "kind": kind,
            "method": "POST",
            "uploadUrl": post["url"],
            "fields": post["fields"],
            "contentType": content_type,
            "maxBytes": max_bytes,
            "expiresIn": PRESIGN_UPLOAD_TTL_SECONDS,
        },
    )
