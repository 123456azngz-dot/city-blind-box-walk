import test from "node:test";
import assert from "node:assert/strict";
import { loadApp, plain } from "./helpers/load-app.mjs";

test("v5FetchRoute prepends user origin so first leg and total distance/duration include origin -> Stop 1", async () => {
  let requestedUrl = "";
  const { app } = loadApp({
    fetch: async (url) => {
      requestedUrl = String(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: "Ok",
          routes: [{
            distance: 2350,
            duration: 1860,
            geometry: {
              coordinates: [
                [112.19000, 30.35030],
                [112.19100, 30.35100],
                [112.19200, 30.35200],
                [112.19300, 30.35300],
                [112.19400, 30.35400],
                [112.19500, 30.35500]
              ]
            },
            legs: [
              { distance: 350, duration: 260 },
              { distance: 500, duration: 400 },
              { distance: 500, duration: 400 },
              { distance: 500, duration: 400 },
              { distance: 500, duration: 400 }
            ]
          }]
        })
      };
    }
  });

  const origin = { lat: 30.3503, lon: 112.19, name: "User Origin" };
  const stops = [
    { lat: 30.351, lon: 112.191 },
    { lat: 30.352, lon: 112.192 },
    { lat: 30.353, lon: 112.193 },
    { lat: 30.354, lon: 112.194 },
    { lat: 30.355, lon: 112.195 }
  ];

  const route = await app.v5FetchRoute(stops, origin);
  assert.ok(requestedUrl.includes("/foot/112.19000,30.35030;112.19100,30.35100;"), "origin coordinate must be first waypoint");
  assert.equal(route.includesOrigin, true);
  assert.equal(route.legs.length, 5, "should include 5 legs: origin->1 plus 1->2..4->5");
  assert.equal(route.legs[0].distance, 350);
  assert.equal(route.distance, 2350);
  assert.deepEqual(plain(route.coords[0]), [30.3503, 112.19]);
});

test("v5FetchTable includes origin as source index 0 and extracts fromOrigin durations separately", async () => {
  let requestedUrl = "";
  const { app } = loadApp({
    fetch: async (url) => {
      requestedUrl = String(url);
      // 6x6 matrix: index 0 = origin, indices 1..5 = candidates
      const durations = [
        [0, 120, 300, 420, 600, 900],
        [120, 0, 180, 300, 480, 780],
        [300, 180, 0, 150, 320, 620],
        [420, 300, 150, 0, 200, 500],
        [600, 480, 320, 200, 0, 280],
        [900, 780, 620, 500, 280, 0]
      ];
      return {
        ok: true,
        status: 200,
        json: async () => ({ code: "Ok", durations, distances: durations })
      };
    }
  });

  const origin = { lat: 30.3503, lon: 112.19, name: "Start" };
  const cands = [0, 1, 2, 3, 4].map(i => ({ id: "c" + (i + 1), lat: 30.351 + i * 0.001, lon: 112.191 + i * 0.001 }));
  const tbl = await app.v5FetchTable(cands, origin);

  assert.ok(requestedUrl.includes("/table/v1/foot/112.19000,30.35030;"));
  assert.equal(tbl.durations.length, 5);
  assert.equal(tbl.durations[0].length, 5);
  assert.deepEqual(plain(tbl.fromOrigin), [120, 300, 420, 600, 900]);
});

test("v5BestOrderFor prefers starting near the user origin over reversing from the far end", () => {
  const { app } = loadApp();
  // Stops on a line: 0 - 1 - 2 - 3 - 4, symmetric inter-stop times (100s each)
  const dur = [
    [0, 100, 200, 300, 400],
    [100, 0, 100, 200, 300],
    [200, 100, 0, 100, 200],
    [300, 200, 100, 0, 100],
    [400, 300, 200, 100, 0]
  ];
  // User is next to stop 4 (30s) and far from stop 0 (900s)
  const startDur = [900, 700, 500, 250, 30];

  const best = app.v5BestOrderFor([0, 1, 2, 3, 4], dur, startDur);
  assert.deepEqual(plain(best.order), [4, 3, 2, 1, 0]);
  assert.equal(best.total, 30 + 400);
});

test("v5BestFive accounts for startDur so nearby cluster beats distant cluster", () => {
  const { app } = loadApp();
  // Candidates 0..4 are close to origin (100s) with 120s gaps -> total = 100 + 480 = 580s
  // Candidates 5..9 are tightly clustered (60s gaps) but far from origin (1200s) -> total = 1200 + 240 = 1440s
  const n = 10;
  const dur = Array.from({ length: n }, () => new Array(n).fill(2000));
  for (let i = 0; i < n; i++) dur[i][i] = 0;
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) if (i !== j) dur[i][j] = Math.abs(i - j) * 120;
  }
  for (let i = 5; i < 10; i++) {
    for (let j = 5; j < 10; j++) if (i !== j) dur[i][j] = Math.abs(i - j) * 60;
  }
  const startDur = [100, 220, 340, 460, 580, 1200, 1260, 1320, 1380, 1440];

  const withoutOrigin = app.v5BestFive(dur, n, null);
  assert.ok(withoutOrigin.order.every(i => i >= 5), "without origin, distant tight cluster wins");

  const withOrigin = app.v5BestFive(dur, n, startDur);
  assert.deepEqual(plain(withOrigin.order), [0, 1, 2, 3, 4], "with origin, nearby cluster wins");
  assert.equal(withOrigin.total, 580);
});

