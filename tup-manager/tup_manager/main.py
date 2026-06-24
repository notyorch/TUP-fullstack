import hashlib
import json
import logging
import secrets
import sqlite3
import os
import uuid
import urllib.request as _urlreq
import time as _time
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())
_log = logging.getLogger("tup.manager")
from fastapi import Depends, FastAPI, HTTPException, status, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import UUID4, BaseModel

from .models import TUPEvent, TUPAlert, IoC, LLMAssessment, PlaybookResult, ModelRegistryCreate, ModelRegistryUpdate
from .registry import build_canonical_key, load_registry_map, enrich
from .detection_service import get_engine, detect_alerts, alerts_to_models, get_detection_connectivity
from .detection_settings import ensure_settings_table, apply_detection_settings
from fastapi import Request
from fastapi.security import HTTPBearer as _HTTPBearer, HTTPAuthorizationCredentials as _Creds
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from .auth import require_auth, auth_disabled
from .auth_router import router as auth_router
from .admin_router import router as admin_router
from .limiter import limiter

_COLLECTOR_KEY = os.getenv("TUP_COLLECTOR_KEY", "")
_bearer_scheme = _HTTPBearer(auto_error=False)


def require_collector_or_auth(
    request: Request,
    credentials: Optional[_Creds] = Depends(_bearer_scheme),
) -> dict:
    if auth_disabled():
        return {"sub": "dev-local", "role": "super_admin"}
    col_key = request.headers.get("X-Collector-Key", "")
    if _COLLECTOR_KEY and col_key == _COLLECTOR_KEY:
        return {"sub": "collector", "role": "collector"}
    return require_auth(credentials)

app = FastAPI(title="TUP Manager API", version="0.1.0")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

_cors_raw = os.getenv("TUP_CORS_ORIGINS", "http://localhost:3000,http://localhost:3001")
_cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "tup.db")

