# Launch runbook

How to put Quillect in front of real users, in order. The plan with owners and "done when" tests is
`tickets/QUI-039.md`; this is the practical version. Steps marked **you** need your accounts or a decision.

## 1. Environment

Set these before the first real deploy. A missing one is the most common cause of a broken launch.

**Vercel (frontend)**

| Variable | Value |
|---|---|
| `BACKEND_URL` | the Render service address, no trailing slash. `/api/*` is proxied there |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon (public) key |
| `NEXT_PUBLIC_SITE_URL` | the public address, used for the share image and links |
| `NEXT_PUBLIC_CONTACT_EMAIL` | optional; the address shown in Contact, Privacy and Terms |

**Render (backend)**

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | the service-role key lives **only** here |
| `SUPABASE_STORAGE_BUCKET` | `documents` (private) |
| `LLM_PROVIDER` and its key (`GROQ_API_KEY` or `XAI_API_KEY`) | the model provider |
| `FRONTEND_URL` | the public site address (CORS and share links) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTHLY` | billing; leave out to run without payments |
| `DAILY_TOKEN_CEILING` | tokens one user may spend per UTC day; default 150000, `0` turns it off |
| `AGENT_TIMEOUT_SECONDS` | longest a run may take; default 120 |

**Supabase**: Authentication > URL configuration: Site URL and redirect URLs set to the public
address. Authentication > SMTP: your own sender (see section 4).

**You:** rotate any key that has ever been pasted into a chat, ticket, log or screenshot, and revoke
the old one.

## 2. Database

1. Take a backup (Supabase > Database > Backups, or an export).
2. Apply migrations in order with `scripts/apply_migrations.py` (it records what ran). Migrations 0008
   to 0012 are new: versions, PDF template, generation jobs, library, share links.
3. Dry-run `scripts/migrate_storage_paths.py` once and read the output.
4. Check every table has row-level security and no write policy:
   `select tablename, rowsecurity from pg_tables where schemaname = 'public';` (all `true`).

## 3. Smoke test

After every deploy:

```
python scripts/smoke.py https://your-site https://your-backend
```

It checks the pages, the proxy, that protected routes refuse anonymous calls, and that an unknown
share link is a plain, uncached 404. Then do one real pass by hand with a test account: sign up,
generate a document, edit it, preview and download the PDF, create and revoke a share link, delete
the account.

## 4. Things only you can do

- **Email that arrives.** Supabase's built-in sender is rate limited. Set a custom SMTP provider, add
  SPF and DKIM for your domain, edit the confirm and reset templates to say Quillect, and sign up from
  a fresh Gmail and Outlook address to see the mail land in the inbox.
- **Bot protection** on sign-up and reset (Cloudflare Turnstile or hCaptcha, both free tiers).
- **Stripe, in order:** test mode first (`stripe listen --forward-to <backend>/api/billing/webhook`,
  `stripe trigger checkout.session.completed`, one test-card checkout, a cancel, a failed payment, an
  upgrade then downgrade, deleting an account that has a live subscription); then live keys and a real
  small purchase and refund. Decide the Pro price from real cost per document first.
- **Legal.** `/privacy` and `/terms` are written for how Quillect really behaves, but they are a
  draft: have them read by someone qualified, and decide the refund wording (the terms currently say
  no refund for a period already started).
- **Monitoring.** Add Sentry (frontend and backend) and an uptime check on `/health` that alerts your
  phone. Render free instances sleep: use an always-on instance or a keep-warm ping, or the first
  generation after a quiet spell can fail.
- **Cost alert** on the model provider's dashboard, so the ceiling is not your only guard.
- **Real browsers.** Only headless Chrome has been used. Try Safari (macOS and iOS), Firefox and
  Android Chrome, especially the PDF preview (pdf.js) and voice-free flows.

## 5. If it goes wrong

- **Frontend:** Vercel > Deployments > promote the previous deployment.
- **Backend:** Render > Deploys > roll back to the previous deploy.
- **Database:** migrations only move forward. A bad migration is fixed by a new migration, or by
  restoring the backup from step 2 (which loses data written since). This is why the backup comes first.
- **Runaway cost:** set `DAILY_TOKEN_CEILING` lower on Render and redeploy, or pause the model key.
- **A leaked share link:** revoke it from the document's Share panel; it stops at once.
- **Generation stuck:** a run with no heartbeat for 90 s is shown as interrupted and can be resumed or
  discarded from the Generate page. Jobs older than 7 days are removed automatically.

## 6. Known risks to remember

- Generation runs inside the backend process (QUI-035). Run **one** backend instance, or add a queue
  first.
- The built-in token estimates (QUI-036) are rough guesses until there is real usage to measure.
- Next.js is pinned to the latest 14.x. Newer security advisories are fixed only in 15.5.x and later,
  which is a framework upgrade of its own (see QUI-039, item 1.8). Vercel's platform covers part of
  that exposure; plan the upgrade soon after launch.
- pdf.js 3.x is used for the PDF preview with eval disabled. Upgrade it with the Next.js upgrade.
