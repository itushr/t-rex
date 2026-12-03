from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from server.config import MODELS_DIR, ONNX_DIR
from server.database.crud import delete_model, get_model as crud_get_model, rename_model
from server.database.session import SessionSqlite, get_local_db
from server.services.model_service import (
    list_models,
    get_model_summary,
    get_model_single_tree,
    get_model_graph,
)

router = APIRouter(prefix="/api/models", tags=["models"])


@router.get("")
def get_models():
    """Returns list of all trained models and their metadata."""
    return list_models()


class RenameLocalModelRequest(BaseModel):
    display_name: str


@router.patch("/{model_name}")
def rename_local_model(model_name: str, req: RenameLocalModelRequest, db: Session = Depends(get_local_db)):
    clean = req.display_name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Display name cannot be empty")
    rec = rename_model(db, "local", model_name, clean)
    if not rec:
        raise HTTPException(status_code=404, detail="Model not found")
    return {"ok": True, "display_name": rec.display_name}


@router.delete("/{model_name}")
def delete_local_model(model_name: str, db: Session = Depends(get_local_db)):
    info = delete_model(db, "local", model_name)
    if not info:
        raise HTTPException(status_code=404, detail="Model not found")
    stem = Path(info["name"]).stem
    for path in (MODELS_DIR / f"{stem}.pkl", ONNX_DIR / f"{stem}.onnx", ONNX_DIR / f"{stem}.json"):
        path.unlink(missing_ok=True)
    return {"ok": True, "deleted": info["name"]}


@router.get("/{model_name}/download")
def download_local_model(model_name: str):
    stem = Path(model_name).stem
    db = SessionSqlite()
    try:
        rec = crud_get_model(db, "local", model_name)
        if rec:
            stem = Path(rec.name).stem
    finally:
        db.close()
    onnx_path = ONNX_DIR / f"{stem}.onnx"
    if onnx_path.exists():
        return FileResponse(path=onnx_path, media_type="application/octet-stream", filename=f"{stem}.onnx")
    pkl_path = MODELS_DIR / f"{stem}.pkl"
    if pkl_path.exists():
        return FileResponse(path=pkl_path, media_type="application/octet-stream", filename=f"{stem}.pkl")
    raise HTTPException(status_code=404, detail="Model artifact not found")


@router.get("/{model_name}/info")
def get_info(model_name: str):
    """Returns lightweight model metadata without trees."""
    try:
        return get_model_summary(model_name)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Model artifact not found")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/{model_name}/tree/{tree_idx}")
def get_single_tree(model_name: str, tree_idx: int):
    """Returns a single tree structure for the specified model and index."""
    try:
        return get_model_single_tree(model_name, tree_idx)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Model artifact not found")
    except IndexError:
        raise HTTPException(status_code=404, detail="Tree index out of range")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/{model_name}/graph")
def get_graph(model_name: str):
    """Returns tree/forest structure and splits for the specified model."""
    try:
        return get_model_graph(model_name)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Model artifact not found")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
