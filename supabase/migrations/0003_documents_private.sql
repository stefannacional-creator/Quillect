-- 0003_documents_private: private storage bucket and per-user object paths (QUI-017).
-- Safe to run again.

-- The bucket must be private: documents are read through the backend, never by public URL.
-- If SUPABASE_STORAGE_BUCKET on Render is not 'documents', change the id here to match.
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
on conflict (id) do update set public = false;

-- New objects live at {user_id}/{file_name}; the full path is stored here. Rows saved before
-- this migration have no path until scripts/migrate_storage_paths.py has moved their file.
alter table documents add column if not exists storage_path text;

-- The public URL is no longer stored or returned.
alter table documents alter column storage_url drop not null;

create index if not exists documents_user_created_idx on documents (user_id, created_at desc);
