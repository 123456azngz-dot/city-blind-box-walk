# City Blind-Box Walk · 城市盲盒漫步

![City Blind-Box Walk — A blind box for your city](assets/cover.png)

**A blind box for your city.** Pick how you feel, and an AI turns real nearby places into a short walkable blind-box route — five real stops, five boxes to open on the way, and a reason to step outside.

- **Live demo:** https://123456azngz-dot.github.io/city-blind-box-walk/
- **GitHub repo:** https://github.com/123456azngz-dot/city-blind-box-walk

Built by a solo first-time hackathon participant for **SLAY HACKS 2026**.

---

## The problem

During finals week, students are tired, mildly stressed and stuck indoors. They want to go outside for a bit, but choosing *where* to go is one more decision on an already full cognitive plate. Generic "places near you" lists are another chore.

**City Blind-Box Walk gives you a reason to go out, not another list to scroll.** You tell it your mood; it picks five **real** nearby places, builds a **real** walking route between them, and hides a tiny optional mission in each stop. Each stop is a blind box with a rarity (Common 60% / Rare 27% / Epic 10% / Legendary 3%). Walking the loop, opening boxes and seeing your mood before and after turns a vague "I should get some air" into a small, finishable adventure.

It is a general product, but the first wedge is deliberately narrow: **university students in finals week**.

## What it does

1. **Mood + time + weather** — choose one of 8 moods (or describe your own), a walk length, and pick a preset city, use GPS, or **search any city or neighborhood worldwide** via Nominatim; live weather comes from Open-Meteo and updates rarity odds in real time.
2. **Optional before/after check-in** — quick-tap 1–10 mood ticks + slider before you go and after you return, with an instant mood-shift delta badge (e.g. `4 → 8 (+4)`). Local only, skippable, framed as self-reflection, not diagnosis.
3. **Real nearby places** — fetches verified nearby places around you from Wikipedia geosearch (English + Chinese) and bounded Nominatim category searches (cafés, parks, libraries, bookshops, landmarks, museums, restaurants, markets, supermarkets), then filters administrative boundaries, dedupes and selects up to 10 diverse candidates within ~3.3 km.
4. **AI route writer** — the AI receives only the place *names, types and distances* (never raw coordinates), chooses 5 distinct candidates and writes a theme, intro and one safe, optional mission per stop in the app's language. Its reply is validated against the real candidate list.
5. **Time-budget repair** — if the AI's picks would take too long to walk, the app swaps in closer candidates and tells you how many were swapped.
6. **Real walking route & navigation aids** — a genuine foot route is computed with OSRM (foot profile), drawn on a real OpenStreetMap map (with Fit Route and Expand/Collapse map controls), showing **per-leg walking distance & minutes between stops**, one-tap map focus, OSM & Google Maps walking directions, and a live **walk timer** (start/pause/reset).
7. **The blind-box loop** — open each 3D-flip box for a rarity reveal and mission, jot optional 1-line **field notes** per stop, snap photos, complete missions to build combos, earn XP, find secret boxes, reroll with dice (venue- & language-aware) and a pity rule, or pass/restore any stop; finish for a recap and a collectible souvenir card (Poster, Postcard, and Receipt skins).
8. **Recap, Walk Diary & export** — a local recap with before → after mood delta, field notes summary, real route distance, and boxes opened; plus an in-app **Walk Diary** modal tracking completed walks, cumulative XP, and mood-improvement rate. One click exports all local data as JSON.
9. **Honesty everywhere** — every route is labelled by how it was produced:
   - **AI-picked real walk** — real places + AI missions + real foot route
   - **Real route · local missions** — real places + real foot route, local mission engine (AI unavailable, with the reason shown)
   - **Illustrative route only** — no verified places/route could be loaded; a clearly labelled schematic is shown, never a fake "real" map
   - **DEMO** — the built-in 60-second scripted demo (with isolated state that restores your mood and weather on exit), always labelled as a demo
10. **Night & Day themes, English + Chinese** — switch between Nocturne dark and Daylight Paper light themes for comfortable outdoor reading, with responsive two-column desktop and single-column mobile layouts, no account, no login, working as a single HTML file.

## How it works

```
Mood, time, weather, city
        │
        ▼
Wikipedia geosearch (en + zh) + bounded Nominatim category searches (≤1 req/s, cached 30 min)
        │  filter, dedupe, kind round-robin → up to 10 verified places
        ▼
AI (BYOK → shared proxy → Pollinations → local mission engine)
        │  receives names/types/distances only; strict JSON; exactly 5 unique candidate ids
        ▼
OSRM foot route + table (best 5-stop order, time-budget repair)
        ▼
Leaflet + OpenStreetMap tiles · 5 pins · 5 blind boxes
        ▼
Walk → open boxes → missions → finish → recap + before/after check-in + souvenir card
```

### Real-route pipeline

