# GoldenHour — Post-Debit Cyber-Fraud Recovery Platform (`ap-south-1`)

> **"Everyone builds scam detection. Nobody helps victims survive the first golden hour after money is debited."**

Built for the **IIT Bombay Techfest × AWS Campus to Cloud Hackathon**. Zero-login, mobile-first, bilingual (English / हिन्दी) serverless recovery pipeline deployed in **AWS `ap-south-1` (Mumbai)**.

---

## AWS Architecture

```mermaid
flowchart LR
  User["Victim / Guardian (Web · Android · iOS)"] -->|"1. POST /uploads/presign"| APIGW["API Gateway REST (Throttled + X-Ray)"]
  User -->|"2. Direct S3 Presigned POST (user-uploads/)"| UploadsS3["Private Uploads Bucket (SSE-S3, 1d user-uploads/ TTL)"]
  User -->|"3. POST /cases -> 202 Accepted"| APIGW
  User -->|"4. Poll GET /cases/{executionId} (2s)"| APIGW

  APIGW --> PresignFn["PresignUpload Lambda"]
  APIGW --> CreateFn["CreateCase Lambda"]
  APIGW --> GetFn["GetCase Lambda"]

  CreateFn -->|"StartExecution (Async)"| SFN["Step Functions Standard Workflow"]
  SFN --> ValFn["ValidateInput Lambda"]
  ValFn -->|"PutItem (steps={}) + atomic update_item"| CasesDDB["DynamoDB Cases Table (TTL 7d)"]

  ValFn --> Parallel{"Parallel Branches"}
  Parallel -->|"has_image=true"| PayFn["Branch 1: PaymentEvidence Lambda"]
  PayFn --> Textract["Amazon Textract (DetectDocumentText)"]
  PayFn --> Bedrock["Amazon Bedrock (apac.nova-micro -> nova-lite -> Regex)"]
  Parallel -->|"has_audio=true"| StartTr["Branch 2: StartTranscribe Lambda (hi-IN)"]
  StartTr --> WaitTr["ASL Wait 10s + CheckTranscribe Loop (max 18)"]
  WaitTr --> AnalyzeFn["AnalyzeTranscript Lambda (Deterministic Rules)"]

  Parallel -->|"Partial-result Catch on failures"| MuleFn["Stage 3: MuleGraphLookup Lambda"]
  MuleFn -->|"GSIs: vpa / account / phone"| MulesDDB["DynamoDB Mules Table (Synthetic, No TTL)"]

  MuleFn --> FanIn["Stage 4: FanInRecovery Lambda"]
  FanIn --> Polly["Amazon Polly (Kajal Neural hi-IN)"]
  FanIn --> SES["Amazon SES (Skipped on LOW verdict)"]
  FanIn --> VaultS3["Private Vault Bucket (Object Lock GOVERNANCE 1d + SHA-256)"]
  FanIn --> CasesDDB
  GetFn --> CasesDDB
  GetFn -->|"Presigned GET URLs"| VaultS3
```

---

## Repository Layout

```
backend/            Python 3.12 Lambdas, shared logic, and pytest suite
frontend/           React + Vite + Tailwind pure-black dark mode web console
mobile/             Expo (React Native + TypeScript) Android & iOS app + Jest suite
eval/               40-sample synthetic dataset + eval/run_eval.py
statemachine/       goldenhour.asl.json (Step Functions Standard ASL)
scripts/            seed.py, deploy.sh, cleanup.sh
template.yaml       AWS SAM IaC (ap-south-1 Mumbai)
docs/               IDEA_BRIEF, BUILD_SUMMARY, DEMO_SCRIPT, EVAL, COSTS, SOURCES
```

---

## Architecture & Scope Assumptions

