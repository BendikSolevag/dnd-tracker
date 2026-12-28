-- RLS tests for character sheets (design spec 9).

begin;

create extension if not exists pgtap with schema extensions;

select plan(36);

create function pg_temp.act_as(p_user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
    true
  );
end;
$$;

create function pg_temp.act_as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.cid() returns uuid language sql stable security definer as $$
  select id from public.campaigns where slug = 'sheet-test';
$$;

create function pg_temp.ch(p_name text) returns uuid language sql stable security definer as $$
  select id from public.characters where campaign_id = pg_temp.cid() and name = p_name;
$$;

-- Fixtures: DM (a), players (b, c), outsider (d).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000a01', 'sheet-dm@example.test'),
  ('00000000-0000-0000-0000-000000000b01', 'sheet-p1@example.test'),
  ('00000000-0000-0000-0000-000000000c01', 'sheet-p2@example.test'),
  ('00000000-0000-0000-0000-000000000d01', 'sheet-out@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-000000000a01');
insert into public.campaigns (name, slug) values ('Sheet Test', 'sheet-test');

select pg_temp.act_as_admin();
insert into public.campaign_members (campaign_id, user_id, role) values
  (pg_temp.cid(), '00000000-0000-0000-0000-000000000b01', 'player'),
  (pg_temp.cid(), '00000000-0000-0000-0000-000000000c01', 'player');

-- Player 1 creates a character and fills it in.
select pg_temp.act_as('00000000-0000-0000-0000-000000000b01');

select lives_ok(
  $$ insert into public.characters (campaign_id, owner_id, name)
     values (pg_temp.cid(), '00000000-0000-0000-0000-000000000b01', 'Mine') $$,
  'a player can create their own character'
);
select lives_ok(
  $$ insert into public.character_classes (character_id, class_slug, level) values (pg_temp.ch('Mine'), 'fighter', 2) $$,
  'the owner can add a class'
);
select lives_ok(
  $$ insert into public.character_resources (character_id, key, label, max) values (pg_temp.ch('Mine'), 'second_wind', 'Second Wind', 2) $$,
  'the owner can add a resource'
);
select lives_ok(
  $$ insert into public.character_spells (character_id, custom) values (pg_temp.ch('Mine'), '{"name":"Light","level":0}') $$,
  'the owner can add a spell'
);
select throws_ok(
  $$ insert into public.characters (campaign_id, owner_id, name)
     values (pg_temp.cid(), '00000000-0000-0000-0000-000000000c01', 'Not mine') $$,
  '42501', null,
  'a player cannot create a character owned by someone else'
);

-- Player 2 can read it but not change it.
select pg_temp.act_as('00000000-0000-0000-0000-000000000c01');

select is((select count(*) from public.characters), 1::bigint, 'another member can read the sheet');
select is((select count(*) from public.character_classes), 1::bigint, 'another member can read its classes');

update public.characters set hp_current = 999 where name = 'Mine';
update public.character_spells set prepared = true;
update public.character_resources set used = 2 where key = 'second_wind';
delete from public.character_classes;

select throws_ok(
  $$ insert into public.character_items (character_id, custom) values (pg_temp.ch('Mine'), '{"name":"Planted"}') $$,
  '42501', null,
  'another member cannot add items to the sheet'
);
select throws_ok(
  $$ insert into public.character_overrides (character_id, target, value) values (pg_temp.ch('Mine'), 'ac', 10) $$,
  '42501', null,
  'another member cannot add overrides to the sheet'
);

select throws_ok(
  $$ insert into public.character_spells (character_id, custom) values (pg_temp.ch('Mine'), '{"name":"Planted","level":1}') $$,
  '42501', null,
  'another member cannot add spells to the sheet'
);

select pg_temp.act_as_admin();
select is((select bool_or(prepared) from public.character_spells where character_id = pg_temp.ch('Mine')), false,
  'another member cannot prepare spells');
select is((select hp_current from public.characters where name = 'Mine'), 0, 'another member cannot change HP');
select is((select used from public.character_resources where key = 'second_wind' and character_id = pg_temp.ch('Mine')), 0, 'another member cannot spend resources');
select is((select count(*) from public.character_classes where character_id = pg_temp.ch('Mine')), 1::bigint, 'another member cannot delete classes');

-- The owner and the DM can.
select pg_temp.act_as('00000000-0000-0000-0000-000000000b01');
update public.characters set hp_current = 12 where name = 'Mine';
select is((select hp_current from public.characters where name = 'Mine'), 12, 'the owner can change HP');
select throws_ok(
  $$ update public.characters set campaign_id = gen_random_uuid() where name = 'Mine' $$,
  '42501', null,
  'a sheet cannot be moved to another campaign'
);

select pg_temp.act_as('00000000-0000-0000-0000-000000000a01');
update public.characters set hp_current = 7 where name = 'Mine';
select is((select hp_current from public.characters where name = 'Mine'), 7, 'the DM can change HP');
select lives_ok(
  $$ insert into public.characters (campaign_id, owner_id, name)
     values (pg_temp.cid(), '00000000-0000-0000-0000-000000000c01', 'Made by DM') $$,
  'the DM can create a character for a player'
);

