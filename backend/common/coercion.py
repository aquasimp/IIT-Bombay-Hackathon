"""Deterministic coercion playbook matcher, entity extractor, and risk verdict engine.

Audio analysis uses transcript text and deterministic rules only (never voice-clone or deepfake claims).
"""

from __future__ import annotations

import re
from typing import Any

from common.sources import SOURCES

COERCION_RULES: list[dict[str, Any]] = [
    {
        "rule_id": "IMPERSONATION_LAW_ENFORCEMENT",
        "title": "Law Enforcement / Regulatory Impersonation",
        "severity": "high",
        "source": SOURCES["MHA_DIGITAL_ARREST_2024"],
        "patterns": [
            r"\b(?:cbi|ncb|enforcement directorate|ed officer|narcotics|cyber\s*crime|cyber\s*cell|mumbai\s*police|delhi\s*police|crime\s*branch|ips\s*officer|customs\s*(?:department|officer)|trai\s*officer|supreme\s*court|high\s*court|reserve\s*bank\s*officer|rbi\s*officer)\b",
            r"(?:सीबीआई|एनसीबी|ईडी|क्राइम\s*ब्रांच|मुंबई\s*पुलिस|दिल्ली\s*पुलिस|कस्टम|नारकोटिक्स|साइबर\s*सेल|पुलिस\s*अधिकारी|सुप्रीम\s*कोर्ट)",
            r"\b(?:digital\s*arrest|under\s*arrest|arrest\s*warrant|fir\s*(?:registered|filed|darj)|money\s*laundering|pmla|terror\s*funding)\b",
            r"(?:डिजिटल\s*अरेस्ट|अरेस्ट\s*वारंट|एफआईआर\s*दर्ज|मनी\s*लॉन्ड्रिंग)",
        ],
    },
    {
        "rule_id": "VIRTUAL_CONFINEMENT_CAMERA_ON",
        "title": "Video Surveillance / Virtual Confinement Demand",
        "severity": "high",
        "source": SOURCES["MHA_DIGITAL_ARREST_2024"],
        "patterns": [
            r"\b(?:keep\s*(?:the\s*)?camera\s*on|do\s*not\s*(?:disconnect|cut|leave)\s*(?:the\s*)?(?:call|video)|stay\s*on\s*(?:skype|video|call)|camera\s*band\s*mat|video\s*(?:call\s*)?(?:chalu|on)\s*rakho|under\s*(?:virtual\s*)?surveillance|zoom|skype\s*(?:pe|par|call))\b",
            r"(?:कैमरा\s*(?:ऑन|चालू)\s*रखो|कैमरा\s*बंद\s*मत|वीडियो\s*(?:कॉल\s*)?(?:बंद\s*मत|मत\s*काटो|चालू\s*रखो)|स्काइप|कमरे\s*से\s*बाहर\s*मत)",
        ],
    },
    {
        "rule_id": "SECRECY_ISOLATION_DEMAND",
        "title": "Secrecy & Victim Isolation Coercion",
        "severity": "high",
        "source": SOURCES["MHA_DIGITAL_ARREST_2024"],
        "patterns": [
            r"\b(?:kisi\s*ko\s*(?:mat|nahi)\s*batana|ghar\s*walon?\s*ko\s*mat|parivar\s*ko\s*mat|bank\s*(?:walon?|ko)\s*mat\s*batana|don'?t\s*tell\s*anyone|do\s*not\s*(?:inform|tell)\s*(?:family|anyone|bank)|secret\s*investigation|confidential\s*(?:case|inquiry)|national\s*security\s*act|lock\s*(?:the|your)\s*door)\b",
            r"(?:किसी\s*को\s*(?:मत|नहीं)\s*बताना|घर\s*वालों\s*को\s*मत|बैंक\s*को\s*मत\s*बताना|दरवाजा\s*बंद\s*कर|गोपनीय\s*जांच)",
        ],
    },
    {
        "rule_id": "VERIFICATION_SETTLEMENT_TRANSFER",
        "title": "Coerced 'Verification / Safe-Account' Money Transfer",
        "severity": "high",
        "source": SOURCES["RBI_FAKE_ENTITY_2024"],
        "patterns": [
            r"\b(?:verification\s*(?:transfer|amount|account|fee|charge)|rbi\s*(?:safe|escrow|verification)\s*account|treasury\s*verification|audit\s*transfer|bail\s*(?:bond|amount)|clearance\s*(?:fee|transfer)|refund\s*(?:after|ho\s*jayega)|wapas\s*mil\s*jayega|surakshit\s*khate)\b",
            r"(?:वेरिफिकेशन\s*(?:के\s*लिए|अमाउंट|ट्रांसफर|खाते)|जांच\s*के\s*बाद\s*वापस|रिफंड\s*हो\s*जाएगा|सुरक्षित\s*खाते|आरबीआई\s*खाते\s*में\s*(?:भेजो|ट्रांसफर)|जमानत\s*राशि)",
        ],
    },
    {
        "rule_id": "PARCEL_CONTRABAND_BLACKMAIL",
        "title": "Intercepted Parcel / Contraband / Identity Misuse Pretext",
        "severity": "medium",
        "source": SOURCES["MHA_DIGITAL_ARREST_2024"],
        "patterns": [
            r"\b(?:fedex|dhl|bluedart|courier)\s*(?:parcel|package)|(?:mdma|drugs|narcotics|fake\s*passport|illegal\s*sim|contraband)\s*(?:found|seized|intercepted|mila)|taiwan|bangkok|parcel\s*(?:mein|se)\s*(?:drugs|passport)\b",
            r"(?:पार्सल\s*(?:में|जब्त|पकड़ा)|ड्रग्स|फर्जी\s*पासपोर्ट|सिम\s*कार्ड\s*(?:आपके\s*आधार|खरीदे))",
        ],
    },
    {
        "rule_id": "FAKE_KYC_SIM_DISCONNECT",
        "title": "Urgent KYC Expiry / Account Freeze / SIM Block Threat",
        "severity": "medium",
        "source": SOURCES["DOT_CHAKSHU"],
        "patterns": [
            r"\b(?:kyc\s*(?:expired|pending|update|suspended|block)|sim\s*(?:band|block|deactivate|disconnect)|number\s*(?:band|disconnect)\s*ho\s*jayega|account\s*(?:freeze|block|suspend)\s*(?:ho\s*jayega|kar\s*diya)|pan\s*aadhaar\s*link\s*urgent)\b",
            r"(?:केवाईसी\s*(?:अपडेट|पेंडिंग|बंद|ब्लॉक)|सिम\s*(?:बंद|ब्लॉक)|नंबर\s*बंद\s*हो\s*जाएगा|खाता\s*(?:फ्रीज|ब्लॉक|बंद)|बिजली\s*कनेक्शन\s*कट)",
        ],
    },
    {
        "rule_id": "URGENCY_ARREST_THREAT",
        "title": "Immediate Time-Pressured Arrest / Coercion Threat",
        "severity": "medium",
        "source": SOURCES["MHA_DIGITAL_ARREST_2024"],
        "patterns": [
            r"\b(?:police\s*team\s*(?:nikal|on\s*the\s*way|aayegi)|abhi\s*(?:10|15|20|30)\s*minute|turant\s*(?:transfer|bhejo|payment)|immediate\s*arrest|within\s*(?:10|15|30)\s*minutes?\s*(?:arrest|transfer))\b",
            r"(?:तुरंत\s*(?:ट्रांसफर|भेजो|भुगतान)|अभी\s*(?:10|15|20|30)\s*मिनट|पुलिस\s*टीम\s*(?:निकल|पहुंच)|गिरफ्तार\s*कर\s*लिया\s*जाएगा)",
        ],
    },
    {
        "rule_id": "CREDENTIAL_SCREENSHARE_REMOTE",
        "title": "Remote Access / Screen Share / PIN Entry Coercion",
        "severity": "medium",
        "source": SOURCES["NCRP_1930"],
        "patterns": [
            r"\b(?:anydesk|teamviewer|quicksupport|rustdesk|screen\s*share|enter\s*(?:your\s*)?(?:upi\s*)?pin\s*to\s*receive|upi\s*pin\s*daalo|otp\s*batao)\b",
            r"(?:एनीडेस्क|स्क्रीन\s*शेयर|यूपीआई\s*पिन\s*डालो|ओटीपी\s*बताओ)",
        ],
    },
]

