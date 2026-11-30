-- 0008_document_versions: edit history for documents (QUI-029). Safe to run again.
--
-- The Storage object stays the CURRENT content. This table keeps the contents it replaced.

alter table documents add column if not exists version        integer     not null default 1;
alter table documents add column if not exists updated_at     timestamptz not null default now();
alter table documents add column if not exists version_source text        not null default 'generated';
alter table documents add column if not exists version_note   text;

create table if not exists document_versions (
    id           uuid primary key default gen_random_uuid(),
    document_id  uuid not null references documents(id) on delete cascade,
    user_id      uuid not null references auth.users(id) on delete cascade,
    version      integer not null,
    content      text not null,
    size         integer not null,
    source       text not null,
    note         text,
    created_at   timestamptz not null default now(),
    unique (document_id, version)
);

create index if not exists document_versions_doc_idx on document_versions (document_id, version desc);

-- Read-own only. The backend writes with the service role; a write policy here would let a user
-- rewrite their own history through Supabase's REST API.
alter table document_versions enable row level security;
drop policy if exists "Users can read own versions" on document_versions;
create policy "Users can read own versions" on document_versions for select
    using (auth.uid() = user_id);
