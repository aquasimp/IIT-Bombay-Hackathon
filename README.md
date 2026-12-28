# GoldenHour

GoldenHour is a serverless post-debit cyber-fraud recovery prototype built for the IIT Bombay Techfest × AWS Campus to Cloud hackathon. When someone uploads a payment receipt screenshot (and optionally call audio), an asynchronous workflow extracts transaction details, checks synthetic mule records, drafts a 1930 complaint packet and bank hold letter PDF, generates Hindi guidance audio, and seals artifacts into a hashed S3 Object Lock vault.

It exists to shorten the window between a suspected fraudulent debit and having copy-ready details (UTR/RRN, beneficiary VPA/account, amount, timestamp) for India's 1930 helpline and remitting bank. Generating documents does not file a complaint or reverse a payment.

## Architecture flow

```text
React web / Expo mobile
  -> API Gateway (REST, stage throttling, X-Ray active tracing)
  -> presign upload to private S3 uploads bucket
  -> CreateCase (202 Accepted) starts Step Functions Standard workflow
       1. ValidateInput
       2. Parallel:
            - ExtractPaymentEvidence: Textract DetectDocumentText -> Bedrock Nova Micro/Lite (regex fallback)
            - Audio branch (optional): StartTranscribe (hi-IN) -> Wait 10s -> CheckTranscribe loop -> AnalyzeTranscript (deterministic coercion rules)
       3. MuleGraphLookup (DynamoDB GSIs: vpa, account, phone)
       4. FanInRecovery: verdict, 2 ReportLab PDFs, Polly Hindi MP3 (Kajal / Aditi),
          S3 Object Lock Governance vault + SHA-256 manifest, optional SES alert, cost record
```

State machine definition: [`statemachine/goldenhour.asl.json`](statemachine/goldenhour.asl.json). SAM template: [`template.yaml`](template.yaml).

## Stack

- **Infrastructure:** AWS SAM (`ap-south-1`), API Gateway REST API, Step Functions Standard, DynamoDB on-demand, S3 (SSE-S3 + Object Lock Governance), X-Ray, Budgets
- **Backend:** Python 3.12 Lambdas (`boto3`, `reportlab`, `aws-xray-sdk`), Textract, Bedrock (`apac.amazon.nova-micro-v1:0` with `nova-lite` fallback), Transcribe (`hi-IN`), Polly (`Kajal` / `Aditi`), SES
- **Clients:** React 18 web app ([`frontend/`](frontend/)) and Expo mobile app ([`mobile/`](mobile/))

## Run locally (no AWS account required)

Tested with Python 3.11+ (SAM template targets Python 3.12):

```bash
python -m pip install -r backend/requirements.txt pytest
python -m pytest backend/tests -q
python eval/run_eval.py
```

Note: `python eval/run_eval.py` overwrites [`docs/EVAL.md`](docs/EVAL.md). See the eval caveat under Limitations before interpreting its scores.

## Seed script and AWS deployment

Sample generation (`scripts/seed.py`) requires `Pillow` in addition to `boto3`; it is kept in [`scripts/requirements.txt`](scripts/requirements.txt) so Lambda packages stay smaller:

```bash
python -m pip install -r scripts/requirements.txt
```

To deploy to AWS `ap-south-1` (creates billable resources), copy [`.env.example`](.env.example) to `.env`, configure verified SES sender/recipient addresses, and run [`scripts/deploy.sh`](scripts/deploy.sh).

## Client configuration

| Client | Run locally | Environment variable |
| --- | --- | --- |
| [`frontend/`](frontend/) | `npm install && npm run dev` | `VITE_API_BASE_URL` |
| [`mobile/`](mobile/) | `npm install && npm start` | `EXPO_PUBLIC_API_BASE_URL` (or enter in-app) |

## Limitations

- **Not verified live on AWS here:** Local verification covers unit tests and the synthetic eval script; the SAM stack has not been deployed or smoke-tested against live `ap-south-1` services in this review.
- **Synthetic mule data:** [`scripts/seed.py`](scripts/seed.py) seeds only 5 synthetic mule records (`synthetic: true`) plus synthetic receipt images and TTS audio.
- **Circular evaluation caveat:** [`eval/dataset.json`](eval/dataset.json) contains 40 synthetic samples (`20 upi_ocr`, `10 scam_transcript`, `10 benign`) with a hardcoded `mule_hit` field on every sample (11 of the 21 `is_scam=true` samples have no transcript and rely on `mule_hit: true`). [`eval/run_eval.py`](eval/run_eval.py) passes that hardcoded `mule_hit` straight into `compute_verdict`, so those cases do not test real extraction or graph lookup. OCR evaluation runs regex over clean synthetic `ocr_text` strings, not images through Textract or Bedrock Nova.
- **Cost telemetry caveats:** `backend/handlers/fan_in.py` populates `metered_usage` with hardcoded counts for `lambda_invocations` (6/5), `sfn_transitions` (12/8), `dynamodb_wru` (8/7), `dynamodb_rru` (+5/+4), and `api_requests` (15/10). Because `FanInFunction` overrides `LAMBDA_MEMORY_MB` to `1024` while the other Lambdas run at `512` MB, `calculate_run_cost` multiplies aggregated `total_lambda_ms` across all Lambdas by 1024 MB.
- **Security and error-handling gaps:** API Gateway has no authorizer configured, and `template.yaml` defaults `FrontendOrigin` CORS to `*`. In `backend/handlers/fan_in.py`, `_send_guardian_alert` interpolates `execution_id` and `quick_read` fields into `html_body` without HTML escaping. `ValidateInput` in `statemachine/goldenhour.asl.json` has no `Catch` block.
- **No CI or license:** There is no GitHub Actions workflow and no `LICENSE` file yet.

## Docs

- [Build Summary](docs/BUILD_SUMMARY.md) · [Cost Notes](docs/COSTS.md) · [Evaluation](docs/EVAL.md) · [Demo Script](docs/DEMO_SCRIPT.md) · [Project Brief](docs/IDEA_BRIEF.md) · [Sources](docs/SOURCES.md)