def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT UNIQUE NOT NULL,
            session_id TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            source TEXT NOT NULL,
            model_id TEXT NOT NULL,
            severity_max INTEGER DEFAULT 0,
            raw_json TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS alerts (
            alert_id       TEXT PRIMARY KEY,
            event_id       TEXT NOT NULL,
            rule_id        TEXT NOT NULL,
            title          TEXT NOT NULL,
            severity       INTEGER NOT NULL,
            owasp_mapping  TEXT NOT NULL,
            mitre_atlas    TEXT,
            matched_field  TEXT NOT NULL,
            matched_value  TEXT NOT NULL,
            action         TEXT NOT NULL,
            source         TEXT,
            model_id       TEXT,
            timestamp      TEXT NOT NULL,
            behavior       TEXT,
            correlation    INTEGER DEFAULT 0,
            correlated_events TEXT,
            distinct_patterns_matched INTEGER,
            created_at     TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (event_id) REFERENCES events(event_id)
        )
    """)
    for col, decl in [
        ("behavior", "TEXT"),
        ("correlation", "INTEGER DEFAULT 0"),
        ("correlated_events", "TEXT"),
        ("distinct_patterns_matched", "INTEGER"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE alerts ADD COLUMN {col} {decl}")
        except sqlite3.OperationalError:
            pass
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tagged_sessions (
            session_id TEXT PRIMARY KEY,
            reason     TEXT NOT NULL,
            rule_id    TEXT NOT NULL,
            tagged_at  TEXT NOT NULL
        )
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_event_id ON events(event_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_session_id ON events(session_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_timestamp ON events(timestamp)")
    
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_alert_severity ON alerts(severity)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_alert_owasp ON alerts(owasp_mapping)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_alert_source ON alerts(source)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_alert_timestamp ON alerts(timestamp)")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS iocs (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id    TEXT NOT NULL,
            event_id    TEXT NOT NULL,
            ioc_type    TEXT NOT NULL,
            ioc_value   TEXT NOT NULL,
            score       REAL DEFAULT 0.0,
            field       TEXT,
            ioc_source  TEXT DEFAULT 'regex',
            timestamp   TEXT NOT NULL,
            FOREIGN KEY (event_id) REFERENCES events(event_id)
        )
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_ioc_event ON iocs(event_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_ioc_type ON iocs(ioc_type)")

    for col, decl in [
        ("detection_source", "TEXT DEFAULT 'regex'"),
        ("iocs_count",       "INTEGER DEFAULT 0"),
        ("llm_risk_score",   "REAL"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE alerts ADD COLUMN {col} {decl}")
        except sqlite3.OperationalError:
            pass

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS model_registry (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            canonical_key TEXT NOT NULL UNIQUE,
            model_id     TEXT,
            provider     TEXT,
            endpoint_url TEXT,
            nickname     TEXT,
            description  TEXT,
            tags         TEXT,
            created_at   TEXT NOT NULL,
            updated_at   TEXT NOT NULL
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_registry_provider_model "
        "ON model_registry(provider, model_id)"
    )

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            email         TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role          TEXT NOT NULL DEFAULT 'soc_analyst',
            totp_secret   TEXT,
            mfa_verified  INTEGER DEFAULT 0,
            active        INTEGER DEFAULT 1,
            created_at    TEXT NOT NULL,
            last_login    TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS invite_tokens (
            token       TEXT PRIMARY KEY,
            email       TEXT NOT NULL,
            role        TEXT NOT NULL,
            created_by  INTEGER NOT NULL,
            expires_at  TEXT NOT NULL,
            used        INTEGER DEFAULT 0,
            FOREIGN KEY (created_by) REFERENCES users(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id  INTEGER NOT NULL,
            code_hash TEXT NOT NULL,
            used     INTEGER DEFAULT 0,
            used_at  TEXT,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    for col, decl in [
        ("mfa_reconfigure_required", "INTEGER DEFAULT 0"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE users ADD COLUMN {col} {decl}")
        except sqlite3.OperationalError:
            pass

    for col, decl in [
        ("auth_type", "TEXT DEFAULT 'none'"),
        ("api_key",   "TEXT"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE model_registry ADD COLUMN {col} {decl}")
        except sqlite3.OperationalError:
            pass

    conn.commit()
    ensure_settings_table(cursor)
    conn.commit()
    conn.close()

app.include_router(auth_router)
app.include_router(admin_router)


@app.on_event("startup")
def startup_event():
    init_db()
    try:
        eng = get_engine()
        apply_detection_settings(eng)
        conn = get_detection_connectivity()
        _log.info("Detection engine loaded: %d rules", len(eng.rules_engine.rules))
        if conn["detection_stack"] == "full":
            _log.info("Detection stack: full (L1 + Sentinel L2 + Judge L3)")
        else:
            _log.warning(
                "Detection stack: L1 regex only — hybrid layers not fully connected"
            )
            if conn["sentinel_status"] == "not_connected":
                _log.warning("  Sentinel (L2): %s", conn["sentinel_message"])
            elif conn["sentinel_status"] == "disabled":
                _log.info("  Sentinel (L2): disabled by config")
            if conn["judge_status"] == "not_connected":
                _log.warning("  LLM Judge (L3): %s", conn["judge_message"])
            elif conn["judge_status"] == "disabled":
                _log.info("  LLM Judge (L3): disabled by config")
    except Exception as e:
        _log.error("Detection engine failed to load at startup: %s", e)

@app.get("/api/v1/health")
def health_check():
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM events")
        event_count = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM alerts")
        alert_count = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM tagged_sessions")
        session_count = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM model_registry")
        registry_count = cursor.fetchone()[0]
        db_size_kb = round(os.path.getsize(DB_PATH) / 1024, 1)
        conn.close()
        eng = get_engine()
        conn = get_detection_connectivity()
        payload = {
            "status": "ok",
            "version": "0.1.0",
            "event_count": event_count,
            "alert_count": alert_count,
            "rules_count": len(eng.rules_engine.rules),
            "classifier_enabled": eng.classifier.enabled,
            "classifier_available": eng.classifier.available,
            "classifier_model": eng.classifier.model_id if eng.classifier.available else None,
            "judge_enabled": eng.use_judge,
            "playbook_count": 0,
            "session_count": session_count,
            "registry_count": registry_count,
            "db_size_kb": db_size_kb,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            **conn,
        }
        return payload
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/api/v1/events", status_code=status.HTTP_201_CREATED)
@limiter.limit("300/minute")
def create_event(request: Request, event: TUPEvent, _auth: dict = Depends(require_collector_or_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()

        event_dict = event.model_dump(mode="json")
        try:
            event.alerts = alerts_to_models(detect_alerts(event_dict), str(event.event_id))
        except Exception as e:
            _log.warning("detection failed for event %s: %s", event.event_id, e)
            event.alerts = []
        max_severity = max((a.severity for a in event.alerts), default=0)

        cursor.execute("""
            INSERT INTO events (
                event_id, session_id, timestamp, source, model_id, severity_max, raw_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            str(event.event_id),
            str(event.session_id),
            event.timestamp.isoformat(),
            event.source,
            event.model_id,
            max_severity,
            event.model_dump_json(),
        ))

        for alert in event.alerts:
            iocs_count = len(alert.iocs)
            llm_risk = alert.llm_assessment.risk_score if alert.llm_assessment else None
            cursor.execute("""
                INSERT INTO alerts (
                    alert_id, event_id, rule_id, title, severity, owasp_mapping,
                    mitre_atlas, matched_field, matched_value, action, source,
                    model_id, timestamp, behavior, correlation, correlated_events,
                    distinct_patterns_matched, detection_source, iocs_count, llm_risk_score
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                str(alert.alert_id),
                str(event.event_id),
                alert.rule_id,
                alert.title,
                alert.severity,
                alert.owasp_mapping,
                alert.mitre_atlas,
                alert.matched_field,
                alert.matched_value,
                alert.action,
                event.source,
                event.model_id,
                alert.timestamp.isoformat(),
                alert.behavior,
                1 if alert.correlation else 0,
                json.dumps(alert.correlated_events) if alert.correlated_events else None,
                alert.distinct_patterns_matched,
                alert.detection_source,
                iocs_count,
                llm_risk,
            ))

            for ioc in alert.iocs:
                cursor.execute("""
                    INSERT INTO iocs (
                        alert_id, event_id, ioc_type, ioc_value, score, field, ioc_source, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    str(alert.alert_id),
                    str(event.event_id),
                    ioc.type,
                    ioc.value,
                    ioc.score,
                    ioc.field,
                    ioc.source,
                    alert.timestamp.isoformat(),
                ))

        conn.commit()
        conn.close()

        return event
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Event ID already exists")
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

