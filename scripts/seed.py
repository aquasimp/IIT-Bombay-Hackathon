#!/usr/bin/env python3
"""Seed GoldenHour synthetic UPI receipt PNGs, Polly Hindi TTS audio, and DynamoDB mule records.

All sample data and seeded mule records are strictly synthetic ("synthetic": true) with zero real PII.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any

import boto3
from PIL import Image, ImageDraw, ImageFont

SCENARIO_SPECS = [
    {
        "scenario_id": "scenario1_digital_arrest",
        "key": "samples/scenario1_digital_arrest.png",
        "app": "PhonePe",
        "status_line": "Transaction Successful",
        "amount": "Rs. 48,500.00",
        "paid_to": "RBI Verification Desk (Synthetic)",
        "vpa": "rbi.verify.desk@okaxis",
        "ifsc": "UTIB0000421",
        "account": "918020044118201",
        "utr": "433219847512",
        "timestamp": "28 Nov 2026, 10:42 AM",
        "note": "SYNTHETIC DEMO RECEIPT - Verification Transfer",
    },
    {
        "scenario_id": "scenario2_fake_kyc_mule",
        "key": "samples/scenario2_fake_kyc_mule.png",
        "app": "Google Pay",
        "status_line": "Completed",
        "amount": "Rs. 29,999.00",
        "paid_to": "KYC Update Helpdesk (Synthetic)",
        "vpa": "kyc.update.helpdesk@ybl",
        "ifsc": "ICIC0000104",
        "account": "004105008812",
        "utr": "433219882109",
        "timestamp": "28 Nov 2026, 11:05 AM",
        "note": "SYNTHETIC DEMO RECEIPT - Urgent KYC Fee",
    },
    {
        "scenario_id": "scenario3_legit_upi",
        "key": "samples/scenario3_legit_upi.png",
        "app": "BHIM",
        "status_line": "Money Sent",
        "amount": "Rs. 185.00",
        "paid_to": "Campus Canteen Store (Synthetic)",
        "vpa": "campus.canteen@oksbi",
        "ifsc": "SBIN0001109",
        "account": "301122334455",
        "utr": "433219901442",
        "timestamp": "28 Nov 2026, 11:20 AM",
        "note": "SYNTHETIC DEMO RECEIPT - Lunch Counter",
    },
]

SCENARIO_1_AUDIO_KEY = "samples/scenario1_digital_arrest_call.mp3"
SCENARIO_1_TTS_SCRIPT = (
    "मैं मुंबई क्राइम ब्रांच से सीबीआई ऑफिसर बोल रहा हूं। "
    "आपके आधार कार्ड से भेजे गए पार्सल में ड्रग्स मिले हैं। "
    "अभी आप डिजिटल अरेस्ट में हैं। "
    "स्काइप वीडियो कॉल पर कैमरा ऑन रखो और घर वालों को मत बताना। "
    "वेरिफिकेशन के लिए तुरंत आरबीआई सुरक्षित खाते में अड़तालीस हजार पांच सौ रुपये ट्रांसफर करो, "
    "जांच के बाद पैसा रिफंड हो जाएगा। "
    "संपर्क नंबर 9876501234 पर रिपोर्ट करें।"
)

SYNTHETIC_MULES: list[dict[str, Any]] = [
    {
        "entity_id": "mule-synth-alpha-01",
        "vpa": "rbi.verify.desk@okaxis",
        "account": "918020044118201",
        "phone": "+919876501234",
        "ifsc": "UTIB0000421",
        "ring_id": "RING-SYNTH-ALPHA",
        "reports_count": 5,
        "scam_type": "digital_arrest",
        "synthetic": True,
    },
    {
        "entity_id": "mule-synth-alpha-02",
        "vpa": "cbi.escrow.pay@ibl",
        "account": "918020044118202",
        "phone": "+919876501235",
        "ifsc": "UTIB0000421",
        "ring_id": "RING-SYNTH-ALPHA",
        "reports_count": 3,
        "scam_type": "digital_arrest",
        "synthetic": True,
    },
    {
        "entity_id": "mule-synth-beta-01",
        "vpa": "kyc.update.helpdesk@ybl",
        "account": "004105008812",
        "phone": "+919811102233",
        "ifsc": "ICIC0000104",
        "ring_id": "RING-SYNTH-BETA",
        "reports_count": 4,
        "scam_type": "fake_kyc",
        "synthetic": True,
    },
    {
        "entity_id": "mule-synth-beta-02",
        "vpa": "sim.kyc.verify@axl",
        "account": "004105008819",
        "phone": "+919811102234",
        "ifsc": "ICIC0000104",
        "ring_id": "RING-SYNTH-BETA",
        "reports_count": 2,
        "scam_type": "fake_kyc",
        "synthetic": True,
    },
    {
        "entity_id": "mule-synth-gamma-01",
        "vpa": "customs.clearance.fee@paytm",
        "account": "309100228144",
        "phone": "+919822203344",
        "ifsc": "HDFC0000240",
        "ring_id": "RING-SYNTH-GAMMA",
        "reports_count": 2,
        "scam_type": "parcel_blackmail",
        "synthetic": True,
    },
]


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def render_receipt_png(spec: dict[str, str], out_path: Path) -> Path:
    """Render a crisp, high-contrast synthetic UPI receipt PNG suitable for Amazon Textract OCR."""
    width, height = 760, 960
    img = Image.new("RGB", (width, height), color=(250, 250, 250))
    draw = ImageDraw.Draw(img)

    font_header = _load_font(34, bold=True)
    font_amt = _load_font(46, bold=True)
    font_label = _load_font(22, bold=False)
    font_val = _load_font(24, bold=True)
    font_small = _load_font(18, bold=False)

    # Top header banner
    draw.rectangle([(0, 0), (width, 130)], fill=(18, 18, 22))
    draw.text((40, 28), f"{spec['app']}  |  UPI Payment Receipt", fill=(255, 255, 255), font=font_header)
    draw.text((40, 82), f"Status: {spec['status_line']}", fill=(134, 239, 172), font=font_label)

    # Amount block
    draw.rectangle([(32, 160), (width - 32, 290)], fill=(255, 255, 255), outline=(212, 212, 216), width=2)
    draw.text((56, 178), "Amount Debited", fill=(82, 82, 91), font=font_label)
    draw.text((56, 214), spec["amount"], fill=(9, 9, 11), font=font_amt)

    # Structured fields for clean OCR line separation
    fields = [
        ("Paid To", spec["paid_to"]),
        ("Beneficiary UPI ID / VPA", spec["vpa"]),
        ("Beneficiary Account No", spec["account"]),
        ("Beneficiary IFSC", spec["ifsc"]),
        ("UPI Transaction ID / UTR", spec["utr"]),
        ("Transaction Timestamp", spec["timestamp"]),
        ("Payment App", spec["app"]),
    ]

    y = 320
    draw.rectangle([(32, 308), (width - 32, 830)], fill=(255, 255, 255), outline=(212, 212, 216), width=2)
    for label, val in fields:
        draw.text((56, y), label, fill=(113, 113, 122), font=font_small)
        draw.text((56, y + 24), val, fill=(24, 24, 27), font=font_val)
        y += 70

    # Synthetic marker footer
    draw.rectangle([(32, 855), (width - 32, 926)], fill=(244, 244, 245), outline=(212, 212, 216), width=1)
    draw.text((52, 878), spec["note"], fill=(82, 82, 91), font=font_small)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG")
    return out_path


def synthesize_tts_mp3(polly_client: Any, out_path: Path) -> tuple[Path, str]:
    """Synthesize synthetic Hindi TTS demo audio using Polly Kajal (fallback Aditi)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    for voice_id, engine in (("Kajal", "neural"), ("Aditi", "standard")):
        try:
            resp = polly_client.synthesize_speech(
                Text=SCENARIO_1_TTS_SCRIPT,
                OutputFormat="mp3",
                VoiceId=voice_id,
                Engine=engine,
                LanguageCode="hi-IN",
            )
            audio_bytes = resp["AudioStream"].read()
            out_path.write_bytes(audio_bytes)
            return out_path, f"{voice_id}:{engine}"
        except Exception:
            continue
    raise RuntimeError("Failed to synthesize Scenario 1 Hindi TTS via Amazon Polly")


