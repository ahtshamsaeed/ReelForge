# ReelForge AI

ReelForge AI is a responsive short-form video creation frontend built with Next.js App Router, TypeScript, and Tailwind CSS. Its authenticated workspace contains the dashboard, topic generator, reel studio, video editor, publishing calendar, and settings/analytics screens.

## Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project for authentication and the account-scoped `topics` and `reels` dashboard data
- The optional local FastAPI service and worker for reel rendering

## Run locally

```powershell
cd "D:\Reel Forge\reel-forge"
npm install
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). `.env.local` is ignored by Git; keep your project values there and never add a service-role key to frontend code.

### Supabase authentication and dashboard data

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. In Supabase **Authentication → URL Configuration**, set the local Site URL to `http://localhost:3000` and allow `http://localhost:3000/auth/callback` as a redirect URL. Add your production callback URL before deployment. Enable the Email provider to use signup, login, and password recovery.

The app uses cookie-backed sessions, refreshes them through the Next.js 16 `proxy.ts`, and protects the studio routes. The dashboard reads `public.topics` and `public.reels` through the signed-in user's session; your existing RLS policies remain authoritative, and this app does not create or alter either table. Make sure the `authenticated` role has the required `SELECT` grants and matching RLS policies. Do not grant `anon` access just to make the unauthenticated dashboard query work.

Google, TikTok, and Discord buttons remain unavailable until each OAuth provider is configured in Supabase. Analytics, scheduling, and publishing are not supplied by these tables.

### Start the local API

In a second PowerShell terminal:

```powershell
cd "D:\Reel Forge\reel-forge\backend"
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Keep the API bound to `127.0.0.1`; it is a single-user local development backend and does not include authentication or production network security. Supabase protects the Next.js studio routes but does not authenticate this FastAPI API. SQLite stores data at `backend/data/reelforge.sqlite3`. The health check is [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health); development API docs are at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

### Start the production worker

In another PowerShell terminal, activate the same virtual environment and run:

```powershell
cd "D:\Reel Forge\reel-forge\backend"
.\.venv\Scripts\Activate.ps1
python -m app.worker
```

The worker claims persisted SQLite jobs, reports stage/progress updates, retries transient media-tool timeouts, and requeues interrupted work after a restart. Only one local worker is allowed at a time. Leave the API and worker running while using **Reel Studio → Load sample script → Render one reel**. The resulting MP4 and its script, captions, voice audio, generated scene cards, and metadata are saved under `backend/data/reels/<job-id>/`. Use the job's download link after all quality checks pass.

The current sample pipeline is **Windows-only**: it uses the installed Microsoft David or Zira System.Speech voice, bundled FFmpeg, original generated motion-graphic cards, word-timed subtitles, and an original synthesized ambient audio bed. It needs no cloud key. It uses a manually entered script or the editorial sample; it does **not** perform AI research/scriptwriting, download stock footage, upload local preview media, or publish. No third-party footage is used.

Run backend tests from the `backend` directory:

```powershell
python -m pytest
```

## Routes

| Route | Screen |
| --- | --- |
| `/` | Intro and sign-in/sign-up entry |
| `/login` | Sign in |
| `/signup` | Create account |
| `/auth/callback` | Supabase email-confirmation and recovery callback |
| `/reset-password` | Set a new password from a recovery session |
| `/dashboard` | Main dashboard |
| `/topics` | Topic generator |
| `/create` | Reel creation studio |
| `/editor` | Video editor and preview |
| `/calendar` | Publishing calendar |
| `/settings` | Settings and analytics |

## Current integration status

Implemented: Supabase email signup/login, cookie-backed session refresh, protected studio routes, sign-out and password recovery; the dashboard reads account-scoped `topics` and `reels` rows through existing RLS policies. Also implemented: persistent template settings, a SQLite-backed job queue with progress/retry/restart recovery, a local Windows voice-and-FFmpeg render pipeline, timed captions, original motion graphics and ambient audio, MP4 download, and render quality checks for duration, vertical aspect ratio, H.264/AAC streams, speech audio, subtitle timings, and required assets.

Not implemented: AI topic research or script generation, licensed stock-video retrieval, uploading locally selected media, daily scheduling, email delivery, publishing, or live analytics. OAuth providers are not configured. The current reel uses a manually supplied or editorial sample script and does not claim to be AI-generated. Keep publishing disabled until a separately authorized official integration is implemented.

Saved template data is stored in SQLite; local browser preferences are still only a device preview/cache. Calendar drafts remain page-session state. Backend/provider errors are surfaced rather than reported as success.

## Checks

```powershell
npm run lint
npx tsc --noEmit
npm run build
```

## Implementation phases

1. Foundation, design system, shared navigation, and environment setup.
2. Authentication flows and protected-route/session behavior.
3. Dashboard plus topic discovery and script workflow.
4. Reel creation, voice, captions, and render-job states.
5. Video preview/editor, quality checks, and safe export.
6. Calendar view and local scheduling drafts are implemented; live publishing and job states need the backend.
7. Local profile preferences, FastAPI + SQLite template persistence, Alembic migrations, and explicit job states are implemented.
8. A durable local worker and one Windows end-to-end reel render are implemented; automated topic/script generation, stock media, daily scheduling, email delivery, and authorized publishing remain future phases.
