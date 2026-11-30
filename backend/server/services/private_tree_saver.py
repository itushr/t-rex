import json, time, uuid
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from server.database.crud import create_model
from server.services.storage import get_storage, make_r2_key
from server.services.user_storage import sanitize_name


def save_user_tree_model(
    db: Session,
    user_id: str,
    model_name: Optional[str] = None,
    game_id: str = "dino",
    model_type: str = "decision_tree",
    tree: Optional[Dict[str, Any]] = None,
    trees: Optional[List[Dict[str, Any]]] = None,
    accuracy: float = 0.0,
    samples: int = 0,
    features: Optional[List[str]] = None,
    actions: Optional[List[str]] = None,
) -> Dict[str, Any]:
    raw_name = model_name or f"model_{time.strftime('%Y%m%d_%H%M%S')}_{model_type}"
    cname = sanitize_name(raw_name)
    gid = game_id or "dino"
    now_ts = time.time()
    feats = features or []
    acts = actions or ["none", "jump", "duck"]
    tree_list = trees if trees is not None else ([tree] if tree is not None else [])
    n_est = len(tree_list) or 1

    bundle = {
        "name": cname, "model_type": model_type, "game_id": gid,
        "features": feats, "actions": acts, "accuracy": accuracy,
        "samples": samples, "tree": tree or (trees[0] if trees else None),
        "trees": tree_list, "n_estimators": n_est,
        "created_at": now_ts, "timestamp": now_ts,
    }
    meta_bytes = json.dumps(bundle, indent=2).encode("utf-8")
    storage = get_storage()
    meta_key = make_r2_key(user_id, gid, "models", f"{cname}_meta.json")
    bundle_key = make_r2_key(user_id, gid, "models", f"{cname}.json")

    storage.put_bytes(meta_key, meta_bytes, "application/json")
    storage.put_bytes(bundle_key, meta_bytes, "application/json")

    rec = create_model(
        db,
        id=f"mod_{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        game_id=gid,
        name=cname,
        filename=f"{cname}.json",
        model_type=model_type,
        r2_bundle_key=bundle_key,
        r2_onnx_key=meta_key,
        r2_meta_key=meta_key,
        accuracy=accuracy,
        features=feats,
        actions=acts,
        created_at=now_ts,
    )
    return {
        "ok": True, "model_name": cname, "accuracy": accuracy,
        "samples": samples, "features": feats, "actions": acts, "model_type": model_type,
        "sr_no": rec.sr_no, "display_name": rec.display_name,
    }