def resolve_stack_outputs(stack_name: str, region: str) -> dict[str, str]:
    cfn = boto3.client("cloudformation", region_name=region)
    resp = cfn.describe_stacks(StackName=stack_name)
    outputs = resp["Stacks"][0].get("Outputs", [])
    return {o["OutputKey"]: o["OutputValue"] for o in outputs}


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed GoldenHour synthetic samples and mule graph.")
    parser.add_argument("--stack-name", default=os.environ.get("STACK_NAME", "goldenhour"))
    parser.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-south-1"))
    parser.add_argument("--uploads-bucket", default=os.environ.get("UPLOADS_BUCKET", ""))
    parser.add_argument("--mules-table", default=os.environ.get("MULES_TABLE", ""))
    parser.add_argument(
        "--output-dir",
        default="scripts/_generated_samples",
        help="Local folder where generated synthetic PNG/MP3 samples are staged.",
    )
    parser.add_argument(
        "--local-only",
        action="store_true",
        help="Generate synthetic PNG receipts locally without uploading to AWS.",
    )
    args = parser.parse_args()

    out_dir = Path(args.output_dir)
    rendered: list[tuple[dict[str, str], Path]] = []
    for spec in SCENARIO_SPECS:
        local_png = out_dir / Path(spec["key"]).name
        render_receipt_png(spec, local_png)
        rendered.append((spec, local_png))
        print(f"[seed] Rendered synthetic receipt PNG: {local_png}")

    if args.local_only:
        print("[seed] --local-only complete (skipped AWS S3/Polly/DynamoDB writes).")
        return 0

    uploads_bucket = args.uploads_bucket
    mules_table_name = args.mules_table
    if not uploads_bucket or not mules_table_name:
        outputs = resolve_stack_outputs(args.stack_name, args.region)
        uploads_bucket = uploads_bucket or outputs["UploadsBucketName"]
        mules_table_name = mules_table_name or outputs["MulesTableName"]

    s3 = boto3.client("s3", region_name=args.region)
    polly = boto3.client("polly", region_name=args.region)
    ddb = boto3.resource("dynamodb", region_name=args.region)

    for spec, local_png in rendered:
        s3.upload_file(
            str(local_png),
            uploads_bucket,
            spec["key"],
            ExtraArgs={
                "ContentType": "image/png",
                "Metadata": {"synthetic": "true", "scenario-id": spec["scenario_id"]},
            },
        )
        print(f"[seed] Uploaded s3://{uploads_bucket}/{spec['key']}")

    audio_path, voice_used = synthesize_tts_mp3(polly, out_dir / Path(SCENARIO_1_AUDIO_KEY).name)
    s3.upload_file(
        str(audio_path),
        uploads_bucket,
        SCENARIO_1_AUDIO_KEY,
        ExtraArgs={
            "ContentType": "audio/mpeg",
            "Metadata": {
                "synthetic": "true",
                "tts-generated": "true",
                "polly-voice": voice_used,
            },
        },
    )
    print(f"[seed] Uploaded TTS Hindi audio ({voice_used}) to s3://{uploads_bucket}/{SCENARIO_1_AUDIO_KEY}")

    table = ddb.Table(mules_table_name)
    for item in SYNTHETIC_MULES:
        # Never set TTL on seeded mule records
        table.put_item(Item=item)
        print(f"[seed] Seeded synthetic mule record: {item['entity_id']} ({item['vpa']})")

    print("[seed] All GoldenHour synthetic samples and mule graph records seeded successfully.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
