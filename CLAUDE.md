# Document Generation Agent

Agentic document generator: takes title, type, topic, optional reference file → plans, writes, and compiles a styled document downloadable as PDF.

## Stack
- Frontend: Next.js 14, React 18, TypeScript, Tailwind CSS, react-markdown (`frontend/`)
- Backend: FastAPI, Python 3.11+, managed with uv (`backend/`)
- AI: LangChain with Groq (LLaMA 3.3) or xAI (Grok) — selected by `LLM_PROVIDER`
- PDF: xhtml2pdf. Parsing: pypdf, python-docx
- Data: Supabase (auth, `documents` table, private `documents` bucket)

## Commands
- Backend: `cd backend && uv sync && uv run uvicorn main:app --reload` (http://localhost:8000)
- Frontend: `cd frontend && npm install && npm run dev` (http://localhost:3000)

## Conventions
- Frontend `/api/*` calls go through `frontend/src/lib/api.ts`; Next.js proxies them to the backend.
- Agent tools live in `backend/tools/document_tools.py` (plan_outline / write_section / finalize).
- Never commit `.env` files or API keys. Use `.env.example` for new variables.
- Keep the backend route → service → tool layering: routes in `backend/routes/`, logic in `backend/services/`.

## Frontend design system
- Theme "ink & paper": warm paper surfaces, ink text, one indigo accent, light and dark. Colours are CSS variables in `frontend/src/app/globals.css`, exposed as Tailwind names in `tailwind.config.ts` (`bg-surface`, `text-muted`, `bg-primary`, `border-border` ...).
- Never use raw palette colours (`zinc-500`, `emerald-700`) or hex values in components. Use the token names so both themes work.
- Build UI from `frontend/src/components/ui/` (Button, Input, Field, Card, Badge, Alert, Segmented ...). Add a component there before repeating a long class string.
- Headings use the serif font (`font-serif`); body text is Inter.
- Use `useConfirm()` and `useToast()` instead of `window.confirm` / `alert`.
- Frontend checks: `npm run typecheck`, `npx next lint`, `npm test`, `npm run build`. Backend: `uv run --with pytest python -m pytest`.

## Rules for Claude
- Run the frontend and backend locally to verify UI or agent changes when possible.
- Do not change the Supabase schema without a matching update to `supabase/schema.sql`.
