import test from "node:test";
import assert from "node:assert/strict";
import { loadApp, plain } from "./helpers/load-app.mjs";

function makeRealPlaceEnv(overrides = {}) {
  const fetchedUrls = [];
  const wikiItems = overrides.wikiItems || [
    { title: "Cedar Park", lat: 30.3510, lon: 112.1910, dist: 160 },
    { title: "River Corner Cafe", lat: 30.3518, lon: 112.1918, dist: 290 },
    { title: "City Public Library", lat: 30.3526, lon: 112.1925, dist: 420 },
    { title: "Lantern Bookshop", lat: 30.3534, lon: 112.1932, dist: 560 },
    { title: "Old Bell Gate", lat: 30.3542, lon: 112.1939, dist: 700 },
    { title: "South Square Market", lat: 30.3550, lon: 112.1946, dist: 840 }
  ];

  const fetchFn = async (url, opts) => {
    const u = String(url);
    fetchedUrls.push({ url: u, method: (opts && opts.method) || "GET" });

    if (overrides.handle) {
      const res = await overrides.handle(u, opts);
      if (res) return res;
    }

    if (u.includes("open-meteo.com")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          current: {
            temperature_2m: 19,
            apparent_temperature: 18,
            wind_speed_10m: 8,
            weather_code: 1
          }
        })
      };
    }
    if (u.includes("wikipedia.org")) {
      return { ok: true, status: 200, json: async () => ({ query: { geosearch: wikiItems } }) };
    }
    if (u.includes("nominatim.openstreetmap.org")) {
      const byKind = {
        cafe: [{ name: "Corner Roastery Cafe", lat: 30.3515, lon: 112.1915, category: "amenity", type: "cafe" }],
        park: [{ name: "Willow Pocket Park", lat: 30.3522, lon: 112.1921, category: "leisure", type: "park" }],
        library: [{ name: "East Street Library", lat: 30.3529, lon: 112.1928, category: "amenity", type: "library" }]
      };
      for (const [k, list] of Object.entries(byKind)) {
        if (u.includes("q=" + k)) return { ok: true, status: 200, json: async () => list };
      }
      return { ok: true, status: 200, json: async () => [] };
    }
    if (u.includes("/routed-foot/table/")) {
      const coordsPart = u.split("/table/v1/foot/")[1].split("?")[0];
      const n = coordsPart.split(";").length;
      const durations = typeof overrides.makeDurations === "function"
        ? overrides.makeDurations(n)
        : Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => Math.abs(i - j) * 180)
          );
      return { ok: true, status: 200, json: async () => ({ code: "Ok", durations, distances: durations }) };
    }
    if (u.includes("/routed-foot/route/")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: "Ok",
          routes: [{
            distance: 1850,
            duration: 1440,
            geometry: {
              coordinates: [
                [112.1900, 30.3503],
                [112.1910, 30.3510],
                [112.1918, 30.3518],
                [112.1925, 30.3526],
                [112.1932, 30.3534],
                [112.1939, 30.3542]
              ]
            },
            legs: [
              { distance: 250, duration: 200 },
              { distance: 380, duration: 290 },
              { distance: 400, duration: 310 },
              { distance: 410, duration: 320 },
              { distance: 410, duration: 320 }
            ]
          }]
        })
      };
    }
    return { ok: false, status: 503, text: async () => "mock unavailable", json: async () => ({}) };
  };

  return { fetchFn, fetchedUrls };
}

