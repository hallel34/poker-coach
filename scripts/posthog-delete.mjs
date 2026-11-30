// Delete a tester's analytics data from PostHog by the id shown in "המשחק שלי".
// For the OWNER only. Default = dry run (prints the plan, sends nothing).
// Real run: add --execute and set the env vars below. Secrets are read from the
// environment and never printed or written anywhere.
//
// Why these steps: our events are captured with person_profiles 'never', so there
// is no person to delete. PostHog's documented workaround ("Deleting events
// without a person profile", posthog.com/docs/privacy/data-storage):
//   1. send a $set event for the distinct id (server-side) → creates a person linked to the events
//   2. wait until GET /persons/?distinct_id=… finds it
//   3. POST /persons/bulk_delete with delete_events: true
//   4. poll /persons/deletion_status until delete_verified_at is set
// Event deletion is ASYNC (PostHog Cloud runs it in batches, at quiet times —
// weekends; cutoff two days before a batch). Do not tell a tester "deleted"
// before step 4 shows delete_verified_at. The bulk_delete body follows the
// docs' description; confirm it against the API reference on the first real run.
//
// env: POSTHOG_PROJECT_KEY (phc_…, the public key used by the app)
//      POSTHOG_PERSONAL_API_KEY (phx_…, needs person:write) — secret
//      POSTHOG_PROJECT_ID (number)
//      POSTHOG_INGEST_HOST (default https://eu.i.posthog.com)
//      POSTHOG_APP_HOST    (default https://eu.posthog.com)
// usage: node scripts/posthog-delete.mjs <id> [<id> …] [--execute]

const args = process.argv.slice(2)
const execute = args.includes('--execute')
const ids = args.filter(a => !a.startsWith('--'))
const ID_RE = /^[0-9a-f-]{20,40}$/
if (!ids.length || ids.some(i => !ID_RE.test(i))) {
  console.error('usage: node scripts/posthog-delete.mjs <id> [<id> …] [--execute]   (ids as shown in "המשחק שלי")')
  process.exit(2)
}
const ingest = process.env.POSTHOG_INGEST_HOST ?? 'https://eu.i.posthog.com'
const app = process.env.POSTHOG_APP_HOST ?? 'https://eu.posthog.com'
const project = process.env.POSTHOG_PROJECT_ID ?? '<PROJECT_ID>'
const plan = [
  ...ids.map(id => `POST ${ingest}/i/v0/e/  { event: "$set", distinct_id: "${id}", properties: { $set: { deletion_requested: true } } }`),
  ...ids.map(id => `GET  ${app}/api/projects/${project}/persons/?distinct_id=${id}   (repeat until found)`),
  `POST ${app}/api/projects/${project}/persons/bulk_delete  { distinct_ids: [${ids.length} id], delete_events: true, delete_recordings: true }`,
  `GET  ${app}/api/projects/${project}/persons/deletion_status?status=pending   (until delete_verified_at is set — can take days)`,
]
if (!execute) {
  console.log('DRY RUN — nothing sent. Plan:')
  for (const p of plan) console.log('  ' + p)
  console.log('Run again with --execute and the env vars set to do it.')
  process.exit(0)
}
const projectKey = process.env.POSTHOG_PROJECT_KEY, apiKey = process.env.POSTHOG_PERSONAL_API_KEY
if (!projectKey || !apiKey || !process.env.POSTHOG_PROJECT_ID) { console.error('missing env: POSTHOG_PROJECT_KEY, POSTHOG_PERSONAL_API_KEY, POSTHOG_PROJECT_ID'); process.exit(2) }
const auth = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
const sleep = ms => new Promise(r => setTimeout(r, ms))

for (const id of ids) {
  const r = await fetch(`${ingest}/i/v0/e/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: projectKey, event: '$set', distinct_id: id, properties: { $set: { deletion_requested: true } } }) })
  console.log(`$set ${id}: HTTP ${r.status}`)
}
for (const id of ids) {
  let found = false
  for (let i = 0; i < 10 && !found; i++) {
    const r = await fetch(`${app}/api/projects/${project}/persons/?distinct_id=${encodeURIComponent(id)}`, { headers: auth })
    const j = await r.json().catch(() => ({}))
    found = Array.isArray(j.results) && j.results.length > 0
    if (!found) await sleep(30_000)
  }
  console.log(`person for ${id}: ${found ? 'found' : 'NOT found after 5 min — stop and check'}`)
  if (!found) process.exit(1)
}
const del = await fetch(`${app}/api/projects/${project}/persons/bulk_delete/`, { method: 'POST', headers: auth, body: JSON.stringify({ distinct_ids: ids, delete_events: true, delete_recordings: true }) })
const dj = await del.json().catch(() => ({}))
console.log(`bulk_delete: HTTP ${del.status}`, JSON.stringify({ queued: dj.persons_queued_for_deletion, errors: dj.deletion_errors }))
console.log(`Now poll: ${app}/api/projects/${project}/persons/deletion_status?status=pending — events are gone only when delete_verified_at is set.`)
