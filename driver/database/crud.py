import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from database.models import FileRecord, User
from database.validators import (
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
            email=None,
            password=None,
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


def create_gameplay(
    db: Session,
    *,
    id: Optional[str] = None,
    user_id: str = "local",
    game_id: str = "dino",
    name: Optional[str] = None,
    r2_key: str,
    samples_count: int = 0,
    size_bytes: int = 0,
    **_extra: Any,
) -> FileRecord:
    return create_file(
        db,
        file_id=id,
        user_id=user_id,
        file_type="gameplay",
        game=game_id,
        display_name=name,
        metadata={
            "gameplay": r2_key,
            "info": {
                "samples_count": samples_count,
                "size_bytes": size_bytes,
            },
        },
    )


def create_model(
    db: Session,
    *,
    id: Optional[str] = None,
    user_id: str = "local",
    game_id: str = "dino",
    name: Optional[str] = None,
    model_type: str = "decision_tree",
    r2_bundle_key: str = "",
    r2_onnx_key: str = "",
    accuracy: float = 0.0,
    features: Optional[list] = None,
    actions: Optional[list] = None,
    **_extra: Any,
) -> FileRecord:
    model_ref = r2_onnx_key or r2_bundle_key
    return create_file(
        db,
        file_id=id,
        user_id=user_id,
        file_type="model",
        game=game_id,
        display_name=name,
        metadata={
            "model": model_ref,
            "pickle": r2_bundle_key or None,
            "dataset": None,
            "model_type": model_type,
            "info": {
                "accuracy": accuracy,
                "features": features or [],
                "actions": actions or [],
            },
        },
    )


def create_playback(
    db: Session,
    *,
    id: Optional[str] = None,
    user_id: str = "local",
    game_id: str = "dino",
    name: Optional[str] = None,
    model_name: str = "",
    model_type: str = "decision_tree",
    r2_key: str,
    total_steps: int = 0,
    duration: float = 0.0,
    **_extra: Any,
) -> FileRecord:
    return create_file(
        db,
        file_id=id,
        user_id=user_id,
        file_type="playback",
        game=game_id,
        display_name=name,
        metadata={
            "playback": r2_key,
            "info": {
                "model_name": model_name,
                "model_type": model_type,
                "total_steps": total_steps,
                "duration": duration,
            },
        },
    )
