# GoldenHour

GoldenHour helps someone organise what happened after a suspected fraudulent debit. The web and mobile interfaces collect a receipt and optionally call audio. An asynchronous workflow extracts transaction details and prepares a case summary and draft documents for the user to review.

Built for the IIT Bombay Techfest × AWS Campus to Cloud hackathon. The examples and evaluation fixtures are synthetic. Producing a document does not file a complaint or reverse a payment.

## Try the evidence extraction locally

Use Python 3.12 in a virtual environment. From the repository root:

```bash
python -m pip install -r backend/requirements.txt pytest
python -m pytest backend/tests
python eval/run_eval.py
```

The [evaluation dataset](eval/dataset.json) contains 20 receipt fixtures, 10 call transcripts and 10 benign cases. The runner checks extraction and classification and rewrites the [evaluation report](docs/EVAL.md). These checks can run before provisioning AWS.

## Follow a case through AWS

A client uploads evidence using a presigned S3 request. API Gateway accepts the case and returns an execution ID. Step Functions coordinates receipt and audio processing, combines the results and records progress for the polling client. The [state machine](statemachine/goldenhour.asl.json) shows which tasks run in parallel and which can be skipped.

For the hosted workflow, use an AWS account with SAM CLI access in `ap-south-1`. Configure the verified SES addresses in [.env.example](.env.example), then follow the [deployment script](scripts/deploy.sh). This creates billable cloud resources. The [cost notes](docs/COSTS.md) and [demo script](docs/DEMO_SCRIPT.md) cover the sample scenarios.

## Clients

| Client | Run from its directory | API configuration |
| --- | --- | --- |
| [React web](frontend/) | `npm install` then `npm run dev` | Set `VITE_API_BASE_URL` to the deployed endpoint. |
| [Expo mobile](mobile/) | `npm install` then `npm start` | Set `EXPO_PUBLIC_API_BASE_URL` or enter the URL in the app. |

[Infrastructure template](template.yaml) · [Project brief](docs/IDEA_BRIEF.md) · [Reference sources](docs/SOURCES.md)