1. **Zero-login public access:** Victims in active panic will not register an account; rate limiting is enforced via API Gateway stage throttling (`10 req/s`, burst `20`) and S3 presigned upload size caps (`10 MB` image, `25 MB` audio).
2. **Audio analysis scope:** Audio analysis strictly uses Amazon Transcribe `hi-IN` text plus deterministic regex coercion rules. No deepfake or voice-clone claims are made anywhere.
3. **Synthetic data & TTS demo audio:** All seeded mule records (`"synthetic": true`), sample UPI screenshots, and Scenario 1 Hindi audio (`"tts-generated": true`) are synthetic and contain zero real PII.
4. **SES Sandbox safety:** Guardian alerts default to `DEMO_GUARDIAN_EMAIL` (`GUARDIAN_EMAIL` in `.env`) so verified SES Sandbox accounts can demonstrate live delivery without production access.
5. **Cross-region Bedrock exception:** `apac.amazon.nova-micro-v1:0` (and `nova-lite` fallback) uses AWS Bedrock APAC cross-region inference profiles originating from `ap-south-1`; IAM grants both the `ap-south-1` inference-profile ARN and wildcard foundation-model ARN, with deterministic regex fallback if Bedrock is unavailable.
6. **Live portal field order:** Because `cybercrime.gov.in` intake pages require live citizen OTP login, the 1930 Complaint Packet PDF explicitly instructs users to *"Verify field order against the live portal"*.
7. **Bank Hold Letter liability framing:** For coerced ("digital arrest") transfers authorised by the victim, the Bank Hold / Lien Letter does **not** claim RBI zero-liability (`DBR.No.Leg.BC.78/09.07.005/2017-18`); it requests immediate beneficiary lien and fund trace.

---

## One-Command Non-Interactive Deploy (`ap-south-1`)

### Prerequisites
- AWS CLI v2 configured with `ap-south-1` credentials
- AWS SAM CLI
- Python 3.12 (or 3.11+ locally), Node.js 20+
- Verified SES sender + guardian email in `ap-south-1` and Bedrock Amazon Nova access enabled

### Deploy

```bash
cp .env.example .env
# Edit .env with your verified SES_SENDER_EMAIL, DEMO_GUARDIAN_EMAIL, and BUDGET_ALERT_EMAIL
bash scripts/deploy.sh
```

`scripts/deploy.sh` executes non-interactive `sam build && sam deploy --stack-name goldenhour --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset --no-fail-on-empty-changeset`, runs `python scripts/seed.py`, writes `frontend/.env.production.local` and `mobile/.env.local`, and builds `frontend/dist/` ready for **AWS Amplify Hosting**.

### Android & iOS Mobile App (`mobile/`)

- **Native Survival Capabilities:** One-tap `tel:1930` dialer, camera/gallery UPI receipt capture, in-app `.m4a` voice/call memo recording (mapped to Amazon Transcribe `mp4`), OS Share Sheet intake & PDF sharing (Bank Hold Letter & 1930 Complaint Packet), haptic Quick-Read 1930 clipboard copy, `playsInSilentModeIOS` Polly Hindi audio player, offline Golden Hour timer/checklist/UTR finder guide, local case cache, and runtime API endpoint configuration (`History & API` tab).
- **Cloud / Local Native Builds:**

```bash
cd mobile
cp .env.example .env.local   # or set URL in-app under History & API
npm install
npx expo start               # Expo Go / Dev Client
npx eas-cli build --profile preview --platform android   # Android APK
npx eas-cli build --profile preview --platform ios       # iOS Simulator / TestFlight
```

---

## Local Verification (Tested & Verified)

```bash
# 1. Backend unit & end-to-end mocked workflow tests
python -m pytest -v backend/tests

# 2. 40-sample synthetic evaluation harness (writes docs/EVAL.md)
python eval/run_eval.py

# 3. Local synthetic UPI receipt PNG rendering check
python scripts/seed.py --local-only

# 4. Frontend TypeScript + Vite build
cd frontend && npm install && npm run build

# 5. Android & iOS Mobile TypeScript, Jest, Expo Doctor, and Hermes Bundle Exports
cd mobile && npm install && npx tsc --noEmit && npm test -- --watchAll=false && npx expo-doctor && npx expo export --platform android --platform ios
```

---

## Cleanup After 1-Day Retention

Because `VaultBucket` uses **S3 Object Lock in Governance Mode (1-day retention)** with Versioning enabled, empty all object versions and delete markers after the retention window before deleting the stack:

```bash
bash scripts/cleanup.sh --delete-stack
# (Or for immediate stack teardown during testing with Governance bypass permission:)
bash scripts/cleanup.sh --bypass-governance --delete-stack
```
