#!/usr/bin/env bash
# TUP - Validation Suite
# Run from repo root: ./validate.sh
# Exit code 0 = all checks passed.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DASH="$ROOT/tup-dashboard"
PASS=0
FAIL=0
WARN=0

green() { printf '\033[0;32m[PASS]\033[0m %s\n' "$*"; }
red()   { printf '\033[0;31m[FAIL]\033[0m %s\n' "$*"; }
info()  { printf '\033[0;36m[INFO]\033[0m %s\n' "$*"; }
warn()  { printf '\033[0;33m[WARN]\033[0m %s\n' "$*"; }

check() {
  local label="$1"; shift
  if "$@" &>/dev/null; then
    green "$label"
    (( PASS++ )) || true
  else
    red "$label"
    (( FAIL++ )) || true
  fi
}

check_warn() {
  local label="$1"; shift
  if "$@" &>/dev/null; then
    green "$label"
    (( PASS++ )) || true
  else
    warn "$label"
    (( WARN++ )) || true
  fi
}

api() {
  curl -sf --max-time 3 "http://localhost:55000${1}" -o /dev/null
}

api_json() {
  curl -sf --max-time 3 "http://localhost:55000${1}"
}

echo ""
info "TUP - Validation Suite"
echo "────────────────────────────────────────"

# ── Toolchain ────────────────────────────────
echo ""
info "Toolchain"
check      "python3 available"          python3 --version
check      "node ≥ 20 available"        node --version
check      "pnpm available"             pnpm --version
check      "git available"              git --version
check_warn "docker available"           docker --version
check_warn "docker compose available"   docker compose version

NODE_VER=$(node -e "process.stdout.write(process.version.slice(1).split('.')[0])" 2>/dev/null || echo 0)
if (( NODE_VER < 20 )); then
  red "node version is $NODE_VER — need ≥ 20"
  (( FAIL++ )) || true
else
  green "node version $NODE_VER (≥ 20)"
  (( PASS++ )) || true
fi

# ── Monorepo structure ────────────────────────
echo ""
info "Monorepo structure"
for dir in tup-dashboard tup-manager brand tup-detection; do
  check "dir: $dir" test -d "$ROOT/$dir"
done
check "detection engine"     test -f "$ROOT/tup-detection/tup-manager/tup_manager/detection_engine.py"
check "detection bridge"     test -f "$ROOT/tup-manager/tup_manager/detection_service.py"
check "policies/rules"       test -d "$ROOT/tup-detection/policies/rules"
check "README.md"            test -f "$ROOT/README.md"
check ".env.example"         test -f "$ROOT/.env.example"
check "docker-compose.yml"   test -f "$ROOT/docker-compose.yml"
check "docker-compose.ephemeral.yml" test -f "$ROOT/docker-compose.ephemeral.yml"

# ── Manager: production files ─────────────────
echo ""
info "Manager - production files"
check "requirements.txt"               test -f "$ROOT/tup-manager/requirements.txt"
check "Dockerfile"                     test -f "$ROOT/tup-manager/Dockerfile"

# ── Collector: production files ───────────────
echo ""
info "Collector - production files"
check "tup-collector/Dockerfile"       test -f "$ROOT/tup-collector/Dockerfile"
check "ollama_collector.py"            test -f "$ROOT/tup-collector/tup_collector/ollama_collector.py"
check "scripts/synthetic_collector.py" test -f "$ROOT/scripts/synthetic_collector.py"
check "scripts/nvidia_collector.py"   test -f "$ROOT/scripts/nvidia_collector.py"

# ── Dashboard: production files ───────────────
echo ""
info "Dashboard - production files"
check ".dockerignore"          test -f "$DASH/.dockerignore"
check "Dockerfile"             test -f "$DASH/Dockerfile"
check "package.json"           test -f "$DASH/package.json"
check "pnpm-lock.yaml"         test -f "$DASH/pnpm-lock.yaml"
check "node_modules installed" test -d "$DASH/node_modules"
check "lib/tup-api.ts"         test -f "$DASH/lib/tup-api.ts"
check "lib/tup-data.ts"        test -f "$DASH/lib/tup-data.ts"
check "lib/utils.ts"           test -f "$DASH/lib/utils.ts"
check "app/layout.tsx"         test -f "$DASH/app/layout.tsx"
check "app/page.tsx"           test -f "$DASH/app/page.tsx"

# ── Scripts ───────────────────────────────────
echo ""
info "Scripts"
check "scripts/seed_db.py"               test -f "$ROOT/scripts/seed_db.py"
check "scripts/seed_registry.py"         test -f "$ROOT/scripts/seed_registry.py"
check "scripts/reset_db.py"              test -f "$ROOT/scripts/reset_db.py"
check "scripts/smoke_detection.py"       test -f "$ROOT/scripts/smoke_detection.py"
check "scripts/link-detection.sh"        test -f "$ROOT/scripts/link-detection.sh"

