"""End-to-end handler and workflow integration tests using mocked AWS clients."""

from __future__ import annotations

import hashlib
import io
import json
import sys
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.config import MAX_IMAGE_BYTES
from handlers import (
    analyze_transcript,
    check_transcribe,
    create_case,
    fan_in,
    get_case,
    mule_lookup,
    payment_evidence,
    presign_upload,
    start_transcribe,
    step_status,
    validate_input,
)


class _InMemoryTable:
    def __init__(self, initial_items: list[dict[str, Any]] | None = None):
        self.items: dict[str, dict[str, Any]] = {}
        for item in initial_items or []:
            self.items[item["entity_id"]] = item

    def put_item(self, Item: dict[str, Any]) -> None:
        self.items[Item["executionId"]] = dict(Item)

    def get_item(self, Key: dict[str, str]) -> dict[str, Any]:
        k = Key["executionId"]
        return {"Item": self.items[k]} if k in self.items else {}

    def update_item(
        self,
        Key: dict[str, str],
        UpdateExpression: str,
        ExpressionAttributeNames: dict[str, str],
        ExpressionAttributeValues: dict[str, Any],
    ) -> None:
        item = self.items[Key["executionId"]]
        if UpdateExpression.startswith("SET steps.#step = :val"):
            step_name = ExpressionAttributeNames["#step"]
            item.setdefault("steps", {})[step_name] = ExpressionAttributeValues[":val"]
            return
        for alias, real_key in ExpressionAttributeNames.items():
            val_alias = alias.replace("#k", ":v")
            item[real_key] = ExpressionAttributeValues[val_alias]

    def query(self, IndexName: str, KeyConditionExpression: Any) -> dict[str, Any]:
        # KeyConditionExpression is boto3 Key(...).eq(val)
        attr_name = KeyConditionExpression._values[0].name
        val = KeyConditionExpression._values[1]
        matched = [it for it in self.items.values() if it.get(attr_name) == val]
        return {"Items": matched}


class _InMemoryDDB:
    def __init__(self, tables: dict[str, _InMemoryTable]):
        self._tables = tables

    def Table(self, name: str) -> _InMemoryTable:
        return self._tables[name]


class _InMemoryS3:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], dict[str, Any]] = {}

    def put_object(self, **kwargs: Any) -> dict[str, Any]:
        bucket = kwargs["Bucket"]
        key = kwargs["Key"]
        body = kwargs["Body"]
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.objects[(bucket, key)] = {"Body": body, "Meta": kwargs}
        return {"ETag": hashlib.md5(body).hexdigest()}

    def get_object(self, Bucket: str, Key: str) -> dict[str, Any]:
        data = self.objects[(Bucket, Key)]["Body"]
        return {"Body": io.BytesIO(data), "ContentLength": len(data)}

    def head_object(self, Bucket: str, Key: str) -> dict[str, Any]:
        if (Bucket, Key) not in self.objects:
            from botocore.exceptions import ClientError

            raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadObject")
        data = self.objects[(Bucket, Key)]["Body"]
        return {"ContentLength": len(data)}

    def generate_presigned_post(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "url": f"https://{kwargs['Bucket']}.s3.ap-south-1.amazonaws.com",
            "fields": {"key": kwargs["Key"], **kwargs.get("Fields", {})},
        }

    def generate_presigned_url(self, ClientMethod: str, Params: dict[str, Any], ExpiresIn: int) -> str:
        return f"https://{Params['Bucket']}.s3.ap-south-1.amazonaws.com/{Params['Key']}?expires={ExpiresIn}"


