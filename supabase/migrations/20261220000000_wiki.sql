-- Phase 3 wiki: pages, DM secrets, links, revisions (design spec 4.3).
-- Assets and uploads come in a later migration.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.wiki_pages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  slug text not null
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 160),
  type text not null default 'other'
    check (type in ('character', 'npc', 'location', 'faction', 'item', 'lore', 'session', 'other')),
  -- Tiptap document.
  body jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  -- Plain text of the document, extracted by the client on save. Feeds search.
  body_text text not null default '',
  summary text not null default '' check (char_length(summary) <= 300),
  -- Type-specific infobox fields: an ordered array of {"label": ..., "value": ...}.
  attributes jsonb not null default '[]'::jsonb check (jsonb_typeof(attributes) = 'array'),
  parent_id uuid references public.wiki_pages (id) on delete set null,
  visibility text not null default 'players' check (visibility in ('players', 'dm_only')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', title), 'A')
    || setweight(to_tsvector('simple', summary), 'B')
    || setweight(to_tsvector('simple', body_text), 'C')
  ) stored,
  unique (campaign_id, slug)
);

create index wiki_pages_search_idx on public.wiki_pages using gin (search);
create index wiki_pages_parent_id_idx on public.wiki_pages (parent_id);
create index wiki_pages_created_by_idx on public.wiki_pages (created_by);

-- A separate table because RLS is row-level: a secret column on wiki_pages
-- would be readable by players through the API whatever the UI hides.
create table public.wiki_page_secrets (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null unique references public.wiki_pages (id) on delete cascade,
  body jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Maintained by a trigger from the page body; never written by clients.
create table public.wiki_links (
  id uuid primary key default gen_random_uuid(),
  from_page_id uuid not null references public.wiki_pages (id) on delete cascade,
  to_page_id uuid not null references public.wiki_pages (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (from_page_id, to_page_id)
);

create index wiki_links_to_page_id_idx on public.wiki_links (to_page_id);

-- Append-only, written by a trigger.
create table public.wiki_revisions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.wiki_pages (id) on delete cascade,
  title text not null,
  body jsonb not null,
  edited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wiki_revisions_page_id_idx on public.wiki_revisions (page_id, created_at desc);
create index wiki_revisions_edited_by_idx on public.wiki_revisions (edited_by);

create trigger set_updated_at before update on public.wiki_pages
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.wiki_page_secrets
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS helpers
-- ---------------------------------------------------------------------------

create function private.can_read_wiki_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.wiki_pages p
    where p.id = p_page_id
      and (
        private.is_campaign_dm(p.campaign_id)
        or (p.visibility = 'players' and private.is_campaign_member(p.campaign_id))
      )
  );
$$;

create function private.is_wiki_page_dm(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.wiki_pages p
    where p.id = p_page_id
      and private.is_campaign_dm(p.campaign_id)
  );
$$;

revoke all on function private.can_read_wiki_page(uuid) from public, anon;
revoke all on function private.is_wiki_page_dm(uuid) from public, anon;
grant execute on function private.can_read_wiki_page(uuid) to authenticated;
grant execute on function private.is_wiki_page_dm(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers: links and revisions follow the page body
-- ---------------------------------------------------------------------------

-- A wiki link is a Tiptap node {"type": "wikiLink", "attrs": {"slug": ...}}.
create function private.sync_wiki_page()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.body is distinct from old.body then
    -- Outgoing links of this page.
    delete from public.wiki_links l where l.from_page_id = new.id;

    insert into public.wiki_links (from_page_id, to_page_id)
    select distinct new.id, target.id
    from jsonb_path_query(new.body, '$.** ? (@.type == "wikiLink").attrs.slug') as linked (slug)
    join public.wiki_pages target
      on target.campaign_id = new.campaign_id
     and target.slug = linked.slug #>> '{}'
    where target.id <> new.id
    on conflict do nothing;
  end if;

  if tg_op = 'INSERT' then
    -- Pages that already linked to this slug before the page existed.
    insert into public.wiki_links (from_page_id, to_page_id)
    select source.id, new.id
    from public.wiki_pages source
    where source.campaign_id = new.campaign_id
      and source.id <> new.id
      and jsonb_path_exists(
        source.body,
        '$.** ? (@.type == "wikiLink" && @.attrs.slug == $slug)',
        jsonb_build_object('slug', new.slug)
      )
    on conflict do nothing;
  end if;

  if tg_op = 'INSERT' or new.body is distinct from old.body or new.title is distinct from old.title then
    insert into public.wiki_revisions (page_id, title, body, edited_by)
    values (new.id, new.title, new.body, (select auth.uid()));
  end if;

  return new;
end;
$$;

revoke all on function private.sync_wiki_page() from public, anon, authenticated;

create trigger sync_wiki_page
  after insert or update on public.wiki_pages
  for each row execute function private.sync_wiki_page();

-- ---------------------------------------------------------------------------
-- Privileges and policies
-- ---------------------------------------------------------------------------

alter table public.wiki_pages enable row level security;
alter table public.wiki_page_secrets enable row level security;
alter table public.wiki_links enable row level security;
alter table public.wiki_revisions enable row level security;

revoke all on table public.wiki_pages from anon, authenticated;
revoke all on table public.wiki_page_secrets from anon, authenticated;
revoke all on table public.wiki_links from anon, authenticated;
revoke all on table public.wiki_revisions from anon, authenticated;

-- wiki_pages: the DM reads and writes everything. Players read, create and edit
-- player-visible pages; only the DM changes visibility or deletes. campaign_id,
-- slug and created_by cannot be changed after creation.
grant select, delete on table public.wiki_pages to authenticated;
grant insert (campaign_id, slug, title, type, body, body_text, summary, attributes, parent_id, visibility, created_by)
  on table public.wiki_pages to authenticated;
grant update (title, type, body, body_text, summary, attributes, parent_id, visibility)
  on table public.wiki_pages to authenticated;

create policy "wiki_pages: members read visible pages"
  on public.wiki_pages for select to authenticated
  using (
    private.is_campaign_dm(campaign_id)
    or (visibility = 'players' and private.is_campaign_member(campaign_id))
  );

create policy "wiki_pages: members create"
  on public.wiki_pages for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      private.is_campaign_dm(campaign_id)
      or (visibility = 'players' and private.is_campaign_member(campaign_id))
    )
  );

