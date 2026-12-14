import re
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session
from mlserver.database.crud import (
    delete_file,
    get_file,
    list_files_paginated,
    rename_file,
    serialize_file_record,
)
from mlserver.database.session import get_db
from mlserver.services.auth import get_current_user_id
from mlserver.services.storage import get_storage

router = APIRouter(prefix="/api/files", tags=["files"])


class RenameFileRequest(BaseModel):
    display_name: str


def _safe_filename(name: str, fallback: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_.\-]+", "_", (name or "").strip()).strip("_")
    return cleaned or fallback


@router.get("")
def list_user_files(
    cursor: Optional[str] = Query(None),
    limit: int = Query(16, ge=1, le=100),
    type: Optional[str] = Query(None),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rows, next_cursor, has_more = list_files_paginated(
        db, user_id=user_id, cursor=cursor, limit=limit, file_type=type
    )
    return {
        "files": [serialize_file_record(r) for r in rows],
        "next_cursor": next_cursor,
        "has_more": has_more,
    }


@router.get("/{file_id}")
def get_file_details(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id)
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")
    return serialize_file_record(rec)


@router.get("/{file_id}/download")
def download_file_artifact(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id)
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")

    meta = rec.file_meta or {}
    key: Optional[str] = None
    if rec.type == "model":
        key = meta.get("model")
    elif rec.type == "gameplay":
        key = meta.get("gameplay")
    elif rec.type == "playback":
        key = meta.get("playback")

    if not key:
        raise HTTPException(status_code=404, detail="Artifact key not found")

    data = get_storage().get_bytes(key)
    ext = "." + key.rsplit(".", 1)[-1] if "." in key else ""
    base = _safe_filename(rec.display_name, rec.id)
    filename = base if base.endswith(ext) else f"{base}{ext}"
    media = "text/csv" if ext == ".csv" else ("application/json" if ext == ".json" else "application/octet-stream")

    return Response(
        content=data,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{file_id}/dataset")
def download_model_dataset(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id)
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")

    meta = rec.file_meta or {}
    dataset_key = meta.get("dataset") if rec.type == "model" else meta.get("gameplay")
    if not dataset_key:
        raise HTTPException(status_code=404, detail="No dataset attached to this file")

    csv_bytes = get_storage().get_bytes(dataset_key)
    base = _safe_filename(rec.display_name, rec.id)
    filename = f"{base}_dataset.csv"
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.patch("/{file_id}")
def rename_user_file(
    file_id: str,
    req: RenameFileRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        rec = rename_file(db, user_id, file_id, req.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")
    return {"ok": True, "id": rec.id, "display_name": rec.display_name}


@router.delete("/{file_id}")
def delete_user_file(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    info = delete_file(db, user_id, file_id)
    if not info:
        raise HTTPException(status_code=404, detail="File not found")

    storage = get_storage()
    for key in info["keys"]:
        storage.delete(key)

    return {"ok": True, "id": info["id"], "deleted": info["id"]}
