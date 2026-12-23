# Optional Self-Hostable AI Proxy Template (Cloudflare Worker)

> **Not required to run City Blind-Box Walk.** By default, the app runs in `LOCAL_FIRST` mode with zero API keys, zero Workers, and zero AI services. The author does **not** deploy or fund a public instance of this Worker. This folder is kept solely as an optional, dependency-free extension template for developers who choose to self-host an external AI proxy with their own API key.

This folder contains a dependency-free Cloudflare Worker proxy for **City Blind-Box Walk**. If you self-host it, it keeps your upstream OpenAI-compatible API key in Cloudflare Worker secrets (never in `index.html`) and exposes a CORS-enabled endpoint.

## 1. Prerequisites

- A free [Cloudflare Workers](https://workers.cloudflare.com/) account
- Node.js 18+ (`npx wrangler` works without installing project dependencies)
- An API key for any OpenAI-compatible Chat Completions provider (e.g. DeepSeek, Zhipu GLM, OpenAI, OpenRouter) — you cover your own API costs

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

## 5. Optional: connect your self-hosted Worker to `index.html`

`index.html` ships with **no default Worker URL** and keeps AI Enhancement **OFF** by default. To test or use your own self-hosted endpoint:

1. **Per-browser override (no code edits needed):** open DevTools Console on the page and run:
   ```js
   localStorage.setItem("cbw_ai_endpoint", "https://city-blind-box-walk-ai-proxy.<your-subdomain>.workers.dev");
   location.reload();
   ```
   Then open **AI Enhancement & BYOK** on the home screen and toggle **Enable AI Enhancement** ON.
2. **Runtime global:** define `window.CBW_AI_ENDPOINT = "https://..."` before the main script runs (and toggle **Enable AI Enhancement** ON).

## Notes on rate limiting & security

- The Worker enforces the walking-route `SYSTEM_PROMPT` server-side and caps prompt length (`MAX_PROMPT_CHARS`, default `6000`) so the proxy cannot be abused as an unrestricted general chatbot.
- The built-in IP rate limiter (`RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_MS`) runs per Worker isolate as a lightweight safeguard. For strict global rate limiting under heavy traffic, add a Cloudflare Rate Limiting Rule in your Cloudflare dashboard.
- Never commit `UPSTREAM_API_KEY` into `wrangler.toml` or `index.html`.
