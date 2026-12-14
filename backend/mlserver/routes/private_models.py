import io
import json
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
import joblib
from pydantic import BaseModel
from sqlalchemy.orm import Session
from ml.models.tree_extractor import extract_tree_data
from ml.registry import get_model_adapter
from mlserver.database.crud import (
    delete_file,
    get_file,
    list_files_paginated,
    rename_file,
    serialize_file_record,
)
from mlserver.database.session import get_db
from mlserver.services.auth import get_current_user_id
from mlserver.services.private_rl import save_user_rl_model
from mlserver.services.private_trainer import create_sliced_dataset, train_user_model
from mlserver.services.storage import get_storage

router = APIRouter(prefix="/api/private/models", tags=["private-models"])


class CreateDatasetRequest(BaseModel):
    gameplay_id: Optional[str] = None
    game_id: str = "t-rex"
    samples: Optional[List[Dict[str, Any]]] = None
    selected_features: Optional[List[str]] = None
    start_idx: Optional[int] = None
    end_idx: Optional[int] = None


class TrainModelRequest(BaseModel):
    gameplay_id: Optional[str] = None
    dataset_key: Optional[str] = None
    model_name: Optional[str] = None
    model_type: str = "decision_tree"
    game_id: Optional[str] = "t-rex"
    samples: Optional[List[Dict[str, Any]]] = None
    selected_features: Optional[List[str]] = None


class SaveRLModelRequest(BaseModel):
    model_name: Optional[str] = None
    model_type: str = "q_learning"
    game_id: Optional[str] = "t-rex"
    q_table: Optional[Dict[str, Any]] = None
    policy: Optional[Dict[str, Any]] = None
    actions: Optional[List[str]] = None
    features: Optional[List[str]] = None
    tries: Optional[int] = 1


class RenameModelRequest(BaseModel):
    display_name: str


def _load_bundle(db: Session, user_id: str, file_id: str) -> tuple[Any, Dict[str, Any]]:
    rec = get_file(db, user_id, file_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    meta = rec.file_meta or {}
    storage = get_storage()
    if meta.get("pickle"):
        bundle = joblib.load(io.BytesIO(storage.get_bytes(meta["pickle"])))
        return rec, bundle
    model_key = meta.get("model")
    if not model_key:
        raise HTTPException(status_code=404, detail="Model artifact missing")
    if str(model_key).endswith(".onnx"):
        return rec, {"model_type": meta.get("model_type", "dqn"), **(meta.get("info") or {})}
    return rec, json.loads(storage.get_bytes(model_key).decode("utf-8"))


@router.get("")
def list_user_models(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rows, _, _ = list_files_paginated(db, user_id, limit=100, file_type="model")
    return [serialize_file_record(r) for r in rows]


@router.post("/dataset")
def create_model_dataset(
    req: CreateDatasetRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        return create_sliced_dataset(
            db=db,
            user_id=user_id,
            game_id=req.game_id,
            samples=req.samples,
            gameplay_id=req.gameplay_id,
            selected_features=req.selected_features,
            start_idx=req.start_idx,
            end_idx=req.end_idx,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/train")
def train_private(
    req: TrainModelRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    gid = req.game_id or "t-rex"
    try:
        return train_user_model(
            db=db,
            user_id=user_id,
            samples=req.samples,
            model_name=req.model_name,
            model_type=req.model_type,
            selected_features=req.selected_features,
            game_id=gid,
            gameplay_id=req.gameplay_id,
            dataset_key=req.dataset_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/save-qtable")
@router.post("/save-rl")
def save_rl(
    req: SaveRLModelRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    policy = req.policy if req.policy is not None else (req.q_table or {})
    try:
        return save_user_rl_model(
            db=db,
            user_id=user_id,
            policy=policy,
            model_name=req.model_name,
            model_type=req.model_type,
            game_id=req.game_id or "t-rex",
            actions=req.actions,
            features=req.features,
            tries=req.tries or 1,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/{file_id}")
def rename_user_model(
    file_id: str,
    req: RenameModelRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    try:
        rec = rename_file(db, user_id, file_id, req.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    return {"ok": True, "id": rec.id, "display_name": rec.display_name}


@router.delete("/{file_id}")
def delete_user_model(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    info = delete_file(db, user_id, file_id)
    if not info:
        raise HTTPException(status_code=404, detail="Model not found")
    storage = get_storage()
    for key in info["keys"]:
        storage.delete(key)
    return {"ok": True, "id": info["id"], "deleted": info["id"]}


@router.get("/{file_id}/download")
def download_user_model(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    meta = rec.file_meta or {}
    key = meta.get("model") or meta.get("pickle")
    if not key:
        raise HTTPException(status_code=404, detail="Model artifact not found")
    data = get_storage().get_bytes(key)
    ext = "." + key.rsplit(".", 1)[-1] if "." in key else ".onnx"
    media = "application/json" if ext == ".json" else "application/octet-stream"
    return Response(
        content=data,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{rec.id}{ext}"'},
    )


@router.get("/{file_id}/dataset")
def download_user_model_dataset(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    meta = rec.file_meta or {}
    dataset_key = meta.get("dataset")
    if not dataset_key:
        raise HTTPException(status_code=404, detail="No dataset associated with this model")
    csv_bytes = get_storage().get_bytes(dataset_key)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{rec.id}_dataset.csv"'},
    )


@router.get("/{file_id}/info")
def get_user_model_info(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec, b = _load_bundle(db, user_id, file_id)
    meta = rec.file_meta or {}
    info = meta.get("info", {})
    m = b.get("model")
    n_est = len(m.estimators_) if m and hasattr(m, "estimators_") else 1
    return {
        "id": rec.id,
        "model_name": rec.display_name,
        "model_type": meta.get("model_type", b.get("model_type", "unknown")),
        "game_id": rec.game,
        "n_estimators": n_est,
        "features": info.get("features", b.get("features", [])),
        "actions": info.get("actions", b.get("actions", [])),
        "entries": b.get("qtable_entries") or [],
        "input_dim": info.get("input_dim"),
        "layer_shape": info.get("layer_shape"),
        "param_count": info.get("param_count"),
        "tries": info.get("tries"),
        "telemetry": info.get("telemetry"),
        "normalization": info.get("normalization"),
    }


@router.get("/{file_id}/tree/{idx}")
def get_user_model_tree(
    file_id: str,
    idx: int,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec, b = _load_bundle(db, user_id, file_id)
    m = b.get("model")
    if m is None:
        raise HTTPException(status_code=400, detail="Model has no tree structure")
    feats, acts = b.get("features", []), b.get("actions", [])
    est = m.estimators_[idx] if hasattr(m, "estimators_") else m
    return {
        "id": rec.id,
        "model_name": rec.display_name,
        "model_type": (rec.file_meta or {}).get("model_type"),
        "tree_index": idx,
        "n_estimators": len(m.estimators_) if hasattr(m, "estimators_") else 1,
        "tree": extract_tree_data(est, feats, acts),
    }


@router.get("/{file_id}/graph")
def get_user_model_graph(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec, b = _load_bundle(db, user_id, file_id)
    m = b.get("model")
    if m is None:
        raise HTTPException(status_code=400, detail="Model has no tree graph")
    mtype = (rec.file_meta or {}).get("model_type", "decision_tree")
    ma = get_model_adapter(mtype)
    return {
        "id": rec.id,
        "model_name": rec.display_name,
        "model_type": mtype,
        "game_id": rec.game,
        "features": b.get("features", []),
        "actions": b.get("actions", []),
        "graph": ma.extract_graph(m, b.get("features", []), b.get("actions", [])),
    }
