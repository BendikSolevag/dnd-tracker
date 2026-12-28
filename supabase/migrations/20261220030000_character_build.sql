-- Custom classes, and saving a build in one transaction.
--
-- 1. A class row can carry its own hit die and spellcasting. Null means "use
--    the standard value for this class". That covers classes the engine does
--    not know (Artificer, homebrew) and subclasses that add spellcasting
--    (Eldritch Knight, Arcane Trickster).
-- 2. save_character_build writes the character row and every child table in
--    one call. The client used to do this as a series of separate requests, so
--    a failure half way left a half-written sheet.

alter table public.character_classes
  add column hit_die integer check (hit_die is null or hit_die in (6, 8, 10, 12)),
  add column casting text check (casting is null or casting in ('none', 'full', 'half', 'third', 'pact')),
  add column casting_ability text
    check (casting_ability is null or casting_ability in ('str', 'dex', 'con', 'int', 'wis', 'cha'));

-- security invoker: every statement runs under the caller's RLS policies, so
-- this function grants nothing the caller could not already do row by row.
--
-- p_build keys (all optional; an absent key leaves that part untouched):
--   name, species, background, ruleset, speed, ability_scores, notes, hp_current,
--   hp_max_override, wiki_page_id, owner_id   (the last three may be JSON null)
--   classes    [{slug, level, subclass, hit_die, casting, casting_ability}]  replaces all
--   choices    {choice_key: value}                                           replaces source 'manual'
--   resources  [{id?, key, label, max, recharge}]     rows with an id are updated, others inserted
--   items      [{id?, custom, quantity, equipped, attuned, notes}]
--   spells     [{id?, custom, class_slug, prepared, always_prepared}]
--   overrides  [{id?, target, op, value, label}]
--   removed    {resources: [id], items: [id], spells: [id], overrides: [id]}
create function public.save_character_build(p_character_id uuid, p_build jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.characters c set
    name = coalesce(p_build->>'name', c.name),
    species = coalesce(p_build->>'species', c.species),
    background = coalesce(p_build->>'background', c.background),
    ruleset = coalesce(p_build->>'ruleset', c.ruleset),
    speed = coalesce((p_build->>'speed')::integer, c.speed),
    ability_scores = coalesce(p_build->'ability_scores', c.ability_scores),
    notes = coalesce(p_build->'notes', c.notes),
    hp_current = coalesce((p_build->>'hp_current')::integer, c.hp_current),
    hp_max_override =
      case when p_build ? 'hp_max_override' then (p_build->>'hp_max_override')::integer else c.hp_max_override end,
    wiki_page_id =
      case when p_build ? 'wiki_page_id' then (p_build->>'wiki_page_id')::uuid else c.wiki_page_id end,
    owner_id = case when p_build ? 'owner_id' then (p_build->>'owner_id')::uuid else c.owner_id end
  where c.id = p_character_id;

  if not found then
    raise exception 'You cannot change this sheet.' using errcode = '42501';
  end if;

  if p_build ? 'classes' then
    delete from public.character_classes where character_id = p_character_id;
    insert into public.character_classes
      (character_id, class_slug, subclass, level, sort_order, hit_die, casting, casting_ability)
    select p_character_id, e->>'slug', coalesce(e->>'subclass', ''), coalesce((e->>'level')::integer, 1),
           (ord - 1)::integer, (e->>'hit_die')::integer, e->>'casting', e->>'casting_ability'
    from jsonb_array_elements(p_build->'classes') with ordinality as t(e, ord);
  end if;

  if p_build ? 'choices' then
    delete from public.character_choices where character_id = p_character_id and source = 'manual';
    insert into public.character_choices (character_id, source, choice_key, value)
    select p_character_id, 'manual', key, value from jsonb_each(p_build->'choices');
  end if;

  delete from public.character_resources r
  where r.character_id = p_character_id
    and r.id in (select value::uuid from jsonb_array_elements_text(coalesce(p_build->'removed'->'resources', '[]'::jsonb)));
  delete from public.character_items r
  where r.character_id = p_character_id
    and r.id in (select value::uuid from jsonb_array_elements_text(coalesce(p_build->'removed'->'items', '[]'::jsonb)));
  delete from public.character_spells r
  where r.character_id = p_character_id
    and r.id in (select value::uuid from jsonb_array_elements_text(coalesce(p_build->'removed'->'spells', '[]'::jsonb)));
  delete from public.character_overrides r
  where r.character_id = p_character_id
    and r.id in (select value::uuid from jsonb_array_elements_text(coalesce(p_build->'removed'->'overrides', '[]'::jsonb)));

  -- Resources: `used` is play state and is never written here.
  update public.character_resources r set
    label = coalesce(e->>'label', ''),
    max = (e->>'max')::integer,
    recharge = coalesce(e->>'recharge', 'long'),
    sort_order = (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'resources', '[]'::jsonb)) with ordinality as t(e, ord)
  where r.character_id = p_character_id and r.id = (e->>'id')::uuid;

  insert into public.character_resources (character_id, key, label, max, recharge, sort_order)
  select p_character_id, e->>'key', coalesce(e->>'label', ''), (e->>'max')::integer,
         coalesce(e->>'recharge', 'long'), (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'resources', '[]'::jsonb)) with ordinality as t(e, ord)
  where e->>'id' is null;

  update public.character_items r set
    custom = e->'custom',
    quantity = coalesce((e->>'quantity')::integer, 1),
    equipped = coalesce((e->>'equipped')::boolean, false),
    attuned = coalesce((e->>'attuned')::boolean, false),
    notes = coalesce(e->>'notes', ''),
    sort_order = (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'items', '[]'::jsonb)) with ordinality as t(e, ord)
  where r.character_id = p_character_id and r.id = (e->>'id')::uuid;

  insert into public.character_items (character_id, custom, quantity, equipped, attuned, notes, sort_order)
  select p_character_id, e->'custom', coalesce((e->>'quantity')::integer, 1),
         coalesce((e->>'equipped')::boolean, false), coalesce((e->>'attuned')::boolean, false),
         coalesce(e->>'notes', ''), (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'items', '[]'::jsonb)) with ordinality as t(e, ord)
  where e->>'id' is null;

  update public.character_spells r set
    custom = e->'custom',
    class_slug = coalesce(e->>'class_slug', ''),
    prepared = coalesce((e->>'prepared')::boolean, false),
    always_prepared = coalesce((e->>'always_prepared')::boolean, false),
    sort_order = (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'spells', '[]'::jsonb)) with ordinality as t(e, ord)
  where r.character_id = p_character_id and r.id = (e->>'id')::uuid;

  insert into public.character_spells (character_id, custom, class_slug, prepared, always_prepared, sort_order)
  select p_character_id, e->'custom', coalesce(e->>'class_slug', ''),
         coalesce((e->>'prepared')::boolean, false), coalesce((e->>'always_prepared')::boolean, false),
         (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_build->'spells', '[]'::jsonb)) with ordinality as t(e, ord)
  where e->>'id' is null;

  update public.character_overrides r set
    target = e->>'target',
    op = coalesce(e->>'op', 'add'),
    value = (e->>'value')::numeric,
    label = coalesce(e->>'label', '')
  from jsonb_array_elements(coalesce(p_build->'overrides', '[]'::jsonb)) as t(e)
  where r.character_id = p_character_id and r.id = (e->>'id')::uuid;

  insert into public.character_overrides (character_id, target, op, value, label)
  select p_character_id, e->>'target', coalesce(e->>'op', 'add'), (e->>'value')::numeric, coalesce(e->>'label', '')
  from jsonb_array_elements(coalesce(p_build->'overrides', '[]'::jsonb)) as t(e)
  where e->>'id' is null;
end;
$$;

revoke all on function public.save_character_build(uuid, jsonb) from public, anon;
grant execute on function public.save_character_build(uuid, jsonb) to authenticated;
