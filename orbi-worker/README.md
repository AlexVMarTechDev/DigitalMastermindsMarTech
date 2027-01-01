# Hermi: homepage agent for dmmkt.tech

Hermi greets visitors, helps them find the services that fit their industry, gives a pre-scope price range, and sends leads to HubSpot. It's also a live demo of what DMM sells: a branded AI agent that can chat and speak.

There are two parts:

| Part | Where | What it does |
|---|---|---|
| Widget | `/assets/orbi/orbi.js`, `/assets/orbi/orbi.css` (site root) | Chat panel and animated SVG Hermi, docked bottom-right on every page. Loads after the page finishes loading. |
| Worker | `orbi-worker/` (this folder) | Cloudflare Worker at `www.dmmkt.tech/api/orbi/*`. Calls Claude, ElevenLabs and HubSpot. All API keys live here, never in the browser. |

If the Worker isn't deployed, the widget stays hidden, so the site is safe to ship before the Worker is live.

## How it works

```
Browser (orbi.js)                       Worker (/api/orbi/*)                    Services
  open chat ── Turnstile check ──▶ POST /session  ── verify ──────────────▶ Cloudflare Turnstile
            ◀── signed session token (2 h)
  message ───────────────────────▶ POST /chat     ── stream ──────────────▶ Claude API
            ◀── text streamed as server-sent events, with [tags]
  voice on: each sentence ───────▶ POST /tts      ── with timestamps ─────▶ ElevenLabs
            ◀── audio + per-character timing (lip-sync)
  visitor speaks ────────────────▶ POST /stt      ── audio, not stored ───▶ ElevenLabs Scribe
            ◀── text, sent on to /chat
  form + consent ────────────────▶ POST /lead     ── summary, contact, note ▶ Claude, HubSpot
                                   POST /event    ── analytics ───────────▶ D1 (optional)
```

### Tags

Claude adds short tags to its replies. The widget acts on them and strips them before the text is shown or spoken:

| Tag | Widget action |
|---|---|
| `[wave]` | Hermi waves. |
| `[vertical:med-spas]` | Remembers the industry. Uses the HubSpot `dmm_vertical` values: `med-spas`, `health-wellness`, `real-estate`, `architects`, `construction`, `franchises`, `cpas`, `law-firms`, `other`. |
| `[estimate:growth]` | Shows an estimate card (`foundation`, `growth` or `full`) with the range from `src/pricing.js`. |
| `[point:calculator]` | Hermi points at the element marked `data-orbi-target="calculator"` and highlights it; a button to the calculator also appears. |
| `[lead-form]` | Shows the contact form with a consent checkbox. Nothing is saved without the box ticked. |
| `[book]` | Shows the HubSpot booking button. |
| `[call]` | Shows a "Call us" button. The number is never displayed, and any phone number in a reply is replaced before it's shown or spoken. |

### Speaking with Hermi

"Talk with me" shows a short notice, and the microphone opens only after the visitor taps **Start talking**. Hermi listens until the visitor pauses, turns the speech into text (`/stt`), answers out loud, then listens again. The microphone is released while Hermi thinks and speaks, after 12 seconds of silence, and when the visitor taps End, closes the chat or leaves the tab. Audio is never stored by the site or the Worker. ElevenLabs processes it under your account's data settings.

Listening needs `ELEVENLABS_API_KEY`, even when VoiceStudio does the speaking. If the key is restricted, give it **Speech to Text** access. Without the key, or in browsers that can't record, "Talk with me" turns on spoken answers only.

### Avatar states

Idle (slow orbit, wing flutter, blinking), listening (visitor typing), thinking (orbit speeds up), talking (mouth moves), pointing and waving. The mouth has six shapes. With voice on they follow ElevenLabs character timing, falling back to audio loudness; with voice off they follow the text as it streams. With `prefers-reduced-motion`, Hermi stays still. Voice is off until the visitor taps "Talk with me".

## Setup

You need Node 18+, a Cloudflare account with `dmmkt.tech` on it, and `npm install` in this folder.

