# Shared AI Proxy (Cloudflare Worker)

This folder contains the dependency-free Cloudflare Worker proxy for **City Blind-Box Walk**. It keeps your upstream OpenAI-compatible API key in Cloudflare Worker secrets (never in `index.html`) and exposes a CORS-enabled endpoint for visitors who do not configure their own BYOK key.

## 1. Prerequisites

- A free [Cloudflare Workers](https://workers.cloudflare.com/) account
- Node.js 18+ (`npx wrangler` works without installing project dependencies)
- An API key for any OpenAI-compatible Chat Completions provider (e.g. DeepSeek, Zhipu GLM, OpenAI, OpenRouter)

## 2. Configure `wrangler.toml`

Edit [`wrangler.toml`](./wrangler.toml) `[vars]`:

- `UPSTREAM_BASE_URL`: Your provider's OpenAI-compatible base URL (e.g. `https://api.deepseek.com/v1`).
- `UPSTREAM_MODEL`: Model ID (e.g. `deepseek-chat`).
- `ALLOWED_ORIGINS`: Comma-separated allowed browser origins without trailing slashes (default includes `https://123456azngz-dot.github.io` and local dev servers).

## 3. Set secret and deploy

```bash
cd worker
npx wrangler login
npx wrangler secret put UPSTREAM_API_KEY
npx wrangler deploy
```

Wrangler prints your live Worker URL, for example:

```text
https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev
```

## 4. Verify deployment

Check health (never leaks secrets):

```bash
curl -s https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev/health
```

Expected response:

```json
{"ok":true,"service":"city-blind-box-walk-ai-proxy","configured":true,"model":"deepseek-chat"}
```

Test a live JSON route completion:

```bash
curl -s -X POST https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev/ \
  -H "Content-Type: application/json" \
  -H "Origin: https://123456azngz-dot.github.io" \
  -d '{"prompt":"Return ONLY JSON: {\"ok\":true}"}'
```

## 5. Wire the Worker into `index.html`

You have three ways to connect the deployed Worker URL to the frontend:

1. **For the public GitHub Pages demo (recommended):** set `V5_DEFAULT_ENDPOINT` in [`../index.html`](../index.html) to your deployed Worker URL, commit, and push:
   ```js
   const V5_DEFAULT_ENDPOINT = "https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev";
   ```
   Also record the actual deployed model name in the root `README.md`.
2. **Per-browser override (for testing without editing code):** open DevTools Console on the page and run:
   ```js
   localStorage.setItem("cbw_ai_endpoint", "https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev");
   location.reload();
   ```
3. **Runtime global:** set `window.CBW_AI_ENDPOINT` before the main script runs.

## Notes on rate limiting & security

- The Worker enforces the walking-route `SYSTEM_PROMPT` server-side and caps prompt length (`MAX_PROMPT_CHARS`, default `6000`) so the proxy cannot be abused as an unrestricted general chatbot.
- The built-in IP rate limiter (`RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_MS`) runs per Worker isolate as a lightweight safeguard. For strict global rate limiting under heavy traffic, add a Cloudflare Rate Limiting Rule in your Cloudflare dashboard.
- Never commit `UPSTREAM_API_KEY` into `wrangler.toml` or `index.html`.