test("1-4. Zero API key, AI Enhancement OFF by default, zero default Worker URL, zero AI network calls", async () => {
  const { fetchFn, fetchedUrls } = makeRealPlaceEnv();
  const { app, domCache } = loadApp({ fetch: fetchFn, mockLeaflet: {} });

  assert.equal(app.V5_DEFAULT_MODE, "LOCAL_FIRST");
  assert.equal(app.v5IsAiEnabled(), false);
  assert.equal(app.v5GetByok(), null);
  assert.equal(app.v5GetCustomEndpoint(), "");
  assert.equal(domCache.get("#aiEnhanceToggle").checked, false);
  assert.match(domCache.get("#v5ByokStatus").textContent, /Local Mode/i);

  fetchedUrls.length = 0;
  app.setState({ lang: "en", minutes: 45, moodKey: "curious", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const w = await app.v5RealWalk({ hour: 14, weather: { kind: "clear", temp: 22 } });

  // Zero AI requests made (no pollinations, no chat/completions, no workers.dev)
  const aiCalls = fetchedUrls.filter(x => /pollinations|chat\/completions|workers\.dev/i.test(x.url));
  assert.equal(aiCalls.length, 0, "LOCAL_FIRST default must make zero AI network calls");

  // Full 5-stop real route produced locally
  assert.equal(w.mode, "real");
  assert.equal(w.source, "local");
  assert.equal(w.aiState, "local");
  assert.equal(w.stops.length, 5);
  assert.equal(w.route.includesOrigin, true);
  assert.equal(w.route.legs.length, 5);

  // Five distinct places and five distinct mission IDs / tasks
  const uniquePlaces = new Set(w.stops.map(s => s.place));
  const uniqueMissionIds = new Set(w.stops.map(s => s._missionId));
  const uniqueTasks = new Set(w.stops.map(s => s.task));
  assert.equal(uniquePlaces.size, 5, "should select 5 distinct places");
  assert.equal(uniqueMissionIds.size, 5, "should avoid duplicate mission templates across 5 stops");
  assert.equal(uniqueTasks.size, 5, "should generate 5 distinct tasks");

  // UI badge & transparency panel must label Local Mode and NEVER claim AI Generated / AI Enhanced
  app.finalizeGeneratedWalk(w, null);
  const [badgeTxt] = plain(app.badgeTextAndClass());
  assert.match(badgeTxt, /Local Mode/i);
  assert.doesNotMatch(badgeTxt, /AI Generated|AI Enhanced/i);
  const aiRowHtml = domCache.get("#aiRow").innerHTML;
  assert.match(aiRowHtml, /Local Mode/i);
  assert.doesNotMatch(aiRowHtml, /AI Generated|AI Enhanced/i);
  assert.equal(domCache.get("#aiSwitchLocalBtn").classList.contains("hidden"), true);
});

test("5-6. Deterministic local mission engine adapts to mood, venue kind, weather, and day/night with strict safety rules", () => {
  const { app } = loadApp();

  // Safety audit across entire V5_LOCAL_MISSION_DB (EN & ZH)
  const db = plain(app.V5_LOCAL_MISSION_DB);
  assert.ok(db.length >= 25, "mission database should have rich context-tagged entries");
  for (const m of db) {
    const enSanitized = m.task.en.replace(/\b(no purchase(?: or entry)? needed|no need to enter or buy)\b/gi, "");
    const zhSanitized = m.task.zh.replace(/(无需进店或消费|无需进店消费|无需消费)/g, "");
    assert.doesNotMatch(enSanitized, /\b(buy|purchase|order a drink|approach a stranger|enter closed)\b/i, `unsafe EN copy in ${m.id}`);
    assert.doesNotMatch(zhSanitized, /(点一杯|买一份|购买|消费|搭讪陌生人|闯入)/, `unsafe ZH copy in ${m.id}`);
  }

  const cands = [
    { id: "c1", name: "Willow Park", kind: "park", lat: 30.351, lon: 112.191, dist: 150, source: "osm" },
    { id: "c2", name: "Roast Cafe", kind: "cafe", lat: 30.352, lon: 112.192, dist: 260, source: "osm" },
    { id: "c3", name: "City Library", kind: "library", lat: 30.353, lon: 112.193, dist: 380, source: "osm" },
    { id: "c4", name: "Old Gate", kind: "landmark", lat: 30.354, lon: 112.194, dist: 500, source: "wiki" },
    { id: "c5", name: "Corner Bookshop", kind: "shop", lat: 30.355, lon: 112.195, dist: 620, source: "osm" }
  ];

  // Mood changes theme and mission selection
  app.setState({ lang: "en", moodKey: "tired", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const tiredWalk = app.v5LocalWalk(cands, "", null, { hour: 14, weather: { kind: "clear", temp: 22 }, moodKey: "tired" });

  app.setState({ lang: "en", moodKey: "curious", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const curiousWalk = app.v5LocalWalk(cands, "", null, { hour: 14, weather: { kind: "clear", temp: 22 }, moodKey: "curious" });

  assert.notEqual(tiredWalk.theme, curiousWalk.theme, "different moods should produce distinct themes");
  const tiredIds = plain(tiredWalk.stops.map(s => s._missionId));
  const curiousIds = plain(curiousWalk.stops.map(s => s._missionId));
  assert.notDeepEqual(tiredIds, curiousIds, "different moods should shift selected missions");

  // Nighttime strictly enforces conservative missions and excludes day-only missions
  const nightWalk = app.v5LocalWalk(cands, "", null, { hour: 22, weather: { kind: "clear", temp: 18 }, moodKey: "curious" });
  assert.match(nightWalk.theme, /Lamp-Lit/i);
  assert.equal(nightWalk._localCtx.conservative, true);
  assert.ok(nightWalk.stops.every(s => s._conservative === true), "night walk must only pick conservative missions");
  const byId = new Map(db.map(m => [m.id, m]));
  for (const s of nightWalk.stops) {
    const entry = byId.get(s._missionId);
    assert.ok(entry && entry.time !== "day", `night walk picked day-only mission ${s._missionId}`);
  }

  // Rain & severe weather strictly enforce conservative missions and change theme/intro
  const rainWalk = app.v5LocalWalk(cands, "", null, { hour: 15, weather: { kind: "rain", temp: 16 }, moodKey: "calm" });
  assert.match(rainWalk.theme, /Rain-Lit/i);
  assert.ok(rainWalk.stops.every(s => s._conservative === true), "rain walk must only pick conservative missions");
  assert.equal(new Set(rainWalk.stops.map(s => s._missionId)).size, 5, "rain walk still produces 5 distinct missions");

  const stormWalk = app.v5LocalWalk(cands, "", null, { hour: 15, weather: { kind: "storm", temp: 14 }, moodKey: "calm" });
  assert.match(stormWalk.theme, /Sheltered/i);
  assert.ok(stormWalk.stops.every(s => s._conservative === true), "severe weather walk must only pick conservative missions");
});

test("Local Mode preserves route time-budget repair when distant candidates exceed budget", async () => {
  // Make candidate 1 (matrix index 1) far away (2400s) so v5RepairFive swaps it for a closer candidate
  const { fetchFn } = makeRealPlaceEnv({
    makeDurations: (n) => {
      const mat = Array.from({ length: n }, () => Array(n).fill(180));
      for (let i = 0; i < n; i++) mat[i][i] = 0;
      for (let j = 0; j < n; j++) {
        if (j !== 1) {
          mat[1][j] = 2400;
          mat[j][1] = 2400;
        }
      }
      return mat;
    }
  });
  const { app, domCache } = loadApp({ fetch: fetchFn, mockLeaflet: {} });
  app.setState({ lang: "en", minutes: 30, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  const w = await app.v5RealWalk({ hour: 11, weather: { kind: "clear", temp: 20 } });
  assert.equal(w.source, "local");
  assert.equal(w.aiState, "local");
  assert.ok(w._adjusted >= 1, "Local Mode should run v5RepairFive when initial diverse pick exceeds time budget");
  app.finalizeGeneratedWalk(w, null);
  assert.match(domCache.get("#aiRow").innerHTML, /swapped for closer places/i);
});

test("AI Enhancement ON handles Pollinations 429/402/CORS (AI Unavailable), HTTP 401/bad JSON (AI Error), and Switch-to-Local", async () => {
  // Case A: Pollinations 429 -> AI Unavailable
  const envA = makeRealPlaceEnv({
    handle: async (u) => {
      if (u.includes("pollinations.ai")) return { ok: false, status: 429, text: async () => "rate limited" };
      return null;
    }
  });
  const ctxA = loadApp({ fetch: envA.fetchFn, mockLeaflet: {} });
  ctxA.app.v5SetAiEnabled(true);
  ctxA.app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const wA = await ctxA.app.v5RealWalk();
  assert.equal(wA.source, "local");
  assert.equal(wA.aiState, "ai_unavailable");
  assert.equal(wA.stops.length, 5);
  ctxA.app.finalizeGeneratedWalk(wA, null);
  assert.match(plain(ctxA.app.badgeTextAndClass())[0], /AI Unavailable/i);
  assert.match(ctxA.domCache.get("#aiRow").innerHTML, /AI Unavailable/i);
  assert.match(ctxA.domCache.get("#aiRow").innerHTML, /fallback reason/i);
  assert.equal(ctxA.domCache.get("#aiSwitchLocalBtn").classList.contains("hidden"), false);

  // Clicking Switch back to Local Mode disables AI Enhancement cleanly
  ctxA.domCache.get("#aiSwitchLocalBtn").click();
  assert.equal(ctxA.app.v5IsAiEnabled(), false);
  assert.equal(ctxA.domCache.get("#aiEnhanceToggle").checked, false);
  assert.equal(ctxA.domCache.get("#aiSwitchLocalBtn").classList.contains("hidden"), true);

  // Case B: BYOK HTTP 401 + Pollinations returns malformed JSON -> AI Error
  const envB = makeRealPlaceEnv({
    handle: async (u) => {
      if (u.includes("byok.example.com")) return { ok: false, status: 401, text: async () => "Unauthorized" };
      if (u.includes("pollinations.ai")) return { ok: true, status: 200, text: async () => "not-json-at-all" };
      return null;
    }
  });
  const ctxB = loadApp({ fetch: envB.fetchFn, mockLeaflet: {} });
  ctxB.app.v5SetByok("https://byok.example.com/v1", "test-model", "sk-user-only");
  ctxB.app.v5SetAiEnabled(true);
  ctxB.app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const wB = await ctxB.app.v5RealWalk();
  assert.equal(wB.source, "local");
  assert.equal(wB.aiState, "ai_error");
  assert.equal(wB.stops.length, 5);
  ctxB.app.finalizeGeneratedWalk(wB, null);
  assert.match(plain(ctxB.app.badgeTextAndClass())[0], /AI Error/i);
  assert.match(ctxB.domCache.get("#aiRow").innerHTML, /AI Error/i);
  assert.match(ctxB.domCache.get("#aiRow").innerHTML, /fallback reason/i);
});

test("7-10. Full walk loop: open box -> complete mission -> earn XP -> finish -> souvenir card (3 skins) + EN/ZH & Dark/Light themes with zero exceptions", async () => {
  const { fetchFn } = makeRealPlaceEnv();
  const { app, domCache } = loadApp({ fetch: fetchFn, mockLeaflet: {} });

  app.setState({ lang: "en", minutes: 45, moodKey: "calm", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });
  const w = await app.v5RealWalk({ hour: 15, weather: { kind: "clear", temp: 21 } });
  app.finalizeGeneratedWalk(w, 5);

  const timeline = domCache.get("#timeline");
  // Start row + 5 stop rows
  assert.equal(timeline.children.length, 6);
  const stopCard0 = timeline.children[1];

  // Open blind box on Stop 1 (box open animation takes 440ms)
  stopCard0.querySelector(".box").click();
  await new Promise(r => setTimeout(r, 500));
  assert.equal(app.getState().walk.stops[0].opened, true, "blind box should open after click");

  // Complete mission on Stop 1 and earn XP
  const xpBefore = app.getState().xp;
  stopCard0.querySelector(".done").click();
  assert.equal(app.getState().walk.stops[0].done, true, "stop should be marked done");
  assert.ok(app.getState().xp > xpBefore, "completing a mission must award XP");

  // Finish walk and render souvenir card across all 3 skins
  await domCache.get("#finishBtn").onclick();
  assert.equal(domCache.get("#step3").classList.contains("hidden"), false, "step3 recap/card view should be visible");
  const canvas = domCache.get("#souvenir");
  assert.ok(canvas._drawnTexts.length > 0, "Poster souvenir card should render text onto canvas");

  for (const skinName of ["postcard", "receipt", "luminous"]) {
    canvas._drawnTexts.length = 0;
    app.setState({ skin: skinName });
    await app.drawCard();
    assert.ok(canvas._drawnTexts.length > 0, `Souvenir card skin '${skinName}' should render without error`);
  }

  // Toggle EN <-> ZH and Dark <-> Light themes without uncaught JS exceptions
  domCache.get("#langBtn").click();
  assert.equal(app.getState().lang, "zh");
  assert.equal(domCache.get("#aiEnhanceLabel").textContent.includes("本地模式") || domCache.get("#aiEnhanceHint").textContent.includes("本地模式"), true);

  domCache.get("#themeBtn").click();
  assert.equal(app.getState().uiTheme, "light");

  domCache.get("#themeBtn").click();
  assert.equal(app.getState().uiTheme, "dark");

  domCache.get("#langBtn").click();
  assert.equal(app.getState().lang, "en");
});
