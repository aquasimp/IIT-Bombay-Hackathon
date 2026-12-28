# GoldenHour `ap-south-1` (Mumbai) Metered Cost Analysis

All unit rates below were verified directly from the **AWS Price List Bulk API** (`ap-south-1` / Asia Pacific Mumbai regional offer files) and official AWS pricing pages on **2026-11-28**.

## 1. Official `ap-south-1` Unit Rate Table

| Service | Pricing Dimension / SKU (`ap-south-1`) | Verified Unit Rate (USD) | Official Pricing Page | Date Checked |
| --- | --- | --- | --- | --- |
| **Amazon Textract** | `APS3-SyncTextPagesProcessed` (`DetectDocumentText`, 0–1M pages/mo) | `$0.0015 / page` (`$1.50 / 1K pages`) | https://aws.amazon.com/textract/pricing/ | 2026-11-28 |
| **Amazon Transcribe** | `APS3-TranscribeAudio` (Standard Batch `hi-IN`, effective `2026-11-01`) | `$0.0001 / second` (`$0.006 / min`) | https://aws.amazon.com/transcribe/pricing/ | 2026-11-28 |
| **Amazon Bedrock (Nova Micro)** | `APS3-NovaMicro-input-tokens` / `output-tokens` (`apac.amazon.nova-micro-v1:0` from `ap-south-1`)* | `$0.000041 / 1K in`, `$0.000164 / 1K out` | https://aws.amazon.com/bedrock/pricing/ | 2026-11-28 |
| **Amazon Bedrock (Nova Lite fallback)** | `APS3-NovaLite-input-tokens` / `output-tokens` (`apac.amazon.nova-lite-v1:0`)* | `$0.000071 / 1K in`, `$0.000284 / 1K out` | https://aws.amazon.com/bedrock/pricing/ | 2026-11-28 |
| **Amazon Polly** | `APS3-SynthesizeSpeechNeural-Characters` (`Kajal` Neural `hi-IN`) | `$0.000016 / char` (`$16.00 / 1M chars`) | https://aws.amazon.com/polly/pricing/ | 2026-11-28 |
| **AWS Step Functions** | `APS3-StateTransition` (Standard Workflow) | `$0.0000285 / transition` (`$28.50 / 1M`) | https://aws.amazon.com/step-functions/pricing/ | 2026-11-28 |
| **AWS Lambda (x86_64)** | `APS3-Request` + `APS3-Lambda-GB-Second` (Tier-1) | `$0.20 / 1M req` + `$0.0000166667 / GB-s` | https://aws.amazon.com/lambda/pricing/ | 2026-11-28 |
| **Amazon DynamoDB** | On-Demand `APS3-WriteRequestUnits` / `APS3-ReadRequestUnits` | `$0.71 / 1M WRU`, `$0.1425 / 1M RRU` | https://aws.amazon.com/dynamodb/pricing/ | 2026-11-28 |
| **Amazon S3 (Standard)** | `APS3-Requests-Tier1` (PUT) / `Tier2` (GET) + Storage | `$0.005 / 1K PUT`, `$0.0004 / 1K GET`, `$0.025 / GB-mo` | https://aws.amazon.com/s3/pricing/ | 2026-11-28 |
| **Amazon API Gateway (REST)** | `APS3-ApiGatewayRequest` (first 333M/mo) | `$3.50 / 1M requests` (`$0.0000035 / req`) | https://aws.amazon.com/api-gateway/pricing/ | 2026-11-28 |
| **Amazon SES** | `APS3-Recipients` (standard outbound email) | `$0.0001 / email` (`$0.10 / 1K emails`) | https://aws.amazon.com/ses/pricing/ | 2026-11-28 |
| **AWS X-Ray** | `APS3-XRay-TracesStored` | `$0.000005 / trace` (`$5.00 / 1M traces`) | https://aws.amazon.com/cloudwatch/features/application-observability-apm/ | 2026-11-28 |

*\*Cross-region inference profile exception:* `apac.amazon.nova-micro-v1:0` routes inference across APAC AWS regions when originating from `ap-south-1`. AWS bills at the source region rate card (`ap-south-1`: `$0.000041/1K` input, `$0.000164/1K` output; compared with Tokyo `ap-northeast-1` `$0.000042/$0.000168` and Singapore `ap-southeast-1` `$0.000047/$0.000188` if invoked directly from those regions).
- `TODO`: Verify if AWS applies an additional cross-region routing surcharge or updated Nova v1 APAC tier discount on your specific AWS Billing console invoice after first production run (`aws ce get-cost-and-usage`).

## 2. Metered Cost Per Run & Per 1,000 Runs (Excluding Free Tier)

Computed directly by `backend/common/costing.py:calculate_run_cost`:

### Scenario 1 — Digital Arrest (1 OCR page + 30s `hi-IN` Audio + Nova Micro + Polly Neural + SES)
- Textract (`1 page`): `$0.001500` (`$1.50 / 1,000`)
- Transcribe (`30s`): `$0.003000` (`$3.00 / 1,000`)
- Bedrock Nova Micro (`450 in / 90 out tokens`): `$0.000033` (`$0.03 / 1,000`)
- Polly Neural (`260 Hindi chars`): `$0.004160` (`$4.16 / 1,000`)
- Step Functions (`12 state transitions`): `$0.000342` (`$0.34 / 1,000`)
- API Gateway REST (`15 requests incl. 2s polling`): `$0.000053` (`$0.05 / 1,000`)
- S3 (`7 PUT, 3 GET` metered in `fan_in.py`): `$0.000036` (`$0.0362 / 1,000`; note `analyze_transcript.py` performs an additional transcript GET not summed into `fan_in.py`)
- Lambda (`5 invocations, 2,500 ms @ 512 MB`): `$0.000022` (`$0.02 / 1,000`)
- DynamoDB (`8 WRU, 7 RRU`): `$0.000007` (`$0.01 / 1,000`)
- SES (`1 guardian alert`): `$0.000100` (`$0.10 / 1,000`)
- X-Ray (`1 trace stored`): `$0.000005` (`$0.01 / 1,000`)
- **Total Scenario 1:** **`$0.009257 / run` = `$9.26` per 1,000 runs** (~₹0.78 per victim case at ~84 INR/USD; note India 18% GST applies separately on AWS invoices).

### Scenario 2 — Fake KYC Mule-Linked Debit (Screenshot Only + Polly Neural + SES)
- Audio skipped (`$0.00` Transcribe), 8 SFN transitions, 10 API requests.
- **Total Scenario 2:** **`$0.006112 / run` = `$6.11` per 1,000 runs**.

### Scenario 3 — Legitimate Normal UPI Payment (`LOW` Verdict)
- Audio skipped (`$0.00` Transcribe), SES skipped (`$0.00` SES), shorter Polly confirmation (`210 chars`).
- **Total Scenario 3:** **`$0.005211 / run` = `$5.21` per 1,000 runs**.
