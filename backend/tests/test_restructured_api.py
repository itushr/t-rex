import os
import sys
import time
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect
from sqlalchemy.orm import sessionmaker

from mlserver.database.models import Base, FileRecord, User
from mlserver.database.session import get_db
from mlserver.database.validators import normalize_game_name, validate_file_metadata
from mlserver.main import app


class InMemoryStorage:
    def __init__(self):
        self.objects: dict[str, bytes] = {}
        self.get_calls: list[str] = []
        self.put_calls: list[str] = []
        self.delete_calls: list[str] = []

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        self.objects[key] = bytes(data)
        self.put_calls.append(key)
        return key

    def get_bytes(self, key: str) -> bytes:
        self.get_calls.append(key)
        if key not in self.objects:
            raise FileNotFoundError(key)
        return self.objects[key]

    def exists(self, key: str) -> bool:
        return key in self.objects

    def delete(self, key: str) -> bool:
        self.delete_calls.append(key)
        self.objects.pop(key, None)
        return True


def _make_samples(n: int = 30) -> list[dict]:
    samples = []
    for i in range(n):
        act = "jump" if i % 3 == 0 else ("duck" if i % 3 == 1 else "none")
        samples.append(
            {
                "speed": 6.5 + (i % 5) * 0.2,
                "obstacle1_x": 120.0 - (i % 10) * 8.0,
                "obstacle1_y": 75.0 if act == "duck" else 100.0,
                "obstacle1_size": 24.0,
                "obstacle1_type": "pterodactyl" if act == "duck" else "cactusSmall",
                "obstacle2_x": -1.0,
                "obstacle2_y": -1.0,
                "obstacle2_size": 0.0,
                "obstacle2_type": "none",
                "jumping": 1 if act == "jump" else 0,
                "ducking": 1 if act == "duck" else 0,
                "time_to_impact": 18.0 - (i % 10),
                "action": act,
            }
        )
    return samples


