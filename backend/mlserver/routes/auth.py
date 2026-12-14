import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session
from mlserver.database.crud import create_user, touch_user_active
from mlserver.database.session import get_db
from mlserver.services.auth import (
    clear_session_cookie,
    create_guest_token,
    get_current_user_id,
    set_session_cookie,
)

logger = logging.getLogger("server.auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])


class AuthUserResponse(BaseModel):
    ok: bool = True
    user_id: str
    type: str = "guest"
    name: Optional[str] = None
    email: Optional[str] = None


@router.post("/guest", response_model=AuthUserResponse)
def create_guest(request: Request, response: Response, db: Session = Depends(get_db)):
    user = create_user(db, user_type="guest")
    token = create_guest_token(user.id)
    set_session_cookie(response, request, token)
    return {
        "ok": True,
        "user_id": user.id,
        "type": user.type,
        "name": user.name,
        "email": user.email,
    }


@router.get("/me", response_model=AuthUserResponse)
def get_me(
    request: Request,
    response: Response,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        user = touch_user_active(db, user_id)
    except Exception as err:
        logger.error("Failed to update user last_active: %s", err)
        raise HTTPException(status_code=500, detail="Database error checking session")

    if not user:
        clear_session_cookie(response, request)
        raise HTTPException(status_code=401, detail="Session user not found")

    refreshed_token = create_guest_token(user.id)
    set_session_cookie(response, request, refreshed_token)
    return {
        "ok": True,
        "user_id": user.id,
        "type": user.type,
        "name": user.name,
        "email": user.email,
    }


@router.post("/logout")
def logout(request: Request, response: Response):
    clear_session_cookie(response, request)
    return {"ok": True}
