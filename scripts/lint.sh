#!/usr/bin/env bash
# Lint the project. Used locally and by .github/workflows/deployment.yml.
#
#   scripts/lint.sh [backend|frontend|all]     (default: all)
#
# Backend:  ruff (errors, pyflakes, warnings; configured in backend/pyproject.toml)
# Frontend: TypeScript type-check + `next lint`
#
# Frontend dependencies must already be installed (`npm install` in frontend/).
# `all` runs both and reports every failure instead of stopping at the first.

set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUFF_VERSION="0.17.6"

lint_backend() {
  echo "==> Linting backend (ruff ${RUFF_VERSION})"
  (cd "$root/backend" && uvx "ruff@${RUFF_VERSION}" check .)
}

lint_frontend() {
  echo "==> Linting frontend (tsc + next lint)"
  (cd "$root/frontend" && npm run typecheck && npm run lint)
}

target="${1:-all}"
status=0

case "$target" in
  backend)  lint_backend  || status=1 ;;
  frontend) lint_frontend || status=1 ;;
  all)
    lint_backend  || status=1
    lint_frontend || status=1
    ;;
  *)
    echo "Usage: $0 [backend|frontend|all]" >&2
    exit 2
    ;;
esac

if [ "$status" -eq 0 ]; then
  echo "Lint passed."
else
  echo "Lint failed." >&2
fi
exit "$status"
