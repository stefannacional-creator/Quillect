-- 0006_user_settings: per-user preferences (QUI-023). Safe to run again.

create table if not exists user_settings (
    user_id               uuid primary key references auth.users(id) on delete cascade,
    display_name          text,
    default_document_type text,
    default_style         text,
    default_instructions  text,
    updated_at            timestamptz not null default now()
);

-- The API validates too; these keep the table sane if something else ever writes to it.
alter table user_settings drop constraint if exists user_settings_display_name_len;
alter table user_settings add constraint user_settings_display_name_len
    check (display_name is null or char_length(display_name) <= 80);
alter table user_settings drop constraint if exists user_settings_instructions_len;
alter table user_settings add constraint user_settings_instructions_len
    check (default_instructions is null or char_length(default_instructions) <= 2000);

alter table user_settings enable row level security;

-- Read-only for the owner. Writes go through the backend (service role), never the REST API.
drop policy if exists "Users can read own settings" on user_settings;
create policy "Users can read own settings"
    on user_settings for select
    using (auth.uid() = user_id);
