"""Event models — kept in sync with tup-manager/tup_manager/models.py (TUPEvent contract)."""
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, UUID4
from datetime import datetime


class ToolCall(BaseModel):
    tool_name: str
    arguments: Dict[str, Any]
    output: Optional[str] = None
    error: Optional[str] = None


class TokenCount(BaseModel):
    input: int = Field(ge=0)
    output: int = Field(ge=0)
    total: int = Field(ge=0)


class Metadata(BaseModel):
    framework: Optional[str] = None
    collector_version: str
    host: Optional[str] = None


class TUPEvent(BaseModel):
    event_id: UUID4
    session_id: UUID4
    timestamp: datetime
    source: str
    model_id: str
    system_prompt: Optional[str] = None
    prompt: str
    response: str
    tool_calls: List[ToolCall] = Field(default_factory=list)
    latency_ms: int = Field(ge=0)
    token_count: TokenCount
    metadata: Metadata
    alerts: List[Any] = Field(default_factory=list)
