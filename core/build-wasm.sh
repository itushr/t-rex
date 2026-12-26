#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WASM_ROOT="$(cd "${ROOT_DIR}/.." && pwd)/frontend/src/wasm"

cd "${ROOT_DIR}"

build_wasm() {
  local pkg="$1"
  local lib_name="$2"
  local out_dir="${WASM_ROOT}/${pkg}"
  mkdir -p "${out_dir}"
  cargo build -p "${pkg}" --target wasm32-unknown-unknown --release
  wasm-bindgen \
    --target web \
    --out-dir "${out_dir}" \
    --out-name "${pkg}" \
    "${ROOT_DIR}/target/wasm32-unknown-unknown/release/${lib_name}.wasm"
  echo "Built ${pkg} WASM -> ${out_dir}"
}

build_wasm "t-rex" "t_rex"
build_wasm "q-learning" "q_learning"
build_wasm "dqn" "dqn"
build_wasm "decision-tree" "decision_tree"
build_wasm "random-forest" "random_forest"
