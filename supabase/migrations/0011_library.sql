-- 0011_library: favourites and tags for the document library (QUI-037). Safe to run again.
alter table documents add column if not exists favorite boolean not null default false;
alter table documents add column if not exists tags text[] not null default '{}';

create index if not exists documents_tags_idx on documents using gin (tags);
create index if not exists documents_user_fav_idx on documents (user_id, favorite) where favorite;
