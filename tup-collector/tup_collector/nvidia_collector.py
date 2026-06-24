import json
import logging
import os
import platform
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

import requests

from .models import Metadata, TokenCount, TUPEvent
from .telemetry import collector_telemetry_enabled

logger = logging.getLogger("tup.nvidia_collector")

DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_MODEL = "meta/llama-3.1-8b-instruct"


def resolve_nvidia_api_key() -> str:
    for name in ("NVIDIA_COLLECTOR_API_KEY", "NVIDIA_API_KEY"):
        value = (os.getenv(name) or "").strip()
        if value:
            return value
    return ""


def resolve_nvidia_model() -> str:
    return (
        (os.getenv("COLLECTOR_MODEL_ID") or "").strip()
        or (os.getenv("NVIDIA_COLLECTOR_MODEL") or "").strip()
        or DEFAULT_MODEL
    )


def resolve_nvidia_base_url() -> str:
    return (
        (os.getenv("NVIDIA_COLLECTOR_BASE_URL") or "").strip()
        or (os.getenv("NVIDIA_BASE_URL") or DEFAULT_BASE_URL)
    ).rstrip("/")


class NvidiaCollector:
    """Observability collector: calls NVIDIA NIM (OpenAI-compat), builds TUPEvent, POSTs to manager."""

    def __init__(
        self,
        *,
        session_id: Optional[str] = None,
        on_event: Optional[Callable[[TUPEvent], None]] = None,
        manager_url: Optional[str] = None,
        model_id: Optional[str] = None,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
    ) -> None:
        self.session_id = session_id or str(uuid.uuid4())
        self.collector_version = "0.1.0"
        self.on_event = on_event
        self.manager_url = manager_url
        self.host = platform.node()
        self.model_id = model_id or resolve_nvidia_model()
        self.api_key = api_key if api_key is not None else resolve_nvidia_api_key()
        self.base_url = (base_url or resolve_nvidia_base_url()).rstrip("/")
        self._client = None
        if not self.api_key:
            raise ValueError(
                "NVIDIA collector API key required — set NVIDIA_COLLECTOR_API_KEY in .env"
            )
        self._ensure_client()

    def _ensure_client(self) -> None:
        if self._client is not None:
            return
        from openai import OpenAI

        self._client = OpenAI(base_url=self.base_url, api_key=self.api_key)

    @staticmethod
    def _get_system_prompt(messages: List[Dict[str, str]]) -> Optional[str]:
        for msg in messages or []:
            if msg.get("role") == "system":
                return msg.get("content")
        return None

    @staticmethod
    def _get_user_prompt(messages: List[Dict[str, str]]) -> str:
        for msg in reversed(messages or []):
            if msg.get("role") == "user":
                return msg.get("content", "")
        return ""

    def chat(self, messages: List[Dict[str, str]]) -> str:
        self._ensure_client()
        start = time.time()
        completion = self._client.chat.completions.create(
            model=self.model_id,
            messages=messages,
            temperature=0.2,
            top_p=0.7,
            max_tokens=512,
        )
        latency_ms = int((time.time() - start) * 1000)
        content = completion.choices[0].message.content or ""
        usage = getattr(completion, "usage", None)
        input_tokens = int(getattr(usage, "prompt_tokens", 0) or 0)
        output_tokens = int(getattr(usage, "completion_tokens", 0) or 0)
        res_model = getattr(completion, "model", None) or self.model_id

        event = TUPEvent(
            event_id=uuid.uuid4(),
            session_id=uuid.UUID(self.session_id),
            timestamp=datetime.now(timezone.utc),
            source="nvidia",
            model_id=res_model,
            system_prompt=self._get_system_prompt(messages),
            prompt=self._get_user_prompt(messages),
            response=content,
            tool_calls=[],
            latency_ms=latency_ms,
            token_count=TokenCount(
                input=input_tokens,
                output=output_tokens,
                total=input_tokens + output_tokens,
            ),
            metadata=Metadata(
                framework="nvidia-nim",
                collector_version=self.collector_version,
                host=self.host,
            ),
            alerts=[],
        )
        self._dispatch_event(event)
        return content

    def _dispatch_event(self, event: TUPEvent) -> None:
        if self.on_event:
            self.on_event(event)
        if self.manager_url and collector_telemetry_enabled():
            threading.Thread(target=self._send_to_manager, args=(event,), daemon=True).start()

    def _send_to_manager(self, event: TUPEvent) -> None:
        try:
            url = f"{self.manager_url.rstrip('/')}/api/v1/events"
            payload = json.loads(event.model_dump_json())
            headers: Dict[str, str] = {}
            collector_key = os.environ.get("TUP_COLLECTOR_KEY", "")
            if collector_key:
                headers["X-Collector-Key"] = collector_key
            requests.post(url, json=payload, headers=headers, timeout=30)
        except Exception as e:
            logger.warning("Failed to send event: %s", e)
