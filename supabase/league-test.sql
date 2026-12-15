-- Local check of league.sql (not for production). Needs: auth.users with ids …0a, …0b, …0c,
-- auth.uid() reading request.jwt.claim.sub, roles anon/authenticated. Run with psql -v ON_ERROR_STOP=1.
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set C '00000000-0000-0000-0000-00000000000c'
insert into public.profiles (id, nickname) values (:'A', 'אלון'), (:'B', 'בני'), (:'C', 'כרמל') on conflict do nothing;
set role authenticated;
-- A makes a code, B joins with it
select set_config('request.jwt.claim.sub', :'A', false);
select public.my_invite_code() as a_code \gset
select public.my_invite_code() = :'a_code' as same_code_again;
select :'a_code' ~ '^[A-Z2-9]{7}$' as code_shape;
select public.set_week(to_char(current_date, 'YYYY-MM-DD'), 120, 3);
select set_config('request.jwt.claim.sub', :'B', false);
select public.add_friend(lower(:'a_code')) as b_added;
select public.set_week(to_char(current_date, 'YYYY-MM-DD'), 80, 1);
-- B sees A and B, A first
select nickname, xp, streak, me from public.league(to_char(current_date, 'YYYY-MM-DD'));
-- another week: XP shows 0
select count(*) filter (where xp = 0) = 2 as old_week_zero from public.league('2000-01-02');
-- C is not a friend: sees only self
select set_config('request.jwt.claim.sub', :'C', false);
select count(*) = 1 as c_alone from public.league(to_char(current_date, 'YYYY-MM-DD'));
-- direct reads see only own rows
select count(*) = 0 as c_cannot_read_weekly from public.weekly;
select count(*) = 0 as c_cannot_read_friends from public.friends;
-- errors
do $$ begin perform public.add_friend('NOPE123'); raise exception 'should fail'; exception when others then if sqlerrm <> 'no such code' then raise; end if; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ declare c text := public.my_invite_code(); begin perform public.add_friend(c); raise exception 'should fail'; exception when others then if sqlerrm <> 'own code' then raise; end if; end $$;
do $$ begin perform public.set_week('1999-01-03', 5, 1); raise exception 'should fail'; exception when others then if sqlerrm <> 'bad week' then raise; end if; end $$;
-- A removes B: both sides gone
select public.remove_friend(:'B');
select count(*) = 1 as a_alone_after_remove from public.league(to_char(current_date, 'YYYY-MM-DD'));
-- anon: invite name works, the rest is refused
reset role; set role anon;
select public.invite_name(:'a_code') as inviter;
do $$ begin perform public.league('2026-12-13'); raise exception 'should fail'; exception when insufficient_privilege then null; end $$;
select 'all checks done' as result;
