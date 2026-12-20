-- Phase 1 foundation: profiles, campaigns, membership, invites (design spec 4.1).
--
-- Conventions used by every later migration:
--   * RLS on every table, no exceptions.
--   * Table privileges are granted explicitly to `authenticated`; `anon` gets nothing.
--   * Helper functions used by policies live in the `private` schema, which the
--     Data API does not expose. Functions callable by the client (RPC) live in `public`.
--   * Every security definer function sets search_path = '', schema-qualifies every
--     name, and is executable by `authenticated` only.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  ruleset text not null default '2024' check (ruleset in ('2014', '2024')),
  owner_id uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaigns_owner_id_idx on public.campaigns (owner_id);

create table public.campaign_members (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('dm', 'player')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

create index campaign_members_user_id_idx on public.campaign_members (user_id);

create table public.campaign_invites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  email text check (email is null or email like '%_@_%'),
  role text not null default 'player' check (role in ('dm', 'player')),
  -- 32 random bytes, hex encoded. Generated here, never supplied by a client.
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaign_invites_campaign_id_idx on public.campaign_invites (campaign_id);

create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.campaigns
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.campaign_members
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.campaign_invites
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS helpers (security definer, so policies on campaign_members never have to
-- query campaign_members under RLS, which would recurse)
-- ---------------------------------------------------------------------------

create function private.is_campaign_member(p_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members m
    where m.campaign_id = p_campaign_id
      and m.user_id = (select auth.uid())
  );
$$;

create function private.is_campaign_dm(p_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members m
    where m.campaign_id = p_campaign_id
      and m.user_id = (select auth.uid())
      and m.role = 'dm'
  );
$$;

-- True when the caller and p_user_id are members of at least one common campaign.
create function private.shares_campaign_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members mine
    join public.campaign_members theirs on theirs.campaign_id = mine.campaign_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = p_user_id
  );
$$;

revoke all on function private.is_campaign_member(uuid) from public, anon;
revoke all on function private.is_campaign_dm(uuid) from public, anon;
revoke all on function private.shares_campaign_with(uuid) from public, anon;
grant execute on function private.is_campaign_member(uuid) to authenticated;
grant execute on function private.is_campaign_dm(uuid) to authenticated;
grant execute on function private.shares_campaign_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers that write on the user's behalf
-- ---------------------------------------------------------------------------

-- First sign-in: create the profile. Magic-link accounts carry no name, so the
-- display name starts as the email local part.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_path)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data -> 'custom_claims' ->> 'global_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Adventurer'
      ),
      80
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Creating a campaign makes the creator its DM. This is the only way a
-- membership row comes into being apart from accept_invite().
create function private.add_campaign_owner_as_dm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.owner_id, 'dm');
  return new;
end;
$$;

revoke all on function private.add_campaign_owner_as_dm() from public, anon, authenticated;

create trigger add_owner_as_dm
  after insert on public.campaigns
  for each row execute function private.add_campaign_owner_as_dm();

-- ---------------------------------------------------------------------------
-- Privileges and policies
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.campaign_invites enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.campaigns from anon, authenticated;
revoke all on table public.campaign_members from anon, authenticated;
revoke all on table public.campaign_invites from anon, authenticated;

-- profiles: read yourself and people you share a campaign with; edit yourself.
grant select on table public.profiles to authenticated;
grant update (display_name, avatar_path) on table public.profiles to authenticated;

create policy "profiles: read self and fellow members"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_campaign_with(id));

create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- campaigns: members read; anyone signed in may create their own; the DM edits;
-- the owner deletes. owner_id is not updatable.
grant select, delete on table public.campaigns to authenticated;
grant insert (name, slug, ruleset, owner_id) on table public.campaigns to authenticated;
grant update (name, slug, ruleset) on table public.campaigns to authenticated;

-- The owner clause lets `insert ... returning` see the new row: the membership
-- row is added by an after-insert trigger, which has not run yet at that point.
create policy "campaigns: members read"
  on public.campaigns for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_campaign_member(id));

create policy "campaigns: create own"
  on public.campaigns for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "campaigns: dm updates"
  on public.campaigns for update to authenticated
  using (private.is_campaign_dm(id))
  with check (private.is_campaign_dm(id));

create policy "campaigns: owner deletes"
  on public.campaigns for delete to authenticated
  using (owner_id = (select auth.uid()));

-- campaign_members: members read. No insert or update for clients at all.
-- The DM can remove players; a player can leave.
grant select, delete on table public.campaign_members to authenticated;

create policy "campaign_members: members read"
  on public.campaign_members for select to authenticated
  using (private.is_campaign_member(campaign_id));

create policy "campaign_members: dm removes players, players leave"
  on public.campaign_members for delete to authenticated
  using (
    role = 'player'
    and (user_id = (select auth.uid()) or private.is_campaign_dm(campaign_id))
  );

-- campaign_invites: DM only. token and accepted_at are never client-writable.
grant select, delete on table public.campaign_invites to authenticated;
grant insert (campaign_id, email, role) on table public.campaign_invites to authenticated;

create policy "campaign_invites: dm reads"
  on public.campaign_invites for select to authenticated
  using (private.is_campaign_dm(campaign_id));

create policy "campaign_invites: dm creates"
  on public.campaign_invites for insert to authenticated
  with check (private.is_campaign_dm(campaign_id));

create policy "campaign_invites: dm deletes"
  on public.campaign_invites for delete to authenticated
  using (private.is_campaign_dm(campaign_id));

-- ---------------------------------------------------------------------------
-- Invite acceptance (RPC). The invitee is not a member yet, so RLS hides the
-- invite from them; these two functions are the only way to it.
-- ---------------------------------------------------------------------------

-- Returns only what the invite page needs to show. No rows for an unknown,
-- used or expired token.
create function public.get_invite(p_token text)
returns table (campaign_name text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, i.role
  from public.campaign_invites i
  join public.campaigns c on c.id = i.campaign_id
  where i.token = p_token
    and i.accepted_at is null
    and i.created_at > now() - interval '7 days';
$$;

-- Joins the caller to the invite's campaign and returns the campaign slug.
-- Safe to call twice: a caller who is already a member gets the slug back.
create function public.accept_invite(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_invite public.campaign_invites%rowtype;
  v_slug text;
  v_email text;
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;

  select i.* into v_invite
  from public.campaign_invites i
  where i.token = p_token
  for update;

  if not found then
    raise exception 'invite_not_found';
  end if;

  select c.slug into v_slug
  from public.campaigns c
  where c.id = v_invite.campaign_id;

  if exists (
    select 1
    from public.campaign_members m
    where m.campaign_id = v_invite.campaign_id
      and m.user_id = v_user_id
  ) then
    return v_slug;
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'invite_used';
  end if;

  if v_invite.created_at <= now() - interval '7 days' then
    raise exception 'invite_expired';
  end if;

  if v_invite.email is not null then
    select u.email into v_email from auth.users u where u.id = v_user_id;
    if v_email is null or lower(v_email) <> lower(v_invite.email) then
      raise exception 'invite_email_mismatch';
    end if;
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (v_invite.campaign_id, v_user_id, v_invite.role);

  update public.campaign_invites
  set accepted_at = now()
  where id = v_invite.id;

  return v_slug;
end;
$$;

revoke all on function public.get_invite(text) from public, anon;
revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.get_invite(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
