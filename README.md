# Document Generation Agent

A simple agentic document generator that takes a title, type, topic, and optional reference file, then uses an AI agent to plan, write, and compile a fully-formatted document — downloadable as a PDF.

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React 18, TypeScript, Tailwind CSS, `react-markdown` |
| Backend | FastAPI, Python 3.11+, uv |
| AI / LLM | LangChain + Groq (LLaMA 3.3) or xAI (Grok) — both free tier |
| PDF | xhtml2pdf (pure Python, no system libs needed) |
| File parsing | pypdf (PDF), python-docx (DOCX), plain text / Markdown |

## Project Structure

```
Document_Generation/
├── backend/
│   ├── main.py                  # FastAPI app entry point
│   ├── pyproject.toml           # Python deps (managed by uv)
│   ├── .env.example             # Copy to .env and fill in keys
│   ├── routes/
│   │   ├── generate.py          # POST /api/generate/stream  +  /api/generate/pdf
│   │   └── upload.py            # POST /api/upload-reference
│   ├── services/
│   │   ├── agent_service.py     # LangChain agentic loop
│   │   ├── llm_service.py       # LLM provider switcher (Groq / xAI)
│   │   └── pdf_service.py       # Markdown → PDF
│   └── tools/
│       └── document_tools.py    # plan_outline / write_section / finalize tools
└── frontend/
    ├── src/
    │   ├── app/page.tsx          # Main page
    │   ├── components/           # DocumentForm, DocumentPreview, AgentLog
    │   └── utils/api.ts          # All fetch calls to the backend
    └── next.config.mjs           # Proxies /api/* to the backend
```

## Setup

### 1. Backend

**Requirements:** Python 3.11+ and [uv](https://docs.astral.sh/uv/getting-started/installation/)

```bash
cd backend

# Create the virtual environment
uv venv

# Copy and fill in environment variables
cp .env.example .env
# Edit .env — set LLM_PROVIDER and the matching API key (see below)

# Install dependencies
uv sync

# Run the backend
uv run uvicorn main:app --reload
# Runs on http://localhost:8000
```

**`.env` keys:**

| Key | Required | Description |
|-----|----------|-------------|
| `LLM_PROVIDER` | Yes | `groq` or `xai` |
| `GROQ_API_KEY` | If using Groq | Free at [console.groq.com](https://console.groq.com) |
| `LLM_MODEL` | No | Override the default model |

---

### 2. Frontend

**Requirements:** Node.js 18+

```bash
cd frontend

# Copy and fill in Supabase credentials
cp .env.local.example .env.local
# Edit .env.local — set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
# (Supabase dashboard → your project → Settings → API)

npm install

npm run dev
# Runs on http://localhost:3000
```

The Next.js dev server proxies all `/api/*` requests to `http://localhost:8000` automatically — no CORS config needed locally.

### 3. Database migrations

The schema lives in `supabase/migrations/NNNN_name.sql`. The deploy pipeline applies every file that
is not yet recorded in the `schema_migrations` table, in filename order, before the backend deploys.
To apply them by hand (needs a Supabase [access token](https://supabase.com/dashboard/account/tokens)):

```bash
SUPABASE_PROJECT_REF=<project ref> SUPABASE_ACCESS_TOKEN=<token> python scripts/apply_migrations.py
```

Going live: see [docs/LAUNCH.md](docs/LAUNCH.md) for the environment checklist, the order of steps,
the smoke test (`python scripts/smoke.py <site> [<backend>]`) and the rollback notes.

To change the schema, add a new numbered file; never edit one that has already been applied.
Every statement must be safe to run twice (`create table if not exists`,
`drop policy if exists` before `create policy`, `create or replace view`), and a file must not
contain `begin` or `commit`.

---

## How it works

1. Fill in the form (title, document type, topic, writing style)
2. Optionally attach a reference file (PDF, DOCX, TXT, or Markdown) — its text is extracted and passed to the agent as context
3. Click **Generate Document** — the agent streams its progress live (outline → sections → finalize)
4. Click **Download PDF** to get a styled PDF of the finished document
