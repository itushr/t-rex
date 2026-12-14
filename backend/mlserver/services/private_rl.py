import io
import json
from typing import Any, Dict, List, Optional
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from sqlalchemy.orm import Session
from mlserver.database.crud import create_file, generate_file_id
from mlserver.database.validators import normalize_game_name, normalize_model_type
from mlserver.services.storage import get_storage, make_r2_key


def _build_dqn_onnx_bytes(
    policy: Dict[str, Any],
    actions: List[str],
) -> tuple[bytes, int, List[int]]:
    raw_weights = policy.get("weights") if isinstance(policy, dict) else None
    if not isinstance(raw_weights, list) or len(raw_weights) < 2 or len(raw_weights) % 2 != 0:
        raise ValueError("DQN requires paired weight and bias tensors to export ONNX")

    layer_pairs: List[tuple[np.ndarray, np.ndarray]] = []
    for idx in range(0, len(raw_weights), 2):
        w_item = raw_weights[idx] or {}
        b_item = raw_weights[idx + 1] or {}
        w_shape = w_item.get("shape")
        w_data = w_item.get("data")
        b_shape = b_item.get("shape")
        b_data = b_item.get("data")
        if not w_shape or len(w_shape) != 2 or not isinstance(w_data, list):
            raise ValueError(f"Invalid DQN kernel tensor at index {idx}")
        if not b_shape or len(b_shape) != 1 or not isinstance(b_data, list):
            raise ValueError(f"Invalid DQN bias tensor at index {idx + 1}")
        w_arr = np.asarray(w_data, dtype=np.float32).reshape(tuple(int(s) for s in w_shape))
        b_arr = np.asarray(b_data, dtype=np.float32).reshape(tuple(int(s) for s in b_shape))
        if w_arr.shape[1] != b_arr.shape[0]:
            raise ValueError("Mismatched DQN layer kernel and bias dimensions")
        layer_pairs.append((w_arr, b_arr))

    for i in range(len(layer_pairs) - 1):
        if layer_pairs[i][0].shape[1] != layer_pairs[i + 1][0].shape[0]:
            raise ValueError("Disconnected consecutive DQN layer dimensions")

    input_dim = int(layer_pairs[0][0].shape[0])
    output_dim = int(layer_pairs[-1][0].shape[1])
    if actions and len(actions) != output_dim:
        raise ValueError(f"DQN output size ({output_dim}) does not match actions count ({len(actions)})")

    layer_shape = [input_dim] + [int(w.shape[1]) for w, _ in layer_pairs]

    initializers = []
    nodes = []
    curr_tensor = "float_input"
    num_layers = len(layer_pairs)

    for layer_idx, (w_arr, b_arr) in enumerate(layer_pairs):
        w_name = f"W{layer_idx}"
        b_name = f"B{layer_idx}"
        initializers.append(numpy_helper.from_array(w_arr, name=w_name))
        initializers.append(numpy_helper.from_array(b_arr, name=b_name))

        is_last = layer_idx == num_layers - 1
        gemm_out = "q_values" if is_last else f"gemm_{layer_idx}"
        nodes.append(
            helper.make_node(
                "Gemm",
                inputs=[curr_tensor, w_name, b_name],
                outputs=[gemm_out],
                alpha=1.0,
                beta=1.0,
                transA=0,
                transB=0,
            )
        )
        if not is_last:
            relu_out = f"relu_{layer_idx}"
            nodes.append(helper.make_node("Relu", inputs=[gemm_out], outputs=[relu_out]))
            curr_tensor = relu_out

    graph = helper.make_graph(
        nodes=nodes,
        name="DQN_QNetwork",
        inputs=[helper.make_tensor_value_info("float_input", TensorProto.FLOAT, [None, input_dim])],
        outputs=[helper.make_tensor_value_info("q_values", TensorProto.FLOAT, [None, output_dim])],
        initializer=initializers,
    )
    model_proto = helper.make_model(
        graph,
        producer_name="trex-dqn",
        ir_version=9,
        opset_imports=[helper.make_opsetid("", 13)],
    )
    onnx.checker.check_model(model_proto)

    buf = io.BytesIO()
    buf.write(model_proto.SerializeToString())
    return buf.getvalue(), input_dim, layer_shape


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

    if mtype == "dqn":
        onnx_bytes, input_dim, layer_shape = _build_dqn_onnx_bytes(policy, acts)
        r2_key = make_r2_key(user_id, gid, "models", f"{file_id}.onnx")
        get_storage().put_bytes(r2_key, onnx_bytes, "application/octet-stream")
        telemetry = policy.get("telemetry") if isinstance(policy, dict) else None
        normalization = policy.get("normalization") if isinstance(policy, dict) else None
        feature_order = (policy.get("featureOrder") if isinstance(policy, dict) else None) or feats
        info: Dict[str, Any] = {
            "tries": tries,
            "features": feature_order,
            "actions": acts,
            "input_dim": input_dim,
            "layer_shape": layer_shape,
            "param_count": sum(
                int(np.prod(w["shape"])) for w in (policy.get("weights") or []) if isinstance(w, dict) and w.get("shape")
            ),
        }
        if isinstance(normalization, dict):
            info["normalization"] = normalization
        if isinstance(telemetry, dict):
            info["telemetry"] = telemetry
    else:
        q_table = policy if isinstance(policy, dict) else {}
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
        info = {
            "tries": tries,
            "features": feats,
            "actions": acts,
            "states_count": len(q_table),
        }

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
            "info": info,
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
