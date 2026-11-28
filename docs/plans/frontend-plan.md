# Frontend plan: auth wrap-up, design, functionality

Status: executed on 2026-11-29. See "Progress" below for what is done and what is left.
Stack: Next.js 14 (app router), React 18, Tailwind 3, Supabase Auth, FastAPI backend.

Order of work: **Epic A (auth wrap-up) → Epic D (design) → Epic F (functionality)**.
Design comes before functionality so new features are built on the new components once.

## Progress

- **Done:** A1–A5, D0–D10, F1, F2, F3, F4, F5, F6, F9, F11, F12 (unit and component tests), F13, and Markdown export from F7.
- **Not done, needs your decision or a real Supabase project:**
  - A6: verify against a real Supabase project (token issuer, audience, algorithm; email confirm; reset; Google).
  - F7 DOCX export: needs a backend library choice.
  - F8 regenerate: needs the generation inputs stored on each document (schema change).
  - F10 delete account: destructive; needs your decision on what is removed.
  - F12 Playwright smoke test: needs a real backend and Supabase.
- **Design decision taken (D0):** a new "ink & paper" theme (warm paper, ink text, indigo accent) with light and dark modes, instead of the earlier emerald/zinc and slate/indigo mix.

## What existed before this work (checked in the code)

- Screens: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/dashboard`, `/inventory` (list), `/inventory/new` (generate), `/inventory/[id]` (view, edit, PDF).
- No design system. Colours and sizes are hard-coded Tailwind classes in 9+ files. `tailwind.config.ts` has an empty `theme.extend`.
- The login page has the rich look (grid background, animations). Register, forgot and reset use a plain card. The app screens use a third, simpler style.
- Archive confirmation uses `window.confirm` in two places. There are no toasts, skeletons or error boundaries.
- Generation cannot be cancelled (no `AbortController`). A failed save after generation keeps the text only in memory.
- `GET /api/auth/me` and `DELETE ...?permanent=true` exist in the API client but no screen uses them.
- No ESLint config, no frontend test runner.

---

## Epic A: Auth wrap-up

Done: backend token checks, password reset, email-confirm fix, callback fix, redirects, 401 handling, profile trigger.

| ID | Slice | Size | Depends on |
|----|-------|------|------------|
| A1 | **Fix open redirect in `safeNextPath`.** Parse with `new URL()` and compare origin. Blocks `/%09/evil.com`. | S | none |
| A2 | **Add a test runner (Vitest) and test `safeNextPath` and `friendlyAuthError`.** | S | A1 |
| A3 | **Backend: JWKS fetch fixes.** Make `get_current_user` a plain `def`, limit forced key refresh to once a minute, catch `JOSEError`, return 401 (not 500) for bad tokens. | S | none |
| A4 | **Backend: `pytest.ini` with `pythonpath = .`** so plain `pytest` works. | S | none |
| A5 | **Skip `?next=` after an explicit sign-out.** | S | none |
| A6 | **Verify against a real Supabase project:** token `iss`, `aud` and `alg`; email confirm; password reset; Google. Record the result in the PR. | S | A1, A3 |

Acceptance for A1: unit tests pass for `//x.com`, `/\x.com`, `/%09/x.com`, `https://x.com`, `/login`, and `/inventory/1`.

---

## Epic D: Design

Goal: one consistent look across all screens, built from shared tokens and components.

**D0 is a decision, not code. Everything else waits for it.** I did not have a brief, so the direction below is a proposal to react to.

> Proposed direction: keep the calm, light, "document workspace" feel of the login page (warm off-white, zinc text, one emerald accent, Inter). Apply it to every screen. No gradients, glows or emoji.

