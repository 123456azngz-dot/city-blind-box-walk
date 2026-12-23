# City Blind-Box Walk · 城市盲盒漫步

![City Blind-Box Walk — A blind box for your city](assets/cover.png)

**A blind box for your city.** Pick how you feel, and an AI turns real nearby places into a short walkable blind-box route — five real stops, five boxes to open on the way, and a reason to step outside.

- **Live demo:** https://123456azngz-dot.github.io/city-blind-box-walk/
- **GitHub repo:** https://github.com/123456azngz-dot/city-blind-box-walk

Built by a solo first-time hackathon participant for **SLAY HACKS 2026**.

---

## The problem

During finals week, students are tired, mildly stressed and stuck indoors. They want to go outside for a bit, but choosing *where* to go is one more decision on an already full cognitive plate. Generic "places near you" lists are another chore.

**City Blind-Box Walk gives you a reason to go out, not another list to scroll.** You tell it your mood; it picks five **real** nearby places, builds a **real** walking route starting from your location through all five stops, and hides a tiny optional mission in each stop. Each stop is a blind box with a rarity (Common 60% / Rare 27% / Epic 10% / Legendary 3%). Walking the route, opening boxes and seeing your mood before and after turns a vague "I should get some air" into a small, finishable adventure.

It is a general product, but the first wedge is deliberately narrow: **university students in finals week**.

## What it does

1. **Mood + time + weather** — choose one of 8 moods (or describe your own), a walk length, and pick a preset city, use GPS, or **search any city or neighborhood worldwide** via Nominatim; live weather comes from Open-Meteo and updates rarity odds in real time.
2. **Optional before/after check-in** — quick-tap 1–10 mood ticks + slider before you go and after you return, with an instant mood-shift delta badge (e.g. `4 → 8 (+4)`). Local only, skippable, framed as self-reflection, not diagnosis.
3. **Real nearby place sourcing & grounding** — fetches real-world candidate places around your starting point from Wikipedia geosearch (English + Chinese, 3 km radius) and bounded Nominatim category searches (primary: cafés, parks, libraries; fallback if <9 results: bookshops, attractions, museums, restaurants, marketplaces, supermarkets), filters out entries beyond 3.3 km straight-line distance, generic names, and administrative areas, dedupes by normalized name or same-kind within 25 m, and selects up to 10 diverse candidates via category round-robin.
4. **AI route writer** — the AI receives only the candidate *ids, names, types and distances* (never raw coordinates), chooses 5 distinct candidates and writes a theme, intro and one safe, optional mission per stop in the app's language. Its reply is strictly validated against that candidate list so the model cannot hallucinate nonexistent places.
5. **Origin-aware ordering & time-budget repair** — using OSRM foot travel times from your starting point (`origin → Stop 1 → … → Stop 5`), the app deterministically finds the shortest walking order for the 5 stops; if the total walking time exceeds the budget threshold (`max(25 min, target × 0.8)`), it swaps in closer remaining candidates (up to 4 swaps) and discloses how many were swapped.
6. **Real walking route & navigation aids** — an open point-to-point foot route (`Start → Stop 1 → Stop 2 → Stop 3 → Stop 4 → Stop 5`) is computed with OSRM (foot profile), drawn on a real OpenStreetMap map with a Start pin and 5 stop pins (with Fit Route and Expand/Collapse map controls), showing **per-leg walking distance & minutes starting from your origin**, one-tap map focus, OSM & Google Maps walking directions, and a live **walk timer** (start/pause/reset).
7. **The blind-box loop** — open each 3D-flip box for a rarity reveal and mission, jot optional 1-line **field notes** per stop, snap photos, complete missions to build combos, earn XP, find secret boxes, reroll with dice (venue- & language-aware) and a pity rule, or pass/restore any stop; finish for a recap and a collectible souvenir card (Poster, Postcard, and Receipt skins).
8. **Recap, Walk Diary & export** — a local recap with before → after mood delta, field notes summary, real route distance (including the first leg from your starting point), and boxes opened; plus an in-app **Walk Diary** modal tracking completed walks, cumulative XP, and mood-improvement rate. One click exports all local data as JSON.
9. **Honesty everywhere** — every route is labelled by how it was produced:
   - **AI-picked real walk** — grounded real-world places + AI missions + real foot route
   - **Real route · local missions** — grounded real-world places + real foot route, local mission engine (AI unavailable, with the reason shown)
   - **Illustrative route only** — no real places/route could be loaded; a clearly labelled schematic is shown, never a fake "real" map
   - **DEMO** — the built-in 60-second scripted demo (with isolated state that restores your mood and weather on exit), always labelled as a demo
