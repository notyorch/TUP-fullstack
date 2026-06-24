import hashlib
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from jose import JWTError, jwt
from pydantic import BaseModel, EmailStr, field_validator

from .limiter import limiter
from .auth import (
    JWT_ALGORITHM,
    JWT_SECRET,
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_totp_secret,
    get_totp_uri,
    hash_password,
    require_auth,
    verify_password,
    verify_totp,
)

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "tup.db")
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("TUP_REFRESH_TOKEN_EXPIRE_DAYS", "7"))

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _get_conn():
    return sqlite3.connect(DB_PATH)


def _generate_recovery_codes(n: int = 10) -> list[str]:
    return [
        "-".join([secrets.token_hex(2).upper() for _ in range(4)])
        for _ in range(n)
    ]


def _hash_recovery_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def _store_recovery_codes(cursor, user_id: int, codes: list[str]):
    cursor.execute("DELETE FROM mfa_recovery_codes WHERE user_id = ?", (user_id,))
    cursor.executemany(
        "INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES (?, ?)",
        [(user_id, _hash_recovery_code(c)) for c in codes],
    )


def _set_refresh_cookie(response: Response, token: str):
    response.set_cookie(
        key="tup_refresh",
        value=token,
        httponly=True,
        samesite="strict",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )


class SetupBody(BaseModel):
    email: str
    password: str

    @field_validator("password")
    @classmethod
    def password_length(cls, v: str) -> str:
        if len(v) < 16:
            raise ValueError("Password must be at least 16 characters")
        return v


class SetupVerifyBody(BaseModel):
    setup_token: str
    totp_code: str


class LoginBody(BaseModel):
    email: str
    password: str


class MfaVerifyBody(BaseModel):
    temp_token: str
    totp_code: str


class RecoveryLoginBody(BaseModel):
    temp_token: str
    recovery_code: str


class MfaRegenerateVerifyBody(BaseModel):
    setup_token: str
    totp_code: str


class InviteAcceptBody(BaseModel):
    invite_token: str
    password: str

    @field_validator("password")
    @classmethod
    def password_length(cls, v: str) -> str:
        if len(v) < 16:
            raise ValueError("Password must be at least 16 characters")
        return v


@router.get("/setup/status")
def setup_status():
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM users")
    count = cursor.fetchone()[0]
    conn.close()
    return {"needs_setup": count == 0}


@router.post("/setup")
def setup(body: SetupBody):
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] > 0:
        conn.close()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Platform already configured")

    totp_secret = generate_totp_secret()
    totp_uri = get_totp_uri(totp_secret, body.email)
    password_hash = hash_password(body.password)
    now = datetime.now(timezone.utc).isoformat()

    cursor.execute(
        "INSERT INTO users (email, password_hash, role, totp_secret, mfa_verified, active, created_at) "
        "VALUES (?, ?, 'super_admin', ?, 0, 1, ?)",
        (body.email, password_hash, totp_secret, now),
    )
    conn.commit()
    conn.close()

    setup_token = jwt.encode(
        {
            "sub": body.email,
            "type": "mfa_setup",
            "exp": datetime.now(timezone.utc).replace(microsecond=0).timestamp() + 600,
        },
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )
    return {"totp_secret": totp_secret, "totp_uri": totp_uri, "setup_token": setup_token}


