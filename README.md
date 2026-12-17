# HealthMate AI

A voice health and productivity assistant: water, screen time, eye breaks, activity, sleep, meals, reminders and insights, with an assistant that understands English and Tamil and runs on a local model.

It is a wellness tool, not a medical device. It does not diagnose anything.

| Folder | What it is |
|---|---|
| `backend/` | Express + TypeScript REST API, WebSocket push, reminder scheduler, MongoDB (Mongoose) |
| `frontend/` | Next.js (App Router) web app |
| `desktop/` | Electron companion: opt-in screen time monitoring and desktop notifications |

## Requirements

- Node.js 22.12 or newer (developed on Node 24)
- [Ollama](https://ollama.com) for open-ended assistant questions (optional, see below)
- MongoDB is **not** required for development. If `MONGODB_URI` is empty, the API runs an embedded MongoDB and keeps its data in `backend/.data/db`. The first run downloads the MongoDB binary once, which is several hundred megabytes.

## Quick start

```bash
npm install
npm run seed     # demo account with two weeks of sample data
npm run dev      # API on :4000, web app on :3000
```

Open http://localhost:3000 and sign in with `demo@healthmate.local` / `Demo@12345`, or register your own account.

- API documentation (Swagger): http://localhost:4000/api/docs
- Health check: http://localhost:4000/health

Without SMTP configured, email verification and password reset links are printed in the API terminal (development only).

No `.env` files are needed to start. To change settings, copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`; every variable is documented there.

## The assistant and the model

Common requests (logging water, asking today's totals, creating reminders) are matched by rules and work without any model. Anything that changes your data is shown to you first and saved only after you confirm. Open-ended questions and written summaries go to the model.

Get a free key at https://console.groq.com/keys, then set `GROQ_API_KEY` in `backend/.env`:

```ini
AI_PROVIDER=groq
AI_MODEL=qwen/qwen3.8-27b
AI_TIMEOUT_MS=30000
GROQ_API_KEY=your_groq_key_here
```

Small models answer less reliably. A written insight summary that does not match your recorded numbers is discarded, so with a small model you will often see only the calculated insights.

To use Ollama instead of Groq, set `AI_PROVIDER=ollama`, `OLLAMA_URL` and `AI_MODEL` (for example `qwen3:1.7b`), and pull the model with `ollama pull qwen3:1.7b`.

To use any OpenAI-compatible server instead, set `AI_PROVIDER=openai`, `OPENAI_BASE_URL`, `OPENAI_API_KEY` and `AI_MODEL`. Model credentials stay on the server.

### Voice

- **Speaking replies** uses the browser's speech synthesis. A Tamil voice has to be installed in your operating system.
- **Listening** uses the browser's speech recognition (Chrome or Edge). The browser vendor may process that audio on its servers.
- **Whisper** is the alternative, and the only option in the desktop app. Point `WHISPER_URL` at a server that offers `POST /v1/audio/transcriptions`. Audio is passed through and not stored.

## Desktop app

With `npm run dev` running, start it in a second terminal:

```bash
npm run dev:desktop
```

Sign in, open **Settings → Desktop**, and connect the computer. Monitoring is off until you turn it on and accept the system dialog. It records active time, idle time and, if you also allow it, the name of the application in focus. It never records keystrokes, window titles, message content or screenshots. You can turn it off from the tray icon.

If Electron reports that it failed to install (some npm versions block install scripts), run:

```bash
node node_modules/electron/install.js
```

`npm run package -w desktop` builds an installer into `desktop/release`. The app connects to `localhost` unless `HEALTHMATE_WEB_URL` and `HEALTHMATE_API_URL` are set, so change the defaults in `desktop/src/main.ts` before packaging for a hosted server.

## Checks

```bash
npm test          # backend and desktop tests
npm run typecheck
npm run build
```

The backend tests use their own temporary database.

## Deployment

The pieces: the web app on Vercel (or any Node host), the API as a long-running process on AWS EC2 or ECS, and MongoDB Atlas. The API cannot run as serverless functions because it holds WebSocket connections and runs the reminder scheduler.

### API

```bash
docker build -f backend/Dockerfile -t healthmate-api .
docker run -d -p 4000:4000 --env-file api.env healthmate-api
```

`api.env` needs at least:

```ini
MONGODB_URI=mongodb+srv://...
JWT_SECRET=<48 random bytes, hex>
WEB_ORIGIN=https://your-app.example.com
TRUST_PROXY=1
SMTP_URL=smtp://user:pass@smtp.example.com:587
MAIL_FROM=HealthMate AI <no-reply@your-domain.example>
```

- Put it behind HTTPS (load balancer, Caddy or nginx) that forwards WebSocket upgrades on `/ws`. Production cookies require HTTPS.
- `TRUST_PROXY` is the number of reverse proxies in front of the API. Requests forwarded by the web app pass through one more proxy than direct ones. Too low a number makes users share a rate limit; too high a number lets a caller fake its address to get around it.
- Without `SMTP_URL`, no verification or reset email is sent in production.
- For more than one API instance, set `REDIS_URL`. It moves scheduling to BullMQ and shares live notifications between instances. Rate limits stay per instance.
- Keep MongoDB, Redis and Ollama on a private network. A hosted API cannot reach an Ollama running on your own computer; run the model on a host the API can reach privately.

### Web app

Set the project's root directory to `frontend` and add:

```ini
BACKEND_URL=https://api.example.com
NEXT_PUBLIC_WS_URL=wss://api.example.com/ws
```

The browser calls `/api/v1` on the web app's own address and Next.js forwards it, so the sign-in cookie stays first-party. Hosting platforms limit how long a forwarded request may take, which can cut off slow model answers.

## Privacy

- Passwords are hashed. Access tokens last 15 minutes; refresh tokens are rotated and kept in an HTTP-only cookie.
- Every record belongs to one account and every query is scoped to it.
- **Settings → Privacy** controls monitoring consent, conversation history and how long tracking records are kept, and offers a data export.
- You can delete your account and its data from the app.
- Microphone recordings are never stored.

## Limits of this version

- Browser notifications arrive only while a HealthMate tab is open. The desktop app delivers them with the browser closed.
- Posture and steps are not detected. Sitting time is an estimate from recorded activity, and steps are entered by hand.
- The interface text is English. Tamil covers the assistant and reminder messages.
- Not yet verified: live microphone input, Whisper, Redis/BullMQ, SMTP delivery, the Docker image, desktop installers, cloud deployment, macOS and Linux.
