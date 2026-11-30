-- 0005_usage_daily: per-day usage for the dashboard chart (QUI-021). Safe to run again.

-- The history query filters by user and a date range; this keeps it an index scan.
create index if not exists usage_logs_user_created_idx on usage_logs (user_id, created_at);

-- One row per user per UTC day. security_invoker: the view runs with the caller's rights, so
-- RLS on usage_logs applies and a signed-in user only sees their own days.
create or replace view user_daily_usage with (security_invoker = true) as
select
    user_id,
    (created_at at time zone 'utc')::date as day,
    sum(total_tokens)::bigint             as total_tokens,
    sum(estimated_cost_usd)               as estimated_cost_usd,
    count(*)::int                         as generations
from usage_logs
where user_id is not null
group by user_id, (created_at at time zone 'utc')::date;
