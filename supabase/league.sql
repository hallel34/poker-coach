-- PokerBear: weekly table with friends (15.12.2026). Run ONCE after schema.sql:
-- Dashboard → SQL Editor → New query → paste → Run. Safe to re-run (idempotent).
--
-- What it adds:
--   * profiles.invite_code — a short code in the player's invite link (?friend=CODE)
--   * weekly  — this week's XP and streak, one row per player (week = local Sunday, YYYY-MM-DD)
--   * friends — who sees whom in the table (always both directions)
-- Players never read or write these tables directly: only through the functions below,
-- which act for the signed-in player only (auth.uid()). A player sees the nickname, the
-- week's XP and the streak of people who are their friends, and nothing else. No email.

-- 1) invite code
alter table public.profiles add column if not exists invite_code text;
create unique index if not exists profiles_invite_code_key on public.profiles (invite_code);

-- 2) this week's score
create table if not exists public.weekly (
  user_id uuid primary key references auth.users (id) on delete cascade,
  week text not null check (week ~ '^\d{4}-\d{2}-\d{2}$'),
  xp integer not null default 0 check (xp between 0 and 100000),
  streak integer not null default 0 check (streak between 0 and 10000),
  updated_at timestamptz not null default now()
);
alter table public.weekly enable row level security;
drop policy if exists "own weekly read" on public.weekly;
create policy "own weekly read" on public.weekly for select using (auth.uid() = user_id);

-- 3) friends
create table if not exists public.friends (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
alter table public.friends enable row level security;
drop policy if exists "own friends read" on public.friends;
create policy "own friends read" on public.friends for select using (auth.uid() = user_id);

-- 4) my invite code (made on first use)
create or replace function public.my_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c text;
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if me is null then raise exception 'not signed in'; end if;
  select invite_code into c from profiles where id = me;
  if c is not null then return c; end if;
  insert into profiles (id, nickname) values (me, 'דוב ' || (100 + floor(random() * 900))::int) on conflict (id) do nothing;
  for i in 1..20 loop
    c := '';
    for j in 1..7 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    begin
      update profiles set invite_code = c where id = me and invite_code is null;
      select invite_code into c from profiles where id = me;
      return c;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'could not make a code';
end; $$;

-- 5) who invited me (the nickname only, for the invite card shown before sign-in)
create or replace function public.invite_name(code text) returns text
language sql stable security definer set search_path = public as $$
  select nickname from profiles where invite_code = upper(trim(code)) limit 1;
$$;

-- 6) add a friend by their code (both directions). Returns the friend's nickname.
create or replace function public.add_friend(code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them uuid;
  nick text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select id, nickname into them, nick from profiles where invite_code = upper(trim(code));
  if them is null then raise exception 'no such code'; end if;
  if them = me then raise exception 'own code'; end if;
  if (select count(*) from friends where user_id = me) >= 50 then raise exception 'too many friends'; end if;
  insert into friends (user_id, friend_id) values (me, them), (them, me) on conflict do nothing;
  return nick;
end; $$;

-- 7) remove a friend (both directions)
create or replace function public.remove_friend(friend uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from friends where (user_id = auth.uid() and friend_id = friend) or (user_id = friend and friend_id = auth.uid());
end; $$;

-- 8) save my week (the app sends it; the week is the player's local Sunday)
create or replace function public.set_week(wk text, wk_xp integer, wk_streak integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if wk !~ '^\d{4}-\d{2}-\d{2}$' or abs(wk::date - current_date) > 8 then raise exception 'bad week'; end if;
  insert into weekly (user_id, week, xp, streak, updated_at)
  values (auth.uid(), wk, greatest(0, least(wk_xp, 100000)), greatest(0, least(wk_streak, 10000)), now())
  on conflict (user_id) do update set week = excluded.week, xp = excluded.xp, streak = excluded.streak, updated_at = now();
end; $$;

-- 9) the table: me and my friends, this week's XP (0 if they have not played this week)
create or replace function public.league(wk text)
returns table (id uuid, nickname text, xp integer, streak integer, me boolean)
language sql stable security definer set search_path = public as $$
  with people as (
    select auth.uid() as uid
    union
    select friend_id from friends where user_id = auth.uid()
  )
  select p.id, p.nickname,
         case when w.week = wk then w.xp else 0 end,
         case when w.week = wk then w.streak else 0 end,
         p.id = auth.uid()
  from people x
  join profiles p on p.id = x.uid
  left join weekly w on w.user_id = p.id
  where auth.uid() is not null
  order by 3 desc, p.nickname;
$$;

revoke all on function public.my_invite_code() from public, anon;
revoke all on function public.add_friend(text) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.set_week(text, integer, integer) from public, anon;
revoke all on function public.league(text) from public, anon;
revoke all on function public.invite_name(text) from public;
grant execute on function public.my_invite_code() to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.set_week(text, integer, integer) to authenticated;
grant execute on function public.league(text) to authenticated;
grant execute on function public.invite_name(text) to anon, authenticated;
