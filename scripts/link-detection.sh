#!/usr/bin/env bash
# Symlink read-only detection motor into tup-manager for local uvicorn dev.
# Docker builds COPY from tup-detection instead — no symlinks needed in containers.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DET="$ROOT/tup-detection/tup-manager/tup_manager"
MGR="$ROOT/tup-manager/tup_manager"

if [[ ! -d "$DET" ]]; then
  echo "tup-detection not found at $DET" >&2
  exit 1
fi

MODULES=(
  benign_guard.py
  detection_engine.py
  ensemble_classifier.py
  injection_classifier.py
  nvidia_judge_engine.py
  prompt_segments.py
  rules_engine.py
  text_normalize.py
)

for f in "${MODULES[@]}"; do
  if [[ ! -f "$DET/$f" ]]; then
    echo "missing motor file: $DET/$f" >&2
    exit 1
  fi
  ln -sf "../../tup-detection/tup-manager/tup_manager/$f" "$MGR/$f"
done

echo "Linked ${#MODULES[@]} detection modules into tup-manager/tup_manager/"