create policy "wiki_pages: members edit visible pages"
  on public.wiki_pages for update to authenticated
  using (
    private.is_campaign_dm(campaign_id)
    or (visibility = 'players' and private.is_campaign_member(campaign_id))
  )
  with check (
    private.is_campaign_dm(campaign_id)
    or (visibility = 'players' and private.is_campaign_member(campaign_id))
  );

create policy "wiki_pages: dm deletes"
  on public.wiki_pages for delete to authenticated
  using (private.is_campaign_dm(campaign_id));

-- wiki_page_secrets: DM only, whatever the page's visibility.
grant select, delete on table public.wiki_page_secrets to authenticated;
grant insert (page_id, body) on table public.wiki_page_secrets to authenticated;
grant update (body) on table public.wiki_page_secrets to authenticated;

create policy "wiki_page_secrets: dm reads"
  on public.wiki_page_secrets for select to authenticated
  using (private.is_wiki_page_dm(page_id));

create policy "wiki_page_secrets: dm creates"
  on public.wiki_page_secrets for insert to authenticated
  with check (private.is_wiki_page_dm(page_id));

create policy "wiki_page_secrets: dm updates"
  on public.wiki_page_secrets for update to authenticated
  using (private.is_wiki_page_dm(page_id))
  with check (private.is_wiki_page_dm(page_id));

create policy "wiki_page_secrets: dm deletes"
  on public.wiki_page_secrets for delete to authenticated
  using (private.is_wiki_page_dm(page_id));

-- wiki_links: readable only when both ends are, so a backlink never reveals
-- that a hidden page exists.
grant select on table public.wiki_links to authenticated;

create policy "wiki_links: read when both pages are readable"
  on public.wiki_links for select to authenticated
  using (private.can_read_wiki_page(from_page_id) and private.can_read_wiki_page(to_page_id));

-- wiki_revisions: follow their page.
grant select on table public.wiki_revisions to authenticated;

create policy "wiki_revisions: read with the page"
  on public.wiki_revisions for select to authenticated
  using (private.can_read_wiki_page(page_id));
