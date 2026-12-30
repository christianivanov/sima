#!/bin/sh
# Compila el núcleo a WASM con SIMD y lo deja en web/sima.wasm. El resto del juego es estático.
# Necesita: rustup target add wasm32-unknown-unknown   (wasm-opt es opcional)
set -e
cd "$(dirname "$0")"
RUSTFLAGS="-C target-feature=+simd128,+bulk-memory,+sign-ext,+nontrapping-fptoint" cargo build --release --target wasm32-unknown-unknown
IN=target/wasm32-unknown-unknown/release/sima.wasm
if command -v wasm-opt >/dev/null; then wasm-opt -O3 --all-features "$IN" -o web/sima.wasm; else cp "$IN" web/sima.wasm; fi
echo "web/sima.wasm listo ($(wc -c < web/sima.wasm) bytes)"
