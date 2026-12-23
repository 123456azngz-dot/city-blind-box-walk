import test from "node:test";
import assert from "node:assert/strict";
import { loadApp, plain } from "./helpers/load-app.mjs";

function makeFakeWikiAndOsmFetch(overrides = {}) {
  const calls = [];
  const wikiItems = [
    { title: "East Gate Tower", lat: 30.3510, lon: 112.1910, dist: 150 },
    { title: "Old Drum Pavilion", lat: 30.3520, lon: 112.1920, dist: 310 },
    { title: "Lotus Lake Bridge", lat: 30.3530, lon: 112.1930, dist: 460 },
    { title: "West Wall Park", lat: 30.3540, lon: 112.1940, dist: 620 },
    { title: "South Courtyard", lat: 30.3550, lon: 112.1950, dist: 780 },
    { title: "Bell Garden", lat: 30.3560, lon: 112.1960, dist: 940 }
  ];

  const fetchFn = async (url, opts) => {
    const u = String(url);
    calls.push({ url: u, method: (opts && opts.method) || "GET" });

    if (overrides.handle) {
      const custom = await overrides.handle(u, opts);
      if (custom) return custom;
    }

    if (u.includes("wikipedia.org")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ query: { geosearch: wikiItems } })
      };
    }
    if (u.includes("nominatim.openstreetmap.org")) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (u.includes("/routed-foot/table/")) {
      if (overrides.failTable) return { ok: false, status: 503, json: async () => ({}) };
      // 7 points: origin + 6 wiki candidates
      const n = 7;
      const durations = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => Math.abs(i - j) * 180)
      );
      return { ok: true, status: 200, json: async () => ({ code: "Ok", durations, distances: durations }) };
    }
    if (u.includes("/routed-foot/route/")) {
      if (overrides.failRoute) return { ok: false, status: 502, json: async () => ({}) };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: "Ok",
          routes: [{
            distance: 1950,
            duration: 1500,
            geometry: {
              coordinates: [
                [112.1900, 30.3503],
                [112.1910, 30.3510],
                [112.1920, 30.3520],
                [112.1930, 30.3530],
                [112.1940, 30.3540],
                [112.1950, 30.3550]
              ]
            },
            legs: [
              { distance: 250, duration: 200 },
              { distance: 400, duration: 300 },
              { distance: 420, duration: 320 },
              { distance: 430, duration: 330 },
              { distance: 450, duration: 350 }
            ]
          }]
        })
      };
    }
    return { ok: false, status: 503, text: async () => "unavailable", json: async () => ({}) };
  };

  return { fetchFn, calls };
}

test("v5CallAI tries BYOK -> shared proxy -> Pollinations in order and falls through on failure", async () => {
  const attempted = [];
  const { app } = loadApp({
    sharedEndpoint: "https://proxy.example.workers.dev",
    initialStorage: {
      cbw_byok: { baseUrl: "https://byok.example.com/v1", model: "my-model", key: "sk-test" }
    },
    fetch: async (url) => {
      const u = String(url);
      attempted.push(u);
      if (u.startsWith("https://byok.example.com")) {
        return { ok: false, status: 401, text: async () => "invalid key" };
      }
      if (u.startsWith("https://proxy.example.workers.dev")) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ text: "{\"ok\":true}", model: "deepseek-chat" })
        };
      }
      return { ok: false, status: 500, text: async () => "should not reach pollinations" };
    }
  });

  attempted.length = 0;
  const res = await app.v5CallAI("test prompt");
  assert.equal(res.provider, "shared");
  assert.equal(res.model, "deepseek-chat");
  assert.equal(attempted.length, 2);
  assert.ok(attempted[0].startsWith("https://byok.example.com"));
  assert.ok(attempted[1].startsWith("https://proxy.example.workers.dev"));
  assert.equal(res.errs.length, 1);
  assert.match(res.errs[0], /BYOK: HTTP 401/);
});

test("v5CallAI falls back from Pollinations POST to Pollinations GET when POST fails", async () => {
  const seen = [];
  const { app } = loadApp({
    fetch: async (url, opts) => {
      const u = String(url);
      if (u.includes("open-meteo.com")) return { ok: false, status: 503, text: async () => "" };
      seen.push({ url: u, method: (opts && opts.method) || "GET" });
      if (opts && opts.method === "POST") {
        return { ok: false, status: 429, text: async () => "rate limit" };
      }
      return { ok: true, status: 200, text: async () => "{\"ok\":true}" };
    }
  });

  const res = await app.v5CallAI("hello world");
  assert.equal(res.provider, "pollinations");
  assert.equal(res.text, "{\"ok\":true}");
  assert.equal(seen[0].method, "POST");
  assert.equal(seen[seen.length - 1].method, "GET");
  assert.ok(seen[seen.length - 1].url.startsWith("https://text.pollinations.ai/"));
});

