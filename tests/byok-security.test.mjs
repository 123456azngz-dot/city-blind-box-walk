import test from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers/load-app.mjs";

test("v5SetByok stores only Base URL and model in localStorage and keeps API key in sessionStorage only", () => {
  const { app, localStorage, sessionStorage } = loadApp();

  app.v5SetByok("https://api.deepseek.com/v1", "deepseek-chat", "sk-secret-session-only");

  const persistedRaw = localStorage.getItem("cbw_byok");
  assert.ok(persistedRaw, "non-secret provider settings should be saved in localStorage");
  assert.doesNotMatch(persistedRaw, /sk-secret-session-only/, "API key must NEVER be persisted in localStorage");
  const persisted = JSON.parse(persistedRaw);
  assert.equal(persisted.baseUrl, "https://api.deepseek.com/v1");
  assert.equal(persisted.model, "deepseek-chat");
  assert.equal("key" in persisted, false);

  assert.equal(sessionStorage.getItem("cbw_byok_key"), "sk-secret-session-only");
  const active = app.v5GetByok();
  assert.equal(active.key, "sk-secret-session-only");
});

test("v5GetByok automatically scrubs legacy API keys previously persisted in localStorage", () => {
  const { app, localStorage, sessionStorage } = loadApp({
    initialStorage: {
      cbw_byok: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", key: "sk-legacy-persisted" }
    }
  });

  // init() already invoked v5GetByok(), so legacy key must already be scrubbed from localStorage
  const persistedRaw = localStorage.getItem("cbw_byok");
  assert.doesNotMatch(persistedRaw, /sk-legacy-persisted/);
  assert.equal(sessionStorage.getItem("cbw_byok_key"), "sk-legacy-persisted");
  assert.equal(app.v5GetByok().key, "sk-legacy-persisted");
});

test("v5ClearByok removes settings and session key from all storage", () => {
  const { app, localStorage, sessionStorage } = loadApp();
  app.v5SetByok("https://api.deepseek.com/v1", "deepseek-chat", "sk-temp");
  app.v5ClearByok();

  assert.equal(localStorage.getItem("cbw_byok"), null);
  assert.equal(sessionStorage.getItem("cbw_byok_key"), null);
  assert.equal(app.v5GetByok(), null);
});

test("v5IsAllowedByokUrl requires HTTPS for remote hosts and allows HTTP only on localhost", () => {
  const { app } = loadApp();
  assert.equal(app.v5IsAllowedByokUrl("https://api.deepseek.com/v1"), true);
  assert.equal(app.v5IsAllowedByokUrl("http://localhost:11434/v1"), true);
  assert.equal(app.v5IsAllowedByokUrl("http://127.0.0.1:8080/v1"), true);
  assert.equal(app.v5IsAllowedByokUrl("http://api.example.com/v1"), false, "remote plaintext http must be rejected");
  assert.equal(app.v5IsAllowedByokUrl("javascript:alert(1)"), false);
  assert.equal(app.v5IsAllowedByokUrl("not a url"), false);
});

test("v5BuildPrompt avoids overclaiming real-time place verification in EN and ZH", () => {
  const { app } = loadApp();
  const cands = [
    { id: "c1", name: "Riverside Park", kind: "park", lat: 30.351, lon: 112.191, dist: 150, source: "osm" }
  ];

  app.setState({ lang: "en" });
  const enPrompt = app.v5BuildPrompt(cands);
  assert.doesNotMatch(enPrompt, /\bverified\b/i);
  assert.match(enPrompt, /candidate places/i);

  app.setState({ lang: "zh" });
  const zhPrompt = app.v5BuildPrompt(cands);
  assert.doesNotMatch(zhPrompt, /已验证/);
  assert.match(zhPrompt, /候选地点/);
});
