# Kestrel AI

Kestrel AI is an AI chatbot platform with internet surfing and browser automation capabilities. This repository contains the clean monorepo foundation with a **Next.js + TypeScript + Tailwind CSS + shadcn/ui** frontend and a **Python FastAPI + MongoDB Atlas** backend.

## Architecture

```text
.
├── backend/                 # Python FastAPI service
│   ├── app/
│   │   ├── api/routes/      # Versioned REST endpoints (/api/v1/*)
│   │   ├── core/            # Config, structured logging, exception handlers
│   │   ├── db/              # Async MongoDB Atlas client (Motor)
│   │   ├── schemas/         # Pydantic v2 request/response models
│   │   └── main.py          # FastAPI app, CORS, request ID middleware
│   ├── tests/               # Pytest smoke tests
│   ├── .env.example
│   └── requirements.txt
└── frontend/                # Next.js (App Router) + TypeScript + Tailwind + shadcn/ui
    ├── src/
    │   ├── app/             # Pages and global styles
    │   ├── components/ui/   # shadcn/ui components
    │   └── lib/             # Typed API client and utilities
    ├── .env.example
    └── package.json
```

## Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.11+
- **MongoDB Atlas** cluster URI (optional for initial boot; required for persistence)

## 1. Backend Setup (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Configure `backend/.env` (copy from `backend/.env.example`):

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=kestrel_ai
CORS_ORIGINS=http://localhost:3000
```

Run the FastAPI server:

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- API root: http://localhost:8000
- Interactive docs (Swagger): http://localhost:8000/docs
- Health check: http://localhost:8000/api/v1/health

Run backend tests:

```powershell
pytest
```

## 2. Frontend Setup (`frontend/`)

```powershell
cd frontend
npm install
```

Configure `frontend/.env.local` (copy from `frontend/.env.example`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Run the Next.js development server:

```powershell
npm run dev
```

- Frontend app: http://localhost:3000

## Error Handling & Logging

- **Backend** assigns an `X-Request-ID` to every HTTP request, logs method/path/status/duration, and returns structured JSON errors (`{ error: { code, message, details, request_id } }`).
- **Frontend** wraps API requests in a typed `ApiError` class and displays clear connection and validation states when the backend or MongoDB Atlas is unavailable.
