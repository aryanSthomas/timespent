# ⏱️ TimeSpent — Cross-Browser Time Tracker with AI Summaries

A production-grade system consisting of:
- **Browser Extension** (WXT + Manifest V3) — Chrome, Edge, Firefox, Brave, Opera, Safari
- **Backend API** (FastAPI + PostgreSQL + Celery + AI)
- **Mobile App** (Expo / React Native)

## Architecture

```
extension/ → tracks URLs & time → syncs to backend
backend/   → stores sessions → generates AI summaries nightly
mobile/    → shows dashboard & AI summaries to user
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+, pnpm 9+
- Python 3.12+, uv
- Docker & Docker Compose
- Expo CLI (`npm i -g expo-cli`)

---

## 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env: set DATABASE_URL, SECRET_KEY, GEMINI_API_KEY (or OPENAI_API_KEY)

# Docker (recommended)
docker compose up -d

# Or local dev
uv venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
uv pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

Backend runs at **http://localhost:8000**  
Swagger docs at **http://localhost:8000/docs**

---

## 2. Browser Extension

```bash
cd extension
pnpm install
cp .env.example .env.local
# Set VITE_API_BASE=http://localhost:8000

# Dev mode (Chrome)
pnpm dev

# Dev mode (Firefox)
pnpm dev:firefox

# Production builds
pnpm build          # Chrome/Edge/Brave/Opera
pnpm build:firefox  # Firefox
pnpm build:safari   # Safari (requires Xcode)
pnpm zip            # Package for store submission
```

### Loading in browsers
| Browser | Steps |
|---------|-------|
| Chrome / Edge / Brave / Opera | `chrome://extensions` → Developer mode → Load unpacked → `.output/chrome-mv3` |
| Firefox | `about:debugging` → Load Temporary Add-on → `.output/firefox-mv3/manifest.json` |
| Safari | Run `pnpm build:safari` → Open in Xcode → Enable in Safari settings |

---

## 3. Mobile App

```bash
cd mobile
pnpm install
cp .env.example .env.local
# Set EXPO_PUBLIC_API_BASE=http://YOUR_LOCAL_IP:8000  (not localhost on device)

# Start Expo dev server
pnpm start

# Run on device/emulator
pnpm ios      # requires macOS + Xcode
pnpm android  # requires Android Studio / connected device
```

---

## Environment Variables

### Backend `.env`
| Variable | Description | Required |
|---------|-------------|----------|
| `DATABASE_URL` | PostgreSQL async URL | ✅ |
| `REDIS_URL` | Redis URL for Celery | ✅ |
| `SECRET_KEY` | JWT signing secret (32+ chars) | ✅ |
| `GEMINI_API_KEY` | Google AI Studio API key | Optional |
| `OPENAI_API_KEY` | OpenAI key (fallback) | Optional |
| `CORS_ORIGINS` | Comma-separated allowed origins | Optional |
| `SUMMARY_SCHEDULE_HOUR` | Hour (UTC) for nightly summary | `0` |

### Extension `.env.local`
| Variable | Description |
|---------|-------------|
| `VITE_API_BASE` | Backend URL |
| `VITE_SYNC_INTERVAL_SECONDS` | Default sync interval |

### Mobile `.env.local`
| Variable | Description |
|---------|-------------|
| `EXPO_PUBLIC_API_BASE` | Backend URL (use LAN IP, not localhost) |

---

## AI Summary

Summaries are generated nightly by the Celery beat scheduler. You can also trigger manually:

```bash
curl -X POST http://localhost:8000/api/summary/generate \
  -H "Authorization: Bearer YOUR_JWT" \
  -H "Content-Type: application/json" \
  -d '{"date": "2026-11-28"}'
```

The AI analyzes your browsing sessions and produces a 3-4 paragraph summary including:
- Total time online & peak hours
- Top domains with category classification
- Productivity score (1–10)
- Actionable improvement suggestion

---

## Cross-Browser Notes

- **WXT** handles all Manifest V3 differences between browsers automatically
- **webextension-polyfill** ensures the `browser.*` API works uniformly
- Firefox requires `browser_specific_settings.gecko.id` in manifest (set in `wxt.config.ts`)
- Safari builds need Xcode 15+ and an Apple Developer account for signing

---

## Project Structure

```
timeSpent_anti/
├── extension/           # WXT browser extension
│   ├── entrypoints/     # background, popup, options
│   ├── utils/           # tracker, sync, storage, api, types
│   ├── public/          # extension icons
│   └── wxt.config.ts
├── backend/             # FastAPI server
│   ├── app/
│   │   ├── routers/     # auth, sessions, summary
│   │   └── services/    # ai_summary, scheduler
│   ├── alembic/         # DB migrations
│   ├── Dockerfile
│   └── docker-compose.yml
├── mobile/              # Expo React Native app
│   ├── app/             # Expo Router screens
│   ├── components/      # SummaryCard, DomainBar, SessionItem
│   ├── hooks/           # useAuth, useSummary, useSessions
│   └── services/        # api.ts
└── README.md
```
