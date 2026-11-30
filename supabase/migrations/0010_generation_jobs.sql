-- 0010_generation_jobs: a document being written survives a dropped connection (QUI-035). Safe to run again.

create table if not exists generation_jobs (
    id             uuid primary key default gen_random_uuid(),
    user_id        uuid not null references auth.users(id) on delete cascade,
    status         text not null default 'running'
                   check (status in ('running', 'complete', 'failed', 'canceled', 'interrupted')),
    request        jsonb not null,
    outline        jsonb not null default '[]'::jsonb,
    sections       jsonb not null default '{}'::jsonb,
    input_tokens   integer not null default 0,
    output_tokens  integer not null default 0,
    document_id    uuid references documents(id) on delete set null,
    error          text,
    heartbeat_at   timestamptz not null default now(),
    created_at     timestamptz not null default now()
);

create index if not exists generation_jobs_user_idx on generation_jobs (user_id, created_at desc);

-- Read-own only. The run is written by the backend with the service role.
alter table generation_jobs enable row level security;
drop policy if exists "Users can read own jobs" on generation_jobs;
create policy "Users can read own jobs" on generation_jobs for select using (auth.uid() = user_id);
