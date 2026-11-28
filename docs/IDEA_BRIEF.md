# GoldenHour — Idea Brief

## Problem

> **"Everyone builds scam detection. Nobody helps victims survive the first golden hour after money is debited."**

In India, "digital arrest" blackmail, fake KYC suspension threats, and parcel-contraband extortion scams coerce victims into authorising UPI or bank transfers under intense psychological isolation. Once money leaves the victim's account, the critical window for freezing funds via the **National Cyber Crime Helpline (1930)** and **Citizen Financial Cyber Fraud Reporting and Management System (`cybercrime.gov.in`)** is measured in minutes. Distressed victims rarely know how to locate their 12-digit UTR/RRN, extract the fraudster's VPA/IFSC, verify whether the receiver belongs to a known mule ring, draft a legally accurate bank lien request letter, or navigate reporting workflows in Hindi or English.

## Solution

**GoldenHour** is a zero-login, bilingual (Hindi / English) post-debit cyber-fraud recovery platform across **Web (`frontend/`) and native Android & iOS (`mobile/`)**, hosted in `ap-south-1` (Mumbai):

1. **Parallel Evidence Extraction:** Accepts a payment screenshot and/or call recording via size-capped S3 presigned URLs (`POST /uploads/presign`) and launches an asynchronous AWS Step Functions workflow (`202 Accepted` + 2s polling).
   - **Branch 1:** Amazon Textract OCR (audit-preserved) + Amazon Bedrock Nova Micro/Lite (with deterministic regex fallback) extracts `utr_rrn`, `vpa_or_account`, `ifsc`, `amount`, `timestamp`, and `app_name`.
   - **Branch 2:** Amazon Transcribe (`hi-IN`) + deterministic rule-based coercion playbook (no voice-clone or deepfake claims) flags impersonation, camera-on virtual confinement, secrecy demands, verification transfers, and KYC threats tagged to official MHA/RBI/DoT advisories.
2. **Mule Graph Cross-Lookup:** Queries DynamoDB GSIs (`vpa`, `account`, `phone`) against synthetic fraud-ring records (`"synthetic": true`), flagging **Syndicate Ring** patterns when entities accumulate 2+ reports.
3. **Recovery Fan-In & Tamper-Evident Vault:**
   - Pins a copy-ready **1930 Quick-Read Card** above downloads.
   - Generates a **1930 / `cybercrime.gov.in` Complaint Packet PDF** (explicitly labelled to verify field order against the live portal) and a **Bank Hold / Lien & Beneficiary Trace Request Letter PDF** (explicitly avoiding inaccurate RBI zero-liability claims for coerced transfers).
   - Synthesizes immediate Hindi **"ab ye karo" action audio** via Amazon Polly (`Kajal` Neural) — or calm confirmation without claiming "safe" on `LOW` verdicts.
   - Seals original evidence, reports, PDFs, audio, and a **SHA-256 manifest** in an S3 **Object Lock Governance Mode (1-day retention)** vault.
   - Sends a guardian alert email via Amazon SES on `MEDIUM` / `HIGH` cases (skipping SES on `LOW`).

## Why Recovery Over Detection

Pre-call detection tools cannot help a victim who has already panicked and transferred funds. GoldenHour operates **after** the debit occurs—turning chaotic screenshots and intimidating call recordings into structured 1930 intake fields, bank lien letters, Hindi voice guidance, and SHA-256-sealed evidence within ~30 seconds.

## Who It Helps

- **Cyber-fraud victims (students, working professionals, senior citizens)** navigating panic in the first 60 minutes after a coerced UPI or IMPS transfer.
- **Family members & guardians** alerted immediately via SES with exact UTR/amount details so they can intervene and call 1930 together.
- **Bank fraud desks & 1930 volunteers** receiving standardized, legible UTR, VPA, IFSC, and timestamp packets rather than raw unstructured screenshots.
