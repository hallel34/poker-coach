# The store app (npm run build:app). No Supabase and no PostHog keys on purpose: version 1 has no accounts, no
# friends' weekly table and no measuring, so nothing leaves the phone. (.env.production is not read in this mode.)
VITE_BUILD_TARGET=app