1. **Secrets** (run each, then paste the value):
   ```
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler secret put HUBSPOT_TOKEN        # private app: crm.objects.contacts.read + write
   npx wrangler secret put SESSION_SECRET       # any long random string
   npx wrangler secret put TURNSTILE_SECRET     # from Cloudflare Turnstile
   npx wrangler secret put ELEVENLABS_API_KEY   # phase 2: voice
   ```
2. **Turnstile:** in the Cloudflare dashboard, create a Turnstile widget for `www.dmmkt.tech` (Managed mode). Put the site key in `TURNSTILE_SITE_KEY` in `wrangler.toml` and the secret in `TURNSTILE_SECRET`.
3. **Voice:** Hermi can speak through VoiceStudio (your fork: github.com/AlexVMarTechDev/VoiceStudioDMM), ElevenLabs, or both. With both, VoiceStudio is tried first and ElevenLabs takes over if your VoiceStudio server is down or slow (8 seconds). Voice turns on once either is configured. See **Voice with VoiceStudio** below.
4. **Deploy:** `npm run deploy`. The route `www.dmmkt.tech/api/orbi/*` is in `wrangler.toml`.
5. **Check:** open the site, tap Hermi, and have a conversation. Submit the form with a test email and confirm the contact and note appear in HubSpot.

### Voice with VoiceStudio

VoiceStudio runs on your own hardware and offers an ElevenLabs-compatible API, including the per-character timings Hermi uses for lip-sync. Hermi calls it the same way it calls ElevenLabs.

1. **Run it on a server, not a laptop.** Hermi needs it online around the clock. Use the Docker image from the fork's `docs/production-private-api.md` (pin an exact version tag), ideally on a machine with an NVIDIA GPU so replies aren't slow. Set `OMNIVOICE_API_KEY` to a long random key.
2. **Make it reachable over HTTPS without opening a port**, for example with a Cloudflare Tunnel to `https://voice.dmmkt.tech`. Keep the API key on: without it anyone could use your server.
3. **Create Hermi's voice** in the VoiceStudio app (voice design or cloning), then find its id with `GET https://voice.dmmkt.tech/elevenlabs/v1/voices`. VoiceStudio can't use ElevenLabs voice ids; it uses its own profile ids.
4. **Configure Hermi:**
   ```
   # wrangler.toml [vars]
   VOICESTUDIO_URL = "https://voice.dmmkt.tech/elevenlabs"
   VOICESTUDIO_VOICE_ID = "<profile id>"
   # secret
   npx wrangler secret put VOICESTUDIO_API_KEY      # the server's OMNIVOICE_API_KEY
   ```
5. **Backup:** also set `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` (the boy voice) so Hermi keeps talking if the server goes offline.

VoiceStudio is licensed under AGPL-3.0 and adds an AI watermark to its audio. Calling it unmodified over its API is straightforward; if you change its code and serve it to others, the license requires you to share those changes.

### Optional

- **Edit the knowledge base without a deploy:** create a KV namespace, uncomment `ORBI_KV` in `wrangler.toml`, and store a full replacement prompt under the key `system_prompt`. The built-in prompt is in `src/knowledge.js`; copy it as a starting point.
- **Conversation logs and analytics (phase 3):** `npx wrangler d1 create orbi`, paste the ID into the `ORBI_DB` block in `wrangler.toml`, then `npx wrangler d1 execute orbi --remote --file=schema.sql`. A daily job deletes transcripts 12 months after the last message, to match the Privacy Policy.
- **Estimated tier on the contact record:** create a contact property in HubSpot and set its internal name in `HUBSPOT_TIER_PROPERTY`. The tier is always in the note either way.
- **Open Hermi automatically on vertical pages:** set `AUTO_OPEN_VERTICAL_PAGES = "true"`. By default Hermi shows a short prompt bubble and waits for a click.
- **Model:** `CLAUDE_MODEL` (default `claude-sonnet-5-5`, chosen for cost; `claude-opus-5-5` is the stronger, pricier option) and `CLAUDE_EFFORT` (default `low`, which keeps replies quick for chat).

