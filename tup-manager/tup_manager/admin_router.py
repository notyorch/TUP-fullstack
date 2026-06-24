import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

import sqlite3
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from .auth import require_role
from .detection_settings import get_detection_settings, update_detection_settings, apply_detection_settings
from .detection_service import get_engine, get_detection_connectivity

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "tup.db")
DASHBOARD_URL = os.getenv("TUP_DASHBOARD_URL", "http://localhost:3000")
INVITE_EXPIRE_HOURS = 48

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

_super_admin = require_role("super_admin")


def _get_conn():
    return sqlite3.connect(DB_PATH)


class RoleUpdate(BaseModel):
    role: Literal["detection_engineer", "soc_analyst", "viewer"]


class InviteCreate(BaseModel):
    email: str
    role: Literal["detection_engineer", "soc_analyst", "viewer"]


class DetectionSettingsUpdate(BaseModel):
    sentinel_enabled: bool | None = None
    judge_enabled: bool | None = None


@router.get("/users")
def list_users(payload: dict = Depends(_super_admin)):
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, email, role, active, created_at, last_login FROM users ORDER BY created_at ASC"
    )
    columns = ["id", "email", "role", "active", "created_at", "last_login"]
    rows = [dict(zip(columns, r)) for r in cursor.fetchall()]
    conn.close()
    return rows


@router.patch("/users/{user_id}/role")
def update_user_role(user_id: int, body: RoleUpdate, payload: dict = Depends(_super_admin)):
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT id, role FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    if row[1] == "super_admin":
        conn.close()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot change super_admin role")
    cursor.execute("UPDATE users SET role = ? WHERE id = ?", (body.role, user_id))
    conn.commit()
    conn.close()
    return {"id": user_id, "role": body.role}


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_user(user_id: int, payload: dict = Depends(_super_admin)):
    requesting_id = payload.get("user_id")
    if user_id == requesting_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate yourself")
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT id, role FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    if row[1] == "super_admin":
        conn.close()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot deactivate super_admin")
    cursor.execute("UPDATE users SET active = 0 WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()


@router.post("/invites", status_code=status.HTTP_201_CREATED)
def create_invite(body: InviteCreate, payload: dict = Depends(_super_admin)):
    created_by = payload.get("user_id")
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + timedelta(hours=INVITE_EXPIRE_HOURS)).isoformat()

    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO invite_tokens (token, email, role, created_by, expires_at, used) VALUES (?, ?, ?, ?, ?, 0)",
        (token, body.email, body.role, created_by, expires_at),
    )
    conn.commit()
    conn.close()

    invite_url = f"{DASHBOARD_URL}/invite/{token}"
    return {"invite_token": token, "invite_url": invite_url, "expires_at": expires_at}


@router.get("/invites")
def list_invites(payload: dict = Depends(_super_admin)):
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT token, email, role, expires_at FROM invite_tokens WHERE used = 0 AND expires_at > ? ORDER BY expires_at ASC",
        (now_iso,),
    )
    columns = ["token", "email", "role", "expires_at"]
    rows = [dict(zip(columns, r)) for r in cursor.fetchall()]
    conn.close()
    return rows


@router.delete("/invites/{token}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(token: str, payload: dict = Depends(_super_admin)):
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM invite_tokens WHERE token = ?", (token,))
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Invite not found")
    conn.commit()
    conn.close()


_TELEMETRY_TABLES = ("iocs", "alerts", "events", "tagged_sessions")


@router.post("/purge-telemetry")
def purge_telemetry(payload: dict = Depends(_super_admin)):
    conn = _get_conn()
    cursor = conn.cursor()
    deleted = {}
    for table in _TELEMETRY_TABLES:
        cursor.execute(f"SELECT COUNT(*) FROM {table}")
        deleted[table] = cursor.fetchone()[0]
        cursor.execute(f"DELETE FROM {table}")
    conn.commit()
    conn.close()
    return {"deleted": deleted, "kept": ["users", "invite_tokens", "mfa_recovery_codes", "model_registry"]}


@router.get("/detection-settings")
def read_detection_settings(payload: dict = Depends(_super_admin)):
    settings = get_detection_settings()
    connectivity = get_detection_connectivity()
    return {
        **settings,
        "sentinel_connected": connectivity["sentinel_connected"],
        "sentinel_message": connectivity["sentinel_message"],
        "judge_connected": connectivity["judge_connected"],
        "judge_message": connectivity["judge_message"],
        "detection_stack": connectivity["detection_stack"],
    }


@router.patch("/detection-settings")
def patch_detection_settings(body: DetectionSettingsUpdate, payload: dict = Depends(_super_admin)):
    settings = update_detection_settings(
        sentinel_enabled=body.sentinel_enabled,
        judge_enabled=body.judge_enabled,
    )
    apply_detection_settings(get_engine())
    connectivity = get_detection_connectivity()
    return {
        **settings,
        "sentinel_connected": connectivity["sentinel_connected"],
        "sentinel_message": connectivity["sentinel_message"],
        "judge_connected": connectivity["judge_connected"],
        "judge_message": connectivity["judge_message"],
        "detection_stack": connectivity["detection_stack"],
    }
