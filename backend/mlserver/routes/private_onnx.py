import json
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from mlserver.database.crud import get_file
from mlserver.database.session import get_db
from mlserver.services.auth import get_current_user_id
from mlserver.services.storage import get_storage

router = APIRouter(prefix="/api/private/onnx/models", tags=["private-onnx"])


@router.get("/{file_id}")
def get_user_onnx_model(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    model_key = (rec.file_meta or {}).get("model")
    if not model_key or not str(model_key).endswith(".onnx"):
        raise HTTPException(status_code=404, detail="ONNX model binary not found")
    data = get_storage().get_bytes(model_key)
    return Response(
        content=data,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{rec.id}.onnx"'},
    )


@router.get("/{file_id}/meta")
def get_user_onnx_meta(
    file_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    rec = get_file(db, user_id, file_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model metadata not found")
    meta = rec.file_meta or {}
    info = meta.get("info", {})
    mtype = meta.get("model_type", "unknown")
    model_key = meta.get("model", "")

    out = {
        "id": rec.id,
        "name": rec.id,
        "display_name": rec.display_name,
        "model_type": mtype,
        "game_id": rec.game,
        "features": info.get("features", []),
        "numeric_features": info.get("numeric_features", []),
        "type_features": info.get("type_features", []),
        "categories": info.get("categories", {}),
        "actions": info.get("actions", []),
        "accuracy": info.get("accuracy"),
        "tries": info.get("tries"),
        "input_dim": info.get("input_dim"),
        "layer_shape": info.get("layer_shape"),
        "telemetry": info.get("telemetry"),
        "normalization": info.get("normalization"),
    }

    if model_key and str(model_key).endswith(".json"):
        try:
            rl_payload = json.loads(get_storage().get_bytes(model_key).decode("utf-8"))
            out["q_table"] = rl_payload.get("q_table", {})
            out["policy"] = rl_payload.get("policy")
        except Exception:
            pass

    return out
