from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, UUID4
from datetime import datetime


# ── Model Registry ────────────────────────────────────────────────────────────

class ModelRegistryCreate(BaseModel):
    provider: str
    model_id: str
    endpoint_url: Optional[str] = None
    nickname: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = Field(default_factory=list)
    auth_type: Optional[str] = "none"
    api_key: Optional[str] = None


class ModelRegistryUpdate(BaseModel):
    provider: Optional[str] = None
    model_id: Optional[str] = None
    endpoint_url: Optional[str] = None
    nickname: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    auth_type: Optional[str] = None
    api_key: Optional[str] = None

class ToolCall(BaseModel):
    tool_name: str
    arguments: Dict[str, Any]
    output: Optional[str] = None
    error: Optional[str] = None

class IoC(BaseModel):
    type: str
    value: str
    score: float = 0.0
    field: str
    start: int = 0
    end: int = 0
    source: str = "regex"  # regex | ner | llm

class LLMAssessment(BaseModel):
    manipulation: bool = False
    pii: bool = False
    leakage: bool = False
    risk_score: float = 0.0
    category: str = "safe"
    reason: str = ""
    model_used: str = ""
    latency_ms: Optional[int] = None

class TUPAlert(BaseModel):
    alert_id: UUID4
    rule_id: str
    title: str
    severity: int = Field(ge=0, le=15)
    owasp_mapping: str
    mitre_atlas: Optional[str] = None
    matched_field: str
    matched_value: str
    action: str
    timestamp: datetime
    behavior: Optional[str] = None
    correlation: Optional[bool] = None
    correlated_events: Optional[List[str]] = None
    distinct_patterns_matched: Optional[int] = None
    detection_source: str = "regex"  # regex | ner | llm | classifier | hybrid
    iocs: List[IoC] = Field(default_factory=list)
    llm_assessment: Optional[LLMAssessment] = None
    classifier_score: Optional[float] = None
    classifier_model: Optional[str] = None

class PlaybookResult(BaseModel):
    playbook_id: str
    alert_id: str
    rule_id: str
    steps_executed: List[str]   # action names in order
    status: str                 # "completed" | "partial" | "skipped"
    executed_at: str            # UTC ISO timestamp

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
    alerts: List[TUPAlert] = Field(default_factory=list)
