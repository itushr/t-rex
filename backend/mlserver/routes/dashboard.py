from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session
from mlserver.database.crud import list_files_paginated, serialize_file_record, touch_user_active
from mlserver.database.session import get_db, get_local_db
from mlserver.services.auth import create_guest_token, get_current_user_id, set_session_cookie

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/private/dashboard")
def get_private_dashboard(
    request: Request,
    response: Response,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    touch_user_active(db, user_id)
    set_session_cookie(response, request, create_guest_token(user_id))
    rows, next_cursor, has_more = list_files_paginated(db, user_id=user_id, limit=100)
    return {
        "files": [serialize_file_record(r) for r in rows],
        "next_cursor": next_cursor,
        "has_more": has_more,
        "user_id": user_id,
    }


@router.get("/dashboard")
def get_local_dashboard(db: Session = Depends(get_local_db)):
    rows, next_cursor, has_more = list_files_paginated(db, user_id="local", limit=100)
    return {
        "files": [serialize_file_record(r) for r in rows],
        "next_cursor": next_cursor,
        "has_more": has_more,
    }
