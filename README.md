# EasyTrip — AI itinerary generator + trip app

Tell it **where, when and what you want to see**; it plans every day with timed stops, trains
(platforms & exits), where to eat (dishes + budget in local currency and ₱), weather, what to wear,
must-buys, phrase cards and a map — the same phone app we built for the Kansai trip, now for any trip.

- **Trips page** (`/trips.html`): create trips, pick the AI, get nearby suggestions for your must-visits,
  change a hotel (only the days around it are re-planned), ask for changes in plain words, undo/restore versions.
- **Itinerary viewer** (`/index.html?trip=ID`): Now bar, day plans, map, Eat, Buy & pack, show-to-staff cards,
  two-phone sync, offline mode. Our Kansai trip is imported as trip #1 with all its checklists.
- **Storage**: SQLite (`/data/easytrip.db`) via Node's built-in `node:sqlite`. No npm dependencies.

## AI planners
Open **Trips → ⚙ Settings**, paste an API key for any planner you want, and press **Save** (it tests the key).
Pick the default there; you can still switch per trip or per change. Every version records which AI made it.

| Planner | Get a key | Default model | Web research |
|---|---|---|---|
| Claude | console.anthropic.com | `claude-sonnet-5-5` | Yes — web search while planning |
| Gemini | aistudio.google.com/apikey | `gemini-3.8-flash` | Yes — Grounding with Google Search |
| DeepSeek | platform.deepseek.com | `deepseek-v4-flash` | No — plans from its own knowledge |

- Keys are stored **encrypted** in `/data/easytrip.db` (AES-256-GCM; the secret is `/data/.secret`, or set
  `EASYTRIP_SECRET`). They are never sent back to the browser — Settings only shows the last 4 characters.
  Anyone on your tailnet can *use* them, so keep the app private (Funnel off).
