import os
import sqlite3
from typing import Any, Dict, Optional

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "tup.db")

_SENTINEL_KEY = "sentinel_enabled"
_JUDGE_KEY = "judge_enabled"


def _env_bool(name: str, default: str = "true") -> bool:
    return str(os.getenv(name, default)).lower() in ("1", "true", "yes", "on")


def _env_judge_default() -> bool:
    raw = str(os.getenv("DETECTION_JUDGE_ENABLED", "auto")).lower()
    if raw in ("0", "false", "no", "off"):
        return False
    return True


def ensure_settings_table(cursor: sqlite3.Cursor) -> None:
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS system_settings (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """
    )
    defaults = {
        _SENTINEL_KEY: "true" if _env_bool("INJECTION_CLASSIFIER_ENABLED", "true") else "false",
        _JUDGE_KEY: "true" if _env_judge_default() else "false",
    }
    for key, value in defaults.items():
        cursor.execute(
            "INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)",
            (key, value),
        )


def _parse_bool(value: str) -> bool:
    return str(value).lower() in ("1", "true", "yes", "on")


def _read_settings(conn: sqlite3.Connection) -> Dict[str, bool]:
    cursor = conn.cursor()
    ensure_settings_table(cursor)
    conn.commit()
    cursor.execute("SELECT key, value FROM system_settings WHERE key IN (?, ?)", (_SENTINEL_KEY, _JUDGE_KEY))
    rows = {k: v for k, v in cursor.fetchall()}
    return {
        "sentinel_enabled": _parse_bool(rows.get(_SENTINEL_KEY, "true")),
        "judge_enabled": _parse_bool(rows.get(_JUDGE_KEY, "true")),
    }


def get_detection_settings() -> Dict[str, bool]:
    conn = sqlite3.connect(DB_PATH)
    try:
        return _read_settings(conn)
    finally:
        conn.close()


def update_detection_settings(
    *,
    sentinel_enabled: Optional[bool] = None,
    judge_enabled: Optional[bool] = None,
) -> Dict[str, bool]:
    conn = sqlite3.connect(DB_PATH)
    try:
        current = _read_settings(conn)
        if sentinel_enabled is not None:
            current["sentinel_enabled"] = sentinel_enabled
        if judge_enabled is not None:
            current["judge_enabled"] = judge_enabled
        cursor = conn.cursor()
        cursor.execute(
            "INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)",
            (_SENTINEL_KEY, "true" if current["sentinel_enabled"] else "false"),
        )
        cursor.execute(
            "INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)",
            (_JUDGE_KEY, "true" if current["judge_enabled"] else "false"),
        )
        conn.commit()
        return current
    finally:
        conn.close()


def apply_detection_settings(engine: Any) -> Dict[str, bool]:
    settings = get_detection_settings()
    engine.classifier.enabled = settings["sentinel_enabled"]
    engine.use_judge = settings["judge_enabled"]
    return settings