test("v5RealWalk degrades cleanly to local mission engine when AI Enhancement is ON and all AI providers fail", async () => {
  const { fetchFn } = makeFakeWikiAndOsmFetch({
    handle: async (u) => {
      if (u.includes("pollinations.ai")) {
        return { ok: false, status: 429, text: async () => "rate limited" };
      }
      return null;
    }
  });

  const { app } = loadApp({ fetch: fetchFn, mockLeaflet: {} });
  app.v5SetAiEnabled(true);
  app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  const walk = await app.v5RealWalk();
  assert.equal(walk.mode, "real");
  assert.equal(walk.source, "local");
  assert.equal(walk.aiState, "ai_unavailable");
  assert.equal(walk.stops.length, 5);
  assert.equal(walk._afterAiFail, true);
  assert.match(walk._aiErr, /Pollinations/i);
  assert.equal(walk.route.includesOrigin, true);
  assert.equal(walk.route.legs.length, 5);
  assert.deepEqual(plain(walk.origin), { lat: 30.3503, lon: 112.19, name: "Jingzhou" });
});

test("v5RealWalk rejects invalid AI JSON and falls back to 24h AI cache when AI Enhancement is ON", async () => {
  const validAiReply = JSON.stringify({
    theme: "Cached Lantern Walk",
    intro: "A soft walk through town.",
    stops: ["c1", "c2", "c3", "c4", "c5"].map((id, i) => ({
      id,
      title: "Cached Stop " + (i + 1),
      hint: "Look up",
      task: "Pause at {place}.",
      minutes: 6
    }))
  });

  let callCount = 0;
  const { fetchFn } = makeFakeWikiAndOsmFetch({
    handle: async (u) => {
      if (u.includes("proxy.example.workers.dev")) {
        callCount++;
        if (callCount === 1) {
          return { ok: true, status: 200, text: async () => JSON.stringify({ text: validAiReply, model: "deepseek-chat" }) };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ text: "NOT VALID JSON", model: "deepseek-chat" }) };
      }
      if (u.includes("pollinations.ai")) {
        return { ok: false, status: 503, text: async () => "down" };
      }
      return null;
    }
  });

  const { app } = loadApp({
    sharedEndpoint: "https://proxy.example.workers.dev",
    fetch: fetchFn,
    mockLeaflet: {}
  });
  app.v5SetAiEnabled(true);
  app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  const first = await app.v5RealWalk();
  assert.equal(first.source, "ai");
  assert.equal(first.aiState, "enhanced");
  assert.equal(first._cached, false);
  assert.equal(first.theme, "Cached Lantern Walk");

  // Second run: custom endpoint returns invalid JSON -> v5ParseAI throws -> 24h cache fallback activates
  const second = await app.v5RealWalk();
  assert.equal(second.source, "ai");
  assert.equal(second.aiState, "enhanced");
  assert.equal(second._cached, true);
  assert.equal(second._afterAiFail, true);
  assert.equal(second.theme, "Cached Lantern Walk");
});

test("v5RealWalk degrades gracefully when OSRM table fails (uses Haversine nearest-neighbor from origin)", async () => {
  const { fetchFn } = makeFakeWikiAndOsmFetch({
    failTable: true,
    handle: async (u) => {
      if (u.includes("pollinations.ai")) return { ok: false, status: 429, text: async () => "429" };
      return null;
    }
  });

  const { app } = loadApp({ fetch: fetchFn, mockLeaflet: {} });
  app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  const walk = await app.v5RealWalk();
  assert.equal(walk.mode, "real");
  assert.equal(walk.source, "local");
  assert.equal(walk.stops.length, 5);
  assert.equal(walk.stops[0].place, "East Gate Tower", "nearest candidate to origin should be Stop 1");
});