-- save_character_build: one transaction, under the caller's own permissions.
select pg_temp.act_as('00000000-0000-0000-0000-000000000b01');
select lives_ok(
  $$ select public.save_character_build(pg_temp.ch('Mine'), '{
       "name": "Mine", "speed": 25, "ruleset": "2014", "hp_current": 20, "hp_max_override": null,
       "classes": [{"slug": "fighter", "level": 3, "subclass": "Eldritch Knight", "casting": "third", "casting_ability": "int"},
                   {"slug": "artificer", "level": 1, "hit_die": 8, "casting": "half", "casting_ability": "int"}],
       "choices": {"skills": ["athletics"]},
       "resources": [{"key": "action_surge", "label": "Action Surge", "max": 1, "recharge": "short"}],
       "items": [{"custom": {"name": "Rope", "weight": 10}, "quantity": 2}],
       "spells": [{"custom": {"name": "Shield", "level": 1}, "class_slug": "fighter", "prepared": true}],
       "overrides": [{"target": "ac", "op": "add", "value": 1, "label": "Defense"}]
     }'::jsonb) $$,
  'the owner can save a whole build'
);
select is((select speed from public.characters where name = 'Mine'), 25, 'the build save writes the character row');
select is((select hp_current from public.characters where name = 'Mine'), 20, 'the build save can set current HP');
select is(
  (select string_agg(class_slug || ':' || level || ':' || coalesce(hit_die::text, '-') || ':' || coalesce(casting, '-'), ',' order by sort_order)
   from public.character_classes where character_id = pg_temp.ch('Mine')),
  'fighter:3:-:third,artificer:1:8:half',
  'classes are replaced in order, with their own hit die and spellcasting'
);
select is((select count(*) from public.character_resources where character_id = pg_temp.ch('Mine')), 2::bigint,
  'a resource that is not in the build is kept unless it is listed as removed');
select is((select count(*) from public.character_items where character_id = pg_temp.ch('Mine')), 1::bigint, 'new items are inserted');

-- Rows with an id are updated, removed ids are deleted, play state is untouched.
update public.character_resources set used = 1 where key = 'second_wind' and character_id = pg_temp.ch('Mine');
select lives_ok(
  format(
    $$ select public.save_character_build(pg_temp.ch('Mine'), %L::jsonb) $$,
    jsonb_build_object(
      'resources', jsonb_build_array(jsonb_build_object(
        'id', (select id from public.character_resources where key = 'second_wind' and character_id = pg_temp.ch('Mine')),
        'label', 'Second Wind', 'max', 3, 'recharge', 'short')),
      'removed', jsonb_build_object(
        'resources', (select jsonb_agg(id) from public.character_resources where key = 'action_surge' and character_id = pg_temp.ch('Mine')),
        'items', (select jsonb_agg(id) from public.character_items where character_id = pg_temp.ch('Mine')))
    )
  ),
  'a second save updates and removes rows by id'
);
select is(
  (select max::text || ':' || used::text || ':' || recharge from public.character_resources where character_id = pg_temp.ch('Mine')),
  '3:1:short',
  'the kept resource is updated and keeps its used count; the removed one is gone'
);
select is((select count(*) from public.character_items where character_id = pg_temp.ch('Mine')), 0::bigint, 'removed items are deleted');
select is((select count(*) from public.character_classes where character_id = pg_temp.ch('Mine')), 2::bigint,
  'a save without a classes key leaves the classes alone');

-- A failure anywhere undoes the whole save.
select throws_ok(
  $$ select public.save_character_build(pg_temp.ch('Mine'), '{
       "name": "Half saved",
       "classes": [{"slug": "wizard", "level": 1}, {"slug": "wizard", "level": 2}]
     }'::jsonb) $$,
  '23505', null,
  'the same class twice is rejected'
);
select is(
  (select c.name || ':' || (select count(*) from public.character_classes k where k.character_id = c.id and k.class_slug = 'fighter')
   from public.characters c where c.id = pg_temp.ch('Mine')),
  'Mine:1',
  'a failed save changes nothing: the name and the old classes are still there'
);

select throws_ok(
  $$ select public.save_character_build(pg_temp.ch('Mine'), '{"owner_id": "00000000-0000-0000-0000-000000000c01"}'::jsonb) $$,
  '42501', null,
  'a player cannot hand their sheet to someone else'
);

select pg_temp.act_as('00000000-0000-0000-0000-000000000c01');
select throws_ok(
  $$ select public.save_character_build(pg_temp.ch('Mine'), '{"name": "Stolen"}'::jsonb) $$,
  '42501', 'You cannot change this sheet.',
  'another member cannot save the build'
);

select pg_temp.act_as('00000000-0000-0000-0000-000000000a01');
select lives_ok(
  $$ select public.save_character_build(pg_temp.ch('Made by DM'), '{"owner_id": "00000000-0000-0000-0000-000000000b01"}'::jsonb) $$,
  'the DM can give a sheet to another player'
);
select pg_temp.act_as('00000000-0000-0000-0000-000000000b01');
update public.characters set hp_current = 3 where name = 'Made by DM';
select pg_temp.act_as_admin();
select is((select hp_current from public.characters where name = 'Made by DM'), 3, 'the new owner can then change the sheet');

-- Non-member.
select pg_temp.act_as('00000000-0000-0000-0000-000000000d01');
select is((select count(*) from public.characters), 0::bigint, 'a non-member reads no characters');
select is((select count(*) from public.character_resources), 0::bigint, 'a non-member reads no resources');

select pg_temp.act_as_admin();
select * from finish();

rollback;
