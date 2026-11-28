-- Run this in your Supabase project: SQL Editor → New Query

create table if not exists documents (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid references auth.users(id) on delete set null,
    title           text not null,
    document_type   text not null,
    topic           text not null,
    style           text not null default 'professional',
    file_name       text not null unique,
    storage_url     text not null,
    file_size       integer not null,
    created_at      timestamptz not null default now()
);

-- Index for fetching a user's documents quickly
create index if not exists documents_user_id_idx on documents(user_id);

-- Row-level security: users can only read their own documents
alter table documents enable row level security;

create policy "Users can read own documents"
    on documents for select
    using (auth.uid() = user_id);

create policy "Service role can insert"
    on documents for insert
    with check (true);

-- ---------------------------------------------------------------------------
-- user_plans — one row per user, defines their monthly token quota
-- ---------------------------------------------------------------------------

create table if not exists user_plans (
    user_id              uuid primary key references auth.users(id) on delete cascade,
    plan                 text not null default 'free',
    monthly_token_quota  integer not null default 200000,
    created_at           timestamptz not null default now()
);

alter table user_plans enable row level security;

create policy "Users can read own plan"
    on user_plans for select
    using (auth.uid() = user_id);

create policy "Service role can manage plans"
    on user_plans for all
    with check (true);

-- ---------------------------------------------------------------------------
-- usage_logs — one row per document generation run
-- ---------------------------------------------------------------------------

create table if not exists usage_logs (
    id                  uuid primary key default gen_random_uuid(),
    user_id             uuid references auth.users(id) on delete set null,
    document_id         uuid references documents(id) on delete set null,
    provider            text not null,
    model               text not null,
    input_tokens        integer not null default 0,
    output_tokens       integer not null default 0,
    total_tokens        integer not null default 0,
    estimated_cost_usd  numeric(10, 6) not null default 0,
    created_at          timestamptz not null default now()
);

create index if not exists usage_logs_user_id_idx on usage_logs(user_id);
create index if not exists usage_logs_created_at_idx on usage_logs(created_at);

alter table usage_logs enable row level security;

create policy "Users can read own usage"
    on usage_logs for select
    using (auth.uid() = user_id);

create policy "Service role can insert usage"
    on usage_logs for insert
    with check (true);

-- ---------------------------------------------------------------------------
-- user_monthly_usage — aggregated view for quota checks
-- ---------------------------------------------------------------------------

create or replace view user_monthly_usage as
select
    user_id,
    date_trunc('month', created_at)      as month,
    sum(total_tokens)::integer            as total_tokens,
    sum(estimated_cost_usd)               as total_cost_usd
from usage_logs
group by user_id, date_trunc('month', created_at);
