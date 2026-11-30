-- 0004_storage_usage: per-user document count and bytes, for storage limits (QUI-019).
-- Safe to run again.

-- security_invoker: the view runs with the caller's rights, so RLS on documents applies and a
-- signed-in user can only ever see their own totals. The backend (service role) filters by user_id.
create or replace view user_storage_usage with (security_invoker = true) as
select
    user_id,
    count(*)::int                    as document_count,
    coalesce(sum(file_size), 0)::bigint as used_bytes
from documents
where user_id is not null
group by user_id;
