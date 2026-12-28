-- Character heights, and one 3D-printable model (STL) per wiki page.
--
-- The file lives in a private bucket at
--   campaigns/{campaign_id}/wiki/{page_id}/{random uuid}.stl
-- and follows its page: whoever can read (and therefore edit) the page can see,
-- upload, replace and remove its model.

-- ---------------------------------------------------------------------------
-- Height in the game world. Printed size is derived from it at one fixed scale,
-- so every miniature matches the others whatever units its file was made in.
-- ---------------------------------------------------------------------------

alter table public.wiki_pages
  add column height_cm integer check (height_cm between 1 and 10000);

grant insert (height_cm), update (height_cm) on table public.wiki_pages to authenticated;

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table public.wiki_page_models (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null unique references public.wiki_pages (id) on delete cascade,
  -- Must sit in this page's own folder, so that replacing or removing a model can
  -- never be pointed at another page's file.
  storage_path text not null
    check (storage_path ~ ('^campaigns/[0-9a-f-]{36}/wiki/' || page_id::text || '/[0-9a-f-]{36}\.stl$')),
  -- The name it was uploaded with, used again for downloads.
  file_name text not null check (char_length(file_name) between 1 and 200),
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_updated_at before update on public.wiki_page_models
  for each row execute function private.set_updated_at();

alter table public.wiki_page_models enable row level security;
revoke all on table public.wiki_page_models from anon, authenticated;

grant select, delete on table public.wiki_page_models to authenticated;
grant insert (page_id, storage_path, file_name, size_bytes) on table public.wiki_page_models to authenticated;
grant update (storage_path, file_name, size_bytes) on table public.wiki_page_models to authenticated;

create policy "wiki_page_models: read with the page"
  on public.wiki_page_models for select to authenticated
  using (private.can_read_wiki_page(page_id));

create policy "wiki_page_models: create with the page"
  on public.wiki_page_models for insert to authenticated
  with check (private.can_read_wiki_page(page_id));

create policy "wiki_page_models: update with the page"
  on public.wiki_page_models for update to authenticated
  using (private.can_read_wiki_page(page_id))
  with check (private.can_read_wiki_page(page_id));

create policy "wiki_page_models: delete with the page"
  on public.wiki_page_models for delete to authenticated
  using (private.can_read_wiki_page(page_id));

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

-- 50 MiB is the free plan's ceiling for a single file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wiki-models', 'wiki-models', false, 52428800, array['model/stl']);

-- True when the path is well formed, names an existing page in the right
-- campaign, and the caller can read that page.
create function private.can_access_wiki_model(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from regexp_match(
      p_name,
      '^campaigns/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/wiki/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/[0-9a-f-]{36}\.stl$'
    ) as path (parts)
    join public.wiki_pages p
      on p.id = path.parts[2]::uuid
     and p.campaign_id = path.parts[1]::uuid
    where private.can_read_wiki_page(p.id)
  );
$$;

-- True when the caller is DM of the campaign in the path, whether or not the page
-- still exists. Lets the DM clean up the file after deleting a page.
create function private.is_wiki_model_dm(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.is_campaign_dm(
      substring(p_name from '^campaigns/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/')::uuid
    ),
    false
  );
$$;

revoke all on function private.can_access_wiki_model(text) from public, anon;
revoke all on function private.is_wiki_model_dm(text) from public, anon;
grant execute on function private.can_access_wiki_model(text) to authenticated;
grant execute on function private.is_wiki_model_dm(text) to authenticated;

-- No update policy: files are never overwritten, a replacement gets a new path.
create policy "wiki-models: read with the page"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'wiki-models'
    and (private.can_access_wiki_model(name) or private.is_wiki_model_dm(name))
  );

create policy "wiki-models: upload with the page"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'wiki-models' and private.can_access_wiki_model(name));

create policy "wiki-models: delete with the page"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'wiki-models'
    and (private.can_access_wiki_model(name) or private.is_wiki_model_dm(name))
  );
