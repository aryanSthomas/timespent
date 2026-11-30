# TimeSpent Backend

> FastAPI + PostgreSQL + Redis + Celery backend for the **TimeSpent** browser time-tracking extension.

---

## Table of Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Quick Start (Docker)](#quick-start-docker)
- [Local Development Setup](#local-development-setup)
- [Environment Variables](#environment-variables)
- [Database Migrations](#database-migrations)
- [API Reference](#api-reference)
- [AI Summary Service](#ai-summary-service)
- [Celery Tasks](#celery-tasks)
- [Production Deployment](#production-deployment)

---

## Architecture

```
backend/
├── app/
│   ├── main.py          # FastAPI app factory + CORS + router registration
│   ├── config.py        # Pydantic settings (reads .env)
│   ├── database.py      # Async SQLAlchemy engine + session factory
│   ├── models.py        # ORM models: User, Session, DailySummary
│   ├── schemas.py       # Pydantic v2 request/response schemas
│   ├── auth.py          # JWT creation/verification + bcrypt hashing
│   ├── tasks.py         # Celery task definitions
│   ├── routers/
│   │   ├── auth.py      # POST /auth/register, POST /auth/login, GET /auth/me
│   │   ├── sessions.py  # POST /api/sync, GET /api/sessions
│   │   └── summary.py   # GET /api/summary/daily, POST /api/summary/generate
│   └── services/
│       ├── ai_summary.py  # Gemini 2.0 Flash → OpenAI GPT-4o-mini → fallback
│       └── scheduler.py   # APScheduler nightly job
├── alembic/             # Database migrations
├── celery_worker.py     # Celery worker entry point
├── Dockerfile           # Multi-stage production image
├── docker-compose.yml   # api + postgres + redis + celery-worker + celery-beat
└── .env.example         # Environment variable reference
```

---

## Prerequisites

| Tool | Minimum Version |
|------|----------------|
| Python | 3.12 |
| Docker + Docker Compose | 24.x / v2 |
| PostgreSQL | 15 (or use Docker) |
| Redis | 7 (or use Docker) |

---

## Quick Start (Docker)

```bash
cd backend

# 1. Copy and configure environment
cp .env.example .env
# Edit .env — set SECRET_KEY, GEMINI_API_KEY, etc.

# 2. Build and start all services
docker compose up --build -d

# 3. Apply database migrations
docker compose exec api alembic upgrade head

# 4. Verify
curl http://localhost:8000/health
# → {"status":"ok","version":"0.1.0"}
```

The API is now available at **http://localhost:8000**  
Interactive docs: **http://localhost:8000/docs**

---

## Local Development Setup

### Using uv (recommended)

```bash
cd backend

# Create virtual environment and install dependencies
uv venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
uv pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env as needed

# Start PostgreSQL and Redis (via Docker)
docker compose up postgres redis -d

# Apply migrations
alembic upgrade head

# Run the API with hot-reload
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Using pip

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://...` | Async PostgreSQL connection string |
| `SECRET_KEY` | *(must change)* | JWT signing secret — generate with `openssl rand -hex 32` |
| `ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | Token lifetime (7 days) |
| `CORS_ORIGINS_STR` | `http://localhost:3000,...` | Comma-separated allowed origins |
| `GEMINI_API_KEY` | *(empty)* | Google Gemini API key |
| `OPENAI_API_KEY` | *(empty)* | OpenAI API key (fallback) |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection URL |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Celery message broker |
| `CELERY_RESULT_BACKEND` | `redis://localhost:6379/1` | Celery result storage |
| `NIGHTLY_SUMMARY_HOUR` | `0` | Hour (UTC) for nightly summary job |
| `NIGHTLY_SUMMARY_MINUTE` | `5` | Minute (UTC) for nightly summary job |
| `ENVIRONMENT` | `development` | `development` or `production` |

---

## Database Migrations

```bash
# Generate a new migration (auto-detect model changes)
alembic revision --autogenerate -m "describe your change"

# Apply all pending migrations
alembic upgrade head

# Downgrade one step
alembic downgrade -1

# Show current revision
alembic current

# Show migration history
alembic history --verbose
```

> **Note:** The app creates tables automatically on startup in development  
> (`Base.metadata.create_all`). In production, always use Alembic migrations.

---

## API Reference

### Authentication

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `POST` | `/auth/register` | Create a new user account | — |
| `POST` | `/auth/login` | Authenticate and get JWT | — |
| `GET`  | `/auth/me` | Get current user profile | Bearer |

#### Register

```bash
curl -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"securepass","timezone":"America/New_York"}'
```

#### Login

```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"securepass"}'
# Returns: {"user":{...},"token":{"access_token":"eyJ...","token_type":"bearer","expires_in":604800}}
```

---

### Sessions

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `POST` | `/api/sync` | Sync browser sessions from extension | Bearer |
| `GET`  | `/api/sessions` | List sessions (paginated, filterable) | Bearer |

#### Sync Sessions

```bash
curl -X POST http://localhost:8000/api/sync \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "sessions": [
      {
        "domain": "github.com",
        "url": "https://github.com/user/repo",
        "duration_seconds": 1800,
        "started_at": "2024-01-15T09:00:00Z",
        "ended_at": "2024-01-15T09:30:00Z",
        "device_id": "chrome-ext-abc123"
      }
    ]
  }'
```

#### List Sessions (with filters)

```bash
curl "http://localhost:8000/api/sessions?limit=50&domain=github.com&date_from=2024-01-15T00:00:00Z" \
  -H "Authorization: Bearer <token>"
```

---

### Summaries

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `GET`  | `/api/summary/daily?date=YYYY-MM-DD` | Get or generate daily summary | Bearer |
| `POST` | `/api/summary/generate` | Force-generate a summary | Bearer |

#### Get Daily Summary

```bash
curl "http://localhost:8000/api/summary/daily?date=2024-01-15" \
  -H "Authorization: Bearer <token>"
```

#### Force Regenerate

```bash
curl -X POST http://localhost:8000/api/summary/generate \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"date":"2024-01-15","force":true}'
```

---

## AI Summary Service

The AI summary pipeline in `app/services/ai_summary.py` works as follows:

1. **Google Gemini 2.0 Flash** — used if `GEMINI_API_KEY` is set  
2. **OpenAI GPT-4o-mini** — fallback if `OPENAI_API_KEY` is set  
3. **Plain-text summary** — always available even without API keys

The prompt instructs the AI to produce a 3-4 paragraph summary covering:
- Total time online and peak usage hours
- Top domains with category breakdown (work / social / entertainment / news)
- Productivity score out of 10
- One actionable improvement suggestion

---

## Celery Tasks

### Running the Worker

```bash
# Worker
celery -A celery_worker.celery_app worker --loglevel=info

# Beat scheduler (nightly summaries via cron)
celery -A celery_worker.celery_app beat --loglevel=info

# Flower monitoring UI (optional)
pip install flower
celery -A celery_worker.celery_app flower --port=5555
```

### Available Tasks

| Task name | Description |
|-----------|-------------|
| `app.tasks.generate_daily_summary_for_user` | Generate summary for one user+date |
| `app.tasks.generate_nightly_summaries` | Enqueue all users for yesterday (Celery Beat) |

---

## Production Deployment

### Docker Compose

```bash
# Build production images
docker compose build

# Start all services detached
docker compose up -d

# Run migrations
docker compose exec api alembic upgrade head

# Monitor logs
docker compose logs -f api
docker compose logs -f celery-worker
```

### Checklist before going live

- [ ] Set a strong `SECRET_KEY` (`openssl rand -hex 32`)
- [ ] Set `ENVIRONMENT=production`
- [ ] Set at least one AI key (`GEMINI_API_KEY` or `OPENAI_API_KEY`)
- [ ] Use a managed PostgreSQL instance (not the Docker one) for durability
- [ ] Use a managed Redis instance for reliability
- [ ] Set `CORS_ORIGINS_STR` to your extension's exact `chrome-extension://` ID
- [ ] Run `alembic upgrade head` before deploying new versions
- [ ] Set up log aggregation (Loki, CloudWatch, etc.)
- [ ] Configure a reverse proxy (nginx / Caddy / Cloud Load Balancer) for TLS

---

## License

MIT
