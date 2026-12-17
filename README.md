# 🎁 City Blind-Box Walk · 城市盲盒漫步

**Tell it your mood. AI + real weather design your walk — with blind-box surprises hidden along the way.**

Built for **SLAY HACKS 2026** by a first-time hackathon hacker (18, freshman, phone-only, no laptop yet).

## The problem

Everyone knows a walk fixes a bad mood — but "just go for a walk" is boring advice, so nobody goes. Walking apps track steps; they don't give you a reason to step outside *right now*, in *this* mood, under *this* sky.

## The solution

City Blind-Box Walk turns a walk into a tiny adventure:

1. **Pick your mood** — bored, stressed, lonely, heartbroken, overthinking… or describe it yourself.
2. **Real weather, real place** — the app fetches live weather for your location (geolocation or city picker) via the Open-Meteo API.
3. **AI dreams a route** — a 30/45/60-minute themed walk with **5 blind-box stops**, drawn as a glowing animated route map. Each locked box teases you with a riddle hint; shake it open to reveal its **rarity** — Common 普通 60% · Rare 稀有 27% · Epic 史诗 10% · Legendary 传说 3% — and a mission adapted to mood and weather. Rain boosts Epic+ luck ×1.5, golden hour doubles Legendary odds, and a pity system guarantees never an all-Common walk.
4. **Play the walk** — combo multiplier (up to ×2.5) for consecutive completions, 2 **Lucky Dice** to reroll or swap missions (Legendary boxes refuse: "too rare to reroll"), a **secret 6th box** that can appear after your 3rd stop, XP, 9 unlockable badges, and a persistent Explorer Level.
5. **Collect the walk** — an end-of-walk **recap story** (rarity tally, best box, combo peak, XP, badges, daily-contract progress), a photo wall, then a downloadable/shareable **souvenir card in 3 skins** (✨ Luminous / 💌 Postcard / 🧾 Receipt) with tilt-and-gloss parallax and Web Share API support.

**New in v3** (helper-team round 2, polish over feature count):

- **▶ 60s Judge Demo Mode** — a prominent home button runs a scripted, deterministic sample walk (fixed mood/city/weather, clearly labelled "Demo · sample data · no network", instant load, guaranteed Epic + secret box) with guided captions stepping mood → route map → open box → combo → secret → souvenir. Skippable/exitable anytime; demo XP is never saved.
- **First-run onboarding** — dismissible 3-step overlay ("Pick mood → Open 5 blind boxes → Collect your card") with Demo/Start buttons, shown once.
- **Visible systems HUD** — sticky strip during the walk: luck modifier %, combo multiplier, pity segments (3 Commons in a row guarantees the next box is Rare+), streak bonus; plus a 9-slot badge strip with locked silhouettes and a collection album (rarity counts, completion %, duplicate shards) on the home screen.
- **Daily Contract + streak** — 3 date-seeded objectives every day (same for everyone, deterministic from the date), progress in localStorage, streak counter granting +1% luck/day (cap +7%, really applied to Rare+ odds), +50 XP for completing all three.
- **Combo decay bar** — finish the next stop within 6 minutes to escalate the combo; the bar drains in real time, 10 idle minutes resets it (accelerated timers in demo).
- **Map polish** — route draw-in animation, pulsing blurred glow path, breathing current stop, faint unlabelled secret 6th node hinted from the start, landmark icons, per-stop walking minutes, walker marker gliding along the path.
- **Micro-polish** — spring easings, screen transitions, achievement-toast ceremony with XP count-up, safe-area insets, 44px touch targets, `prefers-reduced-motion` support.

The whole experience is bilingual with a full **EN/中文 toggle**, mobile-first, and alive: **weather-reactive particles** (real rain/snow/sun motes from live weather), **mood-reactive colour themes** that repaint the sky, an opening ceremony (shake → glow burst → rarity stamp → confetti), optional **procedural ambient sound** (Web Audio, no audio files), haptics, and a one-tap **Surprise Me** mode.

## AI implementation

- **Route generation**: the app sends mood + place + time of day + live weather to a free, no-key LLM endpoint (**Pollinations**, `text.pollinations.ai`, models `openai`, then `mistral` on failure, 12 s timeout each; a labelled <24 h cached AI route is tried before the offline engine) and asks for strict JSON: theme, intro, 5 stops with blind-box tasks adapted to mood and weather (rainy tasks differ from sunny ones).
- **Honest fallback**: free anonymous AI endpoints are rate-limited (Pollinations allows roughly 1 reply / 45 s per network) and occasionally fail. So the app ships a rich **offline route engine** — mood-keyed themes and 25+ hand-written missions, filtered by weather (rain/cold variants) — that takes over seamlessly if the AI call fails or times out. The UI labels which engine produced your route (`🤖 Route dreamed by AI` vs `🌿 Offline route engine`). No fake AI, no embedded API keys. A **“How the route was made”** panel shows the model, latency, fallback reason, the exact prompt and the raw model reply; the luck panel shows the actual current rarity odds.
- **Weather**: Open-Meteo forecast API (free, no key), WMO weather codes mapped to icons/labels.
- **Souvenir card**: pure Canvas 2D rendering at 1080×1350, embedding your walk photos.

## How to run

It's a single self-contained file — no build step, no dependencies:

```bash
# option A: just open it
open index.html

# option B: serve it (recommended for geolocation)
python3 -m http.server 8000
# then visit http://localhost:8000
```

Works on any modern phone or desktop browser. Geolocation and camera need HTTPS or localhost; everything else works from a plain file.

## Tech

- Vanilla HTML/CSS/JS in one file (~133 KB) — deliberately framework-free so a beginner can read every line
- Animated SVG route map with glowing completed path, rarity-coloured node halos, walker marker
- Canvas particle systems: weather (rain/snow/sun/stars) + confetti; CSS 3D flip + shake/burst/stamp opening ceremony
- Web Audio procedural ambient pad + chimes; Vibration API haptics; localStorage XP/badges/history
- Open-Meteo API · Pollinations LLM API · Geolocation API · Canvas API · FileReader for photos

## The beginner story

I'm 18, a freshman petroleum-engineering student in Jingzhou, China. I don't own a laptop yet — I built this on my phone with AI coding assistants, directing and cross-checking multiple models, and testing on the device in my pocket. This is my first hackathon. I chose a project I genuinely wanted to use during finals week: when my head is full of calculus, I want the city to hand me five small reasons to go outside.

**AI tools disclosure**: this project was built with AI assistance (Muse as the main pair-programmer; GLM and DeepSeek models via OpenCode for brainstorming and cross-checking). The idea, product decisions, taste, and final calls are mine; the AI helped write and debug the code. The app itself also uses AI at runtime as described above.

## What's next

- Real map routing (turn the 5 stops into an actual loop on a map)
- Collectible city tokens and a souvenir-card gallery (streaks shipped in v3 as the Daily Contract)
- Friends mode: same mood, same city, compare blind boxes
- More languages and mood-aware music suggestions
