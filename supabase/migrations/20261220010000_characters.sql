-- Phase 4a character sheets: manual build plus live play state (design spec 4.4).
--
-- Principle: store choices and state; compute everything else in
-- src/rules-engine. No derived number (modifier, AC, save bonus) is stored.
--
-- The rules compendium (phase 2) does not exist yet, so species, background and
-- class are stored by name/slug rather than as foreign keys, items are custom
-- only, and there is no character_spells table. A later migration adds those
-- references when the compendium tables arrive.

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Null when the player's account is deleted; the DM keeps the sheet.
  owner_id uuid default auth.uid() references public.profiles (id) on delete set null,
  wiki_page_id uuid references public.wiki_pages (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  ruleset text not null default '2024' check (ruleset in ('2014', '2024')),
  species text not null default '' check (char_length(species) <= 80),
  background text not null default '' check (char_length(background) <= 80),
  -- Final base scores, before any override.
  ability_scores jsonb not null
    default '{"str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10}'::jsonb,
  speed integer not null default 30 check (speed between 0 and 300),
  xp integer not null default 0 check (xp >= 0),
  hp_current integer not null default 0,
  hp_temp integer not null default 0 check (hp_temp >= 0),
  hp_max_override integer check (hp_max_override is null or hp_max_override >= 1),
  -- Spent hit dice per die size, e.g. {"d10": 1}.
  hit_dice_spent jsonb not null default '{}'::jsonb,
  death_saves jsonb not null default '{"successes":0,"failures":0}'::jsonb,
  conditions text[] not null default '{}',
  exhaustion integer not null default 0 check (exhaustion between 0 and 10),
  inspiration boolean not null default false,
  currency jsonb not null default '{"cp":0,"sp":0,"ep":0,"gp":0,"pp":0}'::jsonb,
  -- {"features": [{"name": ..., "text": ...}], "text": free notes}
  notes jsonb not null default '{"features":[],"text":""}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index characters_campaign_id_idx on public.characters (campaign_id);
create index characters_owner_id_idx on public.characters (owner_id);
create index characters_wiki_page_id_idx on public.characters (wiki_page_id);

-- Multiple rows mean multiclassing. The lowest sort_order is the starting class.
create table public.character_classes (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  class_slug text not null check (class_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subclass text not null default '' check (char_length(subclass) <= 80),
  level integer not null default 1 check (level between 1 and 20),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (character_id, class_slug)
);

-- Every build decision. Until guided creation exists, source is 'manual'.
create table public.character_choices (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  source text not null default 'manual',
  choice_key text not null,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (character_id, source, choice_key)
);

-- Limited-use features. `max` is entered by hand for now; the rules engine
-- derives it once class overlays exist. Spell slot maximums are always derived.
create table public.character_resources (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  key text not null,
  label text not null default '',
  max integer check (max is null or max between 0 and 99),
  used integer not null default 0 check (used >= 0),
  recharge text not null default 'long' check (recharge in ('short', 'long', 'dawn', 'manual')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (character_id, key)
);

create table public.character_items (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  -- {"name", "weight", "armor"?: {...}, "shield"?: {...}, "weapon"?: {...}}
  custom jsonb not null,
  quantity integer not null default 1 check (quantity >= 0),
  equipped boolean not null default false,
  attuned boolean not null default false,
  container_id uuid references public.character_items (id) on delete set null,
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index character_items_character_id_idx on public.character_items (character_id);
create index character_items_container_id_idx on public.character_items (container_id);

-- Escape hatch for magic items, boons and house rules the engine does not model.
create table public.character_overrides (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  target text not null,
  op text not null default 'add' check (op in ('add', 'set')),
  value numeric not null,
  label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index character_overrides_character_id_idx on public.character_overrides (character_id);

do $$
declare
  t text;
begin
  foreach t in array array['characters', 'character_classes', 'character_choices',
                           'character_resources', 'character_items', 'character_overrides'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS helpers
-- ---------------------------------------------------------------------------

create function private.can_read_character(p_character_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.characters c
    where c.id = p_character_id
      and private.is_campaign_member(c.campaign_id)
  );
$$;

create function private.can_edit_character(p_character_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.characters c
    where c.id = p_character_id
      and (
        private.is_campaign_dm(c.campaign_id)
        or (c.owner_id = (select auth.uid()) and private.is_campaign_member(c.campaign_id))
      )
  );
$$;

revoke all on function private.can_read_character(uuid) from public, anon;
revoke all on function private.can_edit_character(uuid) from public, anon;
grant execute on function private.can_read_character(uuid) to authenticated;
grant execute on function private.can_edit_character(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies: the owner and the DM read and write; other members read.
-- ---------------------------------------------------------------------------

grant select, delete on table public.characters to authenticated;
grant insert (campaign_id, owner_id, wiki_page_id, name, ruleset, species, background, ability_scores,
              speed, xp, hp_current, hp_temp, hp_max_override, hit_dice_spent, death_saves, conditions,
              exhaustion, inspiration, currency, notes)
  on table public.characters to authenticated;
-- campaign_id is not updatable: a sheet never moves between campaigns.
grant update (owner_id, wiki_page_id, name, ruleset, species, background, ability_scores,
              speed, xp, hp_current, hp_temp, hp_max_override, hit_dice_spent, death_saves, conditions,
              exhaustion, inspiration, currency, notes)
  on table public.characters to authenticated;

create policy "characters: members read"
  on public.characters for select to authenticated
  using (private.is_campaign_member(campaign_id));

create policy "characters: create own, dm creates any"
  on public.characters for insert to authenticated
  with check (
    private.is_campaign_dm(campaign_id)
    or (owner_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  );

create policy "characters: owner and dm update"
  on public.characters for update to authenticated
  using (
    private.is_campaign_dm(campaign_id)
    or (owner_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  )
  with check (
    private.is_campaign_dm(campaign_id)
    or (owner_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  );

create policy "characters: owner and dm delete"
  on public.characters for delete to authenticated
  using (
    private.is_campaign_dm(campaign_id)
    or (owner_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  );

do $$
declare
  t text;
begin
  foreach t in array array['character_classes', 'character_choices', 'character_resources',
                           'character_items', 'character_overrides'] loop
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format(
      'create policy "%s: members read" on public.%I for select to authenticated using (private.can_read_character(character_id))',
      t, t);
    execute format(
      'create policy "%s: owner and dm insert" on public.%I for insert to authenticated with check (private.can_edit_character(character_id))',
      t, t);
    execute format(
      'create policy "%s: owner and dm update" on public.%I for update to authenticated using (private.can_edit_character(character_id)) with check (private.can_edit_character(character_id))',
      t, t);
    execute format(
      'create policy "%s: owner and dm delete" on public.%I for delete to authenticated using (private.can_edit_character(character_id))',
      t, t);
  end loop;
end;
$$;
