#!/bin/sh
set -eu

OLLAMA_HOST="${OLLAMA_HOST:-http://tup-ollama:11434}"
MODELS="${OLLAMA_PULL_MODELS:-qwen2.5-coder:3b}"

echo "[ollama-init] Waiting for Ollama at ${OLLAMA_HOST}..."
until OLLAMA_HOST="${OLLAMA_HOST}" ollama list >/dev/null 2>&1; do
  sleep 2
done

for model in $(echo "${MODELS}" | tr ',' ' '); do
  [ -z "${model}" ] && continue
  echo "[ollama-init] Pulling ${model}..."
  if ! OLLAMA_HOST="${OLLAMA_HOST}" ollama pull "${model}"; then
    echo "[ollama-init] WARN: pull failed for ${model} (stack will still start)"
  fi
done

echo "[ollama-init] Models available:"
OLLAMA_HOST="${OLLAMA_HOST}" ollama list
