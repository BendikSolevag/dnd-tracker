-- Spells on a character sheet (design spec 4.4).
--
-- Until the rules compendium exists every spell is a custom entry typed in by
-- the player. A later migration adds a nullable spell_id that points at the
-- compendium, and class_slug becomes a class reference.

create table public.character_spells (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  -- {"name", "level" (0 = cantrip), "school", "castingTime", "range",
  --  "components", "duration", "concentration", "ritual", "description"}
  custom jsonb not null,
  -- Which of the character's classes the spell is cast with ('' = not set).
  class_slug text not null default '',
  prepared boolean not null default false,
  -- Always available and does not count against the number prepared.
  always_prepared boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index character_spells_character_id_idx on public.character_spells (character_id);

create trigger set_updated_at before update on public.character_spells
  for each row execute function private.set_updated_at();

alter table public.character_spells enable row level security;
revoke all on table public.character_spells from anon, authenticated;
grant select, insert, update, delete on table public.character_spells to authenticated;

-- Same rule as the rest of the sheet: the owner and the DM write, members read.
create policy "character_spells: members read"
  on public.character_spells for select to authenticated
  using (private.can_read_character(character_id));

create policy "character_spells: owner and dm insert"
  on public.character_spells for insert to authenticated
  with check (private.can_edit_character(character_id));

create policy "character_spells: owner and dm update"
  on public.character_spells for update to authenticated
  using (private.can_edit_character(character_id))
  with check (private.can_edit_character(character_id));

create policy "character_spells: owner and dm delete"
  on public.character_spells for delete to authenticated
  using (private.can_edit_character(character_id));
