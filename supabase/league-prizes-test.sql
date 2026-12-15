-- Local check of league-prizes.sql (not for production). Run after schema.sql, league.sql and
-- league-prizes.sql on a scratch Postgres with the auth stub described in league-test.sql, users …0a–…0d,
-- and Supabase's default grants. Run with psql -v ON_ERROR_STOP=1.
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set C '00000000-0000-0000-0000-00000000000c'
\set D '00000000-0000-0000-0000-00000000000d'
select to_char(current_date - extract(dow from current_date)::int - 7, 'YYYY-MM-DD') as lw,
       to_char(current_date - extract(dow from current_date)::int, 'YYYY-MM-DD') as tw \gset
insert into public.profiles (id, nickname) values (:'A', 'אלון'), (:'B', 'בני'), (:'C', 'כרמל'), (:'D', 'דנה') on conflict do nothing;
truncate public.friends, public.weekly, public.league_prizes;
-- last week: A 120, C 120 (a tie), B 80, D played nothing
insert into public.weekly (user_id, week, xp, streak) values (:'A', :'lw', 120, 3), (:'B', :'lw', 80, 1), (:'C', :'lw', 120, 2);
insert into public.friends values (:'A', :'B'), (:'B', :'A'), (:'A', :'C'), (:'C', :'A'), (:'A', :'D'), (:'D', :'A');
set role authenticated;
-- A opens the app this week: last week's XP moves aside, this week starts at 5
select set_config('request.jwt.claim.sub', :'A', false);
select public.set_week(:'tw', 5, 4);
select public.set_week(:'tw', 9, 4);
reset role;
select prev_week = :'lw' and prev_xp = 120 and xp = 9 as a_last_week_kept from public.weekly where user_id = :'A';
set role authenticated;
-- A: A 120, C 120, B 80 (D had 0, not counted) → first, of 3, prize given once
select set_config('request.jwt.claim.sub', :'A', false);
select place = 1 and players = 3 and fresh as a_first from public.claim_week_prize(:'lw');
select place = 1 and players = 3 and not fresh as a_only_once from public.claim_week_prize(:'lw');
-- C (friends: A) shares first place with A
select set_config('request.jwt.claim.sub', :'C', false);
select place = 1 and players = 2 and fresh as c_tie_first from public.claim_week_prize(:'lw');
-- B (friends: A) has not opened the app this week: still ranked from last week's row
select set_config('request.jwt.claim.sub', :'B', false);
select place = 2 and players = 2 and fresh as b_second from public.claim_week_prize(:'lw');
-- D earned nothing last week: no place, no prize
select set_config('request.jwt.claim.sub', :'D', false);
select place is null and not fresh as d_no_place from public.claim_week_prize(:'lw');
-- D alone with XP in a table of one is not ranked either
reset role;
delete from public.friends where user_id = :'D' or friend_id = :'D';
insert into public.weekly (user_id, week, xp, streak) values (:'D', :'lw', 300, 5);
set role authenticated;
select set_config('request.jwt.claim.sub', :'D', false);
select place is null and players = 1 as d_alone_no_prize from public.claim_week_prize(:'lw');
-- only last week can be claimed
do $$ begin perform public.claim_week_prize(to_char(current_date - extract(dow from current_date)::int, 'YYYY-MM-DD')); raise exception 'should fail'; exception when others then if sqlerrm <> 'bad week' then raise; end if; end $$;
do $$ begin perform public.claim_week_prize(to_char(current_date - extract(dow from current_date)::int - 6, 'YYYY-MM-DD')); raise exception 'should fail'; exception when others then if sqlerrm <> 'bad week' then raise; end if; end $$;
-- players cannot write prizes themselves, and read only their own
do $$ begin insert into public.league_prizes values ('00000000-0000-0000-0000-00000000000d', '2026-12-06', 1, 5); raise exception 'should fail'; exception when insufficient_privilege then null; end $$;
select count(*) = 0 as d_sees_no_prizes from public.league_prizes;
select set_config('request.jwt.claim.sub', :'A', false);
select count(*) = 1 as a_sees_own_prize from public.league_prizes;
-- anon cannot claim
reset role; set role anon;
do $$ begin perform public.claim_week_prize('2026-12-06'); raise exception 'should fail'; exception when insufficient_privilege then null; end $$;
reset role;
select count(*) = 3 as three_prizes_in_total from public.league_prizes;
select 'all checks done' as result;
