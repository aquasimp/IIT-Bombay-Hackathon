"""API Gateway REST proxy response formatting with CORS headers."""

from __future__ import annotations

import json
from typing import Any

from common.config import FRONTEND_ORIGIN
from common.dynamo_trace import from_dynamo_value


def json_response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    """Return an API Gateway Lambda proxy response with standard CORS headers."""
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": FRONTEND_ORIGIN or "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        },
        "body": json.dumps(from_dynamo_value(body)),
    }


def parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    """Safely parse API Gateway event JSON body."""
    raw = event.get("body")
    if not raw:
        return {}
    if isinstance(raw, dict):
        return raw
    return json.loads(raw)


def validate_s3_key(key: str | None, allowed_exts: set[str]) -> tuple[bool, str | None]:
    """Validate that an S3 key stays under user-uploads/ or samples/ and matches allowed extensions."""
    if not key:
        return True, None
    cleaned = key.strip()
    if ".." in cleaned or cleaned.startswith("/"):
        return False, "Invalid S3 key path traversal"
    if not (cleaned.startswith("user-uploads/") or cleaned.startswith("samples/")):
        return False, "S3 key must be under user-uploads/ or samples/"
    if "." not in cleaned:
        return False, "S3 key missing file extension"
    ext = cleaned.rsplit(".", 1)[1].lower()
    if ext not in allowed_exts:
        return False, f"Unsupported extension .{ext}"
    return True, None
