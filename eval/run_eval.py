#!/usr/bin/env python3
"""Run GoldenHour 40-sample synthetic evaluation harness and update docs/EVAL.md."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from common.coercion import compute_verdict, evaluate_coercion_playbook  # noqa: E402
from common.extractors import extract_payment_regex  # noqa: E402


def run_evaluation(dataset_path: Path, write_docs: bool = True) -> dict[str, Any]:
    data = json.loads(dataset_path.read_text(encoding="utf-8"))
    samples = data["samples"]

    utr_total = 0
    utr_correct = 0
    field_total = 0
    field_correct = 0

    tp = fp = tn = fn = 0
    misclassified: list[dict[str, Any]] = []

    for s in samples:
        ocr_text = s.get("ocr_text")
        expected_fields = s.get("expected")
        if ocr_text and expected_fields:
            pred = extract_payment_regex(ocr_text)
            utr_total += 1
            if pred.get("utr_rrn") == expected_fields.get("utr_rrn"):
                utr_correct += 1
            for k in ("utr_rrn", "vpa_or_account", "ifsc", "amount", "app_name"):
                field_total += 1
                if pred.get(k) == expected_fields.get(k):
                    field_correct += 1

        transcript = s.get("transcript", "")
        coercion = evaluate_coercion_playbook(transcript)
        mule_hit = bool(s.get("mule_hit", False))
        verdict = compute_verdict(mule_hit, coercion["matched_rule_count"])

        is_scam = bool(s["is_scam"])
        predicted_positive = verdict != "LOW"  # Benign FP only when verdict != LOW

        if is_scam and predicted_positive:
            tp += 1
        elif is_scam and not predicted_positive:
            fn += 1
            misclassified.append({"id": s["id"], "type": "FN", "verdict": verdict})
        elif not is_scam and predicted_positive:
            fp += 1
            misclassified.append({"id": s["id"], "type": "FP", "verdict": verdict})
        else:
            tn += 1

    utr_accuracy = (utr_correct / utr_total) if utr_total else 0.0
    field_accuracy = (field_correct / field_total) if field_total else 0.0
    precision = (tp / (tp + fp)) if (tp + fp) else 0.0
    recall = (tp / (tp + fn)) if (tp + fn) else 0.0
    fpr = (fp / (fp + tn)) if (fp + tn) else 0.0

    metrics = {
        "total_samples": len(samples),
        "utr_samples": utr_total,
        "utr_correct": utr_correct,
        "utr_accuracy": round(utr_accuracy, 4),
        "field_total": field_total,
        "field_correct": field_correct,
        "field_accuracy": round(field_accuracy, 4),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "false_positive_rate": round(fpr, 4),
        "misclassified": misclassified,
    }

    if write_docs:
        eval_md = ROOT / "docs" / "EVAL.md"
        eval_md.parent.mkdir(parents=True, exist_ok=True)
        eval_md.write_text(render_eval_md(metrics), encoding="utf-8")

    return metrics


def render_eval_md(m: dict[str, Any]) -> str:
    return f"""# GoldenHour Evaluation Report (Synthetic 40-Sample Harness)

All evaluation inputs in [`eval/dataset.json`](../eval/dataset.json) are synthetic (`"synthetic": true`), containing 20 UPI receipt OCR fixtures, 10 Hindi/Hinglish/English scam transcripts, and 10 benign cases.

## Methodology

- **UTR & Payment Field Extraction:** Evaluated the deterministic OCR extractor (`backend/common/extractors.py:extract_payment_regex`) across all OCR fixtures containing ground-truth fields (`utr_rrn`, `vpa_or_account`, `ifsc`, `amount`, `app_name`).
- **Scam / Coercion Verdict Classification:** Evaluated `evaluate_coercion_playbook` + `compute_verdict` (`HIGH` = mule match or >=2 coercion rules; `MEDIUM` = 1 rule; `LOW` = 0 rules & no mule match).
- **False Positive Rule:** A benign case counts as a false positive only when `verdict != "LOW"`.

## Observed Results

| Metric | Value | Notes |
| --- | --- | --- |
| Total Samples | {m['total_samples']} | 20 OCR + 10 scam transcripts + 10 benign |
| UTR Extraction Accuracy | **{m['utr_accuracy'] * 100:.2f}%** ({m['utr_correct']}/{m['utr_samples']}) | 12-digit UTR / RRN extraction |
| Overall Structured Field Accuracy | **{m['field_accuracy'] * 100:.2f}%** ({m['field_correct']}/{m['field_total']}) | Across `utr_rrn`, `vpa_or_account`, `ifsc`, `amount`, `app_name` |
| Scam Detection Precision | **{m['precision'] * 100:.2f}%** | TP={m['tp']}, FP={m['fp']} |
| Scam Detection Recall | **{m['recall'] * 100:.2f}%** | TP={m['tp']}, FN={m['fn']} |
| Benign False-Positive Rate | **{m['false_positive_rate'] * 100:.2f}%** | FP={m['fp']}, TN={m['tn']} |

## Reproducibility

```bash
python eval/run_eval.py
```

_Note: Live AWS Textract OCR image noise and Amazon Bedrock Nova LLM variations are additionally guarded in production by validating Nova JSON outputs against the deterministic regex extractor._
"""


def main() -> int:
    metrics = run_evaluation(ROOT / "eval" / "dataset.json", write_docs=True)
    print("=== GoldenHour 40-Sample Synthetic Eval ===")
    print(f"Total Samples         : {metrics['total_samples']}")
    print(f"UTR Extraction Acc    : {metrics['utr_accuracy'] * 100:.2f}% ({metrics['utr_correct']}/{metrics['utr_samples']})")
    print(f"Field Extraction Acc  : {metrics['field_accuracy'] * 100:.2f}% ({metrics['field_correct']}/{metrics['field_total']})")
    print(f"Precision             : {metrics['precision'] * 100:.2f}%")
    print(f"Recall                : {metrics['recall'] * 100:.2f}%")
    print(f"False-Positive Rate   : {metrics['false_positive_rate'] * 100:.2f}%")
    print(f"Confusion Matrix      : TP={metrics['tp']} FP={metrics['fp']} TN={metrics['tn']} FN={metrics['fn']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
