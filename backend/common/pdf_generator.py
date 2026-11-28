"""ReportLab PDF generators for 1930 Complaint Packet and Bank Hold/Lien Letter."""

from __future__ import annotations

import io
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _build_pdf(story_builder: Any) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )
    styles = getSampleStyleSheet()
    story = story_builder(styles)
    doc.build(story)
    return buf.getvalue()


def _safe(val: Any, fallback: str = "Not detected / To be filled by victim") -> str:
    if val is None or str(val).strip() == "":
        return fallback
    return str(val).strip().replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def generate_1930_complaint_pdf(case_summary: dict[str, Any]) -> bytes:
    """Generate the 1930 / cybercrime.gov.in Complaint Packet PDF."""

    def build(styles: Any) -> list[Any]:
        title_style = ParagraphStyle(
            "GHTitle",
            parent=styles["Heading1"],
            fontSize=15,
            textColor=colors.HexColor("#111111"),
            spaceAfter=4,
        )
        banner_style = ParagraphStyle(
            "GHBanner",
            parent=styles["Normal"],
            fontSize=9.5,
            textColor=colors.HexColor("#991B1B"),
            backColor=colors.HexColor("#FEF2F2"),
            borderPadding=6,
            spaceAfter=10,
        )
        h2_style = ParagraphStyle(
            "GHH2",
            parent=styles["Heading2"],
            fontSize=11.5,
            textColor=colors.HexColor("#111111"),
            spaceBefore=8,
            spaceAfter=4,
        )
        body_style = ParagraphStyle("GHBody", parent=styles["Normal"], fontSize=9.5, leading=13)

        quick = case_summary.get("quick_read_1930", {})
        coercion = case_summary.get("coercion", {})
        mule = case_summary.get("mule_graph", {})

        story: list[Any] = [
            Paragraph("GoldenHour — 1930 / cybercrime.gov.in Complaint Packet", title_style),
            Paragraph(
                "<b>IMPORTANT NOTICE:</b> Verify field order against the live portal "
                "(https://cybercrime.gov.in/) before final submission. Call <b>1930</b> immediately "
                "for CFCFRMS transaction freeze.",
                banner_style,
            ),
            Paragraph(
                f"<b>Case Execution ID:</b> {_safe(case_summary.get('executionId'))} | "
                f"<b>Risk Verdict:</b> {_safe(case_summary.get('verdict'))} | "
                f"<b>Generated (UTC):</b> {_safe(case_summary.get('generated_at_iso'))}",
                body_style,
            ),
            Spacer(1, 6),
            Paragraph("1. Portal Intake Quick-Read Fields", h2_style),
        ]

        rows = [
            ["Portal Field", "Extracted / Ready Value"],
            ["Incident Category", "Online Financial Fraud / Cyber Extortion (Digital Arrest / UPI)"],
            ["Suspect / Reported Mobile", _safe(quick.get("mobile"))],
            ["Victim Payment Bank / App", _safe(quick.get("bank_or_app"))],
            ["Debited Amount (INR)", _safe(quick.get("amount_inr"))],
            ["Debit Date & Time", _safe(quick.get("timestamp"))],
            ["UTR / RRN / Transaction ID", _safe(quick.get("utr_rrn"))],
            ["Beneficiary VPA / Account", _safe(quick.get("fraudster_vpa_or_account"))],
            ["Beneficiary IFSC", _safe(quick.get("ifsc"))],
            [
                "Mule Syndicate Match",
                "YES — SYNDICATE RING FLAGGED"
                if mule.get("syndicate_ring")
                else ("YES — Match found" if mule.get("matched") else "No prior match in local ring index"),
            ],
        ]
        tbl = Table(rows, colWidths=[58 * mm, 118 * mm])
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#18181B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D4D4D8")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(tbl)
        story.append(Spacer(1, 8))

        story.append(Paragraph("2. Coercion & Incident Indicators (Transcript Rules)", h2_style))
        rules = coercion.get("matched_rules") or []
        if rules:
            for r in rules:
                story.append(
                    Paragraph(
                        f"- <b>{_safe(r.get('title'))}</b> [{_safe(r.get('rule_id'))}] — "
                        f"Ref: {_safe(r.get('advisory_url'))}",
                        body_style,
                    )
                )
        else:
            story.append(
                Paragraph(
                    "No automated coercion indicators triggered in uploaded audio/transcript.",
                    body_style,
                )
            )

        story.append(Spacer(1, 8))
        story.append(Paragraph("3. Evidence Vault Integrity", h2_style))
        story.append(
            Paragraph(
                f"Evidence artifacts and OCR/transcript audit trails are sealed in S3 Object Lock "
                f"(Governance, 1-day retention). Vault manifest key: "
                f"{_safe(case_summary.get('vault_manifest_key'))}.",
                body_style,
            )
        )
        return story

    return _build_pdf(build)


