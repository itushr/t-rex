from typing import Any, Dict, Optional

VALID_USER_TYPES = {"guest", "perma"}
VALID_FILE_TYPES = {"model", "gameplay", "playback"}

GAME_ALIASES = {
    "dino": "t-rex",
    "trex": "t-rex",
    "t-rex": "t-rex",
    "flappybird": "flappy-bird",
    "flappy": "flappy-bird",
    "flappy-bird": "flappy-bird",
    "pacman": "pacman",
    "pac-man": "pacman",
}
SUPPORTED_GAMES = {"t-rex", "flappy-bird", "pacman"}

MODEL_TYPE_ALIASES = {
    "decisiontree": "decision_tree",
    "decision-tree": "decision_tree",
    "decision_tree": "decision_tree",
    "dt": "decision_tree",
    "randomforest": "random_forest",
    "random-forest": "random_forest",
    "random_forest": "random_forest",
    "rf": "random_forest",
    "qlearning": "q_learning",
    "q-learning": "q_learning",
    "q_learning": "q_learning",
    "qtable": "q_learning",
    "q_table": "q_learning",
    "dqn": "dqn",
    "deep_q_network": "dqn",
    "q_network": "dqn",
    "qnetwork": "dqn",
}
SUPPORTED_MODEL_TYPES = {"decision_tree", "random_forest", "q_learning", "dqn"}
RL_MODEL_TYPES = {"q_learning", "dqn"}


def normalize_game_name(game: Optional[str]) -> str:
    raw = (game or "").strip().lower().replace("_", "-")
    norm = GAME_ALIASES.get(raw, raw)
    if norm not in SUPPORTED_GAMES:
        raise ValueError(f"Unsupported game '{game}'. Supported games: {sorted(SUPPORTED_GAMES)}")
    return norm


def normalize_model_type(model_type: Optional[str]) -> str:
    raw = (model_type or "").strip().lower().replace("-", "_").replace(" ", "_")
    norm = MODEL_TYPE_ALIASES.get(raw, MODEL_TYPE_ALIASES.get(raw.replace("_", ""), raw))
    if norm not in SUPPORTED_MODEL_TYPES:
        raise ValueError(
            f"Unsupported model_type '{model_type}'. Supported: {sorted(SUPPORTED_MODEL_TYPES)}"
        )
    return norm


def _require_r2_key(value: Any, field: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"metadata.{field} must be a non-empty R2 key string")
    return value.strip()


def _optional_r2_key(value: Any, field: str) -> Optional[str]:
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"metadata.{field} must be null or a non-empty R2 key string")
    return value.strip()


def _require_info_dict(value: Any) -> Dict[str, Any]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("metadata.info must be an object/dict")
    return value


def validate_file_metadata(file_type: str, metadata: Dict[str, Any]) -> Dict[str, Any]:
    if file_type not in VALID_FILE_TYPES:
        raise ValueError(f"Invalid file type '{file_type}'. Allowed: {sorted(VALID_FILE_TYPES)}")
    if not isinstance(metadata, dict):
        raise ValueError("File metadata must be a JSON object")

    info = _require_info_dict(metadata.get("info"))

    if file_type == "model":
        model_key = _require_r2_key(metadata.get("model"), "model")
        mtype = normalize_model_type(metadata.get("model_type"))
        if mtype in RL_MODEL_TYPES:
            pickle_key = None
            dataset_key = None
        else:
            pickle_key = _optional_r2_key(metadata.get("pickle"), "pickle")
            dataset_key = _optional_r2_key(metadata.get("dataset"), "dataset")
        return {
            "model": model_key,
            "pickle": pickle_key,
            "dataset": dataset_key,
            "model_type": mtype,
            "info": info,
        }

    if file_type == "gameplay":
        gameplay_key = _require_r2_key(metadata.get("gameplay"), "gameplay")
        if not gameplay_key.endswith(".csv"):
            raise ValueError("metadata.gameplay must point to a .csv R2 key")
        return {
            "gameplay": gameplay_key,
            "info": info,
        }

    playback_key = _require_r2_key(metadata.get("playback"), "playback")
    if not playback_key.endswith(".csv"):
        raise ValueError("metadata.playback must point to a .csv R2 key")
    return {
        "playback": playback_key,
        "info": info,
    }