def test_presign_validation_and_create_case_guards():
    # Reject disallowed extension
    resp_bad_ext = presign_upload.lambda_handler(
        {"body": json.dumps({"filename": "evil.exe", "kind": "image", "sizeBytes": 100})},
        None,
    )
    assert resp_bad_ext["statusCode"] == 400

    # Reject oversized image
    resp_big = presign_upload.lambda_handler(
        {"body": json.dumps({"filename": "big.png", "kind": "image", "sizeBytes": MAX_IMAGE_BYTES + 1})},
        None,
    )
    assert resp_big["statusCode"] == 400

    # Valid presign always under user-uploads/
    s3 = _InMemoryS3()
    with patch("handlers.presign_upload.get_client", return_value=s3):
        resp_ok = presign_upload.lambda_handler(
            {"body": json.dumps({"filename": "receipt.png", "kind": "image", "sizeBytes": 1024})},
            None,
        )
    assert resp_ok["statusCode"] == 200
    body = json.loads(resp_ok["body"])
    assert body["key"].startswith("user-uploads/")

    # Reject base64 in POST /cases
    resp_b64 = create_case.lambda_handler(
        {"body": json.dumps({"imageBase64": "AAAA", "imageKey": "samples/a.png"})},
        None,
    )
    assert resp_b64["statusCode"] == 400

    # Reject traversal S3 keys
    resp_trav = create_case.lambda_handler(
        {"body": json.dumps({"imageKey": "../secrets/a.png"})},
        None,
    )
    assert resp_trav["statusCode"] == 400

    # Reject malformed guardianEmail
    resp_bad_email = create_case.lambda_handler(
        {"body": json.dumps({"imageKey": "samples/a.png", "guardianEmail": "not-an-email"})},
        None,
    )
    assert resp_bad_email["statusCode"] == 400

    # Reject invalid executionId path param
    resp_bad_exec = get_case.lambda_handler(
        {"pathParameters": {"executionId": "../etc/passwd"}},
        None,
    )
    assert resp_bad_exec["statusCode"] == 400

    # Allow m4a mobile voice/call audio presign and map to Transcribe mp4 format
    with patch("handlers.presign_upload.get_client", return_value=s3):
        resp_m4a = presign_upload.lambda_handler(
            {"body": json.dumps({"filename": "call_memo.m4a", "kind": "audio", "sizeBytes": 4096})},
            None,
        )
    assert resp_m4a["statusCode"] == 200
    m4a_body = json.loads(resp_m4a["body"])
    assert m4a_body["contentType"] == "audio/mp4"

    mock_transcribe = MagicMock()
    with (
        patch("handlers.start_transcribe.get_client", return_value=mock_transcribe),
        patch("handlers.start_transcribe.record_step"),
    ):
        start_transcribe.lambda_handler(
            {"executionId": "gh-m4a-1", "audioKey": m4a_body["key"]},
            None,
        )
    assert mock_transcribe.start_transcription_job.call_args.kwargs["MediaFormat"] == "mp4"