@router.post("/setup/verify-mfa")
def setup_verify_mfa(body: SetupVerifyBody, response: Response):
    try:
        payload = jwt.decode(body.setup_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid setup token")
    if payload.get("type") != "mfa_setup":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    email = payload["sub"]
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT id, totp_secret FROM users WHERE email = ?", (email,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    user_id, totp_secret = row
    if not verify_totp(totp_secret, body.totp_code):
        conn.close()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    recovery_codes = _generate_recovery_codes(10)
    _store_recovery_codes(cursor, user_id, recovery_codes)
    cursor.execute(
        "UPDATE users SET mfa_verified = 1, mfa_reconfigure_required = 0 WHERE id = ?",
        (user_id,),
    )
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": email, "role": "super_admin", "user_id": user_id})
    refresh_token = create_refresh_token({"sub": email, "role": "super_admin", "user_id": user_id})
    _set_refresh_cookie(response, refresh_token)
    return {
        "access_token": access_token, "token_type": "bearer", "role": "super_admin",
        "recovery_codes": recovery_codes,
    }


@router.post("/login")
@limiter.limit("10/minute")
def login(request: Request, body: LoginBody, response: Response):
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, password_hash, role, mfa_verified, active FROM users WHERE email = ?",
        (body.email,),
    )
    row = cursor.fetchone()
    conn.close()

    if not row or not verify_password(body.password, row[1]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    user_id, _, role, mfa_verified, active = row
    if not active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")

    if role == "super_admin":
        if not mfa_verified:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="mfa_setup_required")
        temp_token = jwt.encode(
            {
                "sub": body.email,
                "type": "mfa_pending",
                "role": role,
                "user_id": user_id,
                "exp": datetime.now(timezone.utc).replace(microsecond=0).timestamp() + 300,
            },
            JWT_SECRET,
            algorithm=JWT_ALGORITHM,
        )
        return {"requires_mfa": True, "temp_token": temp_token}

    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET last_login = ? WHERE id = ?", (datetime.now(timezone.utc).isoformat(), user_id))
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": body.email, "role": role, "user_id": user_id})
    refresh_token = create_refresh_token({"sub": body.email, "role": role, "user_id": user_id})
    _set_refresh_cookie(response, refresh_token)
    return {"access_token": access_token, "token_type": "bearer", "role": role}


