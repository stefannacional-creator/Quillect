-- 0012_document_shares: private read-only links to a document (QUI-038). Safe to run again.
--
-- Only the SHA-256 of a link's token is stored, so a copy of this table cannot be turned into
-- working links. The backend (service role) is the only writer and reader: no policies on purpose.

create table if not exists document_shares (
    id              uuid primary key default gen_random_uuid(),
    document_id     uuid not null references documents(id) on delete cascade,
    user_id         uuid not null references auth.users(id) on delete cascade,
    token_hash      text not null unique,
    expires_at      timestamptz,
    revoked_at      timestamptz,
    views           integer not null default 0,
    last_viewed_at  timestamptz,
    created_at      timestamptz not null default now()
);

create index if not exists document_shares_doc_idx on document_shares (document_id);

alter table document_shares enable row level security;
