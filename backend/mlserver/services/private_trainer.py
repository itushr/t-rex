import io
from typing import Any, Dict, List, Optional
import joblib
import pandas as pd
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import FloatTensorType
from sklearn.metrics import accuracy_score
from sqlalchemy.orm import Session
from ml.games.filtered_adapter import FilteredGameAdapter
from ml.registry import get_game_adapter, get_model_adapter
from ml.trainer import prepare_training_data
from mlserver.database.crud import create_file, generate_file_id, get_file
from mlserver.database.validators import normalize_game_name, normalize_model_type
from mlserver.services.local_trainer import _ensure_diversity
from mlserver.services.storage import get_storage, make_r2_key


def create_sliced_dataset(
    db: Session,
    user_id: str,
    game_id: str,
    samples: Optional[List[Dict[str, Any]]] = None,
    gameplay_id: Optional[str] = None,
    selected_features: Optional[List[str]] = None,
    start_idx: Optional[int] = None,
    end_idx: Optional[int] = None,
) -> Dict[str, Any]:
    gid = normalize_game_name(game_id)
    storage = get_storage()

    if not samples and gameplay_id:
        gp = get_file(db, user_id, gameplay_id, file_type="gameplay")
        if not gp:
            raise ValueError("Gameplay not found")
        gp_key = (gp.file_meta or {}).get("gameplay")
        if not gp_key:
            raise ValueError("Gameplay R2 key missing")
        raw_df = pd.read_csv(io.BytesIO(storage.get_bytes(gp_key)))
        samples = raw_df.to_dict(orient="records")

    if not samples:
        raise ValueError("Samples or gameplay_id required")

    sliced = samples[start_idx:end_idx] if (start_idx is not None or end_idx is not None) else samples
    if not sliced:
        raise ValueError("Sliced dataset cannot be empty")

    df = pd.DataFrame(sliced)
    ga = FilteredGameAdapter(get_game_adapter(gid), selected_features)

    # Keep only selected numeric + categorical features + target action column in dataset replica
    allowed_cols = list(dict.fromkeys(list(ga.numeric_features) + list(ga.categorical_features)))
    keep_cols = [c for c in allowed_cols if c in df.columns]
    if ga.target_column in df.columns:
        keep_cols.append(ga.target_column)
    dataset_df = df[keep_cols] if keep_cols else df

    dataset_id = generate_file_id()
    dataset_key = make_r2_key(user_id, gid, "datasets", f"{dataset_id}.csv")

    buf = io.BytesIO()
    dataset_df.to_csv(buf, index=False)
    storage.put_bytes(dataset_key, buf.getvalue(), "text/csv")

    actions = (
        sorted(dataset_df[ga.target_column].dropna().astype(str).str.strip().str.lower().unique().tolist())
        if ga.target_column in dataset_df.columns
        else []
    )
    return {
        "ok": True,
        "dataset_id": dataset_id,
        "dataset_key": dataset_key,
        "game": gid,
        "samples_count": len(dataset_df),
        "features": allowed_cols,
        "actions": actions,
    }


def train_user_model(
    db: Session,
    user_id: str,
    samples: Optional[List[Dict[str, Any]]] = None,
    model_name: Optional[str] = None,
    model_type: str = "decision_tree",
    selected_features: Optional[List[str]] = None,
    game_id: str = "t-rex",
    gameplay_id: Optional[str] = None,
    dataset_key: Optional[str] = None,
) -> Dict[str, Any]:
    gid = normalize_game_name(game_id)
    mtype = normalize_model_type(model_type)
    storage = get_storage()

    if not samples and dataset_key:
        df_raw = pd.read_csv(io.BytesIO(storage.get_bytes(dataset_key)))
        samples = df_raw.to_dict(orient="records")
    elif not samples and gameplay_id:
        gp = get_file(db, user_id, gameplay_id, file_type="gameplay")
        if not gp:
            raise ValueError("Gameplay not found")
        gp_key = (gp.file_meta or {}).get("gameplay")
        df_raw = pd.read_csv(io.BytesIO(storage.get_bytes(gp_key)))
        samples = df_raw.to_dict(orient="records")

    if not samples:
        raise ValueError("Cannot train with 0 samples")

    df = _ensure_diversity(pd.DataFrame(samples))
    ga = FilteredGameAdapter(get_game_adapter(gid), selected_features)
    ma = get_model_adapter(mtype)

    X, y, categories, features = prepare_training_data(df, ga)
    model = ma.create_instance()
    ma.fit(model, X, y)
    acc = float(accuracy_score(y, ma.predict(model, X)))

    initial_types = [("float_input", FloatTensorType([None, len(features)]))]
    onx = convert_sklearn(model, initial_types=initial_types, options={id(model): {"zipmap": False}})
    actions = sorted(y.unique().tolist())

    file_id = generate_file_id()

    if not dataset_key:
        ds = create_sliced_dataset(
            db=db,
            user_id=user_id,
            game_id=gid,
            samples=samples,
            selected_features=selected_features,
        )
        dataset_key = ds["dataset_key"]

    bundle = {
        "id": file_id,
        "model": model,
        "model_type": mtype,
        "game": gid,
        "features": features,
        "numeric_features": ga.numeric_features,
        "categorical_features": ga.categorical_features,
        "categories": categories,
        "actions": actions,
    }

    buf = io.BytesIO()
    joblib.dump(bundle, buf)
    pkl_bytes = buf.getvalue()
    onnx_bytes = onx.SerializeToString()

    pkl_key = make_r2_key(user_id, gid, "models", f"{file_id}.pkl")
    onnx_key = make_r2_key(user_id, gid, "models", f"{file_id}.onnx")

    storage.put_bytes(pkl_key, pkl_bytes, "application/octet-stream")
    storage.put_bytes(onnx_key, onnx_bytes, "application/octet-stream")

    rec = create_file(
        db,
        user_id=user_id,
        file_id=file_id,
        file_type="model",
        game=gid,
        display_name=model_name,
        metadata={
            "model": onnx_key,
            "pickle": pkl_key,
            "dataset": dataset_key,
            "model_type": mtype,
            "info": {
                "accuracy": round(acc * 100, 2),
                "features": features,
                "numeric_features": ga.numeric_features,
                "type_features": ga.categorical_features,
                "categories": categories,
                "actions": actions,
                "samples": len(df),
                "gameplay_id": gameplay_id,
            },
        },
    )

    return {
        "ok": True,
        "id": rec.id,
        "model_name": rec.id,
        "display_name": rec.display_name,
        "game": rec.game,
        "accuracy": round(acc * 100, 2),
        "samples": len(df),
        "features": features,
        "actions": actions,
        "model_type": mtype,
        "metadata": rec.file_meta,
    }
