-- RLS and invite-flow tests for the phase 1 tables (design spec 9).
-- Run with `pnpm test:db` against the local database (`pnpm db:start`).

begin;

create extension if not exists pgtap with schema extensions;

select plan(34);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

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

create function pg_temp.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

create function pg_temp.act_as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- The test campaign's id, readable by every role (clients cannot choose ids).
create function pg_temp.cid() returns uuid language sql stable security definer as $$
  select id from public.campaigns where slug = 'test-campaign';
$$;

-- Fixture rows are visible to every role in this test.
create table public._test_tokens (name text primary key, token text not null);
grant select on public._test_tokens to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Fixtures: four users
-- ---------------------------------------------------------------------------

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'dm@example.test',
   '{"full_name": "dm_user", "custom_claims": {"global_name": "Dana the DM"}, "avatar_url": "https://example.test/a.png"}'),
  ('00000000-0000-0000-0000-00000000000b', 'Player@Example.test', '{"full_name": "player_user"}'),
  ('00000000-0000-0000-0000-00000000000c', 'outsider@example.test', '{}'),
  ('00000000-0000-0000-0000-00000000000d', 'second@example.test', '{"name": "Second Player"}');

select is(
  (select count(*) from public.profiles where id::text like '00000000-0000-0000-0000-00000000000%'),
  4::bigint,
  'a profile is created for every new auth user'
);
select is(
  (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Dana the DM',
  'profile prefers the provider display name'
);
select is(
  (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  'outsider',
  'profile falls back to the email local part'
);

-- ---------------------------------------------------------------------------
-- Creating a campaign
-- ---------------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');

select lives_ok(
  $$ insert into public.campaigns (name, slug)
     values ('Test Campaign', 'test-campaign') $$,
  'a signed-in user can create a campaign'
);
select is(
  (select role from public.campaign_members
   where campaign_id = pg_temp.cid()
     and user_id = '00000000-0000-0000-0000-00000000000a'),
  'dm',
  'the creator becomes the DM through the trigger'
);
select throws_ok(
  $$ insert into public.campaigns (name, slug, owner_id)
     values ('Stolen', 'stolen', '00000000-0000-0000-0000-00000000000b') $$,
  '42501',
  null,
  'a user cannot create a campaign owned by someone else'
);

-- The DM creates invites: open, bound to the player's email, bound to another
-- email, one that will be backdated, and one for the second player.
select lives_ok(
  $$ insert into public.campaign_invites (campaign_id, email) values
       (pg_temp.cid(), null),
       (pg_temp.cid(), 'player@example.test'),
       (pg_temp.cid(), 'someone-else@example.test'),
       (pg_temp.cid(), 'expired@example.test'),
       (pg_temp.cid(), 'unused@example.test') $$,
  'the DM can create invites'
);
select throws_ok(
  $$ insert into public.campaign_invites (campaign_id, token)
     values (pg_temp.cid(), 'chosen-by-client') $$,
  '42501',
  null,
  'a client cannot choose an invite token'
);

select pg_temp.act_as_admin();

insert into public._test_tokens (name, token)
select case
         when email is null then 'open'
         when email = 'player@example.test' then 'player'
         when email = 'someone-else@example.test' then 'wrong_email'
         when email = 'expired@example.test' then 'expired'
         else 'unused'
       end,
       token
from public.campaign_invites
where campaign_id = pg_temp.cid();

update public.campaign_invites
set created_at = now() - interval '8 days'
where email = 'expired@example.test';

select is(
  (select length(token) from public._test_tokens where name = 'open'),
  64,
  'tokens are 32 random bytes, hex encoded'
);

-- ---------------------------------------------------------------------------
-- A non-member reads nothing
-- ---------------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');

select is((select count(*) from public.campaigns), 0::bigint, 'non-member sees no campaigns');
select is((select count(*) from public.campaign_members), 0::bigint, 'non-member sees no members');
select is((select count(*) from public.campaign_invites), 0::bigint, 'non-member sees no invites');
select is((select count(*) from public.profiles), 1::bigint, 'non-member sees only their own profile');

select throws_ok(
  $$ insert into public.campaign_members (campaign_id, user_id, role)
     values (pg_temp.cid(), '00000000-0000-0000-0000-00000000000c', 'player') $$,
  '42501',
  null,
  'a user cannot insert themselves into campaign_members'
);
select throws_ok(
  $$ insert into public.campaign_invites (campaign_id)
     values (pg_temp.cid()) $$,
  '42501',
  null,
  'a non-member cannot create an invite'
);

-- ---------------------------------------------------------------------------
-- get_invite / accept_invite
-- ---------------------------------------------------------------------------

select results_eq(
  $$ select campaign_name, role from public.get_invite((select token from public._test_tokens where name = 'open')) $$,
  $$ values ('Test Campaign'::text, 'player'::text) $$,
  'get_invite shows the campaign name and role to a non-member'
);
select is_empty(
  $$ select * from public.get_invite('no-such-token') $$,
  'get_invite returns nothing for an unknown token'
);
select is_empty(
  $$ select * from public.get_invite((select token from public._test_tokens where name = 'expired')) $$,
  'get_invite returns nothing for an expired invite'
);

select throws_ok(
  $$ select public.accept_invite('no-such-token') $$,
  'P0001', 'invite_not_found',
  'accept_invite rejects an unknown token'
);
select throws_ok(
  $$ select public.accept_invite((select token from public._test_tokens where name = 'wrong_email')) $$,
  'P0001', 'invite_email_mismatch',
  'accept_invite rejects a caller whose email does not match'
);
select throws_ok(
  $$ select public.accept_invite((select token from public._test_tokens where name = 'expired')) $$,
  'P0001', 'invite_expired',
  'accept_invite rejects an invite older than 7 days'
);

-- The player accepts the invite bound to their email (case-insensitive match).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');

select is(
  public.accept_invite((select token from public._test_tokens where name = 'player')),
  'test-campaign',
  'accept_invite joins the caller and returns the campaign slug'
);
select is(
  public.accept_invite((select token from public._test_tokens where name = 'player')),
  'test-campaign',
  'accept_invite is safe to call twice'
);

-- The second player accepts the open invite; the outsider then finds it used.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select lives_ok(
  $$ select public.accept_invite((select token from public._test_tokens where name = 'open')) $$,
  'an invite without an email is accepted on the token alone'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok(
  $$ select public.accept_invite((select token from public._test_tokens where name = 'open')) $$,
  'P0001', 'invite_used',
  'accept_invite rejects a used token'
);
select is_empty(
  $$ select * from public.get_invite((select token from public._test_tokens where name = 'open')) $$,
  'get_invite returns nothing for a used invite'
);

-- ---------------------------------------------------------------------------
-- What a player can and cannot do
-- ---------------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');

select is((select count(*) from public.campaigns), 1::bigint, 'a player reads their campaign');
select is((select count(*) from public.campaign_members), 3::bigint, 'a player reads the member list');
select is((select count(*) from public.profiles), 3::bigint, 'a player reads fellow members'' profiles');
select is((select count(*) from public.campaign_invites), 0::bigint, 'a player cannot read invites');

update public.campaigns set name = 'Renamed by player'
where id = pg_temp.cid();
delete from public.campaign_members
where campaign_id = pg_temp.cid()
  and user_id <> '00000000-0000-0000-0000-00000000000b';
delete from public.campaigns where id = pg_temp.cid();

select pg_temp.act_as_admin();

select is(
  (select name from public.campaigns where id = pg_temp.cid()),
  'Test Campaign',
  'a player cannot rename or delete the campaign'
);
select is(
  (select count(*) from public.campaign_members where campaign_id = pg_temp.cid()),
  3::bigint,
  'a player cannot remove other members'
);

-- ---------------------------------------------------------------------------
-- anon has no access at all
-- ---------------------------------------------------------------------------

select pg_temp.act_as_anon();

select throws_ok(
  $$ select count(*) from public.campaigns $$,
  '42501',
  null,
  'anon cannot read campaigns'
);
select throws_ok(
  $$ select * from public.get_invite('anything') $$,
  '42501',
  null,
  'anon cannot call get_invite'
);

select pg_temp.act_as_admin();

select * from finish();

rollback;