def test_end_to_end_scenario1_and_scenario3_low_gating():
    s3 = _InMemoryS3()
    s3.put_object(Bucket="", Key="samples/s1.png", Body=b"fake-png-bytes")
    s3.put_object(Bucket="", Key="samples/s1.mp3", Body=b"fake-mp3-bytes")
    s3.put_object(Bucket="", Key="samples/s3.png", Body=b"fake-legit-png")
    s3.put_object(
        Bucket="",
        Key="transcribe-outputs/gh-exec-1/transcript.json",
        Body=json.dumps(
            {
                "results": {
                    "transcripts": [
                        {
                            "transcript": "मैं सीबीआई ऑफिसर बोल रहा हूं। डिजिटल अरेस्ट में हो, कैमरा ऑन रखो, घर वालों को मत बताना, वेरिफिकेशन के लिए ट्रांसफर करो। नंबर 9876501234"
                        }
                    ],
                    "audio_segments": [{"end_time": "22.5"}],
                }
            }
        ),
    )

    cases_tbl = _InMemoryTable()
    mules_tbl = _InMemoryTable(
        initial_items=[
            {
                "entity_id": "mule-synth-alpha-01",
                "vpa": "rbi.verify.desk@okaxis",
                "account": "918020044118201",
                "phone": "+919876501234",
                "ring_id": "RING-SYNTH-ALPHA",
                "reports_count": 5,
                "synthetic": True,
            }
        ]
    )
    ddb = _InMemoryDDB({"goldenhour-cases": cases_tbl, "goldenhour-mules": mules_tbl})

    textract = MagicMock()
    textract.detect_document_text.side_effect = [
        {
            "DocumentMetadata": {"Pages": 1},
            "Blocks": [
                {"BlockType": "LINE", "Text": "PhonePe"},
                {"BlockType": "LINE", "Text": "Rs. 48,500.00"},
                {"BlockType": "LINE", "Text": "To: rbi.verify.desk@okaxis"},
                {"BlockType": "LINE", "Text": "IFSC: UTIB0000421"},
                {"BlockType": "LINE", "Text": "UTR: 433219847512"},
                {"BlockType": "LINE", "Text": "28 Nov 2026, 10:42 AM"},
            ],
        },
        {
            "DocumentMetadata": {"Pages": 1},
            "Blocks": [
                {"BlockType": "LINE", "Text": "BHIM"},
                {"BlockType": "LINE", "Text": "Rs. 185.00"},
                {"BlockType": "LINE", "Text": "To: campus.canteen@oksbi"},
                {"BlockType": "LINE", "Text": "IFSC: SBIN0001109"},
                {"BlockType": "LINE", "Text": "UTR: 433219901442"},
                {"BlockType": "LINE", "Text": "28 Nov 2026, 11:20 AM"},
            ],
        },
    ]

    bedrock = MagicMock()
    bedrock.converse.side_effect = RuntimeError("Simulate regex fallback")

    transcribe = MagicMock()
    transcribe.get_transcription_job.return_value = {
        "TranscriptionJob": {"TranscriptionJobStatus": "COMPLETED", "Transcript": {"TranscriptFileUri": "s3://x/y"}}
    }

    polly = MagicMock()
    polly.synthesize_speech.side_effect = lambda **kw: {"AudioStream": io.BytesIO(b"ID3-MP3-DEMO")}

    ses = MagicMock()
    ses.send_email.return_value = {"MessageId": "ses-msg-001"}

    def client_factory(service: str, region_name: str | None = None) -> Any:
        return {
            "s3": s3,
            "textract": textract,
            "bedrock-runtime": bedrock,
            "transcribe": transcribe,
            "polly": polly,
            "ses": ses,
        }[service]

    with (
        patch("common.aws_clients.get_client", side_effect=client_factory),
        patch("common.aws_clients.get_dynamodb_resource", return_value=ddb),
        patch("handlers.validate_input.get_client", side_effect=client_factory),
        patch("handlers.payment_evidence.get_client", side_effect=client_factory),
        patch("handlers.start_transcribe.get_client", side_effect=client_factory),
        patch("handlers.check_transcribe.get_client", side_effect=client_factory),
        patch("handlers.analyze_transcript.get_client", side_effect=client_factory),
        patch("handlers.fan_in.get_client", side_effect=client_factory),
        patch("handlers.get_case.get_client", side_effect=client_factory),
        patch("handlers.get_case.get_dynamodb_resource", return_value=ddb),
        patch("handlers.mule_lookup.get_dynamodb_resource", return_value=ddb),
        patch("common.dynamo_trace.get_dynamodb_resource", return_value=ddb),
        patch("common.extractors.get_client", side_effect=client_factory),
        patch("handlers.fan_in.SES_SENDER_EMAIL", "sender@example.com"),
        patch("handlers.fan_in.DEMO_GUARDIAN_EMAIL", "guardian@example.com"),
    ):
        # --- Scenario 1 (HIGH, full parallel branches + SES + Vault Object Lock) ---
        v1 = validate_input.lambda_handler(
            {"executionId": "gh-exec-1", "imageKey": "samples/s1.png", "audioKey": "samples/s1.mp3"},
            None,
        )
        b1 = payment_evidence.lambda_handler(v1, None)
        st = start_transcribe.lambda_handler(v1, None)
        ck = check_transcribe.lambda_handler(st, None)
        assert ck["jobStatus"] == "COMPLETED"
        b2 = analyze_transcript.lambda_handler(ck, None)
        m1 = mule_lookup.lambda_handler({**v1, "parallel_results": [b1, b2]}, None)
        f1 = fan_in.lambda_handler({**v1, "parallel_results": [b1, b2], "mule_result": m1}, None)

        assert f1["verdict"] == "HIGH"
        assert ses.send_email.call_count == 1
        resp1 = get_case.lambda_handler({"pathParameters": {"executionId": "gh-exec-1"}}, None)
        case1 = json.loads(resp1["body"])
        assert case1["status"] == "COMPLETED"
        assert case1["mule_graph"]["syndicate_ring"] is True
        assert case1["ses_alert"]["sent"] is True
        assert case1["downloads"]["complaint_pdf_url"].endswith("expires=900")
        assert set(case1["steps"].keys()) == {"validate_input", "payment_evidence", "call_audio", "mule_graph", "fan_in"}

        # Check ContentMD5 + ObjectLockMode GOVERNANCE passed to S3 vault
        vault_meta = s3.objects[("", case1["vault"]["manifest_key"])]["Meta"]
        assert vault_meta["ObjectLockMode"] == "GOVERNANCE"
        assert "ContentMD5" in vault_meta

        # --- Scenario 3 (LOW verdict gating: skips audio, skips SES, calm Polly, PDFs optional) ---
        v3 = validate_input.lambda_handler(
            {"executionId": "gh-exec-3", "imageKey": "samples/s3.png", "audioKey": None},
            None,
        )
        b3_img = payment_evidence.lambda_handler(v3, None)
        b3_aud = step_status.lambda_handler(
            {"executionId": "gh-exec-3", "step": "call_audio", "status": "skipped"},
            None,
        )
        m3 = mule_lookup.lambda_handler({**v3, "parallel_results": [b3_img, b3_aud]}, None)
        f3 = fan_in.lambda_handler({**v3, "parallel_results": [b3_img, b3_aud], "mule_result": m3}, None)

        assert f3["verdict"] == "LOW"
        assert ses.send_email.call_count == 1  # NOT incremented!
        resp3 = get_case.lambda_handler({"pathParameters": {"executionId": "gh-exec-3"}}, None)
        case3 = json.loads(resp3["body"])
        assert case3["pdfs_optional"] is True
        assert case3["ses_alert"]["sent"] is False
        assert case3["ses_alert"]["skipped_reason"] == "verdict_low"
        assert "कोई स्कैम संकेतक नहीं मिला" in case3["polly"]["script"]
        assert "सुरक्षित" not in case3["polly"]["script"]  # Never claim "safe"
