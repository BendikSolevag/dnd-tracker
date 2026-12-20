-- RLS tests for the wiki tables (design spec 9).

begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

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
  select id from public.campaigns where slug = 'wiki-test';
$$;

create function pg_temp.pid(p_slug text) returns uuid language sql stable security definer as $$
  select id from public.wiki_pages where campaign_id = pg_temp.cid() and slug = p_slug;
$$;

create function pg_temp.doc_linking_to(p_slug text) returns jsonb language sql immutable as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', 'See '),
      jsonb_build_object('type', 'wikiLink', 'attrs', jsonb_build_object('slug', p_slug, 'label', p_slug))
    ))
  ));
$$;

-- Fixtures: DM (a), player (b), outsider (c).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'wiki-dm@example.test'),
  ('00000000-0000-0000-0000-0000000000bb', 'wiki-player@example.test'),
  ('00000000-0000-0000-0000-0000000000cc', 'wiki-outsider@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000aa');
insert into public.campaigns (name, slug) values ('Wiki Test', 'wiki-test');

select pg_temp.act_as_admin();
insert into public.campaign_members (campaign_id, user_id, role)
values (pg_temp.cid(), '00000000-0000-0000-0000-0000000000bb', 'player');

-- The DM writes an open page, a hidden page, and links between them.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000aa');

select lives_ok(
  $$ insert into public.wiki_pages (campaign_id, slug, title, body, created_by) values
       (pg_temp.cid(), 'tavern', 'The Tavern', pg_temp.doc_linking_to('villain'),
        '00000000-0000-0000-0000-0000000000aa') $$,
  'the DM can create a page (linking to a page that does not exist yet)'
);
select lives_ok(
  $$ insert into public.wiki_pages (campaign_id, slug, title, visibility, body, created_by) values
       (pg_temp.cid(), 'villain', 'The Villain', 'dm_only', pg_temp.doc_linking_to('tavern'),
        '00000000-0000-0000-0000-0000000000aa'),
       (pg_temp.cid(), 'market', 'The Market', 'players', pg_temp.doc_linking_to('tavern'),
        '00000000-0000-0000-0000-0000000000aa') $$,
  'the DM can create DM-only pages'
);
select lives_ok(
  $$ insert into public.wiki_page_secrets (page_id, body)
     values (pg_temp.pid('tavern'), '{"type":"doc"}') $$,
  'the DM can attach a secret to a player-visible page'
);

select is((select count(*) from public.wiki_links), 3::bigint,
  'links are built from page bodies, including links made before the target existed');
select is((select count(*) from public.wiki_revisions), 3::bigint,
  'a revision is recorded when a page is created');
select is((select count(*) from public.wiki_page_secrets), 1::bigint, 'the DM reads secrets');

update public.wiki_pages set body = pg_temp.doc_linking_to('nowhere') where slug = 'market';
select is((select count(*) from public.wiki_links), 2::bigint, 'links are rebuilt when the body changes');
select is((select count(*) from public.wiki_revisions where page_id = pg_temp.pid('market')), 2::bigint,
  'a revision is recorded when the body changes');
update public.wiki_pages set body = pg_temp.doc_linking_to('tavern') where slug = 'market';

-- ---------------------------------------------------------------------------
-- Player
-- ---------------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-0000000000bb');

select is((select count(*) from public.wiki_pages), 2::bigint, 'a player reads only player-visible pages');
select is((select count(*) from public.wiki_pages where slug = 'villain'), 0::bigint,
  'a player cannot read a DM-only page');
select is((select count(*) from public.wiki_page_secrets), 0::bigint,
  'a player cannot read secrets, even on a page they can read');
select is((select count(*) from public.wiki_links), 1::bigint,
  'a player cannot read links that touch a DM-only page');
select is((select count(*) from public.wiki_revisions where page_id = pg_temp.pid('villain')), 0::bigint,
  'a player cannot read revisions of a DM-only page');
select is(
  (select count(*) from public.wiki_pages where search @@ websearch_to_tsquery('simple', 'villain')),
  0::bigint,
  'search does not reveal DM-only pages'
);

select lives_ok(
  $$ update public.wiki_pages set summary = 'Edited by a player' where slug = 'tavern' $$,
  'a player can edit a player-visible page'
);
select throws_ok(
  $$ update public.wiki_pages set visibility = 'dm_only' where slug = 'tavern' $$,
  '42501', null,
  'a player cannot change visibility'
);
select throws_ok(
  $$ insert into public.wiki_pages (campaign_id, slug, title, visibility, created_by)
     values (pg_temp.cid(), 'sneaky', 'Sneaky', 'dm_only', '00000000-0000-0000-0000-0000000000bb') $$,
  '42501', null,
  'a player cannot create a DM-only page'
);
select throws_ok(
  $$ insert into public.wiki_page_secrets (page_id, body)
     values (pg_temp.pid('market'), '{"type":"doc"}') $$,
  '42501', null,
  'a player cannot write secrets'
);
select throws_ok(
  $$ insert into public.wiki_links (from_page_id, to_page_id)
     values (pg_temp.pid('tavern'), pg_temp.pid('market')) $$,
  '42501', null,
  'clients cannot write links'
);

delete from public.wiki_pages where slug = 'tavern';
select is((select count(*) from public.wiki_pages where slug = 'tavern'), 1::bigint,
  'a player cannot delete a page');

-- ---------------------------------------------------------------------------
-- Non-member
-- ---------------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-0000000000cc');

select is((select count(*) from public.wiki_pages), 0::bigint, 'a non-member reads no pages');
select is((select count(*) from public.wiki_links), 0::bigint, 'a non-member reads no links');
select is((select count(*) from public.wiki_revisions), 0::bigint, 'a non-member reads no revisions');
select throws_ok(
  $$ insert into public.wiki_pages (campaign_id, slug, title, created_by)
     values (pg_temp.cid(), 'intruder', 'Intruder', '00000000-0000-0000-0000-0000000000cc') $$,
  '42501', null,
  'a non-member cannot create a page'
);

select pg_temp.act_as_admin();
select * from finish();

rollback;