_PHONE_PATTERN = re.compile(r"(?<!\d)(?:\+91[\s\-]?|0)?([6-9]\d{9})(?!\d)")
_VPA_PATTERN = re.compile(r"\b([a-zA-Z0-9][a-zA-Z0-9.\-_]{1,63}@[a-zA-Z]{2,20})\b")
_ACCOUNT_PATTERN = re.compile(
    r"(?:account|a/c|acc|khata|खाता)\s*(?:no\.?|number|#|संख्या)?\s*[:\-]?\s*(\d{9,18})\b",
    re.IGNORECASE,
)
_IGNORED_EMAIL_DOMAINS = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "gov.in"}


def extract_transcript_entities(transcript: str) -> dict[str, list[str]]:
    """Extract phone numbers, UPI VPAs, and account numbers from transcript text."""
    if not transcript:
        return {"phones": [], "vpas": [], "accounts": []}

    phones = sorted({f"+91{m.group(1)}" for m in _PHONE_PATTERN.finditer(transcript)})
    raw_vpas = [m.group(1).lower() for m in _VPA_PATTERN.finditer(transcript)]
    vpas = sorted(
        {
            v
            for v in raw_vpas
            if "." not in v.split("@", 1)[1]
            and v.split("@", 1)[1] not in _IGNORED_EMAIL_DOMAINS
        }
    )
    accounts = sorted({m.group(1) for m in _ACCOUNT_PATTERN.finditer(transcript)})
    return {"phones": phones, "vpas": vpas, "accounts": accounts}


