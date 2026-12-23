# City Blind-Box Walk · 城市盲盒漫步

![City Blind-Box Walk — A blind box for your city](assets/cover.png)

**A blind box for your city — Zero-Budget, Local-First, AI-Optional.** Pick how you feel, and the built-in local mission engine turns real nearby places into a short walkable blind-box route — five real stops, five boxes to open on the way, and a reason to step outside. **No API key, no Cloudflare Worker, no GPU/model server, and no paid AI service required.**

- **Live demo:** https://123456azngz-dot.github.io/city-blind-box-walk/
- **GitHub repo:** https://github.com/123456azngz-dot/city-blind-box-walk

Built by a solo first-time hackathon participant for **SLAY HACKS 2026**.

---

## Zero-Budget / Local-First Architecture

- **Works out of the box with zero API keys:** Default mode is **`LOCAL_FIRST` (Local Mode)**. Every walk runs completely without any API key, without any Cloudflare Worker, and without any external AI service.
- **No author-hosted GPU, model server, or paid proxy:** The author does not deploy or fund any GPU server, model server, or shared paid AI proxy, and no author API key or default Worker URL is embedded in `index.html`.
- **Optional AI Enhancement (Off by default):** Users who want LLM-written copy can explicitly turn on the **AI Enhancement** switch on the home screen and either configure their own **BYOK** provider or try the best-effort free public **Pollinations** endpoint.
- **Users cover their own BYOK costs:** The author never pays for user BYOK API usage. BYOK keys are stored in the current browser tab session only (`sessionStorage`/memory) and are cleared when the tab closes.
- **Free AI is never guaranteed:** Free public AI endpoints (such as Pollinations) may rate-limit (HTTP 429), require payment (HTTP 402), block CORS, time out, or go offline. Any AI failure never blocks route generation — the app immediately falls back to **Local Mode** and shows the exact fallback reason.
- **Clear 4-state transparency:** The UI explicitly distinguishes **Local Mode**, **AI Enhanced**, **AI Unavailable**, and **AI Error** (plus **Sample Fallback** and **DEMO**). Local-engine output is never labelled as AI-generated.

---

## The problem

During finals week, students are tired, mildly stressed and stuck indoors. They want to go outside for a bit, but choosing *where* to go is one more decision on an already full cognitive plate. Generic "places near you" lists are another chore.

**City Blind-Box Walk gives you a reason to go out, not another list to scroll.** You tell it your mood; it picks five **real** nearby places, builds a **real** walking route starting from your location through all five stops, and hides a tiny optional mission in each stop. Each stop is a blind box with a rarity (Common 60% / Rare 27% / Epic 10% / Legendary 3%). Walking the route, opening boxes and seeing your mood before and after turns a vague "I should get some air" into a small, finishable adventure.

It is a general product, but the first wedge is deliberately narrow: **university students in finals week**.

## What it does