# ── Dashboard: TypeScript ─────────────────────
echo ""
info "Dashboard - TypeScript"
if [ -d "$DASH/node_modules" ]; then
  TSC_OUT=$(cd "$DASH" && pnpm exec tsc --noEmit 2>&1 || true)
  TSC_ERRORS=$(echo "$TSC_OUT" | grep -c "error TS" || true)
  if (( TSC_ERRORS == 0 )); then
    green "tsc --noEmit: no errors"
    (( PASS++ )) || true
  else
    warn "tsc: $TSC_ERRORS error(s) (ignoreBuildErrors is on)"
    echo "$TSC_OUT" | grep "error TS" | head -5
    (( WARN++ )) || true
  fi
else
  warn "skipping tsc — node_modules not installed"
  (( WARN++ )) || true
fi

# ── Dashboard: lint ───────────────────────────
echo ""
info "Dashboard - lint"
if [ -d "$DASH/node_modules" ]; then
  if (cd "$DASH" && pnpm lint 2>&1 | tail -3); then
    green "lint passed"
    (( PASS++ )) || true
  else
    warn "lint reported issues"
    (( WARN++ )) || true
  fi
else
  warn "skipping lint — node_modules not installed"
  (( WARN++ )) || true
fi

# ── Manager: live health check ────────────────
echo ""
info "Manager - live health (http://localhost:55000)"
if api "/api/v1/health"; then
  green "manager reachable"
  (( PASS++ )) || true

  HEALTH=$(api_json "/api/v1/health" 2>/dev/null || echo "{}")
  EVENT_COUNT=$(echo "$HEALTH"  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('event_count',0))" 2>/dev/null || echo 0)
  ALERT_COUNT=$(echo "$HEALTH"  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('alert_count',0))" 2>/dev/null || echo 0)
  RULES_COUNT=$(echo "$HEALTH"  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('rules_count',0))" 2>/dev/null || echo 0)

  green "events in DB: $EVENT_COUNT  |  alerts: $ALERT_COUNT"
  (( PASS++ )) || true

  if (( RULES_COUNT >= 6 )); then
    green "detection engine wired: rules_count = $RULES_COUNT (>= 6)"
    (( PASS++ )) || true
  else
    red "detection engine not wired: rules_count = $RULES_COUNT (< 6)"
    (( FAIL++ )) || true
  fi

  DETECTION_STACK=$(echo "$HEALTH" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('detection_stack',''))" 2>/dev/null || echo "")
  if [[ "$DETECTION_STACK" == "full" ]]; then
    green "detection stack: full (L1 + Sentinel L2 + Judge L3 connected)"
    (( PASS++ )) || true
  elif [[ "$DETECTION_STACK" == "l1_only" ]]; then
    warn "detection stack: L1 only — Sentinel and/or Judge not connected (set keys in .env for full hybrid stack)"
    (( WARN++ )) || true
  fi

  # Ingest smoke: POST a jailbreak event and assert an alert (needs TUP_COLLECTOR_KEY).
  if [ -n "${TUP_COLLECTOR_KEY:-}" ]; then
    if TUP_API="http://localhost:55000" python3 "$ROOT/scripts/smoke_detection.py" >/dev/null 2>&1; then
      green "detection smoke: jailbreak prompt → alert persisted"
      (( PASS++ )) || true
    else
      red "detection smoke failed — jailbreak prompt produced no alert"
      (( FAIL++ )) || true
    fi
  else
    warn "detection smoke skipped — set TUP_COLLECTOR_KEY to enable ingest smoke"
    (( WARN++ )) || true
  fi
else
  warn "manager not running — skipping live checks"
  warn "  start with: cd tup-manager && uvicorn tup_manager.main:app --reload --port 55000"
  (( WARN++ )) || true
fi

# ── Docker Compose: syntax check ──────────────
echo ""
info "Docker Compose - config syntax"
if command -v docker &>/dev/null && docker compose version &>/dev/null 2>&1; then
  if (cd "$ROOT" && docker compose config --quiet 2>&1); then
    green "docker-compose.yml syntax valid"
    (( PASS++ )) || true
  else
    red "docker-compose.yml has errors"
    (cd "$ROOT" && docker compose config 2>&1 | tail -10)
    (( FAIL++ )) || true
  fi
else
  warn "docker not available — skipping compose syntax check"
  (( WARN++ )) || true
fi

# ── Dashboard: build probe (optional) ─────────
echo ""
info "Dashboard - build probe (next build, slow)"
if [[ "${VALIDATE_RUN_BUILD:-0}" == "1" ]]; then
  if (cd "$DASH" && pnpm build 2>&1 | tail -10); then
    green "next build succeeded"
    (( PASS++ )) || true
  else
    red "next build failed"
    (( FAIL++ )) || true
  fi
else
  warn "build probe skipped (set VALIDATE_RUN_BUILD=1 to enable)"
  (( WARN++ )) || true
fi

# ── Summary ───────────────────────────────────
echo ""
echo "════════════════════════════════════════"
printf "  Passed: \033[0;32m%d\033[0m   Warned: \033[0;33m%d\033[0m   Failed: \033[0;31m%d\033[0m\n" "$PASS" "$WARN" "$FAIL"
echo "════════════════════════════════════════"
echo ""

if (( FAIL > 0 )); then
  red "Validation FAILED — fix issues above before proceeding."
  exit 1
else
  green "All hard checks passed."
  exit 0
fi