| Step | Source | Notes |
| --- | --- | --- |
| Nearby places | Wikipedia geosearch API (en + zh), Nominatim Search API | Bounded viewbox around the city; Nominatim requests are spaced ≥1.1 s and cached in localStorage for 30 min. Administrative entries (subdistricts, districts, etc.) are filtered out. |
| Walking route | OSRM **foot** profile via routing.openstreetmap.de | The public demo OSRM server (router.project-osrm.org) was measured to return a *car* profile for /foot, so it is deliberately not used. |
| Best order | OSRM table API on the foot profile | Tries ordered 5-stop combinations to keep walking time realistic. |
| Map | Leaflet 1.9.4 (inlined) + OpenStreetMap tiles | Tiles load at runtime; there is no offline tile pack. |
| Weather | Open-Meteo | Current temperature, feels-like, wind, condition; no key. |
| Overpass | **Not used** | Public Overpass instances were unreliable during development (502/406/runtime errors). |

If places or the foot route cannot be fetched, the app falls back to the clearly labelled *illustrative* mode — it never draws a fake route and calls it real.

### AI implementation

**What the AI does:** selects 5 of the up-to-10 verified candidate places, orders them into a walk, and writes a theme, an intro and a short hint + mission for each stop. The prompt gives the AI the mood, time of day, weather, target duration and the candidate table (id, name, type, distance). **No raw coordinates are sent.** Candidate names are explicitly marked as untrusted data, and missions are required to be safe, kind, optional, free, and possible from outside a closed venue.

**Provider order (first success wins, each with a timeout):**

1. **BYOK** — the user's own OpenAI-compatible endpoint, model and key. Stored only in that browser's localStorage; the key field is a password input and is never rendered back.
2. **Shared proxy** — a small Cloudflare Worker (worker/) that keeps a server-side key and exposes a CORS-enabled endpoint. This is what lets a global visitor use real AI without a key. The key lives only in Worker secrets.
3. **Pollinations** — free public endpoint, tried with POST and then GET. Anonymous rate limits and inconsistent availability make it a fallback, not the primary path.
4. **Local mission engine** — deterministic, non-AI mission writer using the same real places and real route. The UI labels this clearly and shows why the AI call failed (e.g. HTTP 429/402, timeout, CORS).

**Validation and safety rails:**

- AI output must be strict JSON (code fences stripped); anything else is rejected.
- Every stop must resolve to a **distinct real candidate id**; fewer than 5 valid picks rejects the reply.
- Lengths clamped; minutes clamped to 4–20; task text capped.
- AI answers are cached for 24 h, keyed by language + mood + minutes + rounded location + the exact candidate list, so identical inputs don't re-bill or re-hit rate limits. Only the latest 10 entries are kept.
- If the AI's picks are far apart, the app repairs the selection with closer real candidates (up to 4 swaps) and discloses it.
- If AI fails, the "AI unavailable" state is shown with the actual error and provider attempts. The app never claims AI wrote something it didn't.
- **Transparency panel** in the app shows: live/cached/fallback status, model, provider, latency, fallback reason, verified candidates considered, exact prompt, raw model reply and local-vs-AI mission origin.

### Responsible AI & privacy

- **Not therapy.** The app is a gentle nudge to go outside; it does not diagnose, treat or replace professional mental-health support. The safety panel points people in crisis to local emergency services or a local crisis line.
- **Walk safely.** Look up from the phone, obey traffic rules, be careful at night or in unfamiliar places, tell someone where you're going. Missions never require trespassing, spending money, or approaching strangers.
- **Privacy.** No accounts, no analytics, no tracking, no ads. Location stays in the browser; localStorage holds language, diary/recap data, check-ins, BYOK settings and caches. Coordinates are sent only to the place/route services needed to compute the walk (Wikipedia, Nominatim, OSRM, Open-Meteo); the AI sees place names/types/distances only. BYOK keys never leave the browser except to the provider the user configured.
- **Honest game mechanics.** Probabilities are shown (60/27/10/3), the pity rule is disclosed, and there is no real money, no purchases and no gambling for value.
- **Attribution.** OpenStreetMap © OpenStreetMap contributors (ODbL), Nominatim, Wikipedia/Wikidata (CC BY-SA), OSRM, Open-Meteo, Leaflet (BSD-2-Clause), Pollinations, and the model served by the shared proxy.

## Evidence & limitations

**What is verified today**

- The full flow was verified end-to-end in a live browser across desktop (`1280×712`) and mobile (`390×844`) viewports, dark/light themes, and English/Chinese: place search, real candidate fetch + OSRM foot route + Leaflet map rendering, local mission engine fallback disclosure, opening/rerolling/passing/restoring/completing boxes, field notes, live walk timer, secret box, finish, before/after 1–10 check-in delta save, Walk Diary modal, 3 souvenir card skins, JSON export, and 60s demo mode — with zero uncaught errors.
- Real data checks (Jingzhou, China, default location 30.3503, 112.19): 10 verified nearby places found; the best 5-stop loop measured **~4.2 km / ~55 min walking**; missions add ~20 min. Because real places in this area are spread out, the app explicitly shows the actual walking time and warns when it exceeds the chosen budget instead of hiding it.
- Real data checks (Wuhan, London, Kyoto search) also resolved cleanly through the same pipeline.

