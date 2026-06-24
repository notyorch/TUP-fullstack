"""
Registry layer for model/endpoint nicknames.

Nicknames are analyst-facing aliases. They never touch the normalized
event schema — they are joined at read time only.
"""

import sqlite3
from typing import Optional


def build_canonical_key(
    provider: str,
    model_id: str,
    endpoint_url: str = "",
) -> str:
    """Derive a stable, opaque identity key from normalized provider fields.

    endpoint_url carries the endpoint for ollama/custom, or the AWS region
    for bedrock (callers pass it in whichever slot they have).
    """
    p = provider.lower().strip()
    m = model_id.strip()

    if p == "ollama":
        loc = endpoint_url.strip() if endpoint_url else "localhost:11434"
        return f"ollama|{m}|{loc}"
    if p == "bedrock":
        loc = endpoint_url.strip() if endpoint_url else "us-east-1"
        return f"bedrock|{m}|{loc}"
    if p == "openai":
        return f"openai|{m}|api.openai.com"
    if p == "groq":
        return f"groq|{m}|api.groq.com"
    if p == "anthropic":
        return f"anthropic|{m}|api.anthropic.com"

    loc = endpoint_url.strip() if endpoint_url else "unknown"
    return f"{p}|{m}|{loc}"


def load_registry_map(conn: sqlite3.Connection) -> dict:
    """Return {(provider_lower, model_id): {canonical_key, nickname}} for O(1) enrichment."""
    cursor = conn.cursor()
    cursor.execute(
        "SELECT provider, model_id, canonical_key, nickname FROM model_registry"
    )
    result: dict = {}
    for provider, model_id, canonical_key, nickname in cursor.fetchall():
        result[(provider.lower(), model_id)] = {
            "canonical_key": canonical_key,
            "nickname": nickname or "",
        }
    return result


def enrich(
    items: list,
    registry_map: dict,
    provider_key: str,
    model_key: str,
) -> list:
    """Attach canonical_key, nickname, display_name to each item dict.

    Works for both event dicts (provider_key='source') and alert dicts
    (provider_key='source'). Items are mutated in-place.
    display_name = nickname if nickname set, else model_id.
    """
    for item in items:
        provider = (item.get(provider_key) or "").lower()
        model_id = item.get(model_key) or ""
        reg = registry_map.get((provider, model_id))
        if reg:
            item["canonical_key"] = reg["canonical_key"]
            item["nickname"] = reg["nickname"]
            item["display_name"] = reg["nickname"] if reg["nickname"] else model_id
        else:
            item["canonical_key"] = build_canonical_key(provider, model_id)
            item["nickname"] = ""
            item["display_name"] = model_id
    return items
