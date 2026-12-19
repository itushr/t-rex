#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="$(cd "${ROOT_DIR}/.." && pwd)/frontend/public/wasm/t-rex"

mkdir -p "${OUT_DIR}"
cd "${ROOT_DIR}"

cargo build -p t-rex --target wasm32-unknown-unknown --release
wasm-bindgen \
  --target web \
  --out-dir "${OUT_DIR}" \
  --out-name t-rex \
  "${ROOT_DIR}/target/wasm32-unknown-unknown/release/t_rex.wasm"

echo "Built T-Rex WASM -> ${OUT_DIR}"