**What is NOT verified yet**

- **External user testing:** none yet. No claims are made about demand, retention or wellbeing effects. A first self-walk by the author (n=1, a member of the target audience) is the minimum evidence for this submission; results are reported exactly as measured in the Devpost write-up and updated here.
- **Visual QA on a physical phone/map tiles:** the map was validated structurally (5 markers, route path, tiles requested) but final visual checks must be done on a real phone browser before submission.
- **AI availability:** the free Pollinations endpoint rate-limits aggressively and may be unavailable; the shared proxy is the intended global path. When both fail, the local mission engine produces a fully usable real-place/real-route walk.
- **Sparse areas:** in places with few mapped POIs within 3.3 km, the app may report "not enough verified places" and fall back to the labelled illustrative mode rather than inventing places.
- **Real-time data quirks:** place opening hours are not checked; missions are written to be doable from outside a closed venue. Nominatim's public policy limits requests to ~1/second; the app respects it, so generating a route takes several seconds.
- **No formal accessibility audit.** Keyboard-focusable controls and reduced-motion support exist in the base app; a proper audit is future work.

## Tech stack

- Single-file HTML/CSS/vanilla JS app (no build step to run; no framework, no bundler, no account backend).
- Leaflet 1.9.4 inlined (BSD-2-Clause); map tiles from OpenStreetMap.
- Wikipedia geosearch, Nominatim, OSRM foot/table, Open-Meteo.
- AI: OpenAI-compatible Chat Completions (BYOK or Cloudflare Worker proxy); Pollinations fallback; local mission engine fallback.
- Cloudflare Worker proxy in worker/ (dependency-free, wrangler.toml + README).
- Tests: Node.js + jsdom scripts used during development (not shipped in the final repo).

## Run locally

```bash
# Option 1: just open index.html in a browser (file:// works; some browsers restrict third-party requests from file://)
# Option 2 (recommended): serve the folder
cd city-blind-box-walk
python3 -m http.server 8765
# open http://127.0.0.1:8765/index.html
```

No API keys are required to run: places/routes work without a key; AI tries Pollinations, then falls back to the local mission engine. To use real AI reliably, add a key in the in-app **BYOK / shared AI proxy** panel (gear icon / "AI provider" details on the home screen), or deploy worker/ and set V5_ENDPOINT (see worker/README.md).

**Deploying the demo:** push this folder to a public GitHub repo and enable GitHub Pages (root). The entry point is index.html.

## Credits & licenses

- Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
- Geocoding/search: Nominatim (OpenStreetMap Foundation); place discovery also uses the Wikipedia geosearch API (Wikipedia content CC BY-SA 4.0; Wikidata CC0).
- Routing: OSRM foot profile operated by FOSSGIS e.V. (routing.openstreetmap.de); routing.openstreetmap.de is a community service used with gratitude and no SLA.
- Weather: Open-Meteo (CC BY 4.0; free for non-commercial use).
- Map rendering: Leaflet 1.9.4 (BSD-2-Clause).
- AI fallback: Pollinations (public endpoint).
- Shared AI proxy: Cloudflare Worker (this repo) calling the author's Chinese-model API provider; model name to be recorded here: <MODEL_NAME>.
- Missions and copy are original, except where an AI model generated route themes/missions at runtime (disclosed in the app and below).

## AI use disclosure

**At runtime:** AI is a core, disclosed component, not a hidden add-on. It selects and orders the 5 real stops and writes the theme/intro/missions, with the exact prompt, raw output, provider and fallback status shown in the app. Two runtime paths use AI: the user's own provider (BYOK) or the author-funded shared proxy; Pollinations is a free public fallback. When AI is unavailable the local rule-based mission engine is used and labelled; no fake AI output is presented.

**During development:** this project was built with AI assistance. A coding agent (DeepSeek Harness) helped generate and test the route/AI/check-in code and draft the docs; the author set the product direction, ran the app, and reviewed all output. AI subscriptions/APIs available to the author during the event: Chinese-model API providers (runtime backend of the shared proxy), Gemini (subscription; used for ideation/review, not at runtime), and Muse (repository upload assistance). Development helpers also included Muse (main pair-programmer) and GLM/DeepSeek models via OpenCode for brainstorming and cross-checking.

**No embedded key:** the public page contains no API key. The shared proxy key is stored server-side in Cloudflare secrets.

## Built solo, first hackathon

This project was designed, built and submitted by one person, an 18-year-old first-year university student, as a first-time hackathon participant. All code and assets were created during the event or are openly licensed dependencies listed above.
