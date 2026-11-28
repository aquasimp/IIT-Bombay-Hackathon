#!/usr/bin/env bash
# Empty S3 object versions and delete markers from Uploads & Vault buckets after the
# 1-day Object Lock Governance retention period expires so `sam delete` can succeed.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
  set -a
  source .env
  set +a
fi

AWS_REGION="${AWS_REGION:-ap-south-1}"
STACK_NAME="${STACK_NAME:-goldenhour}"
BYPASS_GOVERNANCE=false
DELETE_STACK=false

for arg in "$@"; do
  case "$arg" in
    --bypass-governance) BYPASS_GOVERNANCE=true ;;
    --delete-stack) DELETE_STACK=true ;;
    *)
      echo "Unknown option: $arg"
      echo "Usage: $0 [--bypass-governance] [--delete-stack]"
      exit 1
      ;;
  esac
done

empty_versioned_bucket() {
  local bucket="$1"
  local bypass="$2"
  echo "[cleanup] Inspecting all object versions and delete markers in s3://$bucket..."
  PYTHON_BIN="$(command -v python3 || command -v python)"
  "$PYTHON_BIN" - "$bucket" "$AWS_REGION" "$bypass" <<'PY'
import sys
import boto3

bucket, region, bypass_str = sys.argv[1], sys.argv[2], sys.argv[3]
bypass = bypass_str.lower() == "true"
s3 = boto3.client("s3", region_name=region)

paginator = s3.get_paginator("list_object_versions")
total_deleted = 0
for page in paginator.paginate(Bucket=bucket):
    objects = []
    for v in page.get("Versions", []):
        objects.append({"Key": v["Key"], "VersionId": v["VersionId"]})
    for dm in page.get("DeleteMarkers", []):
        objects.append({"Key": dm["Key"], "VersionId": dm["VersionId"]})
    if not objects:
        continue
    for i in range(0, len(objects), 1000):
        batch = objects[i : i + 1000]
        kwargs = {"Bucket": bucket, "Delete": {"Objects": batch, "Quiet": False}}
        if bypass:
            kwargs["BypassGovernanceRetention"] = True
        resp = s3.delete_objects(**kwargs)
        deleted = resp.get("Deleted", [])
        errors = resp.get("Errors", [])
        total_deleted += len(deleted)
        if errors:
            for err in errors:
                print(f"[cleanup] ERROR {err['Key']} ({err.get('VersionId')}): {err['Code']} - {err['Message']}", file=sys.stderr)
            sys.exit(2)

print(f"[cleanup] Deleted {total_deleted} object versions/markers from s3://{bucket}")
PY
}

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

empty_versioned_bucket "$UPLOADS_BUCKET" "false"
empty_versioned_bucket "$VAULT_BUCKET" "$BYPASS_GOVERNANCE"

if [[ "$DELETE_STACK" == "true" ]]; then
  echo "[cleanup] Running sam delete for stack '$STACK_NAME' in '$AWS_REGION'..."
  sam delete --stack-name "$STACK_NAME" --region "$AWS_REGION" --no-prompts
fi

echo "[cleanup] Done."