1. **Mood + time + weather** — choose one of 8 moods (or describe your own), a walk length, and pick a preset city, use GPS, or **search any city or neighborhood worldwide** via Nominatim; live weather comes from Open-Meteo and updates rarity odds in real time.
2. **Optional before/after check-in** — quick-tap 1–10 mood ticks + slider before you go and after you return, with an instant mood-shift delta badge (e.g. `4 → 8 (+4)`). Local only, skippable, framed as self-reflection, not diagnosis.
3. **Real nearby place sourcing & grounding** — fetches real-world candidate places around your starting point from Wikipedia geosearch (English + Chinese, 3 km radius) and bounded Nominatim category searches (primary: cafés, parks, libraries; fallback if <9 results: bookshops, attractions, museums, restaurants, marketplaces, supermarkets), filters out entries beyond 3.3 km straight-line distance, generic names, and administrative areas, dedupes by normalized name or same-kind within 25 m, and selects up to 10 diverse candidates via category round-robin.
4. **Deterministic Local Mission Engine (default)** — independently selects 5 diverse real nearby places and crafts a theme, intro, and 5 non-duplicate hints & optional missions tailored to **mood**, **venue category**, **weather** (clear / rain / cold / severe), and **time of day** (day vs. night). All missions are 100% free, optional, and completable from public spaces (no spending, no entering closed venues, no approaching strangers); rain, severe weather, and nighttime automatically enforce conservative safety-first missions.
5. **Optional AI Enhancement (Off by default)** — only when the user actively enables the **AI Enhancement** toggle does the app try user-configured BYOK (or an optional user-configured custom endpoint) and then free public Pollinations. The AI receives only candidate *ids, names, types, and distances* (never raw coordinates), is strictly validated against the candidate list, and falls back smoothly to Local Mode on any failure. Users can switch back to Local Mode at any time with one click.
6. **Origin-aware ordering & time-budget repair** — using OSRM foot travel times from your starting point (`origin → Stop 1 → … → Stop 5`), both Local Mode and AI Enhanced mode deterministically find the shortest walking order for the 5 stops; if the total walking time exceeds the budget threshold (`max(25 min, target × 0.8)`), the app swaps in closer remaining candidates (up to 4 swaps) and discloses how many were swapped.
7. **Real walking route & navigation aids** — an open point-to-point foot route (`Start → Stop 1 → Stop 2 → Stop 3 → Stop 4 → Stop 5`) is computed with OSRM (foot profile), drawn on a real OpenStreetMap map with a Start pin and 5 stop pins (with Fit Route and Expand/Collapse map controls), showing **per-leg walking distance & minutes starting from your origin**, one-tap map focus, OSM & Google Maps walking directions, and a live **walk timer** (start/pause/reset).
8. **The blind-box loop** — open each 3D-flip box for a rarity reveal and mission, jot optional 1-line **field notes** per stop, snap photos, complete missions to build combos, earn XP, find secret boxes, reroll with dice (context-, weather-, night-, and deduplication-aware) and a pity rule, or pass/restore any stop; finish for a recap and a collectible souvenir card (Poster, Postcard, and Receipt skins).
9. **Recap, Walk Diary & export** — a local recap with before → after mood delta, field notes summary, real route distance (including the first leg from your starting point), and boxes opened; plus an in-app **Walk Diary** modal tracking completed walks, cumulative XP, and mood-improvement rate. One click exports all local data as JSON.
10. **Honest status labels everywhere** — every route is explicitly labelled by how it was produced:
    - **Local Mode** — default deterministic local mission engine + grounded real nearby places + real OSRM foot route (zero AI calls)
    - **AI Enhanced** — user opted into AI Enhancement and a live (or <24h cached) AI reply passed strict validation
    - **AI Unavailable** — user opted into AI Enhancement, but the AI service timed out, rate-limited (429), required payment (402), failed CORS/network, or went offline; cleanly fell back to Local Mode with the reason shown
    - **AI Error** — user opted into AI Enhancement, but the provider returned an auth/HTTP/JSON validation error; cleanly fell back to Local Mode with the reason shown
    - **Sample fallback route (offline)** — no real places/route could be loaded; a clearly labelled playable sample route with an interactive SVG diagram is shown, never a fake "real" map
    - **DEMO** — the built-in 60-second scripted demo (with isolated state that restores your mood and weather on exit), always labelled as a demo
11. **Night & Day themes, English + Chinese** — switch between Nocturne dark and Daylight Paper light themes for comfortable outdoor reading, with responsive two-column desktop and single-column mobile layouts, no account, no login, working as a single HTML file.

## How it works

