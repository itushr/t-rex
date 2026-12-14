import io
import json
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
import joblib
import pandas as pd
from sqlalchemy.orm import Session
from ml.registry import get_game_adapter, get_model_adapter
from mlserver.database.crud import create_file, generate_file_id, get_file
from mlserver.database.validators import normalize_model_type
from mlserver.services.storage import get_storage, make_r2_key


def save_user_playback(
    db: Session,
    user_id: str,
    model_id: str,
    steps: List[Dict[str, Any]],
    playback_name: Optional[str] = None,
) -> Dict[str, Any]:
    rec = get_file(db, user_id, model_id, file_type="model")
    if not rec:
        raise HTTPException(status_code=404, detail="Model file not found")

    meta = rec.file_meta or {}
    info = meta.get("info", {})
    mtype = normalize_model_type(meta.get("model_type", "decision_tree"))
    gid = rec.game
    storage = get_storage()

    bundle: Dict[str, Any] = {}
    if meta.get("pickle"):
        bundle = joblib.load(io.BytesIO(storage.get_bytes(meta["pickle"])))

    model = bundle.get("model")
    features = bundle.get("features") or info.get("features", [])
    actions = bundle.get("actions") or info.get("actions", [])

    has_tree = model is not None
    ga = get_game_adapter(gid) if has_tree else None
    ma = get_model_adapter(mtype) if has_tree else None

    rows = []
    for idx, s in enumerate(steps):
        if has_tree and ga and ma:
            state = {
                "speed": s.get("speed", 6.0),
                "jumping": s.get("jumping", False),
                "ducking": s.get("ducking", False),
                "obstacles": [
                    s.get("obs1", {"x": -1, "y": -1, "type": "none", "size": 0}),
                    s.get("obs2", {"x": -1, "y": -1, "type": "none", "size": 0}),
                ],
            }
            frame, _ = ga.prepare_inference_frame(state, features)
            path_info = ma.trace_path(model, frame, features, actions)
            act = s.get("action") or path_info.get("action") or "none"
            votes = path_info.get("votes", {act: 1})
            trees = path_info.get("trees", [])
            path = path_info.get("node_ids", [])
            leaf_id = path_info.get("leaf_id", 0)
        else:
            act = s.get("action") or "none"
            votes = s.get("q_values") or s.get("votes") or {}
            trees = []
            path = []
            leaf_id = 0

        obs1 = s.get("obs1", {"type": "none", "x": -1, "y": -1, "size": 0})
        obs2 = s.get("obs2", {"type": "none", "x": -1, "y": -1, "size": 0})
        rows.append({
            "step": idx + 1,
            "time": round(float(s.get("time", idx * 0.05)), 2),
            "speed": round(float(s.get("speed", 6.0)), 2),
            "time_to_impact": round(float(s.get("time_to_impact", -1)), 2),
            "jumping": bool(s.get("jumping", False)),
            "ducking": bool(s.get("ducking", False)),
            "obs1_json": json.dumps(obs1),
            "obs2_json": json.dumps(obs2),
            "action": act,
            "votes_json": json.dumps(votes),
            "trees_json": json.dumps(trees),
            "path_json": json.dumps(path),
            "leaf_id": leaf_id,
            "state_json": json.dumps(s.get("state") or {}),
        })

    duration = float(rows[-1]["time"]) if rows else 0.0
    crashed = any(bool(s.get("crashed")) for s in steps)
    forest = ma.extract_graph(model, features, actions) if (has_tree and ma) else {"trees": []}
    n_estimators = len(model.estimators_) if (has_tree and hasattr(model, "estimators_")) else 1

    df = pd.DataFrame(rows)
    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    csv_bytes = buf.getvalue()

    file_id = generate_file_id()
    r2_key = make_r2_key(user_id, gid, "playbacks", f"{file_id}.csv")
    storage.put_bytes(r2_key, csv_bytes, "text/csv")

    prec = create_file(
        db,
        user_id=user_id,
        file_id=file_id,
        file_type="playback",
        game=gid,
        display_name=playback_name,
        metadata={
            "playback": r2_key,
            "info": {
                "count": len(rows),
                "duration": duration,
                "crashed": crashed,
                "model_id": rec.id,
                "model_name": rec.display_name,
                "model_type": mtype,
                "n_estimators": n_estimators,
                "forest": forest,
            },
        },
    )

    return {
        "ok": True,
        "id": prec.id,
        "name": prec.id,
        "display_name": prec.display_name,
        "total_steps": len(rows),
        "duration": duration,
        "metadata": prec.file_meta,
    }
