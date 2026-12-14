import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from mlserver.database.models import FileRecord, User
from mlserver.database.validators import (
    VALID_USER_TYPES,
    normalize_game_name,
    validate_file_metadata,
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _save(db: Session, rec):
    try:
        db.add(rec)
        db.commit()
        db.refresh(rec)
        return rec
    except Exception:
        db.rollback()
        raise


def generate_file_id() -> str:
    """Generates a lexicographically sortable, URL-safe unique file ID."""
    ms = int(time.time() * 1000)
    return f"{ms:013x}{uuid.uuid4().hex[:11]}"


def get_user(db: Session, user_id: str) -> Optional[User]:
    return db.query(User).filter(User.id == user_id).first()


def create_user(
    db: Session,
    user_id: Optional[str] = None,
    user_type: str = "guest",
    name: Optional[str] = None,
    email: Optional[str] = None,
    password: Optional[str] = None,
) -> User:
    if user_type not in VALID_USER_TYPES:
        raise ValueError(f"Invalid user type: {user_type}")
    now = _utcnow()
    uid = user_id or f"gst_{uuid.uuid4().hex[:12]}"
    return _save(
        db,
        User(
            id=uid,
            type=user_type,
            name=name,
            email=email,
            password=password,
            created_at=now,
            last_active=now,
        ),
    )


def ensure_user(db: Session, user_id: str) -> User:
    u = get_user(db, user_id)
    now = _utcnow()
    if not u:
        return create_user(db, user_id=user_id, user_type="guest")
    u.last_active = now
    db.commit()
    db.refresh(u)
    return u


def touch_user_active(db: Session, user_id: str) -> Optional[User]:
    u = get_user(db, user_id)
    if not u:
        return None
    u.last_active = _utcnow()
    db.commit()
    db.refresh(u)
    return u


def create_file(
    db: Session,
    *,
    user_id: str,
    file_type: str,
    game: str,
    metadata: Dict[str, Any],
    file_id: Optional[str] = None,
    display_name: Optional[str] = None,
) -> FileRecord:
    ensure_user(db, user_id)
    fid = file_id or generate_file_id()
    norm_game = normalize_game_name(game)
    clean_meta = validate_file_metadata(file_type, metadata)
    clean_name = (display_name or f"{file_type}_{int(time.time())}").strip()[:128]
    if not clean_name:
        clean_name = f"{file_type}_{int(time.time())}"

    return _save(
        db,
        FileRecord(
            id=fid,
            user_id=user_id,
            type=file_type,
            display_name=clean_name,
            game=norm_game,
            file_meta=clean_meta,
        ),
    )


def get_file(db: Session, user_id: str, file_id: str, file_type: Optional[str] = None) -> Optional[FileRecord]:
    q = db.query(FileRecord).filter(FileRecord.user_id == user_id, FileRecord.id == file_id)
    if file_type:
        q = q.filter(FileRecord.type == file_type)
    return q.first()


def list_files_paginated(
    db: Session,
    user_id: str,
    cursor: Optional[str] = None,
    limit: int = 16,
    file_type: Optional[str] = None,
) -> Tuple[List[FileRecord], Optional[str], bool]:
    page_size = max(1, min(100, limit))
    q = db.query(FileRecord).filter(FileRecord.user_id == user_id)
    if file_type:
        q = q.filter(FileRecord.type == file_type)
    if cursor:
        q = q.filter(FileRecord.id > cursor)
    rows = q.order_by(FileRecord.id.asc()).limit(page_size + 1).all()
    has_more = len(rows) > page_size
    items = rows[:page_size]
    next_cursor = items[-1].id if (has_more and items) else None
    return items, next_cursor, has_more


def rename_file(db: Session, user_id: str, file_id: str, display_name: str) -> Optional[FileRecord]:
    rec = get_file(db, user_id, file_id)
    if not rec:
        return None
    clean = display_name.strip()[:128]
    if not clean:
        raise ValueError("display_name cannot be empty")
    rec.display_name = clean
    db.commit()
    db.refresh(rec)
    return rec


def delete_file(db: Session, user_id: str, file_id: str) -> Optional[Dict[str, Any]]:
    rec = get_file(db, user_id, file_id)
    if not rec:
        return None
    meta = rec.file_meta or {}
    r2_keys = []
    for k in ("model", "pickle", "dataset", "gameplay", "playback"):
        val = meta.get(k)
        if isinstance(val, str) and val:
            r2_keys.append(val)
    info = {
        "id": rec.id,
        "type": rec.type,
        "display_name": rec.display_name,
        "keys": r2_keys,
    }
    db.delete(rec)
    db.commit()
    return info


def serialize_file_record(rec: FileRecord) -> Dict[str, Any]:
    created_ts: Optional[float] = None
    # Derive creation timestamp prefix from hex ID (first 13 chars ms) cleanly without extra DB column
    try:
        if len(rec.id) >= 13:
            created_ts = int(rec.id[:13], 16) / 1000.0
    except ValueError:
        created_ts = None

    return {
        "id": rec.id,
        "user_id": rec.user_id,
        "type": rec.type,
        "display_name": rec.display_name,
        "game": rec.game,
        "metadata": rec.file_meta,
        "created_at": created_ts,
    }
