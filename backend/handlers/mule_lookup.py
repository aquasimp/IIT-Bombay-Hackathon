"""Step Functions Stage 3: DynamoDB GSI Mule Graph Lookup using entities from both branches."""

from __future__ import annotations

import re
from typing import Any

from boto3.dynamodb.conditions import Key

from common.aws_clients import get_dynamodb_resource
from common.config import MULES_TABLE
from common.dynamo_trace import from_dynamo_value, now_ms, record_step


def _query_gsi(table: Any, index_name: str, key_attr: str, value: str) -> list[dict[str, Any]]:
    resp = table.query(
        IndexName=index_name,
        KeyConditionExpression=Key(key_attr).eq(value),
    )
    return [from_dynamo_value(item) for item in resp.get("Items", [])]


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Query MulesTable GSIs (vpa, account, phone) and detect Syndicate Ring flags."""
    start_ms = now_ms()
    execution_id = event["executionId"]
    parallel_results = event.get("parallel_results") or []

    payment_branch = parallel_results[0] if len(parallel_results) > 0 else {}
    audio_branch = parallel_results[1] if len(parallel_results) > 1 else {}

    payment = payment_branch.get("payment") or {}
    coercion = audio_branch.get("coercion") or {}
    extracted = coercion.get("extracted_entities") or {}

    vpas: set[str] = set()
    accounts: set[str] = set()
    phones: set[str] = set()

    vpa_or_acct = (payment.get("vpa_or_account") or "").strip()
    if vpa_or_acct:
        if "@" in vpa_or_acct:
            vpas.add(vpa_or_acct.lower())
        else:
            accounts.add(vpa_or_acct)
            digits = re.sub(r"\D", "", vpa_or_acct)
            if len(digits) >= 6:
                accounts.add(digits)

    for v in extracted.get("vpas") or []:
        if v:
            vpas.add(str(v).strip().lower())
    for a in extracted.get("accounts") or []:
        if a:
            accounts.add(str(a).strip())
    for p in extracted.get("phones") or []:
        if p:
            cleaned = re.sub(r"\D", "", str(p))
            if len(cleaned) >= 10:
                last10 = cleaned[-10:]
                phones.add(f"+91{last10}")
                phones.add(last10)

    if not vpas and not accounts and not phones:
        end_ms = now_ms()
        record_step(
            execution_id,
            "mule_graph",
            "no_entities",
            start_ms,
            end_ms,
            details={"reason": "No VPA, account, or phone extracted from branches"},
        )
        return {
            "status": "no_entities",
            "matched": False,
            "syndicate_ring": False,
            "matches": [],
            "queried": {"vpas": [], "accounts": [], "phones": []},
            "metered": {"lambda_ms": max(1, end_ms - start_ms), "dynamodb_rru": 0},
        }

    table = get_dynamodb_resource().Table(MULES_TABLE)
    seen_ids: set[str] = set()
    matches: list[dict[str, Any]] = []
    rru_count = 0

    for v in sorted(vpas):
        rru_count += 1
        for item in _query_gsi(table, "vpa-index", "vpa", v):
            eid = str(item.get("entity_id"))
            if eid not in seen_ids:
                seen_ids.add(eid)
                matches.append(item)

    for a in sorted(accounts):
        rru_count += 1
        for item in _query_gsi(table, "account-index", "account", a):
            eid = str(item.get("entity_id"))
            if eid not in seen_ids:
                seen_ids.add(eid)
                matches.append(item)

    for p in sorted(phones):
        rru_count += 1
        for item in _query_gsi(table, "phone-index", "phone", p):
            eid = str(item.get("entity_id"))
            if eid not in seen_ids:
                seen_ids.add(eid)
                matches.append(item)

    matched = len(matches) > 0
    syndicate_ring = len(matches) >= 2 or any(
        int(m.get("reports_count", 0) or 0) >= 2 for m in matches
    )

    end_ms = now_ms()
    record_step(
        execution_id,
        "mule_graph",
        "done",
        start_ms,
        end_ms,
        details={
            "matched": matched,
            "match_count": len(matches),
            "syndicate_ring": syndicate_ring,
        },
    )

    return {
        "status": "done",
        "matched": matched,
        "syndicate_ring": syndicate_ring,
        "matches": matches,
        "queried": {
            "vpas": sorted(vpas),
            "accounts": sorted(accounts),
            "phones": sorted(phones),
        },
        "metered": {
            "lambda_ms": max(1, end_ms - start_ms),
            "dynamodb_rru": rru_count,
        },
    }
