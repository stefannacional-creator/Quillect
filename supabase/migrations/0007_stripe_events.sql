-- 0007_stripe_events: which Stripe events have been handled, so a repeat delivery is ignored
-- (QUI-026). Safe to run again.

create table if not exists stripe_events (
    id         text primary key,
    type       text not null,
    created_at timestamptz not null default now()
);

-- Row-level security on with no policies: only the backend (service role) can touch it.
alter table stripe_events enable row level security;
