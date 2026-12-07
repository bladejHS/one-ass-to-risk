-- WorkShift online: teams, profiles with photos, shared rosters and shift-swap requests.
-- Only what a swap needs leaves the phone: display name, grade, photo, the next weeks' shifts, the requests.
-- Notes, salary, payslips, merits, cameo names stay on the phone.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  code text not null unique,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  grade text not null default '' check (char_length(grade) <= 60),
  avatar_url text not null default '',
  team_id uuid references public.teams on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.rosters (
  user_id uuid primary key references auth.users on delete cascade,
  team_id uuid references public.teams on delete cascade,
  -- { "2026-12-09": { "code": "S1", "name": "Schimbul 1", "start": "06:00", "end": "14:00", "color": "#..", "work": true }, ... }
  shifts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  from_user uuid not null references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  day date not null,
  give jsonb,           -- the sender's shift that day (goes to the receiver)
  take jsonb,           -- the receiver's shift that day (goes to the sender)
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_user <> to_user)
);
create index if not exists swap_requests_to_idx on public.swap_requests (to_user, status);
create index if not exists swap_requests_from_idx on public.swap_requests (from_user, status);

-- the caller's team, without recursion through RLS
create or replace function public.my_team() returns uuid
language sql stable security definer set search_path = public as $$
  select team_id from public.profiles where id = auth.uid()
$$;

alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.rosters enable row level security;
alter table public.swap_requests enable row level security;

drop policy if exists teams_read on public.teams;
create policy teams_read on public.teams for select to authenticated using (id = public.my_team());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or (team_id is not null and team_id = public.my_team()));
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid() and team_id is null);
drop policy if exists profiles_update on public.profiles;
-- the team changes only through create_team / join_team / leave_team
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and team_id is not distinct from public.my_team());

drop policy if exists rosters_read on public.rosters;
create policy rosters_read on public.rosters for select to authenticated using (user_id = auth.uid() or (team_id is not null and team_id = public.my_team()));
drop policy if exists rosters_write on public.rosters;
create policy rosters_write on public.rosters for insert to authenticated with check (user_id = auth.uid() and team_id is not distinct from public.my_team());
drop policy if exists rosters_update on public.rosters;
create policy rosters_update on public.rosters for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and team_id is not distinct from public.my_team());

drop policy if exists swaps_read on public.swap_requests;
create policy swaps_read on public.swap_requests for select to authenticated using (from_user = auth.uid() or to_user = auth.uid());
drop policy if exists swaps_insert on public.swap_requests;
create policy swaps_insert on public.swap_requests for insert to authenticated with check (
  from_user = auth.uid() and status = 'pending' and team_id = public.my_team()
  and exists (select 1 from public.profiles p where p.id = to_user and p.team_id = public.my_team()));
-- decisions go through decide_swap / cancel_swap; no direct updates

create or replace function public.create_team(team_name text) returns public.teams
language plpgsql security definer set search_path = public as $$
declare t public.teams; c text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    c := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    exit when not exists (select 1 from public.teams where code = c);
  end loop;
  insert into public.teams (name, code, created_by) values (trim(team_name), c, auth.uid()) returning * into t;
  insert into public.profiles (id, team_id) values (auth.uid(), t.id) on conflict (id) do update set team_id = t.id, updated_at = now();
  update public.rosters set team_id = t.id where user_id = auth.uid();
  return t;
end $$;

create or replace function public.join_team(team_code text) returns public.teams
language plpgsql security definer set search_path = public as $$
declare t public.teams;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into t from public.teams where code = upper(trim(team_code));
  if t.id is null then raise exception 'Cod de echipă greșit'; end if;
  insert into public.profiles (id, team_id) values (auth.uid(), t.id) on conflict (id) do update set team_id = t.id, updated_at = now();
  update public.rosters set team_id = t.id where user_id = auth.uid();
  return t;
end $$;

create or replace function public.leave_team() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set team_id = null, updated_at = now() where id = auth.uid();
  update public.rosters set team_id = null where user_id = auth.uid();
  update public.swap_requests set status = 'cancelled', decided_at = now() where status = 'pending' and (from_user = auth.uid() or to_user = auth.uid());
end $$;

create or replace function public.decide_swap(req uuid, accept boolean) returns public.swap_requests
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests;
begin
  update public.swap_requests set status = case when accept then 'accepted' else 'declined' end, decided_at = now()
    where id = req and to_user = auth.uid() and status = 'pending' returning * into r;
  if r.id is null then raise exception 'Cererea nu mai e valabilă'; end if;
  return r;
end $$;

create or replace function public.cancel_swap(req uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.swap_requests set status = 'cancelled', decided_at = now() where id = req and from_user = auth.uid() and status = 'pending';
end $$;

revoke all on function public.create_team(text), public.join_team(text), public.leave_team(), public.decide_swap(uuid, boolean), public.cancel_swap(uuid) from public, anon;
grant execute on function public.create_team(text), public.join_team(text), public.leave_team(), public.decide_swap(uuid, boolean), public.cancel_swap(uuid), public.my_team() to authenticated;

-- live updates for requests
do $$ begin
  alter publication supabase_realtime add table public.swap_requests;
exception when duplicate_object then null; end $$;

-- profile photos: public read (unguessable path per user), each user writes only their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_select on storage.objects;
create policy avatars_select on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- Auth: Anonymous sign-ins must be ON (Authentication → Sign In / Providers). Applied to project djbxltgdxaxvuvxdaivx (eu-central-1).

-- ── team chat (2026-12-07, migration team_chat) ──
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists team_messages_team_created on public.team_messages (team_id, created_at desc);
alter table public.team_messages enable row level security;
drop policy if exists team_messages_read on public.team_messages;
create policy team_messages_read on public.team_messages for select to authenticated using (team_id = public.my_team());
drop policy if exists team_messages_write on public.team_messages;
create policy team_messages_write on public.team_messages for insert to authenticated
  with check (from_user = auth.uid() and team_id = public.my_team() and deleted_at is null);
create or replace function public.delete_message(msg uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.team_messages set body = '·', deleted_at = now() where id = msg and from_user = auth.uid() and deleted_at is null;
end $$;
revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
grant select, insert on public.team_messages to authenticated;
do $$ begin alter publication supabase_realtime add table public.team_messages; exception when duplicate_object then null; end $$;
-- the "push" edge function (v5) has action 'chat': notifies the team except the author and whoever is in sleep mode

-- ── stories (2026-12-07, migration team_stories): 24 h, team only, private bucket "stories" (1 MB JPEG),
-- files readable only while the story is live; views in story_views (the author sees who watched).
-- See the migration for the full SQL: tables stories / story_views, RPC delete_story (soft delete),
-- storage policies stories_upload (own folder team/user/) and stories_view (live story of my team).

-- ── alarms in the team chat (2026-12-07, migration chat_alarm_messages) ──
-- team_messages.kind ('text' | 'alarm') + meta jsonb (alarm_id, kind, note, lat, lng, acc, going[], resolved_at).
-- Triggers alarm_to_chat (alarms insert / resolved) and alarm_response_to_chat (who is on the way) write them;
-- the client insert policy only allows kind = 'text' and meta is null, so an alarm card can't be faked.

-- ── 2026-12-07, migration planning_to_one_and_dispatchers ──
-- planning_offers.to_user (null = the whole team); read: to_user null, to me, or sent by me.
-- team_dispatch (team_id pk, data jsonb {months, people: {name: {day: {c, s, e, w}}}}): read by the team,
-- written only by teams.created_by. The push function (v6) rings only to_user when it is set.