test("v5RepairFive swaps out stops when walking time including origin leg exceeds budget", () => {
  const { app } = loadApp();
  const cands = Array.from({ length: 6 }, (_, i) => ({
    id: "c" + (i + 1),
    name: "Place " + (i + 1),
    kind: "park",
    lat: 30.35 + i * 0.001,
    lon: 112.19,
    dist: 100 * (i + 1),
    source: "osm"
  }));

  // Candidate index 4 is very far (2000s from everyone & from origin); index 5 is very close (100s)
  const dur = Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: 6 }, (_, j) => (i === j ? 0 : (i === 4 || j === 4 ? 2000 : 120)))
  );
  const fromOrigin = [120, 180, 240, 300, 2000, 100];

  const parsed = {
    theme: "Walk",
    intro: "Intro",
    stops: [0, 1, 2, 3, 4].map(i => ({
      candidateId: cands[i].id,
      title: "Stop " + i,
      hint: "Hint",
      task: "Task",
      minutes: 8,
      place: cands[i].name,
      kind: cands[i].kind,
      lat: cands[i].lat,
      lon: cands[i].lon,
      dist: cands[i].dist,
      source: "osm"
    }))
  };

  const swaps = app.v5RepairFive(parsed, cands, { durations: dur, fromOrigin }, 30);
  assert.equal(swaps, 1);
  assert.ok(parsed.stops.some(s => s.candidateId === "c6"), "closer candidate c6 should be swapped in");
  assert.ok(!parsed.stops.some(s => s.candidateId === "c5"), "distant candidate c5 should be swapped out");
});

test("v5MergeCandidates filters admin areas, >3.3km places, and duplicates; v5SelectCandidates balances kinds", () => {
  const { app } = loadApp();
  app.setState({ place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" } });

  const raw = [
    { name: "Jingzhou District", kind: "landmark", lat: 30.351, lon: 112.191, dist: 100 }, // admin
    { name: "沙市区", kind: "landmark", lat: 30.351, lon: 112.191, dist: 120 }, // admin zh
    { name: "Far Park", kind: "park", lat: 30.39, lon: 112.22, dist: 4500 }, // >3300m
    { name: "East Park", kind: "park", lat: 30.351, lon: 112.191, dist: 200 },
    { name: "East Park (North)", kind: "park", lat: 30.35105, lon: 112.19105, dist: 205 }, // same norm / <25m
    { name: "Bean Cafe", kind: "cafe", lat: 30.352, lon: 112.192, dist: 300 },
    { name: "City Library", kind: "library", lat: 30.353, lon: 112.193, dist: 400 }
  ];

  const merged = app.v5MergeCandidates(raw);
  assert.deepEqual(plain(merged.map(c => c.name)), ["East Park", "Bean Cafe", "City Library"]);

  const selected = app.v5SelectCandidates(merged);
  assert.deepEqual(plain(selected.map(c => c.id)), ["c1", "c2", "c3"]);
});

test("renderWalk renders start-row with first leg and avoids extra leg after Stop 5", () => {
  const { app, domCache } = loadApp();
  app.setState({
    lang: "en",
    place: { lat: 30.3503, lon: 112.19, name: "Jingzhou Start" },
    walk: {
      theme: "Origin Walk",
      intro: "Test intro",
      mode: "real",
      source: "local",
      origin: { lat: 30.3503, lon: 112.19, name: "Jingzhou Start" },
      stops: [0, 1, 2, 3, 4].map(i => ({
        title: "Stop " + (i + 1),
        hint: "Hint",
        task: "Task",
        minutes: 6,
        place: "Place " + (i + 1),
        kind: "park",
        lat: 30.351 + i * 0.001,
        lon: 112.191 + i * 0.001,
        dist: 200 + i * 100,
        rarity: "common",
        done: false,
        passed: false,
        opened: false
      })),
      route: {
        distance: 2100,
        duration: 1500,
        coords: [[30.3503, 112.19], [30.355, 112.195]],
        includesOrigin: true,
        legs: [
          { distance: 310, duration: 240 },
          { distance: 410, duration: 300 },
          { distance: 420, duration: 310 },
          { distance: 430, duration: 320 },
          { distance: 530, duration: 330 }
        ]
      }
    }
  });

  app.renderWalk();
  const tl = domCache.get("#timeline");
  assert.equal(tl.children.length, 6, "timeline should have 1 start-row + 5 stop rows");
  assert.equal(tl.children[0].className, "start-row");
  assert.match(tl.children[0].innerHTML, /310 m/);
  assert.match(tl.children[0].innerHTML, /Stop 1/);
  assert.match(tl.children[1].innerHTML, /410 m/, "Stop 1 outgoing leg should be legs[1]");
  assert.match(tl.children[4].innerHTML, /530 m/, "Stop 4 outgoing leg should be legs[4]");
  assert.doesNotMatch(tl.children[5].innerHTML, /leg-connector/, "Stop 5 should not render a next-stop leg");
});