@router.post("/mfa/verify")
@limiter.limit("10/minute")
def mfa_verify(request: Request, body: MfaVerifyBody, response: Response):
    try:
        payload = jwt.decode(body.temp_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    if payload.get("type") != "mfa_pending":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    email = payload["sub"]
    role = payload["role"]
    user_id = payload["user_id"]

    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT totp_secret FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    if not verify_totp(row[0], body.totp_code):
        conn.close()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    cursor.execute("UPDATE users SET last_login = ? WHERE id = ?", (datetime.now(timezone.utc).isoformat(), user_id))
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": email, "role": role, "user_id": user_id})
    refresh_token = create_refresh_token({"sub": email, "role": role, "user_id": user_id})
    _set_refresh_cookie(response, refresh_token)
    return {"access_token": access_token, "token_type": "bearer", "role": role}


@router.post("/mfa/recovery")
@limiter.limit("5/minute")
def mfa_recovery(request: Request, body: RecoveryLoginBody, response: Response):
    try:
        payload = jwt.decode(body.temp_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    if payload.get("type") != "mfa_pending":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    user_id = payload["user_id"]
    email = payload["sub"]
    role = payload["role"]

    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, code_hash FROM mfa_recovery_codes WHERE user_id = ? AND used = 0",
        (user_id,),
    )
    codes = cursor.fetchall()

    code_hash = _hash_recovery_code(body.recovery_code.strip().upper())
    matched_id = next((row[0] for row in codes if row[1] == code_hash), None)
    if matched_id is None:
        conn.close()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or already used recovery code")

    now_iso = datetime.now(timezone.utc).isoformat()
    cursor.execute(
        "UPDATE mfa_recovery_codes SET used = 1, used_at = ? WHERE id = ?",
        (now_iso, matched_id),
    )
    cursor.execute(
        "UPDATE users SET last_login = ?, mfa_reconfigure_required = 1 WHERE id = ?",
        (now_iso, user_id),
    )
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": email, "role": role, "user_id": user_id})
    refresh_token_val = create_refresh_token({"sub": email, "role": role, "user_id": user_id})
    _set_refresh_cookie(response, refresh_token_val)
    return {
        "access_token": access_token, "token_type": "bearer", "role": role,
        "mfa_reconfigure_required": True,
    }


@router.post("/mfa/regenerate")
def mfa_regenerate(payload: dict = Depends(require_auth)):
    user_id = payload.get("user_id")
    email = payload.get("sub")
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE id = ? AND active = 1", (user_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    totp_secret = generate_totp_secret()
    totp_uri = get_totp_uri(totp_secret, email)
    cursor.execute(
        "UPDATE users SET totp_secret = ?, mfa_verified = 0 WHERE id = ?",
        (totp_secret, user_id),
    )
    conn.commit()
    conn.close()

    setup_token = jwt.encode(
        {
            "sub": email, "type": "mfa_setup",
            "user_id": user_id, "role": payload.get("role"),
            "exp": datetime.now(timezone.utc).replace(microsecond=0).timestamp() + 600,
        },
        JWT_SECRET, algorithm=JWT_ALGORITHM,
    )
    return {"totp_secret": totp_secret, "totp_uri": totp_uri, "setup_token": setup_token}


@router.post("/mfa/regenerate/confirm")
def mfa_regenerate_confirm(body: MfaRegenerateVerifyBody, response: Response):
    try:
        payload = jwt.decode(body.setup_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid setup token")
    if payload.get("type") != "mfa_setup":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    user_id = payload["user_id"]
    email = payload["sub"]
    role = payload["role"]

    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT totp_secret FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    if not verify_totp(row[0], body.totp_code):
        conn.close()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    recovery_codes = _generate_recovery_codes(10)
    _store_recovery_codes(cursor, user_id, recovery_codes)
    cursor.execute(
        "UPDATE users SET mfa_verified = 1, mfa_reconfigure_required = 0 WHERE id = ?",
        (user_id,),
    )
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": email, "role": role, "user_id": user_id})
    refresh_token_val = create_refresh_token({"sub": email, "role": role, "user_id": user_id})
    _set_refresh_cookie(response, refresh_token_val)
    return {
        "access_token": access_token, "token_type": "bearer", "role": role,
        "recovery_codes": recovery_codes,
        "mfa_reconfigure_required": False,
    }


@router.get("/me")
def me_with_flags(payload: dict = Depends(require_auth)):
    user_id = payload.get("user_id")
    conn = _get_conn()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, email, role, created_at, mfa_reconfigure_required FROM users WHERE id = ?",
        (user_id,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    return {
        "id": row[0], "email": row[1], "role": row[2], "created_at": row[3],
        "mfa_reconfigure_required": bool(row[4]),
    }


@router.post("/refresh")
def refresh_token(response: Response, tup_refresh: Optional[str] = Cookie(default=None)):
    if not tup_refresh:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No refresh token")
    payload = decode_token(tup_refresh)
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    email = payload["sub"]
    role = payload["role"]
    user_id = payload["user_id"]

    access_token = create_access_token({"sub": email, "role": role, "user_id": user_id})
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(key="tup_refresh", path="/")
    return {"ok": True}


@router.post("/invite/accept")
def invite_accept(body: InviteAcceptBody, response: Response):
    conn = _get_conn()
    cursor = conn.cursor()
    now_iso = datetime.now(timezone.utc).isoformat()

    cursor.execute(
        "SELECT email, role, used, expires_at FROM invite_tokens WHERE token = ?",
        (body.invite_token,),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Invite not found")

    email, role, used, expires_at = row
    if used:
        conn.close()
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Invite already used")
    if expires_at < now_iso:
        conn.close()
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Invite expired")

    cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User already exists")

    password_hash = hash_password(body.password)
    cursor.execute(
        "INSERT INTO users (email, password_hash, role, mfa_verified, active, created_at) VALUES (?, ?, ?, 0, 1, ?)",
        (email, password_hash, role, now_iso),
    )
    user_id = cursor.lastrowid
    cursor.execute("UPDATE invite_tokens SET used = 1 WHERE token = ?", (body.invite_token,))
    conn.commit()
    conn.close()

    access_token = create_access_token({"sub": email, "role": role, "user_id": user_id})
    refresh_token_val = create_refresh_token({"sub": email, "role": role, "user_id": user_id})
    _set_refresh_cookie(response, refresh_token_val)
    return {"access_token": access_token, "token_type": "bearer", "role": role}
