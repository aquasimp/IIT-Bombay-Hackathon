"""Lazy boto3 client initialization with optional AWS X-Ray instrumentation."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Any

import boto3

from common.config import AWS_REGION

try:
    from aws_xray_sdk.core import patch_all

    if os.environ.get("AWS_LAMBDA_FUNCTION_NAME") and os.environ.get(
        "DISABLE_XRAY_PATCH"
    ) != "1":
        patch_all()
except Exception:
    pass


def current_xray_trace_id() -> str:
    """Return the active AWS X-Ray trace ID or a local trace placeholder."""
    raw = os.environ.get("_X_AMZN_TRACE_ID", "")
    for part in raw.split(";"):
        if part.startswith("Root="):
            return part.split("=", 1)[1]
    return raw or "local-no-xray-trace"


@lru_cache(maxsize=16)
def get_client(service_name: str, region_name: str | None = None) -> Any:
    """Return a cached boto3 client bound to the configured region."""
    return boto3.client(service_name, region_name=region_name or AWS_REGION)


@lru_cache(maxsize=4)
def get_dynamodb_resource(region_name: str | None = None) -> Any:
    """Return a cached boto3 DynamoDB resource."""
    return boto3.resource("dynamodb", region_name=region_name or AWS_REGION)