class RestructuredBackendTests(unittest.TestCase):
    def setUp(self):
        self.db_path = BACKEND_DIR / "tests" / f"_test_{os.getpid()}_{id(self)}.db"
        self.engine = create_engine(
            f"sqlite:///{self.db_path}", connect_args={"check_same_thread": False}
        )

        @event.listens_for(self.engine, "connect")
        def _fk_pragma(dbapi_conn, _rec):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

        Base.metadata.create_all(bind=self.engine)
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.storage = InMemoryStorage()
        self.patches = [
            patch("server.routes.files.get_storage", return_value=self.storage),
            patch("server.routes.private_gameplays.get_storage", return_value=self.storage),
            patch("server.routes.private_models.get_storage", return_value=self.storage),
            patch("server.routes.private_onnx.get_storage", return_value=self.storage),
            patch("server.routes.private_playbacks.get_storage", return_value=self.storage),
            patch("server.services.private_trainer.get_storage", return_value=self.storage),
            patch("server.services.private_rl.get_storage", return_value=self.storage),
            patch("server.services.private_playback.get_storage", return_value=self.storage),
        ]
        for p in self.patches:
            p.start()
        self.client = TestClient(app)

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()
        app.dependency_overrides.clear()
        self.engine.dispose()
        if self.db_path.exists():
            self.db_path.unlink()

    def test_schema_websocket_removal_and_validators(self):
        insp = inspect(self.engine)
        tables = set(insp.get_table_names())
        self.assertEqual(tables, {"users", "files"})

        user_cols = {c["name"] for c in insp.get_columns("users")}
        self.assertEqual(
            user_cols,
            {"id", "type", "name", "email", "password", "created_at", "last_active"},
        )
        file_cols = {c["name"] for c in insp.get_columns("files")}
        self.assertEqual(
            file_cols,
            {"id", "user_id", "type", "display_name", "game", "metadata"},
        )
        file_indexes = {idx["name"] for idx in insp.get_indexes("files")}
        self.assertIn("idx_files_user_id_asc", file_indexes)

        routes = {getattr(r, "path", "") for r in app.routes}
        self.assertNotIn("/ws", routes)

        with self.assertRaises(ValueError):
            normalize_game_name("nonexistent-game")
        self.assertEqual(normalize_game_name("dino"), "t-rex")

        with self.assertRaises(ValueError):
            validate_file_metadata(
                "model",
                {"model": "a.json", "pickle": None, "dataset": None, "model_type": "unsupported_model", "info": {}},
            )
        with self.assertRaises(ValueError):
            validate_file_metadata("gameplay", {"gameplay": "bad.json", "info": {}})
        meta = validate_file_metadata(
            "model",
            {"model": "a.json", "pickle": "ignore.pkl", "dataset": "ignore.csv", "model_type": "q_table", "info": {}},
        )
        self.assertEqual(meta["model_type"], "q_learning")
        self.assertIsNone(meta["pickle"])
        self.assertIsNone(meta["dataset"])

    def test_cookie_auth_me_and_cascade_delete(self):
        r401 = self.client.get("/api/auth/me")
        self.assertEqual(r401.status_code, 401)

        rg = self.client.post("/api/auth/guest")
        self.assertEqual(rg.status_code, 200)
        uid = rg.json()["user_id"]
        set_cookie = rg.headers.get("set-cookie", "")
        self.assertIn("trex_session=", set_cookie)
        self.assertIn("HttpOnly", set_cookie)
        self.assertNotIn("Secure", set_cookie)

        with self.SessionLocal() as db:
            u = db.query(User).filter(User.id == uid).first()
            self.assertIsNotNone(u)
            old_active = u.last_active

        time.sleep(0.05)
        rme = self.client.get("/api/auth/me")
        self.assertEqual(rme.status_code, 200)
        self.assertEqual(rme.json()["user_id"], uid)
        self.assertIn("trex_session=", rme.headers.get("set-cookie", ""))

        with self.SessionLocal() as db:
            u = db.query(User).filter(User.id == uid).first()
            self.assertGreaterEqual(u.last_active, old_active)

            f = FileRecord(
                id="000100010001000100010001",
                user_id=uid,
                type="gameplay",
                display_name="gp_test",
                game="t-rex",
                file_meta={"gameplay": f"{uid}/t-rex/gameplays/0001.csv", "info": {}},
            )
            db.add(f)
            db.commit()
            db.delete(u)
            db.commit()
            remaining = db.query(FileRecord).filter(FileRecord.user_id == uid).count()
            self.assertEqual(remaining, 0)

    def test_cursor_pagination_without_r2_reads_and_crud(self):
        rg = self.client.post("/api/auth/guest")
        uid = rg.json()["user_id"]

        with self.SessionLocal() as db:
            for i in range(12):
                fid = f"{i:024x}"
                db.add(
                    FileRecord(
                        id=fid,
                        user_id=uid,
                        type="gameplay",
                        display_name=f"gameplay_{i}",
                        game="t-rex",
                        file_meta={"gameplay": f"{uid}/t-rex/gameplays/{fid}.csv", "info": {"count": 10}},
                    )
                )
            db.commit()

        p1 = self.client.get("/api/files?limit=5")
        self.assertEqual(p1.status_code, 200)
        d1 = p1.json()
        self.assertEqual(len(d1["files"]), 5)
        self.assertTrue(d1["has_more"])
        self.assertEqual([x["id"] for x in d1["files"]], [f"{i:024x}" for i in range(5)])

        p2 = self.client.get(f"/api/files?limit=5&cursor={d1['next_cursor']}")
        d2 = p2.json()
        self.assertEqual(len(d2["files"]), 5)
        self.assertTrue(d2["has_more"])

        p3 = self.client.get(f"/api/files?limit=5&cursor={d2['next_cursor']}")
        d3 = p3.json()
        self.assertEqual(len(d3["files"]), 2)
        self.assertFalse(d3["has_more"])

        # Listing /api/files must not load any R2 objects
        self.assertEqual(self.storage.get_calls, [])

        # Rename & delete by file ID
        target_id = d1["files"][0]["id"]
        rr = self.client.patch(f"/api/files/{target_id}", json={"display_name": "renamed_run"})
        self.assertEqual(rr.status_code, 200)
        self.assertEqual(rr.json()["display_name"], "renamed_run")

        rd = self.client.delete(f"/api/files/{target_id}")
        self.assertEqual(rd.status_code, 200)
        self.assertIn(f"{uid}/t-rex/gameplays/{target_id}.csv", self.storage.delete_calls)

    def test_train_3_api_pipeline_rl_and_csv_playback(self):
        self.client.post("/api/auth/guest")
        samples = _make_samples(30)
        selected = ["speed", "obstacle1_x", "obstacle1_y", "obstacle1_type"]

        # 1) Save full gameplay (API call 1)
        gp_res = self.client.post(
            "/api/private/gameplays",
            json={"game_id": "t-rex", "samples": samples},
        )
        self.assertEqual(gp_res.status_code, 200)
        gp_id = gp_res.json()["id"]
        self.assertTrue(gp_res.json()["metadata"]["gameplay"].endswith(f"{gp_id}.csv"))

        # 2) Create sliced dataset with selected features (API call 2)
        ds_res = self.client.post(
            "/api/private/models/dataset",
            json={
                "gameplay_id": gp_id,
                "game_id": "t-rex",
                "selected_features": selected,
                "start_idx": 2,
                "end_idx": 28,
            },
        )
        self.assertEqual(ds_res.status_code, 200)
        ds_key = ds_res.json()["dataset_key"]
        self.assertTrue(ds_key.endswith(".csv"))

        # 3) Train model + save .pkl + convert to .onnx (API call 3)
        tr_res = self.client.post(
            "/api/private/models/train",
            json={
                "gameplay_id": gp_id,
                "dataset_key": ds_key,
                "model_type": "decision_tree",
                "game_id": "t-rex",
                "selected_features": selected,
            },
        )
        self.assertEqual(tr_res.status_code, 200, tr_res.text)
        model_data = tr_res.json()
        model_id = model_data["id"]
        self.assertIn(model_id, model_data["metadata"]["model"])
        self.assertTrue(model_data["metadata"]["model"].endswith(".onnx"))
        self.assertTrue(model_data["metadata"]["pickle"].endswith(".pkl"))
        self.assertEqual(model_data["metadata"]["dataset"], ds_key)

        # ONNX binary + meta serving by file.id
        onnx_meta = self.client.get(f"/api/private/onnx/models/{model_id}/meta")
        self.assertEqual(onnx_meta.status_code, 200)
        self.assertEqual(onnx_meta.json()["model_type"], "decision_tree")
        onnx_bin = self.client.get(f"/api/private/onnx/models/{model_id}")
        self.assertEqual(onnx_bin.status_code, 200)
        self.assertGreater(len(onnx_bin.content), 20)

        # RL model save: DQN must export & store a real ONNX neural network (no q_table)
        import numpy as np
        import onnxruntime as ort

        rng = np.random.default_rng(42)
        w1 = rng.normal(0, 0.2, size=(64, 8)).astype(np.float32)
        b1 = np.zeros(8, dtype=np.float32)
        w2 = rng.normal(0, 0.2, size=(8, 4)).astype(np.float32)
        b2 = np.zeros(4, dtype=np.float32)
        w3 = rng.normal(0, 0.2, size=(4, 2)).astype(np.float32)
        b3 = np.array([0.1, -0.1], dtype=np.float32)

        rl_res = self.client.post(
            "/api/private/models/save-rl",
            json={
                "model_type": "dqn",
                "game_id": "t-rex",
                "policy": {
                    "modelType": "dqn",
                    "inputDim": 64,
                    "layerShape": [64, 8, 4, 2],
                    "weights": [
                        {"shape": [64, 8], "data": w1.flatten().tolist()},
                        {"shape": [8], "data": b1.tolist()},
                        {"shape": [8, 4], "data": w2.flatten().tolist()},
                        {"shape": [4], "data": b2.tolist()},
                        {"shape": [4, 2], "data": w3.flatten().tolist()},
                        {"shape": [2], "data": b3.tolist()},
                    ],
                    "telemetry": {"episodes": 4, "trainSteps": 12, "lastLoss": 0.05},
                },
                "actions": ["none", "jump"],
                "features": ["speed", "obstacle1_x"],
                "tries": 4,
            },
        )
        self.assertEqual(rl_res.status_code, 200, rl_res.text)
        rl_id = rl_res.json()["id"]
        rl_meta = rl_res.json()["metadata"]
        self.assertEqual(rl_meta["model_type"], "dqn")
        self.assertTrue(rl_meta["model"].endswith(f"{rl_id}.onnx"))
        self.assertIsNone(rl_meta["pickle"])
        self.assertIsNone(rl_meta["dataset"])

        # Verify saved DQN ONNX binary runs numerically via onnxruntime
        dqn_onnx_res = self.client.get(f"/api/private/onnx/models/{rl_id}")
        self.assertEqual(dqn_onnx_res.status_code, 200)
        sess = ort.InferenceSession(dqn_onnx_res.content)
        x_in = rng.normal(0, 1, size=(1, 64)).astype(np.float32)
        ort_out = sess.run(None, {"float_input": x_in})[0]
        h1 = np.maximum(0.0, x_in @ w1 + b1)
        h2 = np.maximum(0.0, h1 @ w2 + b2)
        expected_q = h2 @ w3 + b3
        np.testing.assert_allclose(ort_out, expected_q, rtol=1e-4, atol=1e-4)

        # Verify DQN /info does not crash on binary .onnx and omits Q-table entries
        dqn_info = self.client.get(f"/api/private/models/{rl_id}/info")
        self.assertEqual(dqn_info.status_code, 200)
        self.assertEqual(dqn_info.json()["layer_shape"], [64, 8, 4, 2])
        self.assertEqual(dqn_info.json()["entries"], [])

        # CSV Playback save + meta + step read
        pb_res = self.client.post(
            "/api/private/playbacks",
            json={
                "model_name": model_id,
                "steps": [
                    {
                        "time": 0.05,
                        "speed": 6.5,
                        "jumping": False,
                        "ducking": False,
                        "obs1": {"x": 110, "y": 100, "type": "cactusSmall", "size": 24},
                        "obs2": {"x": -1, "y": -1, "type": "none", "size": 0},
                    }
                ],
            },
        )
        self.assertEqual(pb_res.status_code, 200)
        pb_id = pb_res.json()["id"]
        self.assertTrue(pb_res.json()["metadata"]["playback"].endswith(f"{pb_id}.csv"))
        step_res = self.client.get(f"/api/private/playbacks/{pb_id}/step/1")
        self.assertEqual(step_res.status_code, 200)
        self.assertEqual(step_res.json()["step"], 1)


if __name__ == "__main__":
    unittest.main()
