import io
import time
import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
import pandas as pd
from pydantic import BaseModel
from sqlalchemy.orm import Session
from server.database.crud import create_gameplay, delete_gameplay, get_gameplay, list_gameplays, rename_gameplay
from server.database.session import get_db
from server.services.auth import get_current_user_id
from server.services.storage import get_storage, make_r2_key
from server.services.user_storage import sanitize_name

router = APIRouter(prefix="/api/private/gameplays", tags=["private-gameplays"])


class SaveGameplayRequest(BaseModel):
    name: Optional[str] = None
    game_id: Optional[str] = "dino"
    samples: List[Dict[str, Any]]


class RenameGameplayRequest(BaseModel):
    display_name: str


@router.get("")
def list_user_gameplays(user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)):
    records = list_gameplays(db, user_id)
    return [
        {
            "name": r.name, "filename": r.filename, "size_bytes": r.size_bytes,
            "samples_count": r.samples_count, "modified": r.created_at,
            "timestamp": r.created_at, "created_at": r.created_at,
            "sr_no": r.sr_no, "display_name": r.display_name,
        }
        for r in records
    ]


@router.post("")
def save_user_gameplay(
    req: SaveGameplayRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    if not req.samples:
        raise HTTPException(status_code=400, detail="Cannot save empty gameplay")
    gid = req.game_id or ("flappy-bird" if "bird_y" in req.samples[0] else ("pacman" if ("pacman_tile_x" in req.samples[0] or "pacman_x" in req.samples[0]) else "dino"))
    raw_name = req.name or f"gameplay_{time.strftime('%Y%m%d_%H%M%S')}"
    clean_name = sanitize_name(raw_name)
    fname = f"{clean_name}.csv"
    r2_key = make_r2_key(user_id, gid, "gameplays", fname)

    df = pd.DataFrame(req.samples)
    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    csv_bytes = buf.getvalue()

    storage = get_storage()
    storage.put_bytes(r2_key, csv_bytes, "text/csv")

    now = time.time()
    rec = create_gameplay(
        db,
        id=f"gp_{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        game_id=gid,
        name=clean_name,
        filename=fname,
        r2_key=r2_key,
        size_bytes=len(csv_bytes),
        samples_count=len(req.samples),
        created_at=now,
    )
    return {
        "ok": True, "name": clean_name, "samples_count": len(req.samples),
        "sr_no": rec.sr_no, "display_name": rec.display_name,
    }


@router.patch("/{name}")
def rename_user_gameplay(
    name: str,
    req: RenameGameplayRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    clean = req.display_name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Display name cannot be empty")
    rec = rename_gameplay(db, user_id, sanitize_name(name), clean)
    if not rec:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    return {"ok": True, "display_name": rec.display_name}


@router.delete("/{name}")
def delete_user_gameplay(
    name: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    info = delete_gameplay(db, user_id, sanitize_name(name))
    if not info:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    storage = get_storage()
    for key in info["keys"]:
        storage.delete(key)
    return {"ok": True, "deleted": info["name"]}


@router.get("/{name}/download")
def download_user_gameplay(
    name: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_gameplay(db, user_id, sanitize_name(name))
    if not rec or not rec.r2_key:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    csv_bytes = get_storage().get_bytes(rec.r2_key)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{rec.filename}"'},
    )


@router.get("/{name}")
def get_user_gameplay(
    name: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    clean_name = sanitize_name(name)
    rec = get_gameplay(db, user_id, clean_name)
    if not rec:
        raise HTTPException(status_code=404, detail="Gameplay not found")
    storage = get_storage()
    csv_bytes = storage.get_bytes(rec.r2_key)
    df = pd.read_csv(io.BytesIO(csv_bytes))
    return {
        "name": rec.name, "samples": df.to_dict(orient="records"),
        "sr_no": rec.sr_no, "display_name": rec.display_name,
    }
