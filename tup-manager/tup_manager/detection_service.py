import os
from typing import Any, Dict, List, Optional

from tup_manager.detection_engine import DetectionEngine
from tup_manager.injection_classifier import resolve_classifier_api_key, HF_BACKENDS
from tup_manager.prompt_segments import enrich_with_segments

from .models import IoC, LLMAssessment, TUPAlert

_REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
_DEFAULT_RULES = os.path.join(_REPO_ROOT, "tup-detection", "policies", "rules")

_engine: Optional[DetectionEngine] = None

_ALERT_FIELDS = {
    "rule_id",
    "title",
    "severity",
    "owasp_mapping",
    "mitre_atlas",
    "matched_field",
    "matched_value",
    "action",
    "timestamp",
    "behavior",
    "correlation",
    "correlated_events",
    "distinct_patterns_matched",
    "detection_source",
    "classifier_score",
    "classifier_model",
}


def get_engine() -> DetectionEngine:
    global _engine
    if _engine is None:
        rules_path = os.getenv("TUP_RULES_PATH", _DEFAULT_RULES)
        _engine = DetectionEngine(rules_path)
    return _engine


def _judge_api_key() -> Optional[str]:
    for name in ("NVIDIA_JUDGE_API_KEY",):
        value = (os.getenv(name) or "").strip()
        if value:
            return value
    return None


def _judge_explicitly_disabled() -> bool:
    return str(os.getenv("DETECTION_JUDGE_ENABLED", "auto")).lower() in ("0", "false", "no", "off")


def _sentinel_credentials_present(classifier) -> bool:
    if not classifier.enabled:
        return False
    if classifier.backend in HF_BACKENDS:
        if not resolve_classifier_api_key():
            return False
        if classifier.backend == "hf" and not (os.getenv("HF_INFERENCE_ENDPOINT") or "").strip():
            return False
        return True
    return classifier.backend == "local"


def get_detection_connectivity() -> Dict[str, Any]:
    eng = get_engine()
    clf = eng.classifier
    judge = eng.judge

    sentinel_connected = clf.enabled and clf.available
    judge_connected = bool(eng.use_judge and judge.available)

    if not clf.enabled:
        sentinel_status = "disabled"
        sentinel_message = "Sentinel L2 disabled in detection settings"
    elif sentinel_connected:
        sentinel_status = "connected"
        sentinel_message = clf.model_id or "Sentinel L2"
    elif not _sentinel_credentials_present(clf):
        sentinel_message = (
            "Sentinel (L2) not connected — set SENTINEL_API_KEY (or HF_TOKEN) "
            "and HF_INFERENCE_ENDPOINT"
        )
        sentinel_status = "not_connected"
    else:
        sentinel_status = "not_connected"
        sentinel_message = clf.init_error or "Sentinel (L2) configured but unreachable"

    if not eng.use_judge:
        judge_status = "disabled"
        judge_message = "LLM Judge L3 disabled in detection settings"
    elif judge_connected:
        judge_status = "connected"
        judge_message = getattr(judge, "model_id", None) or "LLM Judge L3"
    elif not _judge_api_key():
        judge_status = "not_connected"
        judge_message = "LLM Judge (L3) not connected — set NVIDIA_JUDGE_API_KEY"
    else:
        judge_status = "not_connected"
        judge_message = judge.init_error or "LLM Judge (L3) configured but unreachable"

    expect_sentinel = clf.enabled
    expect_judge = eng.use_judge
    if expect_sentinel and expect_judge:
        full_stack = sentinel_connected and judge_connected
    elif expect_sentinel:
        full_stack = sentinel_connected
    elif expect_judge:
        full_stack = judge_connected
    else:
        full_stack = True

    return {
        "detection_stack": "full" if full_stack else "l1_only",
        "sentinel_status": sentinel_status,
        "sentinel_message": sentinel_message,
        "sentinel_connected": sentinel_connected,
        "judge_status": judge_status,
        "judge_message": judge_message,
        "judge_connected": judge_connected,
    }


def prepare_event_dict(event: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(event)
    enrich_with_segments(out)
    return out


_SEGMENT_KEYS = (
    "prompt_segments",
    "prompt_full",
    "prompt_user",
    "prompt_context",
    "prompt_normalized",
    "prompt_variants",
)


def _dedupe_alerts(alerts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    out: List[Dict[str, Any]] = []
    for a in alerts:
        key = (a.get("rule_id"), a.get("matched_field"))
        if key in seen:
            continue
        seen.add(key)
        out.append(a)
    return out


def detect_alerts(event_dict: Dict[str, Any]) -> List[Dict[str, Any]]:
    engine = get_engine()
    alerts = engine.detect(prepare_event_dict(event_dict))

    response = (event_dict.get("response") or "").strip()
    if response:
        resp_event = dict(event_dict)
        resp_event["prompt"] = response
        for k in _SEGMENT_KEYS:
            resp_event.pop(k, None)
        resp_alerts = engine.detect(prepare_event_dict(resp_event))
        for a in resp_alerts:
            a["matched_field"] = "response"
        alerts = alerts + resp_alerts

    return _dedupe_alerts(alerts)


def _ioc_from_dict(raw: Dict[str, Any]) -> IoC:
    return IoC(
        type=raw.get("type", "unknown"),
        value=raw.get("value", ""),
        score=raw.get("score", 0.0),
        field=raw.get("field", ""),
        start=raw.get("start", 0),
        end=raw.get("end", 0),
        source=raw.get("source", "regex"),
    )


def _llm_assessment_from_raw(raw: Dict[str, Any]) -> Optional[LLMAssessment]:
    existing = raw.get("llm_assessment")
    if isinstance(existing, dict):
        return LLMAssessment(**existing)
    if "judge_risk_score" in raw:
        return LLMAssessment(
            manipulation=True,
            risk_score=raw.get("judge_risk_score", 0.0),
            category=raw.get("judge_category", "unknown"),
            model_used=raw.get("judge_model", ""),
        )
    return None


def alert_dict_to_model(raw: Dict[str, Any], event_id: str) -> TUPAlert:
    data: Dict[str, Any] = {k: raw[k] for k in _ALERT_FIELDS if k in raw and raw[k] is not None}
    data["alert_id"] = raw.get("alert_id")
    data["iocs"] = [_ioc_from_dict(i) for i in raw.get("iocs", []) or []]
    assessment = _llm_assessment_from_raw(raw)
    if assessment is not None:
        data["llm_assessment"] = assessment
    return TUPAlert(**data)


def alerts_to_models(alert_dicts: List[Dict[str, Any]], event_id: str) -> List[TUPAlert]:
    return [alert_dict_to_model(a, event_id) for a in alert_dicts]
