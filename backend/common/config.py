"""Configuration constants, limits, model IDs, and ap-south-1 metered pricing rates."""

from __future__ import annotations

import os

AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")

UPLOADS_BUCKET = os.environ.get("UPLOADS_BUCKET", "")
VAULT_BUCKET = os.environ.get("VAULT_BUCKET", "")
CASES_TABLE = os.environ.get("CASES_TABLE", "goldenhour-cases")
MULES_TABLE = os.environ.get("MULES_TABLE", "goldenhour-mules")
STATE_MACHINE_ARN = os.environ.get("STATE_MACHINE_ARN", "")

BEDROCK_PRIMARY_MODEL = os.environ.get(
    "BEDROCK_PRIMARY_MODEL", "apac.amazon.nova-micro-v1:0"
)
BEDROCK_FALLBACK_MODEL = os.environ.get(
    "BEDROCK_FALLBACK_MODEL", "apac.amazon.nova-lite-v1:0"
)

POLLY_PRIMARY_VOICE = os.environ.get("POLLY_VOICE_ID", "Kajal")
POLLY_PRIMARY_ENGINE = os.environ.get("POLLY_ENGINE", "neural")
POLLY_FALLBACK_VOICE = os.environ.get("POLLY_FALLBACK_VOICE", "Aditi")
POLLY_FALLBACK_ENGINE = os.environ.get("POLLY_FALLBACK_ENGINE", "standard")

SES_SENDER_EMAIL = os.environ.get("SES_SENDER_EMAIL", "")
DEMO_GUARDIAN_EMAIL = os.environ.get("DEMO_GUARDIAN_EMAIL", "")
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "*")

ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg"}
ALLOWED_AUDIO_EXTENSIONS = {"mp3", "wav", "m4a"}
ALLOWED_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | ALLOWED_AUDIO_EXTENSIONS

CONTENT_TYPE_BY_EXT = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "m4a": "audio/mp4",
}

ALLOWED_KEY_PREFIXES = ("user-uploads/", "samples/")
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_AUDIO_BYTES = 25 * 1024 * 1024  # 25 MB
PRESIGN_UPLOAD_TTL_SECONDS = 300
PRESIGN_DOWNLOAD_TTL_SECONDS = 900
CASE_TTL_SECONDS = 7 * 24 * 3600  # 7 days on case items only

# Exact ap-south-1 (Asia Pacific Mumbai) unit rates verified via AWS Price List Bulk API (checked 2026-11-28).
AP_SOUTH_1_RATES = {
    "textract_detect_page_usd": 0.0015,            # APS3-SyncTextPagesProcessed (0-1M pages)
    "transcribe_second_usd": 0.0001,               # APS3-TranscribeAudio ($0.0001/sec)
    "bedrock_nova_micro_input_1k_usd": 0.000041,   # APS3-NovaMicro-input-tokens
    "bedrock_nova_micro_output_1k_usd": 0.000164,  # APS3-NovaMicro-output-tokens
    "bedrock_nova_lite_input_1k_usd": 0.000071,    # APS3-NovaLite-input-tokens
    "bedrock_nova_lite_output_1k_usd": 0.000284,   # APS3-NovaLite-output-tokens
    "polly_neural_char_usd": 0.000016,             # APS3-SynthesizeSpeechNeural-Characters ($16/1M chars)
    "polly_standard_char_usd": 0.000004,           # APS3-SynthesizeSpeech-Characters ($4/1M chars)
    "lambda_request_usd": 0.0000002,               # APS3-Request ($0.20/1M requests)
    "lambda_gb_second_usd": 0.0000166667,          # APS3-Lambda-GB-Second (x86 Tier-1)
    "step_functions_transition_usd": 0.0000285,    # APS3-StateTransition
    "dynamodb_wru_usd": 0.00000071,                # APS3-WriteRequestUnits ($0.71/1M)
    "dynamodb_rru_usd": 0.0000001425,              # APS3-ReadRequestUnits ($0.1425/1M)
    "s3_put_req_usd": 0.000005,                    # APS3-Requests-Tier1 ($0.005/1K)
    "s3_get_req_usd": 0.0000004,                   # APS3-Requests-Tier2 ($0.004/10K)
    "api_gateway_rest_req_usd": 0.0000035,         # APS3-ApiGatewayRequest ($3.50/1M)
    "ses_outbound_email_usd": 0.0001,              # APS3-Recipients ($0.10/1K)
    "xray_trace_stored_usd": 0.000005,             # APS3-XRay-TracesStored ($5.00/1M)
}

LAMBDA_DEFAULT_MEMORY_MB = int(os.environ.get("LAMBDA_MEMORY_MB", "512"))