## Phone receptionist

ElevenLabs answers the phone. This Worker gives the receptionist open times, books in HubSpot, and files each finished call in the client portal (Messages).

1. `npm run phone-prompt -- Ava` prints her first line, instructions and the fields to collect. Create an agent in ElevenLabs with them.
2. Add two webhook tools, both POST, with the header `X-Phone-Key` set to the `PHONE_TOOL_KEY` secret: `get_open_times` at `/api/orbi/phone/times` (no fields) and `book_meeting` at `/api/orbi/phone/book` (`first_name`, `last_name`, `email`, `start`).
3. Add a post-call transcription webhook to `https://dmmkt.tech/api/orbi/phone/call` and save its secret as `ELEVENLABS_WEBHOOK_SECRET`.
4. In the portal, open the client, Messages, Connect a phone agent, and paste the agent's id. Calls from an agent that isn't connected are not kept.
5. Import the Twilio number in ElevenLabs and assign the agent.

The HubSpot private app also needs `scheduler.meetings.meeting-link.read`. Calls are deleted after 12 months. Don't connect a clinic's line until the agreements for patient information are signed.

## Settings

| Name | Type | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | secret | Claude API |
| `HUBSPOT_TOKEN` | secret | HubSpot private app token |
| `SESSION_SECRET` | secret | Signs session tokens |
| `TURNSTILE_SECRET` | secret | Turnstile server check. Without it, sessions are refused unless `ALLOW_NO_TURNSTILE="true"` (local development only). |
| `VOICESTUDIO_URL` | var | Your VoiceStudio server's ElevenLabs-compatible API, ending in `/elevenlabs` |
| `VOICESTUDIO_VOICE_ID` | var | Hermi's voice profile id in VoiceStudio |
| `VOICESTUDIO_API_KEY` | secret | The server's `OMNIVOICE_API_KEY` |
| `VOICESTUDIO_TIMEOUT_MS` | var | How long to wait before using the backup (default 8000) |
| `ELEVENLABS_API_KEY` | secret | ElevenLabs voice (main voice, or backup to VoiceStudio) |
| `ELEVENLABS_VOICE_ID` | var | The ElevenLabs voice id (the boy voice) |
| `ELEVENLABS_MODEL` | var | Default `eleven_flash_v2_5` (low latency) |
| `ELEVENLABS_STT_MODEL` | var | Speech-to-text model, default `scribe_v2` |
| `TURNSTILE_SITE_KEY` | var | Public Turnstile key, sent to the widget |
| `ALLOWED_ORIGINS` | var | Comma-separated origins allowed to call the API |
| `BOOKING_URL` | var | Default HubSpot meetings link |
| `ANTHROPIC_BASE_URL` | var | Optional, for example a Cloudflare AI Gateway URL |

Rate limits (per minute): 60 requests per IP, 12 chat messages, 40 voice clips, 20 spoken messages and 3 lead submissions per session. Change them in `wrangler.toml`.

## Pricing shown by Hermi

`src/pricing.js` holds the tiers, using the same figures as the calculator (`customer-calculator.html`). Each range runs from AI agents only to AI agents plus digital marketing, with the calculator's industry multipliers (Health & Wellness x0.95, Law Firms x1.1, Franchises x1.2). Hermi presents them as starting price points, tailored after the diagnosis. When prices change, update both files.

## Tests

```
npm test          # unit and route tests (no network)
npm run check     # bundles the Worker without deploying
```

## Build phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Text chat Worker, system prompt, HubSpot lead capture, Hermi with idle and talking animation | Built |
| 2 | Voice with lip-sync (VoiceStudio, with ElevenLabs as backup), gesture tags, calculator pre-scoping | Built; needs the voice server or ElevenLabs key and voice id |
| 3 | Vectorize retrieval, D1 analytics, transcripts and scores to HubSpot | D1 logging, transcripts and fit scores built. Vectorize retrieval not started: the knowledge base fits in the cached system prompt today; add retrieval once blog and FAQ content outgrows it. |
