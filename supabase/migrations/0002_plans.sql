-- 0002_plans: subscription columns on user_plans and a free plan row for every user (QUI-015).
-- Safe to run again.

alter table user_plans add column if not exists status text not null default 'active';
alter table user_plans add column if not exists stripe_customer_id text;
alter table user_plans add column if not exists stripe_subscription_id text;
alter table user_plans add column if not exists current_period_end timestamptz;
alter table user_plans add column if not exists cancel_at_period_end boolean not null default false;
alter table user_plans add column if not exists updated_at timestamptz not null default now();

alter table user_plans drop constraint if exists user_plans_status_check;
alter table user_plans add constraint user_plans_status_check
    check (status in ('active', 'trialing', 'past_due', 'canceled'));

-- Plain unique indexes allow many NULLs, so users without Stripe ids do not collide.
create unique index if not exists user_plans_stripe_customer_idx on user_plans (stripe_customer_id);
create unique index if not exists user_plans_stripe_subscription_idx on user_plans (stripe_subscription_id);

-- monthly_token_quota becomes an optional per-user override. Until now every row carried the
-- default (200000), which would hide a paid plan's higher quota, so that value means "no override".
alter table user_plans alter column monthly_token_quota drop not null;
alter table user_plans alter column monthly_token_quota drop default;
update user_plans set monthly_token_quota = null where monthly_token_quota = 200000;

-- Every new account gets a free plan row. The function is security definer so it can write
-- the table no matter who signs up; it only ever inserts the new user's own id.
create or replace function handle_new_user_plan() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.user_plans (user_id) values (new.id) on conflict (user_id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created_plan on auth.users;
create trigger on_auth_user_created_plan
    after insert on auth.users
    for each row execute function handle_new_user_plan();

-- Accounts that existed before this migration.
insert into user_plans (user_id) select id from auth.users on conflict (user_id) do nothing;