def generate_bank_hold_letter_pdf(case_summary: dict[str, Any]) -> bytes:
    """Generate the Bank Hold / Lien and Beneficiary Trace Request Letter PDF.

    Explicitly avoids claiming RBI zero-liability applies for coerced/victim-authorised transfers.
    """

    def build(styles: Any) -> list[Any]:
        title_style = ParagraphStyle(
            "GHBankTitle",
            parent=styles["Heading1"],
            fontSize=14,
            textColor=colors.HexColor("#111111"),
            spaceAfter=6,
        )
        body_style = ParagraphStyle("GHBankBody", parent=styles["Normal"], fontSize=10, leading=14)
        note_style = ParagraphStyle(
            "GHBankNote",
            parent=styles["Normal"],
            fontSize=9,
            leading=12.5,
            textColor=colors.HexColor("#1F2937"),
            backColor=colors.HexColor("#F4F4F5"),
            borderPadding=6,
        )
        quick = case_summary.get("quick_read_1930", {})

        story: list[Any] = [
            Paragraph(
                "URGENT REQUEST: BENEFICIARY ACCOUNT LIEN / HOLD & FUND TRACE",
                title_style,
            ),
            Paragraph(
                f"<b>Report Date & Time (UTC):</b> {_safe(case_summary.get('generated_at_iso'))}<br/>"
                f"<b>Case Reference:</b> {_safe(case_summary.get('executionId'))}",
                body_style,
            ),
            Spacer(1, 8),
            Paragraph(
                "To,<br/>The Branch Manager / Nodal Officer (Cyber Fraud & Grievance Cell)<br/>"
                f"Payment Bank / App: <b>{_safe(quick.get('bank_or_app'), 'Remitting Bank / PSP')}</b>",
                body_style,
            ),
            Spacer(1, 8),
            Paragraph(
                "<b>Subject:</b> Immediate Hold / Lien Marking and Beneficiary Trace Request for "
                f"Fraudulent / Coerced Debit — UTR/RRN: <b>{_safe(quick.get('utr_rrn'))}</b>",
                body_style,
            ),
            Spacer(1, 8),
            Paragraph(
                f"Dear Sir/Madam,<br/><br/>"
                f"I am reporting a cyber-enabled financial fraud debiting <b>INR {_safe(quick.get('amount_inr'))}</b> "
                f"on <b>{_safe(quick.get('timestamp'))}</b> via <b>{_safe(quick.get('bank_or_app'))}</b> "
                f"under UTR/RRN <b>{_safe(quick.get('utr_rrn'))}</b> to beneficiary VPA/Account "
                f"<b>{_safe(quick.get('fraudster_vpa_or_account'))}</b> "
                f"(IFSC: <b>{_safe(quick.get('ifsc'))}</b>).",
                body_style,
            ),
            Spacer(1, 8),
            Paragraph(
                "I have initiated reporting to the National Cyber Crime Helpline (<b>1930</b>) and "
                "<b>https://cybercrime.gov.in/</b> (NCRP / CFCFRMS). Pursuant to NPCI UPI dispute/recall "
                "workflows and RBI cyber-fraud mitigation SOPs on suspected mule accounts, I urgently request that you:<br/>"
                "1. Log this transaction immediately in the CFCFRMS / NPCI UDIR fraud trace channel.<br/>"
                "2. Coordinate with the beneficiary bank to place a temporary lien / debit hold on any "
                "remaining proceeds and trace onward multi-hop transfers.<br/>"
                "3. Preserve transaction logs, beneficiary account metadata, and IP/device audit trails for Law Enforcement.",
                body_style,
            ),
            Spacer(1, 10),
            Paragraph(
                "<b>Regulatory Liability Notice (Non-Claim Disclosure):</b> This request does <i>not</i> "
                "assert automatic zero-liability under RBI Circular DBR.No.Leg.BC.78/09.07.005/2017-18 "
                "where the customer authorised the UPI/bank transfer under psychological coercion or "
                "impersonation ('digital arrest' / fake KYC). The primary relief sought here is urgent "
                "beneficiary fund freeze, mule trace, and Law Enforcement coordination.",
                note_style,
            ),
            Spacer(1, 12),
            Paragraph(
                "Yours sincerely,<br/>Account Holder / Victim Representative<br/>"
                "NCRP Acknowledgement No.: _______________________",
                body_style,
            ),
        ]
        return story

    return _build_pdf(build)