| ID | Slice | Size | Depends on |
|----|-------|------|------------|
| D0 | **Confirm design direction.** Choose: keep the login look as the reference, or supply a reference site/screenshot. | S | you |
| D1 | **Design tokens.** Put colours, radius, shadows and spacing in `tailwind.config.ts` (`theme.extend`) and CSS variables. Replace the unused `--bg-*` variables in `globals.css`. | S | D0 |
| D2 | **Base components** in `components/ui/`: Button (variants, sizes, loading), Input, Select, Textarea, Field (label + error), Badge, Card, Alert, Spinner. Each with focus ring and disabled state. | M | D1 |
| D3 | **Auth screens.** One `AuthLayout` for login, register, forgot, reset and callback. Register, forgot and reset get the login look. Replace the duplicated input classes with D2 components. | M | D2 |
| D4 | **App shell.** Restyle `Sidebar`, `MobileNav` and `AppShell` (spacing, active state, collapsed state, mobile drawer). | M | D2 |
| D5 | **Dashboard.** Restyle `StatsCard`, `RecentDocuments`, `TagCloud`. Add skeleton loading and an empty state for new users. | M | D2, D4 |
| D6 | **Inventory list.** Restyle `DocumentCard` and `DocumentFilter`. Skeleton rows. Empty state with a "New document" action. Real pagination component. | M | D2, D4 |
| D7 | **Generate screen.** Restyle `DocumentForm`, `AgentLog` and `DocumentPreview`. Make the form a stepper or grouped sections so it is not one long column. Clear progress states. | L | D2, D4 |
| D8 | **Document detail.** Restyle the reader and the editor. Sticky action bar. Better Markdown typography. | M | D2, D4 |
| D9 | **Accessibility and responsive pass.** Check contrast (WCAG AA), keyboard order, focus visibility, labels, and screens at 360, 768 and 1280 px. | M | D3–D8 |
| D10 | **Motion.** Keep the login animations. Add only short, purposeful transitions elsewhere. Respect `prefers-reduced-motion`. | S | D9 |

Acceptance for the epic: no hard-coded hex colours or repeated input class strings outside `components/ui/`; every screen uses the same Button and Input; Lighthouse accessibility score of 95 or more on login, dashboard, inventory and generate.

---

## Epic F: Functionality

Each slice is shippable on its own. All depend on D2 (base components) unless noted.

| ID | Slice | Size | Depends on |
|----|-------|------|------------|
| F1 | **Toasts and confirm dialog.** Replace both `window.confirm` calls with a dialog and add toasts for save, archive, copy and errors. | S | D2 |
| F2 | **Cancel generation.** Add an `AbortController` to `generateDocument` and a Stop button. Backend stops the agent when the client disconnects (check `StreamingResponse` behaviour). | M | none |
| F3 | **Never lose generated text.** If saving fails, keep the document and offer Retry save and Download Markdown. Also keep the form values if the page reloads (sessionStorage). | M | F1 |
| F4 | **Unsaved changes guard** in the editor: warn on navigate or close when `dirty`. Optional autosave draft locally. | S | F1 |
| F5 | **Search and filters.** Debounce search, keep filters in the URL (already partly done), show active filter chips, and clear-all. Fix the list's `useEffect` dependencies. | S | D6 |
| F6 | **Archive and restore.** Add an "Archived" view with Restore, and a "Delete permanently" action (the API already supports `permanent=true`). | M | F1 |
| F7 | **Export.** Download as Markdown and DOCX alongside the existing PDF. DOCX needs a backend endpoint. | M | none |
| F8 | **Regenerate a section or whole document** from the detail page, with the original inputs saved. Needs the generate inputs stored on the document (backend and schema change). | L | F2 |
| F9 | **Profile and settings page.** Edit display name and avatar, change password, sign out of other sessions. Uses the existing `/api/auth/me`. | M | D3 |
| F10 | **Delete account.** Confirm dialog, backend endpoint that removes the user and their storage files. | M | F9, F1 |
| F11 | **Error boundaries and offline handling.** Route-level `error.tsx`, `not-found.tsx`, and a banner when the API is unreachable. | S | D2 |
| F12 | **Frontend tests.** Component tests for forms and the API client (401 sign-out, error mapping). One Playwright smoke test: sign in, generate, open, export. | M | A2 |
| F13 | **Lint and CI.** Add the ESLint config, run `tsc`, `lint`, `test` and `build` in the existing GitHub workflow. | S | A2 |

Acceptance examples:
- F2: pressing Stop ends the stream within 1 second, shows "Stopped", and the backend request ends.
- F3: with the network blocked during save, the generated text is still on screen and Retry succeeds after the network returns.
- F6: an archived document disappears from the main list, appears under Archived, and Restore returns it with its tags and status.

---

## Suggested milestones

1. **M1, safe to ship auth:** A1, A2, A3, A4, A6.
2. **M2, design foundation:** D0, D1, D2, D3, D4.
3. **M3, screens:** D5, D6, D7, D8, D9, D10.
4. **M4, core functionality:** F1, F2, F3, F4, F5, F6.
5. **M5, extras and quality:** F7, F9, F11, F12, F13, then F8 and F10.

## Open questions

1. Design direction (D0): keep the login look, or follow a reference?
2. F8 needs the generation inputs stored with each document. Are you happy to change the `documents` table for that?
3. F7: is DOCX export needed, or are Markdown and PDF enough?
4. F10: should deleting an account remove all documents immediately?