test("v5RealWalk throws when OSRM route fails so caller can fall back to labelled illustrative walk", async () => {
  const { fetchFn } = makeFakeWikiAndOsmFetch({
    failRoute: true,
    handle: async (u) => {
      if (u.includes("pollinations.ai")) return { ok: false, status: 429, text: async () => "429" };
      return null;
    }
  });

  const { app } = loadApp({ fetch: fetchFn, mockLeaflet: {} });
  app.setState({ lang: "en", minutes: 45, place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  await assert.rejects(() => app.v5RealWalk(), /route: HTTP 502/);

  const offline = app.fallbackWalk();
  assert.equal(offline.mode, "offline");
  assert.equal(offline.source, "offline");
  assert.equal(offline.stops.length, 5);
  assert.ok(offline.stops.every(s => s.place && s.kind && s.hint && s.task));
});

test("v5FetchCandidates circuit-breaks after 2 consecutive Nominatim failures instead of hanging on all 9 queries", async () => {
  let nominatimCalls = 0;
  const { app } = loadApp({
    fetch: async (url) => {
      const u = String(url);
      if (u.includes("wikipedia.org")) return { ok: false, status: 503, json: async () => ({}) };
      if (u.includes("nominatim.openstreetmap.org")) {
        nominatimCalls++;
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return { ok: false, status: 503, json: async () => ({}) };
    }
  });

  await assert.rejects(() => app.v5FetchCandidates(), /nearby candidate places/i);
  assert.equal(nominatimCalls, 2, "should stop after 2 consecutive Nominatim failures");
});

test("v5FetchCandidates short-circuits immediately when navigator.onLine is false", async () => {
  let networkCalls = 0;
  const { app } = loadApp({
    navigator: { onLine: false },
    fetch: async (url) => {
      if (!String(url).includes("open-meteo.com")) networkCalls++;
      return { ok: false, status: 503, json: async () => ({}) };
    }
  });

  networkCalls = 0;
  await assert.rejects(() => app.v5FetchCandidates(), /offline/i);
  assert.equal(networkCalls, 0);
});

test("renderMap automatically falls back to interactive SVG schematic when Leaflet or OSM tiles fail", () => {
  const { app, domCache } = loadApp();
  app.setState({
    lang: "zh",
    walk: {
      theme: "Real Walk With Tile Failure",
      intro: "Test",
      mode: "real",
      source: "local",
      _tilesFail: true,
      stops: [0, 1, 2, 3, 4].map(i => ({
        title: "Stop " + (i + 1),
        place: "Real Place " + (i + 1),
        kind: "park",
        lat: 30.351 + i * 0.001,
        lon: 112.191 + i * 0.001,
        minutes: 8,
        rarity: "common",
        done: false,
        passed: false,
        opened: false
      }))
    }
  });

  app.renderMap();
  assert.equal(domCache.get("#realMap").style.display, "none");
  assert.equal(domCache.get("#routeMap").style.display, "");
  assert.match(domCache.get("#routeMap").innerHTML, /<path/);
  assert.match(domCache.get("#mapNote").textContent, /可交互路线示意图/);
});

test("fallbackWalk stops render cleanly without NaN coordinate links and GPS denial keeps preset city ready", () => {
  const { app, domCache } = loadApp({
    navigator: {
      geolocation: {
        getCurrentPosition(_ok, err) { err(new Error("denied")); }
      }
    }
  });

  app.setState({ lang: "zh", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou 荆州" } });
  domCache.get("#geoBtn").onclick();
  assert.equal(app.getState().place.name, "Jingzhou 荆州");
  assert.match(domCache.get("#toast").textContent, /Jingzhou 荆州/);

  const w = app.fallbackWalk();
  w.stops.forEach(s => { s.rarity = "rare"; s.done = false; s.passed = false; s.opened = false; });
  app.setState({ walk: w });
  app.renderWalk();

  const tl = domCache.get("#timeline");
  assert.equal(tl.children.length, 5);
  assert.match(tl.children[0].innerHTML, /示例站点/);
  assert.doesNotMatch(tl.children[0].innerHTML, /NaN/);
  assert.doesNotMatch(tl.children[0].innerHTML, /openstreetmap\.org/);
});

test("clicking #loadFallbackBtn during slow loading immediately launches sample fallback route", async () => {
  const { app, domCache } = loadApp({
    fetch: async () => new Promise(() => {}) // never resolves (simulating hung network)
  });

  app.setState({ lang: "en" });
  // Trigger generate (stays pending on hung network)
  app.generate(false);
  assert.equal(domCache.get("#loading").classList.contains("hidden"), false);

  // Judge clicks quick sample fallback button
  domCache.get("#loadFallbackBtn").onclick();
  const state = app.getState();
  assert.equal(state.walk.mode, "offline");
  assert.equal(state.walk.source, "offline");
  assert.equal(state.walk.stops.length, 5);
  assert.equal(domCache.get("#loading").classList.contains("hidden"), true);
  assert.equal(domCache.get("#step2").classList.contains("hidden"), false);
});
