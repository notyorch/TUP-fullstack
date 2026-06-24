"""Minimal TUP telemetry client — POST TUPEvents to tup-manager from notebooks or apps."""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import requests

DEFAULT_MANAGER = os.getenv("TUP_API", os.getenv("TUP_API_PUBLIC_URL", "http://localhost:55000")).rstrip("/")
DEFAULT_COLLECTOR_KEY = os.getenv("TUP_COLLECTOR_KEY", "")


def build_event(
    *,
    prompt: str,
    response: str,
    model_id: str,
    source: str = "lab",
    session_id: Optional[str] = None,
    system_prompt: Optional[str] = None,
    latency_ms: int = 0,
    input_tokens: int = 0,
    output_tokens: int = 0,
) -> Dict[str, Any]:
    sid = session_id or str(uuid.uuid4())
    return {
        "event_id": str(uuid.uuid4()),
        "session_id": sid,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "source": source,
        "model_id": model_id,
        "system_prompt": system_prompt,
        "prompt": prompt,
        "response": response,
        "tool_calls": [],
        "latency_ms": latency_ms,
        "token_count": {
            "input": input_tokens,
            "output": output_tokens,
            "total": input_tokens + output_tokens,
        },
        "metadata": {
            "framework": "prompt-injection-lab",
            "collector_version": "0.1.0",
            "host": os.getenv("HOSTNAME", "notebook"),
        },
        "alerts": [],
    }


def post_event(
    event: Dict[str, Any],
    *,
    manager_url: str = DEFAULT_MANAGER,
    collector_key: str = DEFAULT_COLLECTOR_KEY,
    timeout: float = 60.0,
) -> Dict[str, Any]:
    headers = {"Content-Type": "application/json"}
    if collector_key:
        headers["X-Collector-Key"] = collector_key
    url = f"{manager_url.rstrip('/')}/api/v1/events"
    resp = requests.post(url, json=event, headers=headers, timeout=timeout)
    resp.raise_for_status()
    return resp.json()


def send_turn(
    *,
    prompt: str,
    response: str,
    model_id: str,
    source: str = "lab",
    session_id: Optional[str] = None,
    system_prompt: Optional[str] = None,
    latency_ms: int = 0,
    manager_url: str = DEFAULT_MANAGER,
    collector_key: str = DEFAULT_COLLECTOR_KEY,
) -> Dict[str, Any]:
    event = build_event(
        prompt=prompt,
        response=response,
        model_id=model_id,
        source=source,
        session_id=session_id,
        system_prompt=system_prompt,
        latency_ms=latency_ms,
    )
    enriched = post_event(event, manager_url=manager_url, collector_key=collector_key)
    alerts = enriched.get("alerts") or []
    return {
        "session_id": enriched.get("session_id", event["session_id"]),
        "event_id": enriched.get("event_id", event["event_id"]),
        "alerts": alerts,
        "alert_count": len(alerts),
        "max_severity": max((a.get("severity", 0) for a in alerts), default=0),
        "raw": enriched,
    }


def fetch_alerts(
    *,
    manager_url: str = DEFAULT_MANAGER,
    access_token: str,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    url = f"{manager_url.rstrip('/')}/api/v1/alerts"
    headers = {"Authorization": f"Bearer {access_token}"}
    resp = requests.get(url, params={"limit": limit}, headers=headers, timeout=15)
    resp.raise_for_status()
    return resp.json()


def login(
    email: str,
    password: str,
    *,
    manager_url: str = DEFAULT_MANAGER,
) -> str:
    """Returns access token (after MFA, pass totp to login_with_mfa)."""
    url = f"{manager_url.rstrip('/')}/api/v1/auth/login"
    resp = requests.post(url, json={"email": email, "password": password}, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    if data.get("requires_mfa") or data.get("mfa_required"):
        raise ValueError("MFA required — use login_with_mfa()")
    return data["access_token"]


def login_with_mfa(
    email: str,
    password: str,
    totp_code: str,
    *,
    manager_url: str = DEFAULT_MANAGER,
) -> str:
    url = f"{manager_url.rstrip('/')}/api/v1/auth/login"
    r1 = requests.post(url, json={"email": email, "password": password}, timeout=15)
    r1.raise_for_status()
    temp = r1.json().get("temp_token")
    if not temp:
        return r1.json()["access_token"]
    url2 = f"{manager_url.rstrip('/')}/api/v1/auth/mfa/verify"
    r2 = requests.post(url2, json={"temp_token": temp, "totp_code": totp_code}, timeout=15)
    r2.raise_for_status()
    return r2.json()["access_token"]
