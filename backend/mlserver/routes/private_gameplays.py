import io
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
import pandas as pd
from pydantic import BaseModel
from sqlalchemy.orm import Session
from mlserver.database.crud import (
    create_file,
    delete_file,
    generate_file_id,
    get_file,
    list_files_paginated,
    rename_file,
    serialize_file_record,
)
from mlserver.database.session import get_db
from mlserver.database.validators import normalize_game_name
from mlserver.services.auth import get_current_user_id
from mlserver.services.storage import get_storage, make_r2_key

router = APIRouter(prefix="/api/private/gameplays", tags=["private-gameplays"])


class SaveGameplayRequest(BaseModel):
    name: Optional[str] = None
    game_id: Optional[str] = None
    samples: List[Dict[str, Any]]


class RenameGameplayRequest(BaseModel):
    display_name: str


def _infer_game(samples: List[Dict[str, Any]], explicit: Optional[str]) -> str:
    if explicit:
        return normalize_game_name(explicit)
    first = samples[0] if samples else {}
    if "bird_y" in first:
        return "flappy-bird"
    if (
        "pacman_tile_x" in first
        or "pacman_x" in first
        or "closest_egg_distance" in first
        or "ghost1_shortest_distance" in first
    ):
        return "pacman"
    return "t-rex"


@router.get("")
def list_user_gameplays(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rows, _, _ = list_files_paginated(db, user_id, limit=100, file_type="gameplay")
    return [serialize_file_record(r) for r in rows]


@router.post("")
def save_user_gameplay(
    req: SaveGameplayRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    if not req.samples:
        raise HTTPException(status_code=400, detail="Cannot save empty gameplay")

    gid = _infer_game(req.samples, req.game_id)
    file_id = generate_file_id()
    r2_key = make_r2_key(user_id, gid, "gameplays", f"{file_id}.csv")

    df = pd.DataFrame(req.samples)
    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    csv_bytes = buf.getvalue()

    get_storage().put_bytes(r2_key, csv_bytes, "text/csv")

    features = [str(c) for c in df.columns if c != "action"]
    actions = (
        sorted(df["action"].dropna().astype(str).str.strip().str.lower().unique().tolist())
        if "action" in df.columns
        else []
    )

    rec = create_file(
        db,
        user_id=user_id,
        file_id=file_id,
        file_type="gameplay",
        game=gid,
        display_name=req.name,
        metadata={
            "gameplay": r2_key,
            "info": {
                "features": features,
                "actions": actions,
                "samples_count": len(df),
            },
        },
    )
    return {
        "ok": True,
        "id": rec.id,
        "name": rec.id,
        "display_name": rec.display_name,
        "game": rec.game,
        "samples_count": len(df),
        "metadata": rec.file_meta,
    }


@router.patch("/{file_id}")
def rename_user_gameplay(
    file_id: str,
    req: RenameGameplayRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        rec = rename_file(db, user_id, file_id, req.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not rec:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    return {"ok": True, "id": rec.id, "display_name": rec.display_name}


@router.delete("/{file_id}")
def delete_user_gameplay(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    info = delete_file(db, user_id, file_id)
    if not info:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    storage = get_storage()
    for key in info["keys"]:
        storage.delete(key)
    return {"ok": True, "id": info["id"], "deleted": info["id"]}


@router.get("/{file_id}/download")
def download_user_gameplay(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="gameplay")
    if not rec:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    key = (rec.file_meta or {}).get("gameplay")
    if not key:
        raise HTTPException(status_code=404, detail="Gameplay CSV key not found")
    csv_bytes = get_storage().get_bytes(key)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{rec.id}.csv"'},
    )


@router.get("/{file_id}")
def get_user_gameplay(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="gameplay")
    if not rec:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    key = (rec.file_meta or {}).get("gameplay")
    if not key:
        raise HTTPException(status_code=404, detail="Gameplay CSV key not found")
    csv_bytes = get_storage().get_bytes(key)
    df = pd.read_csv(io.BytesIO(csv_bytes))
    return {
        "id": rec.id,
        "name": rec.id,
        "display_name": rec.display_name,
        "game": rec.game,
        "samples": df.to_dict(orient="records"),
    }
