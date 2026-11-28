"""Step Functions Branch 1: Amazon Textract OCR + Bedrock Nova / Regex extraction."""

from __future__ import annotations

from typing import Any

from common.aws_clients import get_client
from common.config import UPLOADS_BUCKET
from common.dynamo_trace import now_ms, record_step
from common.extractors import extract_payment_fields


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Run Textract DetectDocumentText and extract structured UPI payment JSON."""
    start_ms = now_ms()
    execution_id = event["executionId"]
    image_key = event["imageKey"]

    textract = get_client("textract")
    ocr_resp = textract.detect_document_text(
        Document={"S3Object": {"Bucket": UPLOADS_BUCKET, "Name": image_key}}
    )

    blocks = ocr_resp.get("Blocks", [])
    lines = [
        b["Text"]
        for b in blocks
        if b.get("BlockType") == "LINE" and b.get("Text")
    ]
    raw_text = "\n".join(lines)
    doc_meta = ocr_resp.get("DocumentMetadata") or {}
    pages = int(doc_meta.get("Pages", 1) or 1)

    extracted = extract_payment_fields(raw_text, use_bedrock=True)
    end_ms = now_ms()
    lambda_ms = max(1, end_ms - start_ms)

    record_step(
        execution_id,
        "payment_evidence",
        "done",
        start_ms,
        end_ms,
        details={
            "extractor_used": extracted["extractor_used"],
            "textract_pages": pages,
            "utr_found": bool(extracted["fields"].get("utr_rrn")),
        },
    )

    return {
        "branch": "payment_evidence",
        "status": "done",
        "payment": extracted["fields"],
        "extractor_used": extracted["extractor_used"],
        "bedrock_errors": extracted["bedrock_errors"],
        "ocr_raw": {
            "raw_text": raw_text,
            "line_count": len(lines),
            "block_count": len(blocks),
            "pages": pages,
        },
        "metered": {
            "textract_pages": pages,
            "bedrock_input_tokens": extracted["bedrock_input_tokens"],
            "bedrock_output_tokens": extracted["bedrock_output_tokens"],
            "bedrock_model": extracted["extractor_used"],
            "lambda_ms": lambda_ms,
        },
    }
