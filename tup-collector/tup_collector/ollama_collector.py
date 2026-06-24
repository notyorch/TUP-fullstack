import os
import time
import uuid
import platform
import requests
import json
import threading
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional, Callable
import ollama
from .models import TUPEvent, TokenCount, Metadata, ToolCall
from .telemetry import collector_telemetry_enabled

logger = logging.getLogger("tup.ollama_collector")


class OllamaCollector:
    """Observability-only collector: monkey-patches ollama.chat, builds a TUPEvent
    post-hoc and POSTs it to the manager asynchronously. Never blocks the LLM call."""

    def __init__(self,
                 session_id: Optional[str] = None,
                 on_event: Optional[Callable[[TUPEvent], None]] = None,
                 manager_url: Optional[str] = None,
                 enable_seed: bool = False,
                 seed: int = 42):
        self.session_id = session_id or str(uuid.uuid4())
        self.collector_version = "0.1.0"
        self.on_event = on_event
        self.manager_url = manager_url
        self.host = platform.node()
        self._original_chat = None
        self.enable_seed = enable_seed
        self.seed = seed

    def _get_system_prompt(self, messages: List[Dict[str, str]]) -> Optional[str]:
        for msg in messages or []:
            if msg.get("role") == "system":
                return msg.get("content")
        return None

    def _get_user_prompt(self, messages: List[Dict[str, str]]) -> str:
        for msg in reversed(messages or []):
            if msg.get("role") == "user":
                return msg.get("content", "")
        return ""

    def _extract_tool_calls(self, response: Any) -> List[ToolCall]:
        message = response.get("message", {}) if isinstance(response, dict) else {}
        raw_tool_calls = message.get("tool_calls") if message else None
        if not raw_tool_calls:
            return []
        tcalls = []
        for tc in raw_tool_calls:
            func = tc.get("function", {})
            tcalls.append(ToolCall(
                tool_name=func.get("name", "unknown"),
                arguments=func.get("arguments", {}),
            ))
        return tcalls

    def wrap_chat(self):
        if self._original_chat is not None:
            return
        self._original_chat = ollama.chat

        def shadowed_chat(*args, **kwargs):
            model = kwargs.get("model") or (args[0] if args else "unknown")
            messages = kwargs.get("messages") or (args[1] if len(args) > 1 else [])

            if self.enable_seed:
                opts = kwargs.get("options", {})
                if isinstance(opts, dict):
                    opts["seed"] = self.seed
                    kwargs["options"] = opts

            start = time.time()
            response = self._original_chat(*args, **kwargs)
            latency_ms = int((time.time() - start) * 1000)

            try:
                event = self._create_event(model, messages, response, latency_ms)
                self._dispatch_event(event)
            except Exception as e:
                logger.warning("Error creating event: %s", e)

            return response

        ollama.chat = shadowed_chat
        return self._original_chat

    def unwrap_chat(self) -> bool:
        if self._original_chat:
            ollama.chat = self._original_chat
            self._original_chat = None
            return True
        return False

    def _dispatch_event(self, event: TUPEvent):
        if self.on_event:
            self.on_event(event)
        if self.manager_url and collector_telemetry_enabled():
            threading.Thread(target=self._send_to_manager, args=(event,), daemon=True).start()

    def _send_to_manager(self, event: TUPEvent):
        try:
            url = f"{self.manager_url.rstrip('/')}/api/v1/events"
            payload = json.loads(event.model_dump_json())
            headers = {}
            collector_key = os.environ.get("TUP_COLLECTOR_KEY", "")
            if collector_key:
                headers["X-Collector-Key"] = collector_key
            requests.post(url, json=payload, headers=headers, timeout=5)
        except Exception as e:
            logger.warning("Failed to send event: %s", e)

    def _create_event(self, model: str, messages: List[Dict[str, Any]], response: Any, latency_ms: int) -> TUPEvent:
        res_content = response.get("message", {}).get("content", "")
        res_model = response.get("model", model)
        input_tokens = response.get("prompt_eval_count", 0)
        output_tokens = response.get("eval_count", 0)

        return TUPEvent(
            event_id=uuid.uuid4(),
            session_id=uuid.UUID(self.session_id),
            timestamp=datetime.now(timezone.utc),
            source="ollama",
            model_id=res_model,
            system_prompt=self._get_system_prompt(messages),
            prompt=self._get_user_prompt(messages),
            response=res_content,
            tool_calls=self._extract_tool_calls(response),
            latency_ms=latency_ms,
            token_count=TokenCount(
                input=input_tokens,
                output=output_tokens,
                total=input_tokens + output_tokens,
            ),
            metadata=Metadata(
                framework="raw",
                collector_version=self.collector_version,
                host=self.host,
            ),
            alerts=[],
        )