- Environment variables still work as a fallback (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`,
  and `CLAUDE_MODEL` / `GEMINI_MODEL` / `DEEPSEEK_MODEL`); a key saved in Settings wins.
- **Saving tokens** (Settings, per planner): pick the **model** from the list your key can use (Claude models show
  their price), a cheaper **model for small steps** (hotel lookup, packing list, suggestions), and the **research
  depth** — *light* searches once in the outline and reuses those facts for every day (the biggest saving), *off*
  never searches. **Max requests per minute** paces calls for free-tier keys; the **Free-tier key** button sets
  Gemini up for the free tier (Flash-Lite, no Google Search, 5/min). Each run shows tokens in/out and cost.
- A full 6–7 day trip is roughly $0.50–$2 with Claude or Gemini, a few cents with DeepSeek (estimates use
  `*_PRICE_IN` / `*_PRICE_OUT` env values, per million tokens). Generation runs on the server, so you can
  close the page; a restart mid-run marks the run failed so you can start it again.

### Test without keys
`node test/mock-ai.js 9099` then start the server with `ANTHROPIC_BASE_URL`, `GEMINI_BASE_URL` and
`DEEPSEEK_BASE_URL` set to `http://localhost:9099` and any non-empty keys.

## Run locally
```bash
docker compose up -d --build
# open http://localhost:8085  (shared data is kept in the trip-data volume)
```

## Deploy with Dokploy
1. Push this folder to a Git repo (GitHub/Gitea).
2. Dokploy → Create Application → source = the repo, Build Type = **Dockerfile**.
3. Container port **8080**. Add a volume at `/data` (shared checklists). Add a domain (e.g. `trip.yourdomain.com`) — HTTPS is needed
   for "Where am I" (GPS) and offline mode on iPhone.
4. Deploy. On each phone open the URL → Share → **Add to Home Screen**.

Behind Nginx Proxy Manager instead: run `docker compose up -d` and point a proxy host at `http://<vm-ip>:8085`
with SSL (Let's Encrypt) on.

## Sharing between both phones
The must-buy and packing checklists, the luggage tracker and the peso rate sync between phones through the
small Node server (`server.js`, no dependencies). Each phone picks who it belongs to under **Buy & pack → Settings**;
changes show as "Updated by …" on the other phone. Changes made offline wait on the phone and sync later.
Everything (trips, versions, checklists) is in `/data/easytrip.db` inside the `trip-data` volume. Back it up with:
`docker cp kansai-trip:/data/easytrip.db ./easytrip-backup.db` (the old `state.json` is imported once and renamed `state.json.imported`).

## Private deploy on a NAS with Tailscale (recommended)
Offline mode, "Where am I" (GPS) and Add-to-Home-Screen need **HTTPS**. A plain
`http://100.x.x.x` tailnet address will load the app, but those features stay off.
This setup gives you `https://kansai-trip.<your-tailnet>.ts.net` with a real certificate,
reachable only by devices signed in to your tailnet.

1. Tailscale admin console → **DNS**: turn on **MagicDNS** and **HTTPS Certificates**.
2. **Settings → Keys** → generate an auth key (reusable off, pre-approved on).
3. **Portainer** (on the NAS): Stacks → Add stack → **Repository**
   - Repository URL: `https://github.com/yvdjee/EasyTrip`, reference `refs/heads/main`
   - Compose path: `docker-compose.tailscale.yml`
   - **Environment variables** → add `TS_AUTHKEY` = your key. AI keys go in the app (Trips → Settings).
     Do **not** commit a `.env`: this repo is public.
   - Deploy. Optional: turn on automatic updates (polling) to redeploy when `main` changes.

   Or from SSH: `cp .env.example .env` (add the key), then
   `docker compose -f docker-compose.tailscale.yml up -d --build`.
4. Install Tailscale on both phones, sign in to the same tailnet, open
   `https://kansai-trip.<your-tailnet>.ts.net`, then Share → **Add to Home Screen**.

Keep Tailscale switched on in Japan. Photos, maps and weather load over the phone's
normal internet, and the app keeps working offline after the first visit.

Update after changes: Portainer → the stack → **Pull and redeploy** (or `git pull && docker compose -f docker-compose.tailscale.yml up -d --build`).
The auth key is only used for the first login; the login is kept in the `ts-state` volume, so the key can expire afterwards.

## Edit an itinerary
- In the app: Trips → a trip → change hotels, ask for a change, or re-plan the whole trip. Restore any older version.
- By hand: Trips → a trip → Advanced → **Download plan (JSON)**, edit, then **Upload edited plan** (saved as a new version).
- `app/js/data.js` is only the original Kansai plan, used once to seed trip #1 (and as an offline fallback).
- Peso rate: editable in the app under **Buy & pack → Settings**.

## On the trip
- **Now bar** (home + today's page): what's next, a live countdown, and "Leave by …" with platform and exit
  for trains, buses and taxis. Updates every 30 s.
- **Leave-by reminders** (Buy & pack → Settings): heads-up ~5 min before you need to leave. Works while the
  app is open or recently used; on iPhone the app must be on the Home Screen.
- **Preview trip time** (Settings, or `?now=2027-01-07T10:30` in the URL; `?now=off` to reset) to try it early.
- **Show-to-staff cards** (Buy & pack, or the button on each stop): big Japanese text for taxis, the hotel
  desk (incl. the luggage-courier note) and station staff. The screen stays awake while a card is open.

## Before you fly: Download for offline
Buy & pack → **Offline** → *Download for offline* saves every place photo, all walking routes and elevation,
and the latest forecast (about 5–10 MB), and asks the phone to keep them. Street-map tiles are not
bulk-downloaded (OpenStreetMap policy); use Organic Maps for full offline street maps.

## What needs internet
- Place photos (Wikipedia), map tiles (OpenStreetMap), live weather (Open-Meteo, starts ~16 days before the trip).
  Once viewed, photos and tiles are cached for offline use. The itinerary itself works fully offline.
