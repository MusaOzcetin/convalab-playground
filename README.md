# ConvALab Prompt Playground

ConvALab Prompt Playground is a small app for testing how a system prompt changes an LLM-powered chat experience.

Live deployment: [convalab-playground.vercel.app](https://convalab-playground.vercel.app/)

## What it does

- Free mode uses a server-side Gemini API key and enforces quotas.
- BYOK mode lets you bring your own OpenAI, Anthropic, or Google key.
- BYOK keys are saved in browser `sessionStorage` and sent through the server for provider authentication.
- Free-mode quota is tracked with a signed HttpOnly cookie and an IP limit.
- 41 prompt attributes cover Identity, Behavior, and Nonverbal (text). The dialog
  provides category navigation, global search, an enabled-only view, and expandable rows.
- Workbook profiles take precedence over the older settings list. Identical instructions
  appear once: Gender and Humour have three choices, and each emoji setting has two.
  The other 36 profile controls have four choices; Relational Continuity has one preset.
- With no settings enabled, regeneration uses the general default prompt. With any
  enabled, it uses one short introduction followed by only the selected instructions.
- Regeneration assembles enabled instructions locally. Blank custom fields use the
  preset; custom instructions replace its style text. Separate detail fields supply
  the agent name, gender/pronouns, role, persona, user name, background, or preferences
  without replacing the preset. Details apply only to compatible profiles; a custom
  style retains active details. Unchecked attributes add no instruction.
- Interface-only attributes (avatars, typing indicators, and response delays) are
  excluded from prompt settings. Chat streams normally without a display-mode control.
- Memory, recall, continuity, and adaptation use this chat only; Current Events requires
  information in chat. These settings add no persistent storage, training, or browsing.
- Preset definitions include workbook cell references and adaptation notes in
  `src/lib/attribute-catalog.json`.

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

- `KV_REST_API_URL` and `KV_REST_API_TOKEN` - managed by the Vercel Upstash
  integration and preferred when present. Both must be configured together.
- `UPSTASH_REDIS_REST_URL` - enables Upstash-backed IP rate limiting.
- `UPSTASH_REDIS_REST_TOKEN` - enables Upstash-backed IP rate limiting.

The `UPSTASH_*` pair supports standalone databases when the managed pair is absent.

The template file is [`.env.local.example`](.env.local.example).

## Deployment on Vercel

The app is deployed at [convalab-playground.vercel.app](https://convalab-playground.vercel.app/).

To deploy a new environment:

1. Create or connect the Vercel project to this GitHub repo.
2. Add the same environment variables in the Vercel project settings.
3. Let Vercel build the app with `npm run build`.
4. Promote the deployment once the preview looks correct.

### Troubleshooting free chat

The production environment must have `FREE_QUOTA_COOKIE_SECRET` (or the legacy
`NEXTAUTH_SECRET` fallback). Local development uses a development-only fallback,
so a working dev server does not confirm that production is configured. Generate
a random secret with `openssl rand -hex 32`, save it in the Vercel project's
Production environment, and redeploy. Do not commit the value.

If Upstash is configured, both its REST URL and token must belong to an active
database. A DNS failure or a deleted database prevents the IP quota check from
completing. Update the credentials to a reachable database and redeploy.
Configured rate-limit failures return HTTP 503 without issuing a quota cookie;
they do not silently bypass the limit. BYOK does not use these free-mode checks.

Check `/api/quota` first: it should return HTTP 200 with `free.used`, `free.limit`,
and `free.resetAt`. Then send a free chat message and confirm a streamed reply.
The quota endpoint verifies cookie signing, not Gemini or Redis connectivity.

## Operational notes

- Keep `.env.local` out of Git. It is ignored by default.
- Keep `.claude/settings.local.json` out of Git. It is machine-local configuration.
- The browser-side BYOK flow is intentionally stateless on the server.
- BYOK keys are stored in browser `sessionStorage`, but are transmitted to
  `/api/chat` and used server-side to authenticate requests to the selected
  provider. Raw provider errors are not logged because they can contain request
  data or credentials.
- If the Gemini API key is ever exposed, rotate it in Google Cloud and update Vercel.
- The free-mode cookie is signed and HttpOnly, but it is still a convenience control rather than a hard anti-abuse boundary.

## Bring your own key

Choose **Use my API key**, select a provider, and save a key with access to the
model displayed in the dialog. The current models are GPT-4o mini, Claude Haiku
4.5, and Gemini 3.5 Flash-Lite. Free mode also uses Gemini 3.5 Flash-Lite.

**Edit key / provider** changes the saved configuration without resetting the
prompt or conversation. Selecting a different provider clears the draft key so
credentials are not accidentally submitted to another provider. **Clear** removes
the saved key and returns to Free mode. Refreshing clears the conversation and
starts in Free mode; **Use my API key** reactivates the saved tab configuration.

BYOK skips the playground's free quotas; the selected provider's access, usage,
and billing limits still apply. Provider failures are sent as structured stream
errors and shown in the error alert, rather than inserted into assistant replies.
Keys and provider error bodies are never included in the streamed error message.

Google's [deprecation notice](https://aistudio.google.com/docs/deprecations#gemini-2.5-flash-models)
restricts new access to Gemini 2.5 Flash and announces automatic rerouting on
December 1, 2026. The app now requests the tested replacement explicitly.

## Tests

Run the test suite with:

```bash
npm test
```
