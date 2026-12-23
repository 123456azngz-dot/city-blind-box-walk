import test from "node:test";
import assert from "node:assert/strict";
import { createWorker, SYSTEM_PROMPT } from "../worker/index.js";

const BASE_ENV = {
  UPSTREAM_API_KEY: "sk-super-secret-do-not-leak",
  UPSTREAM_BASE_URL: "https://api.deepseek.com/v1",
  UPSTREAM_MODEL: "deepseek-chat",
  ALLOWED_ORIGINS: "https://123456azngz-dot.github.io,http://127.0.0.1:8765",
  MAX_PROMPT_CHARS: "500",
  RATE_LIMIT_MAX: "3",
  RATE_LIMIT_WINDOW_MS: "60000"
};

test("worker handles CORS preflight and rejects disallowed origins", async () => {
  const worker = createWorker();

  const okPre = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "OPTIONS",
      headers: { Origin: "https://123456azngz-dot.github.io" }
    }),
    BASE_ENV
  );
  assert.equal(okPre.status, 204);
  assert.equal(okPre.headers.get("Access-Control-Allow-Origin"), "https://123456azngz-dot.github.io");

  const badOrigin = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { Origin: "https://evil.example.com", "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hi" })
    }),
    BASE_ENV
  );
  assert.equal(badOrigin.status, 403);
});

test("worker /health reports configuration state without leaking API key", async () => {
  const worker = createWorker();
  const res = await worker.fetch(new Request("https://proxy.workers.dev/health"), BASE_ENV);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.doesNotMatch(text, /sk-super-secret/);
  const j = JSON.parse(text);
  assert.equal(j.ok, true);
  assert.equal(j.configured, true);
  assert.equal(j.model, "deepseek-chat");
});

test("worker forwards prompt to OpenAI-compatible upstream with server-side SYSTEM_PROMPT", async () => {
  let seenUrl = "";
  let seenHeaders = null;
  let seenBody = null;

  const worker = createWorker({
    fetch: async (url, init) => {
      seenUrl = String(url);
      seenHeaders = init.headers;
      seenBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          model: "deepseek-chat",
          choices: [{ message: { content: "{\"theme\":\"Walk\",\"intro\":\"Hi\",\"stops\":[]}" } }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  });

  const res = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://123456azngz-dot.github.io"
      },
      body: JSON.stringify({ prompt: "Choose 5 stops" })
    }),
    BASE_ENV
  );

  assert.equal(res.status, 200);
  assert.equal(seenUrl, "https://api.deepseek.com/v1/chat/completions");
  assert.equal(seenHeaders.Authorization, "Bearer sk-super-secret-do-not-leak");
  assert.equal(seenBody.messages[0].role, "system");
  assert.equal(seenBody.messages[0].content, SYSTEM_PROMPT);
  assert.equal(seenBody.messages[1].content, "Choose 5 stops");

  const data = await res.json();
  assert.equal(data.model, "deepseek-chat");
  assert.match(data.text, /"theme":"Walk"/);
});

test("worker validates payload, enforces prompt size limit, and enforces rate limit", async () => {
  const worker = createWorker({
    fetch: async () =>
      new Response(JSON.stringify({ choices: [{ message: { reasoning_content: "{\"ok\":true}" } }] }), { status: 200 })
  });

  // 405 on PUT
  const r405 = await worker.fetch(new Request("https://proxy.workers.dev/", { method: "PUT" }), BASE_ENV);
  assert.equal(r405.status, 405);

  // 400 on missing prompt
  const r400 = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
      body: JSON.stringify({ prompt: "   " })
    }),
    BASE_ENV
  );
  assert.equal(r400.status, 400);

  // 413 on oversized prompt
  const r413 = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
      body: JSON.stringify({ prompt: "x".repeat(600) })
    }),
    BASE_ENV
  );
  assert.equal(r413.status, 413);

  // 3rd request from same IP succeeds (and tests reasoning_content fallback), 4th hits 429
  const rOk = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
      body: JSON.stringify({ prompt: "valid prompt" })
    }),
    BASE_ENV
  );
  assert.equal(rOk.status, 200);
  assert.equal((await rOk.json()).text, "{\"ok\":true}");

  const r429 = await worker.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
      body: JSON.stringify({ prompt: "4th request" })
    }),
    BASE_ENV
  );
  assert.equal(r429.status, 429);
  assert.ok(Number(r429.headers.get("Retry-After")) >= 1);
});

test("worker returns 503 when unconfigured and never leaks secrets on upstream error", async () => {
  const unconfigured = createWorker();
  const r503 = await unconfigured.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hello" })
    }),
    { UPSTREAM_BASE_URL: "https://api.deepseek.com/v1" }
  );
  assert.equal(r503.status, 503);

  const failing = createWorker({
    fetch: async () => new Response("Unauthorized sk-super-secret-do-not-leak", { status: 401 })
  });
  const r502 = await failing.fetch(
    new Request("https://proxy.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hello" })
    }),
    BASE_ENV
  );
  assert.equal(r502.status, 502);
  const body = await r502.text();
  assert.doesNotMatch(body, /sk-super-secret/);
});
