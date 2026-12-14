import io
import json
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
import pandas as pd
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
from mlserver.services.private_playback import save_user_playback
from mlserver.services.storage import get_storage

router = APIRouter(prefix="/api/private/playbacks", tags=["private-playbacks"])


class SavePlaybackRequest(BaseModel):
    model_name: str
    playback_name: Optional[str] = None
    steps: List[Dict[str, Any]]


class RenamePlaybackRequest(BaseModel):
    display_name: str


def _load_playback_csv(db: Session, user_id: str, file_id: str) -> tuple[Any, pd.DataFrame]:
    rec = get_file(db, user_id, file_id, file_type="playback")
    if not rec:
        raise HTTPException(status_code=404, detail="Playback not found")
    key = (rec.file_meta or {}).get("playback")
    if not key:
        raise HTTPException(status_code=404, detail="Playback CSV key missing")
    csv_bytes = get_storage().get_bytes(key)
    df = pd.read_csv(io.BytesIO(csv_bytes)) if csv_bytes.strip() else pd.DataFrame()
    return rec, df


def _safe_json(val: Any, fallback: Any):
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return fallback
    if isinstance(val, (dict, list)):
        return val
    try:
        return json.loads(str(val))
    except Exception:
        return fallback


@router.get("")
def list_user_playbacks(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rows, _, _ = list_files_paginated(db, user_id, limit=100, file_type="playback")
    return [serialize_file_record(r) for r in rows]


@router.post("")
def record_user_playback(
    req: SavePlaybackRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    return save_user_playback(db, user_id, req.model_name, req.steps, req.playback_name)


@router.patch("/{file_id}")
def rename_user_playback(
    file_id: str,
    req: RenamePlaybackRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        rec = rename_file(db, user_id, file_id, req.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not rec:
        raise HTTPException(status_code=404, detail="Playback not found")
    return {"ok": True, "id": rec.id, "display_name": rec.display_name}


@router.delete("/{file_id}")
def delete_user_playback(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    info = delete_file(db, user_id, file_id)
    if not info:
        raise HTTPException(status_code=404, detail="Playback not found")
    storage = get_storage()
    for key in info["keys"]:
        storage.delete(key)
    return {"ok": True, "id": info["id"], "deleted": info["id"]}


@router.get("/{file_id}/download")
def download_user_playback(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="playback")
    if not rec:
        raise HTTPException(status_code=404, detail="Playback not found")
    key = (rec.file_meta or {}).get("playback")
    if not key:
        raise HTTPException(status_code=404, detail="Playback CSV key missing")
    csv_bytes = get_storage().get_bytes(key)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{rec.id}.csv"'},
    )


@router.get("/{file_id}/meta")
def get_user_playback_meta(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec, df = _load_playback_csv(db, user_id, file_id)
    meta = rec.file_meta or {}
    info = meta.get("info", {})
    mtype = info.get("model_type", "decision_tree")
    n_est = info.get("n_estimators", 1)

    steps = []
    for _, r in df.iterrows():
        obs1 = _safe_json(r.get("obs1_json"), {})
        step_item: Dict[str, Any] = {
            "step": int(r.get("step", len(steps) + 1)),
            "obstacle1": f"{obs1.get('type', 'none')} ({obs1.get('x', -1)}px)",
            "speed": float(r.get("speed", 0.0)),
            "action": str(r.get("action", "none")),
        }
        votes = _safe_json(r.get("votes_json"), {})
        if isinstance(votes, dict) and votes and mtype == "random_forest":
            tot = n_est or max(sum(votes.values()), 1)
            for k, v in votes.items():
                step_item[f"p_{k}"] = round(float(v) / tot, 2)
        steps.append(step_item)

    return {
        "id": rec.id,
        "filename": f"{rec.id}.csv",
        "model_name": info.get("model_name"),
        "model_type": mtype,
        "n_estimators": n_est,
        "total_steps": info.get("count", len(steps)),
        "steps": steps,
    }


@router.get("/{file_id}/step/{step_no}")
def get_user_playback_step(
    file_id: str,
    step_no: int,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec, df = _load_playback_csv(db, user_id, file_id)
    if step_no < 1 or step_no > len(df):
        raise HTTPException(status_code=404, detail="Step out of range")

    r = df.iloc[step_no - 1]
    info = (rec.file_meta or {}).get("info", {})
    mtype = info.get("model_type", "decision_tree")
    forest_trees = info.get("forest", {}).get("trees", [])
    tree = forest_trees[0] if (forest_trees and mtype != "random_forest") else None

    return {
        "step": int(r.get("step", step_no)),
        "action": str(r.get("action", "none")),
        "model_type": mtype,
        "path": _safe_json(r.get("path_json"), []),
        "leaf_id": int(r.get("leaf_id", 0)),
        "tree": tree,
        "trees": _safe_json(r.get("trees_json"), []),
        "votes": _safe_json(r.get("votes_json"), {}),
        "state": _safe_json(r.get("state_json"), {}),
    }
