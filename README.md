# GoldenHour

GoldenHour turns a sample payment receipt and optional call recording into a draft complaint, a bank letter and Hindi audio guidance. It demonstrates an AWS Step Functions workflow built for the IIT Bombay Techfest × AWS Campus to Cloud hackathon.

[Demo walkthrough](docs/DEMO_SCRIPT.md) · [Workflow definition](statemachine/goldenhour.asl.json) · [Local tests](#run-locally-no-aws-account-required)

**Use synthetic examples only.** The prototype cannot file a complaint, contact a bank or reverse a transaction. The API has no authorizer. Do not upload personal payment details or deploy it publicly as configured.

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

Note: `python eval/run_eval.py` overwrites [`docs/EVAL.md`](docs/EVAL.md). See [What the tests measure](#what-the-tests-measure) before interpreting the scores.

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

## What the tests measure

The [40 synthetic examples](eval/dataset.json) exercise parsing and verdict rules. The evaluator reads clean OCR text and a supplied lookup flag, so the results cannot establish real extraction accuracy or fraud detection performance. The AWS workflow has no documented live smoke test.

Cost figures use estimated service counts and a shared memory assumption. Treat them as examples. Before any deployment, address authentication, CORS, alert HTML escaping and failure handling for the input validation state.

[Automated tests](.github/workflows/checks.yml) · [Apache-2.0](LICENSE)

## Docs

- [Build Summary](docs/BUILD_SUMMARY.md) · [Cost Notes](docs/COSTS.md) · [Evaluation](docs/EVAL.md) · [Demo Script](docs/DEMO_SCRIPT.md) · [Project Brief](docs/IDEA_BRIEF.md) · [Sources](docs/SOURCES.md)
