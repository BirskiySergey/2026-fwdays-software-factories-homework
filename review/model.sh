#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
model=3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
binary=aac979ac7f84804fefd2805c084f773b9fe8835d5030200d0570b020ffd1ea5e
fetch() {
  curl --fail --silent --show-error --location --retry 2 --max-time 240 "$1" -o "$2"
  echo "$3  $2" | sha256sum -c -
}
fetch 'https://github.com/ggml-org/llama.cpp/releases/download/b13378/llama-b13378-bin-ubuntu-x64.tar.gz' llama.tar.gz "$binary"
mkdir -p llama
tar -xzf llama.tar.gz -C llama
server=$(find llama -name llama-server -type f -print -quit)
fetch 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf' review.gguf "$model"
export LD_LIBRARY_PATH="$(dirname "$server")"
"$server" -m review.gguf -c 16384 -np 1 -t "$(nproc)" --host 127.0.0.1 --port 8788 >server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..90}; do
  if curl -sf http://127.0.0.1:8788/health >/dev/null; then
    node "$GITHUB_WORKSPACE/review/model.mjs"
    exit 0
  fi
  if ! kill -0 "$pid" 2>/dev/null; then tail -20 server.log; exit 1; fi
  sleep 1
done
exit 1
