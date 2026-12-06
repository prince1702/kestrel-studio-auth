# Kestrel AI — Hybrid AI Provider Implementation Log

This document summarizes the hybrid AI provider architecture implemented for **Kestrel AI** while preserving the existing Aura UI without any visual changes.

## Overview

Kestrel AI now supports three provider modes via a modular backend architecture:

1. **OpenAI Cloud Provider (`openai`)** — Uses `AsyncOpenAI` for cloud chat completions and streaming.
2. **Ollama Local Provider (`ollama`)** — Uses `httpx.AsyncClient` to communicate with a local Ollama server (`/api/tags` and `/api/chat`).
3. **Automatic Provider Selection (`auto`)** — Evaluates providers in configured priority order (`AI_AUTO_PRIORITY`, default `openai,ollama`), selects the first available provider, and explicitly reports `selected_provider`, `actual_provider`, `fallback_used`, and `fallback_reason`.

---
  
## Backend Changes (`backend/`)

### 1. Configuration & Environment Variables
- [config.py](backend/app/core/config.py), [backend/.env.example](backend/.env.example), and `backend/.env`:
  - `AI_PROVIDER` (`auto` | `openai` | `ollama`, default `auto`)
  - `AI_AUTO_PRIORITY` (default `openai,ollama`)
  - `AURA_SYSTEM_PROMPT`
  - `OPENAI_API_KEY`, `OPENAI_MODEL` (`gpt-4o-mini`), `OPENAI_ALLOWED_MODELS`, `OPENAI_TIMEOUT_SECONDS` (`30.0`), `OPENAI_MAX_TOKENS` (`1024`)
  - `OLLAMA_BASE_URL` (`http://localhost:11434`), `OLLAMA_MODEL` (`llama3.2`), `OLLAMA_TIMEOUT_SECONDS` (`60.0`)

### 2. Modular Provider Architecture
- **Shared Interface:** [base.py](backend/app/services/providers/base.py)
  - Defines `AIProvider` (`resolve_model`, `check_availability`, `complete`, `stream`) and `ProviderAvailability`.
- **OpenAI Provider:** [openai_provider.py](backend/app/services/providers/openai_provider.py)
  - Validates `OPENAI_API_KEY` and allowed model names (`invalid_model`, `ai_not_configured`).
  - Maps timeouts, auth errors, rate limits, and upstream failures to structured `AppError` responses (`ai_timeout`, `ai_auth_error`, `ai_rate_limited`, `ai_upstream_error`).
- **Ollama Provider:** [ollama_provider.py](backend/app/services/providers/ollama_provider.py)
  - Checks local server reachability and installed models via `GET /api/tags` (matching exact or `:latest` tags).
  - Supports non-streaming and NDJSON streaming via `POST /api/chat` with clear errors (`ollama_unavailable`, `ollama_model_not_found`, `ollama_timeout`, `ollama_error`).
- **Provider Router:** [router.py](backend/app/services/providers/router.py)
  - `ProviderRouter.resolve()` enforces explicit provider selection (no silent switching) and transparent `auto` fallback with `fallback_reason`.
  - `ProviderRouter.get_status()` aggregates availability and local model lists for both providers.

### 3. Orchestration, Schemas & Endpoints
- [ai_service.py](backend/app/services/ai_service.py) — Coordinates `get_providers_status`, `resolve_chat_provider`, `complete_chat`, and `stream_chat_events`.
- [schemas/chat.py](backend/app/schemas/chat.py) — Defines `ChatRequest`, `ChatResponse`, `ProviderStatusItem`, and `ProvidersStatusResponse`.
- [routes/chat.py](backend/app/api/routes/chat.py):
  - `GET /api/v1/chat/providers` — Reports OpenAI and Ollama availability and installed local models.
  - `POST /api/v1/chat` — Non-streaming chat completion returning `selected_provider`, `actual_provider`, `fallback_used`, and `fallback_reason`.
  - `POST /api/v1/chat/stream` — SSE endpoint (`text/event-stream`) emitting `event: meta`, `event: delta`, `event: done`, and `event: error`.

---

## Frontend Changes (`frontend/`)

- [api.ts](frontend/src/lib/api.ts) — Added `StreamMeta`, `ProviderChoice`, and SSE `event: meta` / `event: done` parsing in `streamChatMessage()`.
- [page.tsx](frontend/src/app/page.tsx) — Updated `sendUserMessage` to display `[selectedProvider -> actualProvider (model)]` (and any `fallbackReason`) inside the existing message bubble text without changing any JSX layout, CSS classes, animations, or visual components.

---

## Verification

- **Backend Tests ([test_chat.py](backend/tests/test_chat.py), [test_health.py](backend/tests/test_health.py)):**
  - `pytest -v` passed all **10 tests** (`10 passed`).
- **Frontend Checks (`frontend/`):**
  - `npm run lint` passed with **0 errors**.
  - `npm run build` passed for `/` and `/signin`.
- **Local Servers:**
  - Frontend: `http://localhost:3000`
  - Backend API & Swagger Docs: `http://localhost:8000/docs`