10. **Night & Day themes, English + Chinese** — switch between Nocturne dark and Daylight Paper light themes for comfortable outdoor reading, with responsive two-column desktop and single-column mobile layouts, no account, no login, working as a single HTML file.

## How it works

```
Mood, time, weather, starting location (origin)
        │
        ▼
Wikipedia geosearch (en + zh, ≤3 km) + bounded Nominatim category searches (≤1 req/s, cached 30 min)
        │  filter (>3.3 km, admin/generic names), dedupe, kind round-robin → up to 10 real candidates
        ▼
AI (BYOK → optional shared Worker proxy → Pollinations → 24h fallback cache → local mission engine)
        │  receives candidate ids/names/types/distances only; strict JSON; 5 distinct candidates
        ▼
OSRM foot table (origin + candidates: 5! exact ordering + greedy time-budget swap repair)
        │
        ▼
OSRM foot route (6 waypoints: origin → Stop 1 → Stop 2 → Stop 3 → Stop 4 → Stop 5)
        ▼
Leaflet + OpenStreetMap tiles · Start pin + 5 stop pins · 5 blind boxes
        ▼
Walk → open boxes → missions → finish → recap + before/after check-in + souvenir card
```

### Real-route pipeline

| Step | Source | Notes |
| --- | --- | --- |
| Nearby candidates | Wikipedia geosearch API (`en` + `zh`, 3 km), Nominatim Search API | Bounded viewbox (`±0.03° lat / ±0.035° lon`) around your starting point; Nominatim requests are spaced ≥1.1 s and cached in `localStorage` for 30 min. Filters out entries >3.3 km straight-line, generic/numeric names, and administrative areas via regex/city tokens; dedupes by normalized name or same-kind within 25 m. This grounds picks in external OSM/Wikipedia datasets (preventing AI hallucinations), **not** live business/opening-hour verification. |
| Walking route | OSRM **foot** profile via `routing.openstreetmap.de` | Computes an open 6-waypoint path (`origin → Stop 1 → … → Stop 5`) so total distance, walking duration, map polyline, and timeline leg connectors include the first leg from the user's starting location. The public demo OSRM server (`router.project-osrm.org`) was measured to return a *car* profile for `/foot`, so it is deliberately not used. |
| Stop ordering & repair | OSRM `table` API on `[origin, ...candidates]` | For AI-selected stops, runs exhaustive `5! = 120` permutation search (`v5BestOrderFor`) minimizing total foot duration from the user's origin (overriding the AI's proposed order whenever the OSRM table succeeds). If walking time exceeds `max(25 min, target × 0.8)`, runs up to 4 greedy 1-stop swaps (`v5RepairFive`, keeping swaps that save ≥30 s; swapped-in stops use local mission templates). For the local engine (`v5LocalWalk`), runs branch-and-bound search (`v5BestFive`) across candidates from the origin, falling back to category round-robin + Haversine nearest-neighbor from the closest stop if OSRM `table` fails. |
| Map | Leaflet 1.9.4 (inlined, lazy-loaded via Blob URL with CDN fallback) + OpenStreetMap tiles | Tiles load at runtime; there is no offline tile pack. |
| Weather | Open-Meteo | Current temperature, feels-like, wind, condition; no key. |
| Overpass | **Not used** | Public Overpass instances were unreliable during development (502/406/runtime errors). |

