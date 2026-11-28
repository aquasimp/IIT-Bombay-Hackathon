"""GET /cases/{executionId} handler: reads DynamoDB cases table + signs Vault GET URLs."""

from __future__ import annotations

import re
from typing import Any

from common.aws_clients import get_client, get_dynamodb_resource
from common.config import CASES_TABLE, PRESIGN_DOWNLOAD_TTL_SECONDS, VAULT_BUCKET
from common.dynamo_trace import from_dynamo_value
from common.response import json_response

_EXECUTION_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{3,80}$")


def _sign_vault_get(key: str | None, filename: str | None = None) -> str | None:
    if not key:
        return None
    s3 = get_client("s3")
    params: dict[str, Any] = {"Bucket": VAULT_BUCKET, "Key": key}
    if filename:
        params["ResponseContentDisposition"] = f'attachment; filename="{filename}"'
    return s3.generate_presigned_url(
        "get_object",
        Params=params,
        ExpiresIn=PRESIGN_DOWNLOAD_TTL_SECONDS,
    )


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Fetch case status, live step latencies, and presigned vault artifact URLs from DynamoDB."""
    path_params = event.get("pathParameters") or {}
    execution_id = (path_params.get("executionId") or "").strip()
    if not execution_id or not _EXECUTION_ID_RE.match(execution_id):
        return json_response(400, {"error": "Valid executionId is required"})

    table = get_dynamodb_resource().Table(CASES_TABLE)
    resp = table.get_item(Key={"executionId": execution_id})
    item = resp.get("Item")
    if not item:
        return json_response(404, {"error": "Case not found", "executionId": execution_id})

    case_data = from_dynamo_value(item)
    artifacts = case_data.get("vault_artifacts") or {}
    if artifacts:
        case_data["downloads"] = {
            "complaint_pdf_url": _sign_vault_get(
                artifacts.get("complaint_pdf_key"),
                f"{execution_id}_1930_complaint_packet.pdf",
            ),
            "bank_letter_pdf_url": _sign_vault_get(
                artifacts.get("bank_letter_pdf_key"),
                f"{execution_id}_bank_hold_lien_letter.pdf",
            ),
            "polly_audio_url": _sign_vault_get(artifacts.get("polly_audio_key")),
            "manifest_url": _sign_vault_get(
                artifacts.get("manifest_key"),
                f"{execution_id}_sha256_manifest.json",
            ),
            "expires_in_seconds": PRESIGN_DOWNLOAD_TTL_SECONDS,
        }

    return json_response(200, case_data)
