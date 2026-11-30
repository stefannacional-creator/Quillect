#!/usr/bin/env bash
# Run the backend tests. Used locally and by .github/workflows/deployment.yml.
#
#   scripts/test.sh [pytest args]
#
# Only the light dependencies the tests need are installed. The heavy ones (supabase,
# langchain, xhtml2pdf) are replaced by fakes in backend/tests/conftest.py.

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root/backend"
uv run --no-project --with pytest --with fastapi --with httpx --with stripe --with markdown --with python-docx pytest -q "$@"
