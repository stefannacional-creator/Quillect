---
description: Check the project builds and is ready to deploy
---

Prepare this project for deployment:

1. Run `git status` and stop if there are uncommitted changes. Ask the user before continuing.
2. Backend: `cd backend && uv sync`, then confirm `uv run python -c "import main"` succeeds.
3. Frontend: `cd frontend && npm install && npm run build`. Fix any build errors.
4. Confirm `Docker-compose.yml` still matches the required env keys in `.env.example`.
5. Report the result of each step. Do not push or deploy unless the user asks.
