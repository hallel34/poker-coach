# Accounts (stage ב) — setting up Supabase

**Status (2026-12-01): ON.** Project `kbwvlmiowsizqvmowvpr` ("Pokerbear"). Done through the Management API:
the schema below is applied (RLS verified: an anonymous request can read nothing, write nothing,
and cannot call `delete_my_account`); Site URL and Redirect URLs are set; the public values are in
`.env.production`. Still open: a custom SMTP sender (see "Email limits") and Google (optional).

## Email limits
Supabase's built-in email sender allows **2 login emails per hour for the whole project** and
cannot use a custom (Hebrew) template on the free plan. Before real users: connect an email
provider (e.g. Resend / Brevo / Amazon SES) under Authentication → SMTP Settings — that lifts the
limit and allows the Hebrew template in `docs/accounts-email-he.html`.

## 1. Create the tables (once)
Supabase → your project → **SQL Editor** → New query → paste all of `supabase/schema.sql` → **Run**.
It creates `profiles` (league nickname) and `progress` (one save per user) with Row Level
Security (each user reads/writes only their own row), and `delete_my_account()`.

## 1b. Weekly table with friends (15.12.2026, PR "טבלה שבועית עם חברים")
Same place, a new query: paste all of `supabase/league.sql` → **Run** (safe to run again). It adds
`profiles.invite_code`, the tables `weekly` and `friends` (RLS: a player reads only their own rows) and the
functions the app calls: `my_invite_code`, `invite_name`, `add_friend`, `remove_friend`, `set_week`, `league`.
A player sees only the nickname, this week's XP and the streak of their friends. No email.
Until it runs, signed-in players simply see no table (the app checks and stays quiet); guests see the offer card.
Local check before running it: `supabase/league-test.sql` (on a scratch Postgres with an `auth` stub, never on the live project).

## 1c. Joining the table without an email (15.12.2026)
**Authentication → Sign In / Providers → "Allow anonymous sign-ins"**: on. Then, like Duolingo, every
player is signed in in the background on the home screen, no email (a real account without an email; RLS
and the functions treat it like any signed-in player): they are in the weekly table from the first open,
and a friend who came by link is already in the inviter's table. Their game progress is saved to the cloud
like any account's (no personal details). They can add an email later in settings (same account,
Supabase mails a confirmation link) to reach their progress from another device.
Automated browsers (CI, scripts) are never joined, so test runs make no accounts in the live project.
While the switch is off, the app tries once a day, then shows the invite card; its button opens the email sign-in in settings.
Supabase limits anonymous sign-ins to 30 an hour per IP address (Authentication → Rate Limits).

## 1d. Prizes for the weekly table (15.12.2026)
Same place, a new query: paste all of `supabase/league-prizes.sql` → **Run** (safe to run again). It keeps
last week's XP when a new week starts, and adds `league_prizes` and `claim_week_prize()`. On the first
open of a new week the app asks for the player's place last week among themselves and their friends:
places 1, 2 and 3 get 100, 60 and 30 chips for the shop and a trophy, once per week. Only players who
earned XP that week count, and only when at least two did. A tie shares the place. Until this is run,
the table works as before, without prizes.
Local check before running it: `supabase/league-prizes-test.sql` (scratch Postgres, never the live project).

## 2. Login settings
**Authentication → URL Configuration**
- Site URL: `https://poker-coach-levi.surge.sh` (as set on 2026-12-01)
- Redirect URLs: add `https://poker-coach-levi.surge.sh/**` and `https://poker-coach-levi-preview.surge.sh/**`
- **Since 2026-12-13 the main link is on Vercel** (`https://poker-coach-hallels-projects-79be8cfa.vercel.app`). Until it is added here
  (Site URL → the Vercel address, and `https://poker-coach-hallels-projects-79be8cfa.vercel.app/**` in Redirect URLs), a login link
  requested on Vercel lands on the old surge site. Not changed yet: waiting for Hallel's yes.

**Authentication → Providers → Email**: on (default). "Confirm email" can stay on — the login link is the confirmation.
Optional: Authentication → Email Templates → "Magic Link" — Hebrew text, e.g. subject "הקישור שלך לכניסה ל־PokerBear".

## 3. (Optional) Google login
1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → *Web application*.
2. Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback` (shown in Supabase → Providers → Google).
3. Paste the Client ID + Secret into Supabase → Authentication → Providers → Google → Enable.
4. Tell Claude — the build then gets `VITE_SUPABASE_GOOGLE=1` and the Google button appears.

## 4. The two values for the build
Project Settings → **API**:
- Project URL → `VITE_SUPABASE_URL`
- `anon` `public` key → `VITE_SUPABASE_ANON_KEY` (public by design; it is inside the app)
- **Never** share the `service_role` key — it bypasses every security rule.

## What is stored
- Supabase Auth: the email (for login only).
- `profiles`: the nickname. `progress`: the app's own saves (game, lessons, journey, settings).
- Not stored: the analytics id, consent, anything else from the device.
- "מחיקת החשבון" in the app deletes the auth user; profile and progress are deleted with it (cascade). The device keeps its local progress.
