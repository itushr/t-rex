import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import HTTPException, Query, Request, Response, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

SECRET = os.environ.get("JWT_SECRET", "dino-guest-secret-key-2026-secure-32b")
ALGO = "HS256"
COOKIE_NAME = "trex_session"
TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60

security = HTTPBearer(auto_error=False)


def _is_secure_request(request: Request) -> bool:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme
    return proto.lower() == "https"


def create_guest_token(user_id: Optional[str] = None) -> str:
    uid = user_id or f"gst_{uuid.uuid4().hex[:12]}"
    exp = datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL_SECONDS)
    payload = {"sub": uid, "exp": exp}
    return jwt.encode(payload, SECRET, algorithm=ALGO)


def decode_guest_token(token: str) -> str:
    try:
        data = jwt.decode(token, SECRET, algorithms=[ALGO])
        uid = data.get("sub")
        if not uid or not isinstance(uid, str):
            raise HTTPException(status_code=401, detail="Invalid token subject")
        return uid
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired session token")


def set_session_cookie(response: Response, request: Request, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        path="/",
        httponly=True,
        samesite="lax",
        secure=_is_secure_request(request),
    )


def clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        samesite="lax",
        secure=_is_secure_request(request),
    )


def get_current_user_id(
    request: Request,
    cred: Optional[HTTPAuthorizationCredentials] = Security(security),
    token: Optional[str] = Query(None),
) -> str:
    raw = request.cookies.get(COOKIE_NAME) or (cred.credentials if cred else None) or token
    if not raw:
        raise HTTPException(status_code=401, detail="Authentication session required")
    return decode_guest_token(raw)
