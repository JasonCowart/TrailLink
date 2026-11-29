# TrailLink: briefing for Claude Code

TrailLink is a group-ride app for UTV/ATV riders: an installable web app (PWA) used mostly on phones, often with no
signal on the trail. The owner, Jason, is not a developer: Claude builds, tests and publishes everything, and
explains things in plain words (no jargon, short answers, phone-sized). Full decision history lives in the claude.ai
Project "UTV Application", doc `claude/traillink-decisions.md` (ask Jason to paste it if you need detail).

## Where things are
- `web/` — the app (Vite + TypeScript + maplibre-gl, no framework). `web/src/main.ts` is the big one (UI, map,
  sheets); modules: `online.ts` (Supabase sync/outbox), `messages.ts` (group chat), `weather.ts` + `wxcharts.ts`
  (NWS weather + hourly charts), `rain.ts` (RainViewer radar), `speeds.ts` (trail speeds), `getout.ts` (Get me out
  routing), `compass.ts`, `radar.ts` (Halo radar), `voice.ts`, `photos.ts`, `badges.ts`, `profile.ts` (elevation).
  `web/public/sw.js` = service worker (offline).
- `supabase/` — numbered SQL migrations (001…022), `test-*.sql` checks, `functions/` (Edge Functions: push, demo).
- `data/` — trail data build: `build-trails.mjs` (USFS MVUM + BLM + OpenStreetMap → vector tiles), `parks.mjs` +
  `tx-ohv-parks.json` (Texas OHV parks), `roads.mjs` (routing roads), `match-rider-trails.mjs`.
- `scripts/` — `supabase-admin.mjs` (Management API), `test-messages.mjs` (live DB test, 39 checks), others.
- `.github/workflows/` — `web.yml` (build + deploy to GitHub Pages), `trails.yml` (weekly trail data),
  `supabase.yml` (DB setup/tests, uses secrets), `db.yml` (SQL tests in CI), `ci.yml`, `tools.yml` (DON'T use, see below).

## Working rules (important)
- **GitHub account was suspended on 2026-11-28** after a night of heavy automated use (dozens of Actions builds,
  data-checking "Tools" jobs, repeated 100–200 MB tile pushes, constant API polling). Until Jason says it's back,
  do not push. When it is back:
  - Build and test **locally** (`cd web && npm install && npm run dev` / `npm run build`). Never use GitHub Actions
    as a test machine. Never use `tools.yml` (outside data checks belong on this computer, not GitHub).
  - Push to GitHub **only when Jason says "publish"**, one finished change at a time. No polling loops on runs.
  - Trail data: weekly schedule only, or build locally and upload finished files.
- Never print or commit secrets: Supabase service key, DB password, `SUPABASE_ACCESS_TOKEN`, SMTP user/pass,
  VAPID keys. They live only in GitHub Actions secrets (and Supabase function secrets). The repo is public; logs must
  show counts/yes-no only, never riders' emails or personal data.
- Commit messages end with:
  `Co-Authored-By: Claude <noreply@anthropic.com>`
- Ask Jason only when a choice is really his; otherwise pick the sensible default and say so in one line.

## Build and test
- Node 20+ (LTS). `cd web && npm install`, then `npm run dev` (http://localhost:5173/TrailLink/), or
  `npm run build && npm run preview`.
- Debug handle: open the app with `#debug` in the URL → `window.tl` exposes state, map, community, chat, etc.
- Playwright works well for screenshots at phone sizes (390×844 upright, 932×430 sideways iPhone Pro Max).
  Block the service worker in tests (`service_workers='block'`) when intercepting requests.
- Phone testing on the same Wi-Fi: `npm run dev -- --host`, open the laptop's IP on the phone. GPS/compass/
  notifications need https (iPhone), so test those on a published preview.
- Supabase project: https://yxcyqbxzggpejldkmdqe.supabase.co (publishable key is in `web/src/config.ts`).

## State at hand-off (2026-11-29)
- Live app (built 2026-11-28 8:07 PM CT) = branch `main` up to "Weather line: high/low for each day".
- Branch `wx-charts` (NOT live, NOT pushed): Weather Underground-style hourly charts in the weather sheet
  (`web/src/wxcharts.ts` + wiring in `main.ts` `wxSheet()/loadGrid()/drawWxCharts()` + CSS at the end of
  `styles.css`). The chart module was checked visually with sample data; still needs: a full local build
  (`npm run build`), an in-app check on the weather sheet with real NWS data, then merge to `main`.
  Note: `main` also has small unpublished commits (tools/radar checks) — harmless.
- Next ideas Jason has approved or is weighing: trail speeds phase 2 (fastest Get me out, color trails by speed),
  real group test ride, App Store version (Capacitor), Meshtastic mesh radios, OHV parks still to place (Creekside
  Edge in Splendora, Escondido Draw, Rosita Flats, Trees Ranch, River Run, 281 Country Club).
- If GitHub is not reinstated: don't make a new GitHub account; move to Cloudflare Pages (+R2 for tiles) and GitLab,
  ideally behind Jason's own domain. Re-add secrets, update Supabase allowed sign-in URLs and join links.
