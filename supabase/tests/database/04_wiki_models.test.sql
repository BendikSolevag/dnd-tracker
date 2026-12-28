-- RLS tests for 3D models on wiki pages, both the table and the storage bucket.

begin;

create extension if not exists pgtap with schema extensions;

select plan(19);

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
  select id from public.campaigns where slug = 'model-test';
$$;

create function pg_temp.pid(p_slug text) returns uuid language sql stable security definer as $$
  select id from public.wiki_pages where campaign_id = pg_temp.cid() and slug = p_slug;
$$;

create function pg_temp.path(p_slug text) returns text language sql stable as $$
  select format('campaigns/%s/wiki/%s/11111111-1111-1111-1111-111111111111.stl', pg_temp.cid(), pg_temp.pid(p_slug));
$$;

-- Fixtures: DM (a), player (b), outsider (c); one open page and one hidden page.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'model-dm@example.test'),
  ('00000000-0000-0000-0000-0000000000bb', 'model-player@example.test'),
  ('00000000-0000-0000-0000-0000000000cc', 'model-outsider@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000aa');
insert into public.campaigns (name, slug) values ('Model Test', 'model-test');
insert into public.wiki_pages (campaign_id, slug, title, type, visibility, created_by) values
  (pg_temp.cid(), 'hero', 'Hero', 'character', 'players', '00000000-0000-0000-0000-0000000000aa'),
  (pg_temp.cid(), 'villain', 'Villain', 'npc', 'dm_only', '00000000-0000-0000-0000-0000000000aa');

select pg_temp.act_as_admin();
insert into public.campaign_members (campaign_id, user_id, role)
values (pg_temp.cid(), '00000000-0000-0000-0000-0000000000bb', 'player');

select is((select public from storage.buckets where id = 'wiki-models'), false, 'the bucket is private');

-- DM
select pg_temp.act_as('00000000-0000-0000-0000-0000000000aa');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('wiki-models', pg_temp.path('villain')) $$,
  'the DM can upload a model for a hidden page');
select lives_ok(
  $$ insert into public.wiki_page_models (page_id, storage_path, file_name, size_bytes)
     values (pg_temp.pid('villain'), pg_temp.path('villain'), 'villain.stl', 684) $$,
  'the DM can attach a model to a hidden page');

-- Player
select pg_temp.act_as('00000000-0000-0000-0000-0000000000bb');

select is((select count(*) from public.wiki_page_models), 0::bigint,
  'a player cannot see that a hidden page has a model');
select is((select count(*) from storage.objects where bucket_id = 'wiki-models'), 0::bigint,
  'a player cannot read the file of a hidden page');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
       ('wiki-models', replace(pg_temp.path('villain'), '11111111-', '22222222-')) $$,
  '42501', null, 'a player cannot upload to a hidden page');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('wiki-models', 'loose.stl') $$,
  '42501', null, 'files outside a page folder are refused');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
       ('wiki-models', replace(pg_temp.path('hero'), pg_temp.cid()::text, '99999999-9999-9999-9999-999999999999')) $$,
  '42501', null, 'the campaign in the path must be the campaign of the page');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('wiki-models', pg_temp.path('hero')) $$,
  'a player can upload a model for a visible page');
select throws_ok(
  $$ insert into public.wiki_page_models (page_id, storage_path, file_name, size_bytes)
     values (pg_temp.pid('hero'), pg_temp.path('villain'), 'hero.stl', 684) $$,
  '23514', null, 'a model cannot point at the file of another page');
select lives_ok(
  $$ insert into public.wiki_page_models (page_id, storage_path, file_name, size_bytes)
     values (pg_temp.pid('hero'), pg_temp.path('hero'), 'hero.stl', 684) $$,
  'a player can attach a model to a visible page');
select is((select count(*) from storage.objects where bucket_id = 'wiki-models'), 1::bigint,
  'a player reads the file of a visible page');

select lives_ok(
  $$ update public.wiki_pages set height_cm = 180 where slug = 'hero' $$,
  'a player can set the height on a visible page');
select throws_ok(
  $$ update public.wiki_pages set height_cm = 0 where slug = 'hero' $$,
  '23514', null, 'a height must be positive');

-- Non-member
select pg_temp.act_as('00000000-0000-0000-0000-0000000000cc');

select is((select count(*) from public.wiki_page_models), 0::bigint, 'a non-member reads no models');
select is((select count(*) from storage.objects where bucket_id = 'wiki-models'), 0::bigint,
  'a non-member reads no files');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
       ('wiki-models', replace(pg_temp.path('hero'), '11111111-', '33333333-')) $$,
  '42501', null, 'a non-member cannot upload');

-- Deleting a page: the row goes with it, and the DM can still reach the file to remove it.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000aa');
delete from public.wiki_pages where slug = 'hero';
select is((select count(*) from public.wiki_page_models), 1::bigint, 'deleting a page deletes its model row');
select is((select count(*) from storage.objects where bucket_id = 'wiki-models'), 2::bigint,
  'the DM can still reach the file of a deleted page');

select pg_temp.act_as_admin();
select * from finish();

rollback;
