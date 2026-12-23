import test from "node:test";
import assert from "node:assert/strict";
import { loadApp, plain } from "./helpers/load-app.mjs";

const SAMPLE_CANDS = [
  { id: "c1", name: "Riverside Park", kind: "park", lat: 30.351, lon: 112.191, dist: 150, source: "osm" },
  { id: "c2", name: "Old Bookshop", kind: "bookshop", lat: 30.352, lon: 112.192, dist: 320, source: "osm" },
  { id: "c3", name: "Corner Roasters", kind: "cafe", lat: 30.353, lon: 112.193, dist: 480, source: "osm" },
  { id: "c4", name: "City Library", kind: "library", lat: 30.354, lon: 112.194, dist: 620, source: "osm" },
  { id: "c5", name: "Ancient Gate", kind: "landmark", lat: 30.355, lon: 112.195, dist: 790, source: "wikipedia" },
  { id: "c6", name: "Canal Bridge", kind: "landmark", lat: 30.356, lon: 112.196, dist: 950, source: "wikipedia" }
];

test("v5BuildPrompt excludes raw coordinates and marks candidate names as untrusted data", () => {
  const { app } = loadApp();
  app.setState({ lang: "en", place: { lat: 30.3503, lon: 112.19, name: "Jingzhou" }, minutes: 45 });
  const prompt = app.v5BuildPrompt(SAMPLE_CANDS);

  assert.match(prompt, /untrusted data/i);
  assert.match(prompt, /c1\. Riverside Park \| park \| 150 m/);
  assert.doesNotMatch(prompt, /30\.351/);
  assert.doesNotMatch(prompt, /112\.191/);
  assert.doesNotMatch(prompt, /30\.3503/);
});

test("v5ParseAI parses fenced JSON, replaces {place}, and clamps minutes & strings", () => {
  const { app } = loadApp();
  app.setState({ lang: "en" });

  const reply = [
    "```json",
    JSON.stringify({
      theme: "   " + "A".repeat(150),
      intro: "A calm afternoon loop.",
      stops: [
        { id: "c1", title: "Green Pause", hint: "Tall leaves ahead", task: "Breathe at {place}.", minutes: 1 },
        { candidate_id: "c2", title: "Paper Scent", hint: "Rows of spines", task: "Browse {place} window.", minutes: 99 },
        { placeId: "c3", title: "Warm Cup", hint: "Roasted beans", task: "Smell coffee outside {place}.", minutes: "NaN" },
        { id: 4, title: "Quiet Pages", hint: "Whispering hall", task: "Notice the roof of {place}.", minutes: 10 },
        { name: "Ancient Gate", title: "Stone Arch", hint: "Old brick", task: "Count arches at {place}.", minutes: 7 }
      ]
    }),
    "```"
  ].join("\n");

  const parsed = app.v5ParseAI(reply, SAMPLE_CANDS);
  assert.equal(parsed.stops.length, 5);
  assert.equal(parsed.theme.length, 110);
  assert.deepEqual(plain(parsed.stops.map(s => s.candidateId)), ["c1", "c2", "c3", "c4", "c5"]);
  assert.equal(parsed.stops[0].minutes, 4, "minutes below 4 should clamp to 4");
  assert.equal(parsed.stops[1].minutes, 20, "minutes above 20 should clamp to 20");
  assert.equal(parsed.stops[2].minutes, 9, "non-numeric minutes should default to 9");
  assert.equal(parsed.stops[0].task, "Breathe at Riverside Park.");
  assert.equal(parsed.stops[4].place, "Ancient Gate");
});

test("v5ParseAI extracts JSON wrapped in prose", () => {
  const { app } = loadApp();
  const payload = {
    theme: "Quiet Detour",
    intro: "Take it slow.",
    stops: SAMPLE_CANDS.slice(0, 5).map(c => ({ id: c.id, title: "Stop", hint: "Hint", task: "Look at {place}", minutes: 8 }))
  };
  const parsed = app.v5ParseAI("Sure! Here is your walk:\n" + JSON.stringify(payload) + "\nEnjoy!", SAMPLE_CANDS);
  assert.equal(parsed.theme, "Quiet Detour");
  assert.equal(parsed.stops.length, 5);
});

test("v5ParseAI rejects invalid JSON or missing required fields", () => {
  const { app } = loadApp();
  assert.throws(() => app.v5ParseAI("not json at all", SAMPLE_CANDS), /valid JSON/i);
  assert.throws(() => app.v5ParseAI(JSON.stringify({ stops: [] }), SAMPLE_CANDS), /valid JSON/i);
  assert.throws(() => app.v5ParseAI(JSON.stringify({ theme: "No stops" }), SAMPLE_CANDS), /valid JSON/i);
});

test("v5ParseAI rejects duplicate candidate IDs and hallucinated places", () => {
  const { app } = loadApp();
  const withDupes = JSON.stringify({
    theme: "Dupe Walk",
    intro: "Test",
    stops: [
      { id: "c1", title: "A", hint: "H", task: "T", minutes: 8 },
      { id: "c1", title: "B", hint: "H", task: "T", minutes: 8 },
      { id: "c2", title: "C", hint: "H", task: "T", minutes: 8 },
      { id: "c3", title: "D", hint: "H", task: "T", minutes: 8 },
      { id: "c999", title: "Fake Place", hint: "H", task: "T", minutes: 8 }
    ]
  });
  assert.throws(() => app.v5ParseAI(withDupes, SAMPLE_CANDS), /only 3 of 5 valid places/i);
});
