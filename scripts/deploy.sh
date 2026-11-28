#!/usr/bin/env bash
# Non-interactive one-command deploy script for GoldenHour (ap-south-1 Mumbai).
# Never uses `sam deploy --guided`. Reads parameters from `.env`.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f ".env" ]]; then
  echo "ERROR: .env file not found. Copy .env.example to .env and fill SES_SENDER_EMAIL, DEMO_GUARDIAN_EMAIL, and BUDGET_ALERT_EMAIL."
  exit 1
fi

set -a
source .env
set +a

AWS_REGION="${AWS_REGION:-ap-south-1}"
STACK_NAME="${STACK_NAME:-goldenhour}"
ENABLE_RESERVED_CONCURRENCY="${ENABLE_RESERVED_CONCURRENCY:-false}"
FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-*}"
MONTHLY_BUDGET_USD="${MONTHLY_BUDGET_USD:-15}"
SES_SENDER_EMAIL="${SES_SENDER_EMAIL:-}"
DEMO_GUARDIAN_EMAIL="${DEMO_GUARDIAN_EMAIL:-}"
BUDGET_ALERT_EMAIL="${BUDGET_ALERT_EMAIL:-}"

echo "[deploy] Checking AWS credentials..."
aws sts get-caller-identity --region "$AWS_REGION" >/dev/null

echo "[deploy] Building SAM application..."
sam build --template-file template.yaml

echo "[deploy] Deploying stack '$STACK_NAME' to '$AWS_REGION' (non-interactive)..."
sam deploy \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset \
  --parameter-overrides \
    EnableReservedConcurrency="$ENABLE_RESERVED_CONCURRENCY" \
    SenderEmail="$SES_SENDER_EMAIL" \
    GuardianEmail="$DEMO_GUARDIAN_EMAIL" \
    BudgetAlertEmail="$BUDGET_ALERT_EMAIL" \
    MonthlyBudgetUsd="$MONTHLY_BUDGET_USD" \
    FrontendOrigin="$FRONTEND_ORIGIN"

API_BASE_URL="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" \
  --output text)"

UPLOADS_BUCKET="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='UploadsBucketName'].OutputValue" \
  --output text)"

VAULT_BUCKET="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='VaultBucketName'].OutputValue" \
  --output text)"

MULES_TABLE="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='MulesTableName'].OutputValue" \
  --output text)"

echo "[deploy] Seeding synthetic samples and mule graph..."
PYTHON_BIN="$(command -v python3 || command -v python)"
"$PYTHON_BIN" scripts/seed.py \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --uploads-bucket "$UPLOADS_BUCKET" \
  --mules-table "$MULES_TABLE"

echo "[deploy] Configuring frontend and mobile environment files..."
cat > frontend/.env.production.local <<EOF
VITE_API_BASE_URL=$API_BASE_URL
EOF

cat > mobile/.env.local <<EOF
EXPO_PUBLIC_API_BASE_URL=$API_BASE_URL
EOF

(
  cd frontend
  npm ci
  npm run build
)

echo "================================================================="
echo "GoldenHour Deployed Successfully (Region: $AWS_REGION)"
echo "API Base URL   : $API_BASE_URL"
echo "Uploads Bucket : $UPLOADS_BUCKET"
echo "Vault Bucket   : $VAULT_BUCKET"
echo "Mules Table    : $MULES_TABLE"
echo "Frontend Dist  : frontend/dist/ (ready for AWS Amplify Hosting)"
echo "Mobile Env     : mobile/.env.local (ready for Expo / EAS Build Android & iOS)"
echo "================================================================="
