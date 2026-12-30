#!/bin/sh
# Compila el núcleo a WASM y lo deja en web/core.js (base64, para que el juego sea 100% estático).
# Necesita: rustup target add wasm32-unknown-unknown   (wasm-opt es opcional)
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
IN=target/wasm32-unknown-unknown/release/sima.wasm
OUT=target/sima.wasm
if command -v wasm-opt >/dev/null; then wasm-opt -O3 --all-features "$IN" -o "$OUT"; else cp "$IN" "$OUT"; fi
printf 'window.SIMA_WASM="%s";\n' "$(base64 < "$OUT" | tr -d '\n')" > web/core.js
echo "web/core.js listo ($(wc -c < "$OUT") bytes de WASM)"
