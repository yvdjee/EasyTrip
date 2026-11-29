# Our Kansai Trip — Kyoto · Nara · Osaka (Jan 6–12, 2027)

A phone-first web app with the day-by-day plan, train steps (platforms & exits),
where to eat at every stop (dishes + budget in ¥ and ₱), weather, what to wear,
must-buy checklist and a map. Static files served by nginx — no database.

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
Data is stored in `/data/state.json` inside the `trip-data` volume. Back it up with:
`docker cp kansai-trip:/data/state.json ./state-backup.json`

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
   - **Environment variables** → add `TS_AUTHKEY` = your key. Do **not** commit a `.env`: this repo is public.
   - Deploy. Optional: turn on automatic updates (polling) to redeploy when `main` changes.

   Or from SSH: `cp .env.example .env` (add the key), then
   `docker compose -f docker-compose.tailscale.yml up -d --build`.
4. Install Tailscale on both phones, sign in to the same tailnet, open
   `https://kansai-trip.<your-tailnet>.ts.net`, then Share → **Add to Home Screen**.

Keep Tailscale switched on in Japan. Photos, maps and weather load over the phone's
normal internet, and the app keeps working offline after the first visit.

Update after changes: Portainer → the stack → **Pull and redeploy** (or `git pull && docker compose -f docker-compose.tailscale.yml up -d --build`).
The auth key is only used for the first login; the login is kept in the `ts-state` volume, so the key can expire afterwards.

## Edit the itinerary
Everything lives in `app/js/data.js` (times, trains, food, budgets, hotels).
Change it, redeploy, and both phones pick it up on next open.
- Osaka hotel: update `hotels.osaka` (name, address, `ll` coordinates, phone).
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