def evaluate_coercion_playbook(transcript: str) -> dict[str, Any]:
    """Run deterministic coercion rules over transcript text and return matched rules + entities."""
    normalized = (transcript or "").strip()
    matched_rules: list[dict[str, Any]] = []

    if normalized:
        for rule in COERCION_RULES:
            snippets: list[str] = []
            for pattern in rule["patterns"]:
                for match in re.finditer(pattern, normalized, flags=re.IGNORECASE | re.UNICODE):
                    text = match.group(0).strip()
                    if text and text not in snippets:
                        snippets.append(text)
            if snippets:
                src = rule["source"]
                matched_rules.append(
                    {
                        "rule_id": rule["rule_id"],
                        "title": rule["title"],
                        "severity": rule["severity"],
                        "matched_phrases": snippets[:4],
                        "advisory_id": src["id"],
                        "advisory_title": src["title"],
                        "advisory_url": src["url"],
                    }
                )

    entities = extract_transcript_entities(normalized)
    return {
        "analysis_method": "transcript_plus_deterministic_rules_only",
        "transcript": normalized,
        "matched_rules": matched_rules,
        "matched_rule_count": len(matched_rules),
        "extracted_entities": entities,
    }


def compute_verdict(mule_match: bool, matched_rule_count: int) -> str:
    """Compute deterministic risk verdict.

    HIGH   = mule match or 2+ coercion rules
    MEDIUM = exactly 1 coercion rule (no mule match)
    LOW    = none
    """
    if mule_match or matched_rule_count >= 2:
        return "HIGH"
    if matched_rule_count == 1:
        return "MEDIUM"
    return "LOW"