```
Mood, time, weather, starting location (origin)
        │
        ▼
Wikipedia geosearch (en + zh, ≤3 km) + bounded Nominatim category searches (≤1 req/s, cached 30 min)
        │  filter (>3.3 km, admin/generic names), dedupe, kind round-robin → up to 10 real candidates
        ▼
OSRM foot table ([origin, ...candidates])
        │
        ├── Default (AI Enhancement OFF · LOCAL_FIRST):
        │       Deterministic Local Mission Engine
        │       → pick 5 diverse real candidates + 5! origin-aware ordering + time-budget swap repair
        │       → mood × venue kind × weather × day/night mission scoring (5 non-duplicate, free, safe tasks)
        │       → status: "Local Mode" (zero AI network calls)
        │
        └── Opt-in (user enables AI Enhancement):
                BYOK (user's own key, if configured) → optional custom endpoint (if configured) → Pollinations (best-effort)
                ├─ Valid 5-stop JSON → 5! origin-aware ordering + time-budget swap repair → status: "AI Enhanced"
                └─ Timeout / 429 / 402 / CORS / error → 24h AI cache (if hit) OR Deterministic Local Mission Engine
                   → status: "AI Unavailable" or "AI Error" (with fallback reason shown; never blocks route)
        │
        ▼
OSRM foot route (6 waypoints: origin → Stop 1 → Stop 2 → Stop 3 → Stop 4 → Stop 5)
        ▼
Leaflet + OpenStreetMap tiles (auto-falls back to interactive SVG map if tiles fail) · 5 blind boxes
        ▼
Walk → open boxes → missions → finish → recap + before/after check-in + souvenir card
```

### Real-route pipeline

| Step | Source | Notes |
| --- | --- | --- |
| Nearby candidates | Wikipedia geosearch API (`en` + `zh`, 3 km), Nominatim Search API | Bounded viewbox (`±0.03° lat / ±0.035° lon`) around your starting point; Nominatim requests are spaced ≥1.1 s and cached in `localStorage` for 30 min. Filters out entries >3.3 km straight-line, generic/numeric names, and administrative areas via regex/city tokens; dedupes by normalized name or same-kind within 25 m. This grounds picks in external OSM/Wikipedia datasets, **not** live business/opening-hour verification. |
| Mission generation (default) | Built-in deterministic local engine (`V5_LOCAL_MISSION_DB` + `v5SelectLocalMission` + `v5LocalWalk`) | 36 structured bilingual missions tagged by venue kind, mood, time of day (`day`/`night`/`any`), weather (`clear`/`rain`/`cold`/`severe`/`any`), and `conservative` safety flag. Penalizes duplicate IDs/titles across the 5 stops; enforces conservative public-space missions during rain, severe weather, cold, and nighttime. Runs with zero API keys and zero AI calls. |
| Stop ordering & repair | OSRM `table` API on `[origin, ...candidates]` | Runs exhaustive `5! = 120` permutation search (`v5BestOrderFor`) minimizing total foot duration from the user's origin. If walking time exceeds `max(25 min, target × 0.8)`, runs up to 4 greedy 1-stop swaps (`v5RepairFive`, keeping swaps that save ≥30 s) in both Local Mode and AI Enhanced mode, disclosing how many stops were adjusted. Falls back to Haversine nearest-neighbor if OSRM `table` fails. |
| Walking route | OSRM **foot** profile via `routing.openstreetmap.de` | Computes an open 6-waypoint path (`origin → Stop 1 → … → Stop 5`) so total distance, walking duration, map polyline, and timeline leg connectors include the first leg from the user's starting location. The public demo OSRM server (`router.project-osrm.org`) was measured to return a *car* profile for `/foot`, so it is deliberately not used. |
| Map | Leaflet 1.9.4 (inlined, lazy-loaded via Blob URL with CDN fallback) + OpenStreetMap tiles | Tiles load at runtime; if Leaflet or OSM tiles fail, the app automatically switches to the interactive SVG route map without losing the real stops or route stats. |
| Weather | Open-Meteo | Current temperature, feels-like, wind, condition; no key. |
| Overpass | **Not used** | Public Overpass instances were unreliable during development (502/406/runtime errors). |

