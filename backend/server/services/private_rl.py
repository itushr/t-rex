import json
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from server.database.crud import create_file, generate_file_id
from server.database.validators import normalize_game_name, normalize_model_type
from server.services.storage import get_storage, make_r2_key


def save_user_rl_model(
    db: Session,
    user_id: str,
    policy: Dict[str, Any],
    model_name: Optional[str] = None,
    model_type: str = "q_learning",
    game_id: str = "t-rex",
    actions: Optional[List[str]] = None,
    features: Optional[List[str]] = None,
    tries: int = 1,
) -> Dict[str, Any]:
    gid = normalize_game_name(game_id)
    mtype = normalize_model_type(model_type)
    file_id = generate_file_id()
    acts = actions or ["jump", "duck", "none"]
    feats = features or []

    q_table = policy.get("qTableSnapshot") if isinstance(policy, dict) and "qTableSnapshot" in policy else policy
    if not isinstance(q_table, dict):
        q_table = {}

    qtable_entries = []
    for state_key, qvals in q_table.items():
        if not isinstance(qvals, dict):
            continue
        best_act = max(qvals.items(), key=lambda kv: kv[1])[0] if qvals else (acts[0] if acts else "none")
        best_val = float(qvals.get(best_act, 0.0)) if qvals else 0.0
        qtable_entries.append({
            "stateKey": state_key,
            "values": qvals,
            "bestAction": best_act,
            "bestValue": best_val,
        })

    payload = {
        "id": file_id,
        "model_type": mtype,
        "game": gid,
        "features": feats,
        "actions": acts,
        "q_table": q_table,
        "policy": policy,
        "qtable_entries": qtable_entries,
        "tries": tries,
    }
    json_bytes = json.dumps(payload, indent=2).encode("utf-8")
    r2_key = make_r2_key(user_id, gid, "models", f"{file_id}.json")
    get_storage().put_bytes(r2_key, json_bytes, "application/json")

    rec = create_file(
        db,
        user_id=user_id,
        file_id=file_id,
        file_type="model",
        game=gid,
        display_name=model_name,
        metadata={
            "model": r2_key,
            "pickle": None,
            "dataset": None,
            "model_type": mtype,
            "info": {
                "tries": tries,
                "features": feats,
                "actions": acts,
                "states_count": len(q_table),
            },
        },
    )
    return {
        "ok": True,
        "id": rec.id,
        "model_name": rec.id,
        "display_name": rec.display_name,
        "game": rec.game,
        "model_type": mtype,
        "tries": tries,
        "metadata": rec.file_meta,
    }
