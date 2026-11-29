# Our Kansai Trip — Kyoto · Nara · Osaka (Jan 6–12, 2027)

A phone-first web app with the day-by-day plan, train steps (platforms & exits),
where to eat at every stop (dishes + budget in ¥ and ₱), weather, what to wear,
must-buy checklist and a map. Static files served by nginx — no database.

## Run locally
```bash
docker compose up -d --build
# open http://localhost:8085
```

## Deploy with Dokploy
1. Push this folder to a Git repo (GitHub/Gitea).
2. Dokploy → Create Application → source = the repo, Build Type = **Dockerfile**.
3. Container port **80**. Add a domain (e.g. `trip.yourdomain.com`) — HTTPS is needed
   for "Where am I" (GPS) and offline mode on iPhone.
4. Deploy. On each phone open the URL → Share → **Add to Home Screen**.

Behind Nginx Proxy Manager instead: run `docker compose up -d` and point a proxy host at `http://<vm-ip>:8085`
with SSL (Let's Encrypt) on.

## Edit the itinerary
Everything lives in `app/js/data.js` (times, trains, food, budgets, hotels).
Change it, redeploy, and both phones pick it up on next open.
- Osaka hotel: update `hotels.osaka` (name, address, `ll` coordinates, phone).
- Peso rate: editable in the app under **Buy & pack → Settings**.

## What needs internet
- Place photos (Wikipedia), map tiles (OpenStreetMap), live weather (Open-Meteo, starts ~16 days before the trip).
  Once viewed, photos and tiles are cached for offline use. The itinerary itself works fully offline.
