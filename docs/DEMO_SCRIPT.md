# GoldenHour 3-Minute Demo Script (2m 40s)

**Target total runtime:** `2:40` (strictly under 3 minutes).

---

## `[0:00 – 0:25]` Problem & Core Pitch (25s)

> "Everyone builds scam detection—apps that try to warn you *before* a scam. Nobody helps victims survive the **first golden hour after money is debited**. In India, digital arrest and fake KYC scams coerce victims into transferring money themselves. Within minutes, funds hop across mule accounts. Victims panic, cannot find their 12-digit UTR, don't know what to tell 1930 or their bank, and miss the freeze window. **GoldenHour** is a zero-login, bilingual Hindi/English post-debit survival platform across Web, Android, and iOS running in `ap-south-1` Mumbai."

## `[0:25 – 0:40]` Serverless Architecture (15s)

> *(Show the architecture flow from the README or AWS Step Functions console)*
> "A single non-interactive SAM template deploys an API Gateway with stage throttling and X-Ray, two private SSE-S3 buckets—one with 1-day `user-uploads/` expiry and an Object Lock Governance vault—DynamoDB tables for atomic step traces and mule GSIs, and an asynchronous Step Functions Standard workflow: parallel **Textract + Bedrock Nova Micro** and **Transcribe `hi-IN` + deterministic rules**, followed by **Mule Graph lookup** and a **Fan-In** generating two PDFs, Polly Hindi audio, SHA-256 vault sealing, and SES guardian alerts."

## `[0:40 – 2:10]` Live Run + AWS Console Flash (90s)

1. **`[0:40 – 1:10]` Scenario 1 (Digital Arrest UPI Debit — Screenshot + Hindi TTS Audio):**
   - Click **"1. Digital Arrest UPI Debit"** (`samples/scenario1_digital_arrest.png` + `samples/scenario1_digital_arrest_call.mp3`, labelled synthetic/TTS).
   - Point out the immediate `202 Accepted` async response and the **Live AWS Trace Drawer** updating every 2s with `validate_input`, parallel `payment_evidence` + `call_audio` (polling Transcribe via ASL Wait loop), `mule_graph`, and `fan_in`, each with millisecond latency and X-Ray trace ID.
   - Show the pinned **1930 Quick-Read Card** (copy-ready UTR, VPA `rbi.verify.desk@okaxis`, amount, timestamp), the **two PDFs** (pointing out the portal field-order check notice and non-claim of RBI zero-liability, plus OS Share Sheet on Android/iOS), **Polly Kajal Hindi player**, **SHA-256 Vault manifest**, and **SES email preview**.
2. **`[1:10 – 1:30]` Scenario 2 & Scenario 3 (Mule Ring + Low-Risk Gating):**
   - Trigger **"2. Fake KYC Mule-Linked Debit"** (screenshot only): show `call_audio` cleanly `skipped`, VPA `kyc.update.helpdesk@ybl` hitting DynamoDB GSI `vpa-index`, raising **SYNDICATE RING** and `HIGH` verdict.
   - Trigger **"3. Legitimate Normal UPI Payment"** (screenshot only): show **`LOW` verdict**—vault still sealed & costs logged, but **SES skipped**, PDFs marked optional, and Polly generates calm confirmation without claiming "safe".
3. **`[1:30 – 2:10]` AWS Console Flash (`ap-south-1`):**
   - Flash **Step Functions** execution graph (parallel branches + Wait loop), **DynamoDB** `CasesTable` atomic `steps` map + `MulesTable` synthetic records, and **S3 Vault** bucket showing Object Lock `GOVERNANCE` mode and `manifest.json`.

## `[2:10 – 2:40]` Cost, Evaluation & Scalability (30s)

> "Every run logs exact metered `ap-south-1` units to DynamoDB. At full `ap-south-1` on-demand rates, a complete Scenario 1 multimodal run costs **$0.0093—just $9.26 per 1,000 cases**, dropping to **$5.21 per 1,000** on low-risk checks. Our 40-sample synthetic evaluation achieves **100% UTR accuracy, 100% precision, and 0% benign false positives**, and the entire stack scales serverlessly with zero idle compute and an AWS Budgets guard. Thank you."
