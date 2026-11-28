# Official Legal, Regulatory, and Technical Sources

Every legal, regulatory, and platform reference cited in GoldenHour code, PDFs, and documentation is listed below with verified URLs checked on **2026-11-28**. Unverified portal-internal details are explicitly marked `TODO`.

## 1. Indian Cybercrime & Banking Advisory Sources

| ID | Official Title | Verified URL | Usage in GoldenHour |
| --- | --- | --- | --- |
| `NCRP_1930` | National Cyber Crime Reporting Portal (NCRP) & Helpline **1930** (MHA / I4C) | https://cybercrime.gov.in/ | 1930 Quick-Read Card, Complaint Packet PDF, Polly Hindi action steps, `CREDENTIAL_SCREENSHARE_REMOTE` rule |
| `MHA_DIGITAL_ARREST_2024` | Ministry of Home Affairs (MHA / I4C) Press Release: *Alert against incidents of 'Blackmail' and 'Digital Arrest' by Cyber Criminals Impersonating State/UT Police, NCB, CBI, RBI and other Law Enforcement Agencies* (14 May 2024, PRID 2020570) | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2020570&reg=48&lang=2 | Coercion rules `IMPERSONATION_LAW_ENFORCEMENT`, `VIRTUAL_CONFINEMENT_CAMERA_ON`, `SECRECY_ISOLATION_DEMAND`, `PARCEL_CONTRABAND_BLACKMAIL`, `URGENCY_ARREST_THREAT` |
| `MHA_LOK_SABHA_2024` | Ministry of Home Affairs Parliamentary Statement on *Digital Arrest Scam* & I4C / 1930 / CFCFRMS response (10 Dec 2024, PRID 2082761) | https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2082761&reg=48&lang=2 | Background context on 1930 / CFCFRMS multi-bank hold coordination |
| `RBI_FAKE_ENTITY_2024` | Reserve Bank of India Press Release `2024-2025/998`: Cautioning public against fictitious RBI accreditations and impersonation | https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=58595 | Coercion rule `VERIFICATION_SETTLEMENT_TRANSFER` |
| `RBI_CUSTOMER_LIABILITY_2017` | RBI Circular `RBI/2017-18/15` (`DBR.No.Leg.BC.78/09.07.005/2017-18`, 6 July 2017): *Customer Protection – Limiting Liability of Customers in Unauthorised Electronic Banking Transactions* | https://www.rbi.org.in/commonman/english/scripts/Notification.aspx?Id=2336 | Bank Hold/Lien Letter non-claim notice explaining why coerced victim-authorised transfers do not automatically qualify for zero-liability |
| `RBI_FRAUD_EBT_MD` | RBI Master Direction: *Customer Protection in Fraudulent Electronic Banking Transactions* (`id=13543`) | https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13543 | Bank grievance & fraud reporting framework cited in `docs/IDEA_BRIEF.md` |
| `RBI_2026_CONSULTATION` | PIB / Ministry of Finance Release (24 Mar 2026, PRID 2244478): *RBI Strengthens Framework on Unauthorised Electronic Banking Transactions* (mule-account safeguards & analytics) | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2244478&reg=48&lang=2 | Context on mule-account prevention and RBI regulatory evolution |
| `DOT_CHAKSHU` | Department of Telecommunications (DoT) — Sanchar Saathi *Chakshu* Suspected Fraud Communication Reporting Portal | https://sancharsaathi.gov.in/sfc/ | Coercion rule `FAKE_KYC_SIM_DISCONNECT` (reporting scam calls/SMS before or alongside financial loss) |

## 2. AWS Service & Model Documentation Sources

- **Amazon Bedrock Cross-Region Inference Profiles (APAC Nova):** https://aws.amazon.com/about-aws/whats-new/2025/02/amazon-nova-understanding-models-europe-asia-pacific/
- **Amazon Polly Neural Voices (`Kajal`, `hi-IN`):** https://docs.aws.amazon.com/polly/latest/dg/neural-voices.html

## 3. Open Verification Items (`TODO`)

- `TODO`: **Verify exact interactive field order on `cybercrime.gov.in` complaint intake screens.** The citizen financial fraud filing flow on `https://cybercrime.gov.in/` is gated behind OTP authentication and cannot be inspected autonomously without a live citizen session. GoldenHour's Complaint Packet PDF and UI explicitly display **"Verify field order against the live portal"** so victims or volunteers confirm step sequence before submission.