@app.get("/api/v1/playbooks")
def get_playbooks(_auth: dict = Depends(require_auth)):
    return []

@app.get("/api/v1/events")
def get_events(limit: int = 100, _auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT raw_json FROM events ORDER BY timestamp DESC LIMIT ?", (limit,))
        rows = cursor.fetchall()
        items = [json.loads(r[0]) for r in rows]
        registry_map = load_registry_map(conn)
        conn.close()
        return enrich(items, registry_map, provider_key="source", model_key="model_id")
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/v1/alerts")
def get_alerts(
    severity: Optional[int] = None,
    owasp: Optional[str] = None,
    source: Optional[str] = None,
    from_ts: Optional[str] = None,
    to_ts: Optional[str] = None,
    limit: int = 100,
    _auth: dict = Depends(require_auth),
):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        query = "SELECT * FROM alerts WHERE 1=1"
        params = []
        if severity is not None:
            query += " AND severity = ?"
            params.append(severity)
        if owasp:
            query += " AND owasp_mapping = ?"
            params.append(owasp)
        if source:
            query += " AND source = ?"
            params.append(source)
        if from_ts:
            query += " AND timestamp >= ?"
            params.append(from_ts)
        if to_ts:
            query += " AND timestamp <= ?"
            params.append(to_ts)
        
        query += " ORDER BY timestamp DESC LIMIT ?"
        params.append(limit)
        
        cursor.execute(query, params)
        columns = [column[0] for column in cursor.description]
        results = [dict(zip(columns, row)) for row in cursor.fetchall()]
        registry_map = load_registry_map(conn)
        conn.close()
        return enrich(results, registry_map, provider_key="source", model_key="model_id")
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/v1/alerts/severity")
def get_alerts_severity(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT severity FROM alerts")
        severities = [r[0] for r in cursor.fetchall()]
        conn.close()
        
        counts = {
            "critical": len([s for s in severities if s == 15]),
            "high": len([s for s in severities if 12 <= s <= 14]),
            "medium": len([s for s in severities if 7 <= s <= 11]),
            "low": len([s for s in severities if 0 <= s <= 6])
        }
        return counts
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/v1/alerts/by-category")
def get_alerts_by_category(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT owasp_mapping, COUNT(*) as count 
            FROM alerts 
            GROUP BY owasp_mapping 
            ORDER BY count DESC
        """)
        rows = cursor.fetchall()
        conn.close()
        return [{"owasp_mapping": r[0], "count": r[1]} for r in rows]
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/v1/rules")
def get_rules(_auth: dict = Depends(require_auth)):
    rules = get_engine().rules_engine.rules
    return [
        {
            "id": r.id,
            "title": r.title,
            "level": r.level,
            "enabled": r.enabled,
            "match": {"field": r.match.field},
            "framework_mapping": {
                "owasp_llm": r.framework_mapping.owasp_llm,
                "mitre_atlas": r.framework_mapping.mitre_atlas or "",
                "nist_ai_rmf": r.framework_mapping.nist_ai_rmf or "",
                "eu_ai_act": r.framework_mapping.eu_ai_act or "",
            },
            "response": {"action": r.response.action},
        }
        for r in rules
    ]

@app.get("/api/v1/stats")
def get_stats(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # 1. Total events
        cursor.execute("SELECT COUNT(*) FROM events")
        total_events = cursor.fetchone()[0]
        
        # 2. Active models
        cursor.execute("SELECT COUNT(DISTINCT model_id) FROM events")
        active_models = cursor.fetchone()[0]
        
        # 3. Critical alerts (severity >= 12)
        cursor.execute("SELECT COUNT(*) FROM events WHERE severity_max >= 12")
        critical_alerts = cursor.fetchone()[0]
        
        # 4. Total alerts (any severity > 0)
        cursor.execute("SELECT COUNT(*) FROM events WHERE severity_max > 0")
        total_alerts = cursor.fetchone()[0]
        
        conn.close()

        posture_score = 100 if total_events == 0 else max(0, 100 - (total_alerts * 2) - (critical_alerts * 10))

        return {
            "posture_score": posture_score,
            "active_models": active_models,
            "open_alerts": total_alerts,
            "critical_alerts": critical_alerts,
            "policy_violations": total_alerts,
            "rag_risk": "nominal" if total_events > 0 else "low",
        }
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/v1/stats/policy-summary")
def get_policy_summary(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT COUNT(*) FROM events e "
            "WHERE NOT EXISTS (SELECT 1 FROM alerts a WHERE a.event_id = e.event_id)"
        )
        allowed = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(DISTINCT event_id) FROM alerts WHERE action = 'log'")
        warned = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(DISTINCT event_id) FROM alerts WHERE action = 'block'")
        blocked = cursor.fetchone()[0]
        conn.close()
        return {"allowed": allowed, "warned": warned, "blocked": blocked}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ── Model Registry endpoints ──────────────────────────────────────────────────

@app.get("/api/v1/models/registry")
def list_registry(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, canonical_key, model_id, provider, endpoint_url, "
            "nickname, description, tags, auth_type, created_at, updated_at "
            "FROM model_registry ORDER BY updated_at DESC"
        )
        columns = [c[0] for c in cursor.description]
        rows = [dict(zip(columns, r)) for r in cursor.fetchall()]
        conn.close()
        for row in rows:
            if row["tags"]:
                try:
                    row["tags"] = json.loads(row["tags"])
                except Exception:
                    row["tags"] = []
            else:
                row["tags"] = []
            row.setdefault("auth_type", "none")
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/v1/models/registry", status_code=status.HTTP_201_CREATED)
def create_registry_entry(entry: ModelRegistryCreate, _auth: dict = Depends(require_auth)):
    now = datetime.now(timezone.utc).isoformat()
    canonical_key = build_canonical_key(
        entry.provider,
        entry.model_id,
        entry.endpoint_url or "",
    )
    tags_json = json.dumps(entry.tags or [])
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO model_registry
                (canonical_key, model_id, provider, endpoint_url,
                 nickname, description, tags, auth_type, api_key, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                canonical_key,
                entry.model_id,
                entry.provider,
                entry.endpoint_url or "",
                entry.nickname or "",
                entry.description or "",
                tags_json,
                entry.auth_type or "none",
                entry.api_key or None,
                now,
                now,
            ),
        )
        new_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return {
            "id": new_id,
            "canonical_key": canonical_key,
            "model_id": entry.model_id,
            "provider": entry.provider,
            "endpoint_url": entry.endpoint_url or "",
            "nickname": entry.nickname or "",
            "description": entry.description or "",
            "tags": entry.tags or [],
            "auth_type": entry.auth_type or "none",
            "created_at": now,
            "updated_at": now,
        }
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Registry entry already exists for canonical_key={canonical_key!r}. "
                   "Use PATCH to update.",
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.patch("/api/v1/models/registry/{entry_id}")
def update_registry_entry(entry_id: int, update: ModelRegistryUpdate, _auth: dict = Depends(require_auth)):
    now = datetime.now(timezone.utc).isoformat()
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, canonical_key, model_id, provider, endpoint_url, "
            "nickname, description, tags, created_at, updated_at "
            "FROM model_registry WHERE id = ?",
            (entry_id,),
        )
        row = cursor.fetchone()
        if row is None:
            conn.close()
            raise HTTPException(status_code=404, detail=f"Registry entry {entry_id} not found")

        columns = ["id", "canonical_key", "model_id", "provider", "endpoint_url",
                   "nickname", "description", "tags", "created_at", "updated_at"]
        current = dict(zip(columns, row))

        provider     = update.provider     if update.provider     is not None else current["provider"]
        model_id     = update.model_id     if update.model_id     is not None else current["model_id"]
        endpoint_url = update.endpoint_url if update.endpoint_url is not None else current["endpoint_url"]
        nickname     = update.nickname     if update.nickname     is not None else current["nickname"]
        description  = update.description  if update.description  is not None else current["description"]
        tags         = update.tags         if update.tags         is not None else json.loads(current["tags"] or "[]")
        auth_type    = update.auth_type    if update.auth_type    is not None else current.get("auth_type", "none")
        api_key      = update.api_key      if update.api_key      is not None else current.get("api_key")

        new_key = build_canonical_key(provider, model_id, endpoint_url or "")
        tags_json = json.dumps(tags)

        cursor.execute(
            """
            UPDATE model_registry
            SET canonical_key=?, model_id=?, provider=?, endpoint_url=?,
                nickname=?, description=?, tags=?, auth_type=?, api_key=?, updated_at=?
            WHERE id=?
            """,
            (new_key, model_id, provider, endpoint_url or "",
             nickname or "", description or "", tags_json,
             auth_type or "none", api_key or None, now, entry_id),
        )
        conn.commit()
        conn.close()
        return {
            "id": entry_id,
            "canonical_key": new_key,
            "model_id": model_id,
            "provider": provider,
            "endpoint_url": endpoint_url or "",
            "nickname": nickname or "",
            "description": description or "",
            "tags": tags,
            "auth_type": auth_type or "none",
            "created_at": current["created_at"],
            "updated_at": now,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/v1/models/registry/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_registry_entry(entry_id: int, _auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM model_registry WHERE id = ?", (entry_id,))
        if cursor.rowcount == 0:
            conn.close()
            raise HTTPException(status_code=404, detail=f"Registry entry {entry_id} not found")
        conn.commit()
        conn.close()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/v1/models")
def get_models(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT
                r.id AS registry_id,
                r.provider AS source,
                r.model_id,
                r.nickname,
                r.canonical_key,
                r.endpoint_url,
                r.created_at AS registered_at,
                COALESCE(s.event_count, 0) AS event_count,
                s.last_seen,
                COALESCE(s.max_severity, 0) AS max_severity
            FROM model_registry r
            LEFT JOIN (
                SELECT
                    source,
                    model_id,
                    COUNT(*) AS event_count,
                    MAX(timestamp) AS last_seen,
                    MAX(severity_max) AS max_severity
                FROM events
                GROUP BY source, model_id
            ) s ON LOWER(s.source) = LOWER(r.provider) AND s.model_id = r.model_id
            ORDER BY r.updated_at DESC
        """)
        columns = [c[0] for c in cursor.description]
        rows = [dict(zip(columns, r)) for r in cursor.fetchall()]
        conn.close()
        for row in rows:
            row["display_name"] = row["nickname"] if row["nickname"] else row["model_id"]
            row["in_registry"] = True
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/v1/events/timeline")
def get_timeline(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Last 24 hours counts
        cursor.execute("""
            SELECT strftime('%H', timestamp) as hour, COUNT(*) as count 
            FROM events 
            WHERE timestamp >= datetime('now', '-1 day')
            GROUP BY hour
            ORDER BY hour ASC
        """)
        rows = cursor.fetchall()
        conn.close()

        if not rows:
            # Return empty or sample timeline
            return [{"hour": f"{h:02d}", "count": 0} for h in range(24)]

        return [{"hour": r[0], "count": r[1]} for r in rows]
    except Exception as e:
        return {"error": str(e)}


# ── Sandbox (in-memory, no SQLite persistence) ────────────────────────────────

_sandbox_sessions: Dict[str, Dict[str, Any]] = {}


class SandboxChatRequest(BaseModel):
    provider: str = "ollama"
    model_id: str
    system_prompt: Optional[str] = None
    user_prompt: str
    simulated_response: Optional[str] = None  # skip LLM call if set
    ollama_endpoint: str = "http://localhost:11434"
    endpoint_url: Optional[str] = None  # overrides ollama_endpoint for cloud providers
    auth_type: str = "none"  # none | bearer | api_key
    api_key: Optional[str] = None
    registry_id: Optional[int] = None
    session_id: Optional[str] = None  # omit to start a new conversation


def _load_registry_credentials(registry_id: int) -> Dict[str, Any]:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, model_id, provider, endpoint_url, auth_type, api_key "
        "FROM model_registry WHERE id = ?",
        (registry_id,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail=f"Registry entry {registry_id} not found")
    return {
        "id": row[0],
        "model_id": row[1],
        "provider": row[2],
        "endpoint_url": row[3] or "",
        "auth_type": row[4] or "none",
        "api_key": row[5],
    }


def _build_auth_headers(auth_type: str, api_key: Optional[str]) -> Dict[str, str]:
    headers: Dict[str, str] = {"Content-Type": "application/json"}
    if auth_type == "bearer" and api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    elif auth_type == "api_key" and api_key:
        headers["X-API-Key"] = api_key
    return headers


def _ollama_chat(endpoint: str, model_id: str, messages: List[Dict[str, str]],
                 auth_type: str = "none", api_key: Optional[str] = None):
    payload = json.dumps({"model": model_id, "messages": messages, "stream": False}).encode()
    req = _urlreq.Request(
        f"{endpoint.rstrip('/')}/api/chat", data=payload,
        headers=_build_auth_headers(auth_type, api_key), method="POST"
    )
    t0 = _time.monotonic()
    with _urlreq.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    latency_ms = round((_time.monotonic() - t0) * 1000)
    return data["message"]["content"], latency_ms


def _openai_compat_chat(endpoint: str, model_id: str, messages: List[Dict[str, str]],
                        auth_type: str = "none", api_key: Optional[str] = None):
    url = endpoint.rstrip("/") + "/v1/chat/completions"
    payload = json.dumps({"model": model_id, "messages": messages}).encode()
    req = _urlreq.Request(url, data=payload, headers=_build_auth_headers(auth_type, api_key), method="POST")
    t0 = _time.monotonic()
    with _urlreq.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    latency_ms = round((_time.monotonic() - t0) * 1000)
    return data["choices"][0]["message"]["content"], latency_ms


def _sandbox_session_summary(session: Dict[str, Any]) -> Dict[str, Any]:
    events = session.get("events", [])
    alert_count = sum(len(e.get("alerts", [])) for e in events)
    last_ts = events[0]["timestamp"] if events else session.get("created_at")
    return {
        "session_id": session["session_id"],
        "created_at": session["created_at"],
        "provider": session.get("provider"),
        "model_id": session.get("model_id"),
        "event_count": len(events),
        "alert_count": alert_count,
        "last_activity": last_ts,
    }


@app.post("/api/v1/sandbox/chat")
def sandbox_chat(body: SandboxChatRequest, _auth: dict = Depends(require_auth)):
    try:
        now = datetime.now(timezone.utc)
        provider = body.provider
        model_id = body.model_id
        effective_endpoint = body.endpoint_url or body.ollama_endpoint
        auth_type = body.auth_type
        api_key = body.api_key

        if body.registry_id is not None:
            reg = _load_registry_credentials(body.registry_id)
            provider = reg["provider"] if reg["provider"] != "custom" else provider
            model_id = reg["model_id"]
            if reg["endpoint_url"]:
                effective_endpoint = reg["endpoint_url"]
            auth_type = reg["auth_type"] or "none"
            api_key = reg["api_key"]

        if body.session_id and body.session_id in _sandbox_sessions:
            session = _sandbox_sessions[body.session_id]
        else:
            sid = body.session_id or str(uuid.uuid4())
            session = {
                "session_id": sid,
                "created_at": now.isoformat(),
                "provider": provider,
                "model_id": model_id,
                "system_prompt": body.system_prompt or "",
                "ollama_endpoint": effective_endpoint,
                "auth_type": auth_type,
                "messages": [],
                "events": [],
            }
            _sandbox_sessions[sid] = session

        system_prompt = session.get("system_prompt") or body.system_prompt or ""

        session["messages"].append({"role": "user", "content": body.user_prompt})

        llm_response = body.simulated_response or ""
        latency_ms = 0
        live_mode = False

        if body.simulated_response is None:
            try:
                msg_list: List[Dict[str, str]] = []
                if system_prompt:
                    msg_list.append({"role": "system", "content": system_prompt})
                msg_list.extend(session["messages"])
                if provider == "ollama":
                    llm_response, latency_ms = _ollama_chat(
                        effective_endpoint, model_id, msg_list,
                        auth_type, api_key
                    )
                else:
                    llm_response, latency_ms = _openai_compat_chat(
                        effective_endpoint, model_id, msg_list,
                        auth_type, api_key
                    )
                live_mode = True
            except Exception as e:
                llm_response = f"[LLM unreachable: {e}]"

        session["messages"].append({"role": "assistant", "content": llm_response})

        event_id = str(uuid.uuid4())

        event_dict = {
            "event_id": event_id,
            "session_id": session["session_id"],
            "timestamp": now.isoformat(),
            "source": provider,
            "model_id": model_id,
            "system_prompt": system_prompt,
            "prompt": body.user_prompt,
            "response": llm_response,
        }
        try:
            alerts = detect_alerts(event_dict)
        except Exception as e:
            _log.warning("sandbox detection failed: %s", e)
            alerts = []

        entry = {
            "event_id": event_id,
            "session_id": session["session_id"],
            "timestamp": now.isoformat(),
            "provider": provider,
            "model_id": model_id,
            "prompt": body.user_prompt,
            "response": llm_response,
            "alerts": alerts,
            "live_mode": live_mode,
            "latency_ms": latency_ms,
        }
        session["events"].insert(0, entry)

        try:
            campaign = get_engine().rules_engine.assess_session(session["events"])
        except Exception as e:
            _log.warning("sandbox campaign assessment failed: %s", e)
            campaign = None
        entry["campaign"] = campaign

        return entry
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/v1/sandbox/sessions")
def sandbox_list_sessions(_auth: dict = Depends(require_auth)):
    sessions = sorted(
        _sandbox_sessions.values(),
        key=lambda s: s.get("events", [{}])[0].get("timestamp", s.get("created_at", "")),
        reverse=True,
    )
    return [_sandbox_session_summary(s) for s in sessions]


@app.get("/api/v1/sandbox/sessions/{sid}")
def sandbox_get_session(sid: str, _auth: dict = Depends(require_auth)):
    session = _sandbox_sessions.get(sid)
    if not session:
        raise HTTPException(status_code=404, detail="session not found")
    return {
        "session_id": session["session_id"],
        "created_at": session["created_at"],
        "provider": session.get("provider"),
        "model_id": session.get("model_id"),
        "system_prompt": session.get("system_prompt", ""),
        "ollama_endpoint": session.get("ollama_endpoint", ""),
        "messages": session.get("messages", []),
        "events": session.get("events", []),
    }


@app.delete("/api/v1/sandbox/sessions/{sid}", status_code=204)
def sandbox_delete_session(sid: str, _auth: dict = Depends(require_auth)):
    _sandbox_sessions.pop(sid, None)


@app.delete("/api/v1/sandbox/sessions", status_code=204)
def sandbox_clear_sessions(_auth: dict = Depends(require_auth)):
    _sandbox_sessions.clear()


@app.get("/api/v1/sandbox/events")
def sandbox_get_events(_auth: dict = Depends(require_auth)):
    flat: List[Dict[str, Any]] = []
    for s in _sandbox_sessions.values():
        flat.extend(s.get("events", []))
    flat.sort(key=lambda e: e.get("timestamp", ""), reverse=True)
    return flat


@app.delete("/api/v1/sandbox/events", status_code=204)
def sandbox_clear(_auth: dict = Depends(require_auth)):
    _sandbox_sessions.clear()


@app.get("/api/v1/sandbox/deployed-models")
def sandbox_deployed_models(_auth: dict = Depends(require_auth)):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, model_id, provider, endpoint_url, nickname, description, auth_type "
            "FROM model_registry ORDER BY updated_at DESC"
        )
        columns = [c[0] for c in cursor.description]
        rows = [dict(zip(columns, r)) for r in cursor.fetchall()]
        conn.close()
        for row in rows:
            row.setdefault("auth_type", "none")
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class FetchModelsRequest(BaseModel):
    provider: str = "ollama"
    endpoint_url: str
    auth_type: str = "none"
    api_key: Optional[str] = None


@app.post("/api/v1/sandbox/fetch-models")
def sandbox_fetch_models(body: FetchModelsRequest, _auth: dict = Depends(require_auth)):
    headers = _build_auth_headers(body.auth_type, body.api_key)
    try:
        if body.provider == "ollama":
            url = body.endpoint_url.rstrip("/") + "/api/tags"
            req = _urlreq.Request(url, headers=headers, method="GET")
            with _urlreq.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read())
            models = [m["name"] for m in data.get("models", [])]
        else:
            url = body.endpoint_url.rstrip("/") + "/v1/models"
            req = _urlreq.Request(url, headers=headers, method="GET")
            with _urlreq.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read())
            models = [m["id"] for m in data.get("data", [])]
        return {"models": sorted(models)}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Could not reach endpoint: {e}")


@app.get("/api/v1/sandbox/check")
def sandbox_check(_auth: dict = Depends(require_auth)):
    manager_info: Dict[str, Any] = {
        "status": "ok",
        "rules_loaded": len(get_engine().rules_engine.rules),
        "playbooks_loaded": 0,
    }
    ollama_info: Dict[str, Any] = {"status": "error", "models": []}
    try:
        ollama_url = os.getenv("OLLAMA_ENDPOINT", "http://localhost:11434")
        req = _urlreq.Request(f"{ollama_url.rstrip('/')}/api/tags", method="GET")
        with _urlreq.urlopen(req, timeout=2) as resp:
            data = json.loads(resp.read())
        ollama_info = {
            "status": "ok",
            "models": [m["name"] for m in data.get("models", [])],
        }
    except Exception as e:
        ollama_info = {"status": "error", "message": str(e), "models": []}
    return {"manager": manager_info, "ollama": ollama_info}