If GPS is denied or unavailable, the app keeps the active preset city ready so remote users and judges can play immediately (alongside 11 preset cities, worldwide search, and the 60s guided demo). If the browser is offline or Nominatim fails twice in a row, place fetching short-circuits quickly to a complete, clearly labelled **sample fallback route** (`mode: "offline"`) with 5 playable stops and an interactive SVG route diagram (a one-tap **"Play sample route now"** button is also shown on the loading screen for slow networks).

### Optional AI implementation

**Default state:** AI Enhancement is **OFF** by default (`V5_DEFAULT_MODE = "LOCAL_FIRST"`). No AI network request is made unless the user explicitly turns on the **AI Enhancement** switch.

**When enabled by the user (first success wins, each with a timeout):**

1. **BYOK (user-configured only)** — the user's own OpenAI-compatible endpoint, model, and API key. **Users pay their own API costs; the author never pays for BYOK usage and no author API key is embedded.** Only the Base URL and model name are saved in `localStorage`; the API key is kept **for the current tab session only** (`sessionStorage`/memory, cleared automatically when the tab closes, with automatic cleanup of any legacy key in `localStorage`). Remote endpoints must use `https://` (`http://` is allowed only for `localhost`), and the key field is never rendered back or exported.
2. **Optional custom endpoint hook (not configured by default)** — `index.html` contains **no default Worker URL** and has zero runtime dependency on Cloudflare Workers. For developers who wish to self-host an external AI endpoint later, an optional extension hook reads `window.CBW_AI_ENDPOINT` or `localStorage.cbw_ai_endpoint`, and an optional self-hostable Cloudflare Worker template is preserved in [`worker/`](worker/) (`worker/index.js`, `worker/wrangler.toml`, `worker/README.md`). **The author does not deploy or host any public Worker instance.**
3. **Pollinations (free public, best-effort)** — tried with `POST /openai` (`openai`, `openai-fast`) and then `GET`. Free public endpoints are **not** permanent or guaranteed: they frequently rate-limit (`429`), require credits (`402`), fail CORS, or time out.
4. **24h AI fallback cache** — if live AI calls fail or return invalid output while AI Enhancement is enabled, the app checks a local 24-hour cache (keyed by language + mood + minutes + rounded location + exact candidate list, max 10 entries) and labels any reused response as cached.
5. **Automatic fallback to Local Mode** — if no AI provider succeeds (or returns invalid JSON), route generation is **never blocked**: the app seamlessly runs the deterministic local mission engine, tags the route as **AI Unavailable** or **AI Error**, displays the exact fallback reason, and lets the user switch back to **Local Mode** with one click.

**Validation and safety rails (when AI Enhancement is ON):**

- The prompt sends only candidate `id`, `name`, `type`, and `distance` (**never raw coordinates**), marks candidate names as untrusted data, and requires safe, free, optional missions completable from outside closed venues.
- AI output must be valid JSON (markdown fences stripped; fallback `{...}` extraction if wrapped in prose); anything else is rejected.
- Every stop must resolve to a **distinct candidate** from the candidate list; duplicates, hallucinated places, or fewer than 5 valid picks reject the reply.
- Lengths are clamped; minutes are clamped to 4–20 (default 9 if non-numeric); `{place}` is replaced with the real candidate name.
- **Transparency panel** in the app shows: exact mode (`Local Mode` / `AI Enhanced` / `AI Unavailable` / `AI Error`), engine/model, provider, latency, fallback reason (if any), candidate places considered, exact prompt or local-mode notice, raw output, and a one-click **"Switch back to Local Mode"** button whenever AI Enhancement is enabled.

### Responsible AI & privacy

