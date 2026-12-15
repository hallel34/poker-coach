-- PokerBear: prizes for last week's table (15.12.2026, Hallel: "לבנות פרסים"). Run ONCE after
-- league.sql: Dashboard → SQL Editor → New query → paste → Run. Safe to re-run (idempotent).
--
-- What it adds:
--   * weekly.prev_week / weekly.prev_xp — last week's XP is kept when a new week starts, so the
--     table of the week that just ended can still be ranked on Sunday
--   * league_prizes — one row per player per week they finished in the top 3 (a prize is given once)
--   * claim_week_prize(wk) — the signed-in player's place last week among themselves and their friends
-- The chips are virtual (the in-app shop only). Places count only players who earned XP that week,
-- and only when at least two did: alone in the table, there is no prize.

-- 1) keep last week's XP
alter table public.weekly add column if not exists prev_week text check (prev_week ~ '^\d{4}-\d{2}-\d{2}$');
alter table public.weekly add column if not exists prev_xp integer not null default 0 check (prev_xp between 0 and 100000);

create or replace function public.set_week(wk text, wk_xp integer, wk_streak integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if wk !~ '^\d{4}-\d{2}-\d{2}$' or abs(wk::date - current_date) > 8 then raise exception 'bad week'; end if;
  insert into weekly (user_id, week, xp, streak, updated_at)
  values (auth.uid(), wk, greatest(0, least(wk_xp, 100000)), greatest(0, least(wk_streak, 10000)), now())
  on conflict (user_id) do update set
    prev_week = case when weekly.week < excluded.week then weekly.week else weekly.prev_week end,
    prev_xp = case when weekly.week < excluded.week then weekly.xp else weekly.prev_xp end,
    week = excluded.week, xp = excluded.xp, streak = excluded.streak, updated_at = now();
end; $$;

-- 2) prizes given
create table if not exists public.league_prizes (
  user_id uuid not null references auth.users (id) on delete cascade,
  week text not null check (week ~ '^\d{4}-\d{2}-\d{2}$'),
  pos integer not null check (pos between 1 and 3),
  of_n integer not null check (of_n >= 2),
  created_at timestamptz not null default now(),
  primary key (user_id, week)
);
alter table public.league_prizes enable row level security;
drop policy if exists "own prizes read" on public.league_prizes;
create policy "own prizes read" on public.league_prizes for select using (auth.uid() = user_id);

-- 3) my place last week. place is null when I earned no XP that week or fewer than two players did.
--    fresh is true only the first time a top-3 place is claimed for that week.
create or replace function public.claim_week_prize(wk text)
returns table (place integer, players integer, fresh boolean)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_xp integer;
  n integer;
  p integer;
  got integer;
begin
  if me is null then raise exception 'not signed in'; end if;
  if wk !~ '^\d{4}-\d{2}-\d{2}$' or extract(dow from wk::date) <> 0
     or wk::date not between current_date - 14 and current_date - 5 then raise exception 'bad week'; end if;
  select lp.pos, lp.of_n into p, n from league_prizes lp where lp.user_id = me and lp.week = wk;
  if found then place := p; players := n; fresh := false; return next; return; end if;
  with people as (
    select me as uid
    union
    select friend_id from friends where user_id = me
  ), scores as (
    select x.uid, case when w.week = wk then w.xp when w.prev_week = wk then w.prev_xp else 0 end as xp
    from people x left join weekly w on w.user_id = x.uid
  )
  select count(*) filter (where s.xp > 0), max(s.xp) filter (where s.uid = me) into n, my_xp from scores s;
  if coalesce(my_xp, 0) = 0 or n < 2 then place := null; players := n; fresh := false; return next; return; end if;
  with people as (
    select me as uid
    union
    select friend_id from friends where user_id = me
  ), scores as (
    select case when w.week = wk then w.xp when w.prev_week = wk then w.prev_xp else 0 end as xp
    from people x left join weekly w on w.user_id = x.uid
  )
  select 1 + count(*) filter (where s.xp > my_xp) into p from scores s;
  fresh := false;
  if p <= 3 then
    insert into league_prizes (user_id, week, pos, of_n) values (me, wk, p, n) on conflict do nothing;
    get diagnostics got = row_count;
    fresh := got = 1;
  end if;
  place := p; players := n; return next;
end; $$;

revoke all on function public.set_week(text, integer, integer) from public, anon;
revoke all on function public.claim_week_prize(text) from public, anon;
grant execute on function public.set_week(text, integer, integer) to authenticated;
grant execute on function public.claim_week_prize(text) to authenticated;