If GPS is denied or unavailable, the app keeps the active preset city ready so remote users and judges can play immediately (alongside 11 preset cities, worldwide search, and the 60s guided demo). If the browser is offline or Nominatim fails twice in a row, place fetching short-circuits quickly to a complete, clearly labelled **sample fallback route** (`mode: "offline"`) with 5 playable stops and an interactive SVG route diagram (a one-tap **"Play sample route now"** button is also shown on the loading screen for slow networks). If Leaflet or OSM map tiles fail while real places and routing succeeded, the app automatically switches to the interactive SVG schematic map without losing the real stops or route stats.

### AI implementation

**What the AI does:** selects 5 of the up-to-10 grounded nearby candidate places (proposing an initial order, which OSRM subsequently optimizes from the user's starting point whenever the foot duration table is available), and writes a theme, an intro and a short hint + mission for each stop. The prompt gives the AI the mood, time of day, weather, target duration and the candidate table (`id`, `name`, `type`, `distance`). **No raw coordinates are sent.** Candidate names are explicitly marked as untrusted data, and missions are required to be safe, kind, optional, free, and possible from outside a closed venue.

**Provider order (first success wins, each with a timeout):**

1. **BYOK** — the user's own OpenAI-compatible endpoint, model and key. Only the Base URL and model name are saved in `localStorage`; the API key is kept **for the current tab session only** (`sessionStorage`/memory, cleared automatically when the tab closes, with automatic cleanup of any legacy key in `localStorage`). Remote endpoints must use `https://` (`http://` is allowed only for `localhost`), and the key field is a `new-password` input that is never rendered back or exported.
2. **Shared proxy (optional, self-hostable Cloudflare Worker in `worker/`)** — a dependency-free Cloudflare Worker (`worker/index.js`, `worker/wrangler.toml`, `worker/README.md`) that keeps an upstream OpenAI-compatible API key in Cloudflare Worker secrets and exposes a CORS-enabled endpoint. **Why it is not live on the public demo:** this is a zero-budget solo student hackathon project and the author cannot afford ongoing paid LLM API billing or a hosted public proxy endpoint, so `V5_DEFAULT_ENDPOINT` in `index.html` is intentionally left empty. Visitors on GitHub Pages can either enter their own key via session-only BYOK, rely on the free Pollinations fallback, or use the zero-cost local mission engine; anyone who wants a shared proxy can self-deploy `worker/` with their own API key.
3. **Pollinations** — free public endpoint, tried with `POST /openai` (`openai`, `openai-fast`) and then `GET`. Anonymous rate limits and inconsistent availability make it a fallback, not a guaranteed primary path.
4. **24h AI fallback cache** — if live AI calls fail or return invalid output, the app checks a local 24-hour cache (keyed by language + mood + minutes + rounded location + exact candidate list, max 10 entries) and labels any reused response as cached.
5. **Local mission engine** — deterministic, non-AI mission writer using the same real nearby places and real OSRM foot route from your origin. The UI labels this clearly and shows why the AI call failed (e.g. HTTP 429/402, timeout, CORS).

**Validation and safety rails:**

- AI output must be valid JSON (markdown fences stripped; fallback `{...}` extraction if wrapped in prose); anything else is rejected.
- Every stop must resolve to a **distinct candidate** from the candidate list (matching `id`, `candidateId`/`placeId`, numeric index, or exact candidate `name`); duplicates, hallucinated places, or fewer than 5 valid picks reject the reply.
- Lengths clamped; minutes clamped to 4–20 (default 9 if non-numeric); `{place}` replaced with the real candidate name.
- If the AI's picks would take too long to walk from the user's starting point, the app repairs the selection with closer real candidates (up to 4 swaps) and discloses it.
- If AI fails, the app falls back to the 24h cache (if available) or the local mission engine and shows the actual error and provider attempts. The app never claims AI wrote something it didn't.
- **Transparency panel** in the app shows: live/cached/fallback status, model, provider, latency, fallback reason, candidate places considered, exact prompt, raw model reply and local-vs-AI mission origin.

### Responsible AI & privacy

- **Not therapy.** The app is a gentle nudge to go outside; it does not diagnose, treat or replace professional mental-health support. The safety panel points people in crisis to local emergency services or a local crisis line.
- **Walk safely.** Look up from the phone, obey traffic rules, be careful at night or in unfamiliar places, tell someone where you're going. Missions never require trespassing, spending money, or approaching strangers.
- **Privacy.** No accounts, no analytics, no tracking, no ads. Location stays in the browser; `localStorage` holds language, diary/recap data, check-ins, non-secret BYOK URL/model settings and caches, while BYOK API keys stay in `sessionStorage`/memory for the current tab only and are never included in JSON exports. Coordinates are sent only to the place/route services needed to compute the walk (Wikipedia, Nominatim, OSRM, Open-Meteo); the AI sees place names/types/distances only. BYOK keys never leave the browser except to the HTTPS provider the user configured.
- **Honest game mechanics.** Probabilities are shown (60/27/10/3), the pity rule is disclosed, and there is no real money, no purchases and no gambling for value.
- **Attribution.** OpenStreetMap © OpenStreetMap contributors (ODbL), Nominatim, Wikipedia/Wikidata (CC BY-SA), OSRM, Open-Meteo, Leaflet (BSD-2-Clause), Pollinations, and any OpenAI-compatible provider configured via BYOK or the optional shared proxy.

## Evidence & limitations

**What is verified today**

- **Automated tests (`npm test` / `node --test`):** zero-dependency Node.js tests directly executing `index.html`'s script logic and `worker/index.js` cover AI prompt safety & JSON validation, origin-inclusive OSRM route/table calculation, exact ordering & budget-swap repair, candidate filtering/deduping, session-only BYOK key security & HTTPS checks, full AI/OSRM failure degradation paths, and Cloudflare Worker CORS/rate-limiting/forwarding.
- **Browser end-to-end flow:** verified across desktop (`1280×712`) and mobile (`390×844`) viewports, dark/light themes, and English/Chinese: place search, real candidate fetch + OSRM foot route + Leaflet map rendering, local mission engine fallback disclosure, opening/rerolling/passing/restoring/completing boxes, field notes, live walk timer, secret box, finish, before/after 1–10 check-in delta save, Walk Diary modal, 3 souvenir card skins, JSON export, and 60s demo mode — with zero uncaught errors.
- **Real data checks:** Jingzhou, China (`30.3503, 112.19`) returned 10 nearby candidates; an earlier stop-to-stop check measured ~4.2 km / ~55 min walking (routes now also include the first walking leg from the user's starting point to Stop 1). Wuhan, London, and Kyoto searches also resolved cleanly through the same pipeline.

**What is NOT verified yet**

- **External user testing:** none yet (target: at least 5 real target-user walks recording generation success rate, route reasonableness, mission completion, and feedback). No claims are made about demand, retention or wellbeing effects.
- **Live shared proxy deployment (not hosted due to student budget):** `worker/` source, `wrangler.toml`, and deployment steps are included and unit-tested, but no public author-funded Worker instance is deployed on the live demo because the author is a student without budget to pay for ongoing public API usage (`V5_DEFAULT_ENDPOINT` is intentionally empty).
- **Visual QA on a physical phone/map tiles:** the map was validated structurally (Start pin + 5 stop markers, route path, tiles requested) but final visual checks should be done on a real phone browser before submission.
- **AI availability:** without a paid hosted proxy, the free Pollinations endpoint rate-limits aggressively and may be unavailable; judges or users who want live AI can enter their own key in the session-only BYOK panel or self-deploy `worker/`. When all AI providers fail, the local mission engine still produces a complete real-place/real-route walk.
- **Sparse areas:** in places with few mapped POIs within 3.3 km, the app may report fewer than 5 nearby candidate places and fall back to the labelled illustrative mode rather than inventing places.
- **Real-time venue status:** place opening hours and whether a venue is currently operating are **not** verified; Wikipedia geosearch can also include landmarks or historical articles rather than open venues. Missions are written to be doable from public spaces outside a closed venue. Nominatim's public policy limits requests to ~1/second; the app respects it, so generating a route takes several seconds.
- **No formal accessibility audit.** Keyboard-focusable controls and reduced-motion support exist in the base app; a proper audit is future work.

## Tech stack

- Single-file HTML/CSS/vanilla JS app (`index.html`, no build step to run; no framework, no bundler, no account backend).
- Leaflet 1.9.4 inlined (BSD-2-Clause); map tiles from OpenStreetMap.
- Wikipedia geosearch, Nominatim, OSRM foot `route` + `table`, Open-Meteo.
- AI: OpenAI-compatible Chat Completions (BYOK or optional Cloudflare Worker proxy in `worker/`); Pollinations fallback; 24h fallback cache; local mission engine fallback.
- Cloudflare Worker proxy in `worker/` (`index.js`, `wrangler.toml`, `README.md`, dependency-free).
- Automated tests in `tests/` (`node --test`, zero external dependencies).

## Run locally & test

```bash
# Option 1: just open index.html in a browser (file:// works; some browsers restrict third-party requests from file://)
# Option 2 (recommended): serve the folder
cd city-blind-box-walk
python3 -m http.server 8765
# open http://127.0.0.1:8765/index.html

# Run the automated test suite (Node.js 18+, zero npm install required)
npm test
# or: node --test tests/*.test.mjs
```

No API keys are required to run: places/routes work without a key; AI tries Pollinations, then falls back to the local mission engine. To use real AI reliably, add a key in the in-app **BYOK** panel ("Use your own AI provider" on the home screen), or self-deploy `worker/` and set `V5_DEFAULT_ENDPOINT` in `index.html` (see [`worker/README.md`](worker/README.md)).

**Deploying the demo:** push this folder to a public GitHub repo and enable GitHub Pages (root). The entry point is `index.html`.

## Credits & licenses

- Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
- Geocoding/search: Nominatim (OpenStreetMap Foundation); place discovery also uses the Wikipedia geosearch API (Wikipedia content CC BY-SA 4.0; Wikidata CC0).
- Routing: OSRM foot profile operated by FOSSGIS e.V. (`routing.openstreetmap.de`); `routing.openstreetmap.de` is a community service used with gratitude and no SLA.
- Weather: Open-Meteo (CC BY 4.0; free for non-commercial use).
- Map rendering: Leaflet 1.9.4 (BSD-2-Clause).
- AI fallback: Pollinations (public endpoint).
- Optional shared AI proxy: self-hostable Cloudflare Worker in [`worker/`](worker/) calling any OpenAI-compatible provider configured via `UPSTREAM_BASE_URL` and `UPSTREAM_MODEL` in [`worker/wrangler.toml`](worker/wrangler.toml) (template default: `deepseek-chat`; not publicly hosted by the author due to student budget constraints).
- Missions and copy are original, except where an AI model generated route themes/missions at runtime (disclosed in the app and below).

## AI use disclosure

**At runtime:** AI is a core, disclosed component, not a hidden add-on. It selects 5 real nearby stops and writes the theme/intro/missions (with OSRM optimizing the final walking order from the user's starting point when available), and the exact prompt, raw output, provider and fallback status are shown in the app. Two private-key runtime paths use AI: the user's own provider (BYOK) or a self-hosted shared Cloudflare Worker proxy (`worker/`); because this is a zero-budget student project, the author does not host a paid public shared proxy instance on GitHub Pages. Pollinations is a free public fallback, and when AI is unavailable the app checks its 24h fallback cache or uses the labelled local rule-based mission engine; no fake AI output is presented.

**During development:** this project was built with AI assistance. Coding agents helped generate, audit, and test the route/AI/check-in/Worker code and draft the docs; the author set the product direction, ran the app, and reviewed all output. AI subscriptions/APIs available to the author during the event: Chinese-model API providers (supported by the self-hostable Worker template), Gemini (subscription; used for ideation/review, not at runtime), and Muse (repository upload assistance). Development helpers also included Muse (main pair-programmer) and GLM/DeepSeek models via OpenCode for brainstorming and cross-checking.

**No embedded key:** the public page contains no API key. Any self-hosted proxy key is stored server-side in Cloudflare Worker secrets.

## Built solo, first hackathon

This project was designed, built and submitted by one person, an 18-year-old first-year university student, as a first-time hackathon participant. All code and assets were created during the event or are openly licensed dependencies listed above.
