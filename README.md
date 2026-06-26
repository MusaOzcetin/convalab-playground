# ConvALab Prompt Playground

ConvALab Prompt Playground is a small app for testing how a system prompt changes an LLM-powered chat experience.

Live deployment: [convalab-playground.vercel.app](https://convalab-playground.vercel.app/)

## What it does

- Free mode uses a server-side Gemini API key and enforces quotas.
- BYOK mode lets you bring your own OpenAI, Anthropic, or Google key.
- BYOK keys stay in `sessionStorage` in the browser tab only.
- Free-mode quota is tracked with a signed HttpOnly cookie and an IP limit.

## Local development

Requirements:

- Node.js 20.9+

Set up the environment:

```bash
cp .env.local.example .env.local
```

Install and run:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables

Required for free mode:

- `GOOGLE_GENERATIVE_AI_API_KEY` - Gemini API key used on the server.
- `FREE_QUOTA_COOKIE_SECRET` - secret used to sign the free-mode quota cookie.

Optional:

- `UPSTASH_REDIS_REST_URL` - enables Upstash-backed IP rate limiting.
- `UPSTASH_REDIS_REST_TOKEN` - enables Upstash-backed IP rate limiting.

The template file is [`.env.local.example`](.env.local.example).

## Deployment on Vercel

The app is deployed at [convalab-playground.vercel.app](https://convalab-playground.vercel.app/).

To deploy a new environment:

1. Create or connect the Vercel project to this GitHub repo.
2. Add the same environment variables in the Vercel project settings.
3. Let Vercel build the app with `npm run build`.
4. Promote the deployment once the preview looks correct.

## Operational notes

- Keep `.env.local` out of Git. It is ignored by default.
- Keep `.claude/settings.local.json` out of Git. It is machine-local configuration.
- The browser-side BYOK flow is intentionally stateless on the server.
- If the Gemini API key is ever exposed, rotate it in Google Cloud and update Vercel.
- The free-mode cookie is signed and HttpOnly, but it is still a convenience control rather than a hard anti-abuse boundary.

## Tests

Run the test suite with:

```bash
npm test
```