- **Not therapy.** The app is a gentle nudge to go outside; it does not diagnose, treat or replace professional mental-health support. The safety panel points people in crisis to local emergency services or a local crisis line.
- **Walk safely.** Look up from the phone, obey traffic rules, be careful at night or in unfamiliar places, tell someone where you're going. Missions never require trespassing, entering closed venues, spending money, or approaching strangers; rain, severe weather, and nighttime automatically select conservative, well-lit/sheltered public-space missions.
- **Privacy.** No accounts, no analytics, no tracking, no ads. Location stays in the browser; `localStorage` holds language, AI toggle preference, diary/recap data, check-ins, non-secret BYOK URL/model settings and caches, while BYOK API keys stay in `sessionStorage`/memory for the current tab only and are never included in JSON exports. Coordinates are sent only to the place/route services needed to compute the walk (Wikipedia, Nominatim, OSRM, Open-Meteo); Local Mode makes zero AI calls, and opt-in AI sees place names/types/distances only.
- **Honest game mechanics.** Probabilities are shown (60/27/10/3), the pity rule is disclosed, and there is no real money, no purchases and no gambling for value.
- **Attribution.** OpenStreetMap © OpenStreetMap contributors (ODbL), Nominatim, Wikipedia/Wikidata (CC BY-SA), OSRM, Open-Meteo, Leaflet (BSD-2-Clause), Pollinations (optional), and any OpenAI-compatible provider configured via BYOK.

## Evidence & limitations

**What is verified by automated tests today (`npm test` / `node --test`)**

- Zero-dependency Node.js tests directly executing `index.html`'s inline script logic (in a mocked DOM/storage/fetch VM harness) and `worker/index.js` verify:
  - `LOCAL_FIRST` default behavior (zero API keys, AI Enhancement OFF, zero BYOK, zero AI network calls).
  - Context-aware deterministic local mission engine (5 distinct stops & non-duplicate missions, mood/kind/weather/day-night adaptation, strict conservative filtering for rain/severe weather/night, zero purchase wording across the mission database).
  - Opt-in AI Enhancement flow, BYOK session-only storage & HTTPS checks, Pollinations unavailable (`429`/timeout/CORS) → `AI Unavailable` fallback, invalid JSON/HTTP `401` → `AI Error` fallback, and switching back to Local Mode.
  - Origin-inclusive OSRM route/table calculation, exact 5! ordering, and time-budget swap repair in both Local Mode and AI Enhanced mode.
  - Candidate filtering/deduping, offline/Nominatim circuit-breaker degradation, interactive walk loop (open box → complete mission → XP → finish → souvenir card canvas draw), EN/ZH language toggle, and Dark/Light theme switching without uncaught JS exceptions.
  - Optional self-hostable Cloudflare Worker template (`worker/index.js`) CORS, rate-limiting, and forwarding logic.

**What is NOT verified yet / current limitations**

- **External user testing:** none yet. No claims are made about demand, retention, or wellbeing effects.
- **Live physical browser / mobile visual QA after the Local-First refactor:** the Node VM test suite validates script logic and DOM state transitions, not live CSS rendering, real Leaflet tile display, or physical phone GPS behavior; manual browser QA should still be performed on desktop & mobile.
- **No public author-hosted AI proxy or GPU server:** `worker/` is included only as an optional self-hostable extension template and is **not** deployed by the author.
- **Free AI availability:** when users opt into AI Enhancement without a BYOK key, the free Pollinations endpoint may rate-limit or fail; Local Mode always remains available as a zero-cost fallback.
- **Sparse areas:** in places with few mapped POIs within 3.3 km, the app may find fewer than 5 nearby candidate places and fall back to the clearly labelled sample fallback route rather than inventing places.
- **Real-time venue status:** place opening hours and whether a venue is currently open are **not** verified; missions are intentionally written to be doable from public sidewalks/entrances outside closed venues. Nominatim's public policy limits requests to ~1/second, so real candidate fetching takes several seconds.
- **No formal accessibility audit.** Keyboard-focusable controls and reduced-motion support exist in the base app; a formal audit is future work.

## Tech stack

- Single-file HTML/CSS/vanilla JS app (`index.html`, no build step, no framework, no bundler, no account backend, no required server).
- Deterministic local mission engine (`V5_LOCAL_MISSION_DB`, `v5SelectLocalMission`, `v5LocalWalk`) built directly into `index.html`.
- Leaflet 1.9.4 inlined (BSD-2-Clause); map tiles from OpenStreetMap (with automatic interactive SVG map fallback).
- Wikipedia geosearch, Nominatim, OSRM foot `route` + `table`, Open-Meteo.
- Optional AI Enhancement (Off by default): OpenAI-compatible BYOK, optional user-configured custom endpoint hook, best-effort Pollinations, 24h fallback cache.
- Optional self-hostable Cloudflare Worker template in [`worker/`](worker/) (`index.js`, `wrangler.toml`, `README.md`, dependency-free, **not required** to run the app).
- Automated tests in [`tests/`](tests/) (`node --test`, zero external dependencies).

## Run locally & test

```bash
# Option 1: open index.html directly in a browser (file:// works; some browsers restrict third-party requests from file://)
# Option 2 (recommended): serve the folder locally
cd city-blind-box-walk
python3 -m http.server 8765
# open http://127.0.0.1:8765/index.html

# Run the automated test suite (Node.js 18+, zero npm install required)
npm test
# or: node --test tests/*.test.mjs
```

**No API keys, no Worker, and no backend server are required to run.** By default, the app starts in **Local Mode** and generates complete 5-stop real-place walking routes with zero AI calls. If you want optional AI-written copy, open **"AI Enhancement & BYOK"** on the home screen, toggle **Enable AI Enhancement**, and optionally configure your own OpenAI-compatible BYOK provider (you cover your own API costs). Developers who want to self-host a custom proxy can optionally deploy [`worker/`](worker/) — see [`worker/README.md`](worker/README.md).

**Deploying the static app:** push this folder to a public GitHub repo and enable GitHub Pages (root). The entry point is `index.html`.

## Credits & licenses

- Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
- Geocoding/search: Nominatim (OpenStreetMap Foundation); place discovery also uses the Wikipedia geosearch API (Wikipedia content CC BY-SA 4.0; Wikidata CC0).
- Routing: OSRM foot profile operated by FOSSGIS e.V. (`routing.openstreetmap.de`); community service used with gratitude and no SLA.
- Weather: Open-Meteo (CC BY 4.0; free for non-commercial use).
- Map rendering: Leaflet 1.9.4 (BSD-2-Clause).
- Optional free AI: Pollinations (public endpoint, best-effort, not permanently guaranteed).
- Optional self-hostable AI proxy template: [`worker/`](worker/) calling any OpenAI-compatible provider configured via `UPSTREAM_BASE_URL` and `UPSTREAM_MODEL` in [`worker/wrangler.toml`](worker/wrangler.toml) (not required and not hosted by the author).
- Missions and copy are original, except when a user explicitly enables AI Enhancement and an AI model generates route themes/missions at runtime (always disclosed in the app).

## AI use disclosure

**At runtime:** AI is **strictly optional and off by default**. The default `LOCAL_FIRST` engine runs entirely in the browser with zero API keys, zero model servers, and zero AI network calls. Only when a user explicitly toggles on **AI Enhancement** does the app try user-configured BYOK (user pays own API costs), an optional user-configured custom endpoint, or free public Pollinations (best-effort, auto-falls back to Local Mode on failure). The transparency panel always discloses the exact state (`Local Mode`, `AI Enhanced`, `AI Unavailable`, or `AI Error`), fallback reasons, and raw outputs, and never presents local-engine missions as AI-generated.

**During development:** this project was built with AI coding assistance. Coding agents helped generate, refactor, audit, and test the route/mission/check-in/Worker code and draft the docs; the author set the product direction, ran the app, and reviewed all output.

**No embedded key:** the public page contains no API key and no default proxy URL.

## Built solo, first hackathon

This project was designed, built and submitted by one person, an 18-year-old first-year university student, as a first-time hackathon participant. All code and assets were created during the event or are openly licensed dependencies listed above.
