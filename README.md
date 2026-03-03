# Automated Testing Platform

Automated Testing Platform is a full-stack web app for managing API endpoint definitions, creating JSON-based test cases, and running OCR/API regression validations at scale.
It supports manual runs, scheduled runs (server or browser-based), bulk document testing with Excel exports, and dashboard-level quality visibility.
The stack includes FastAPI + SQL Server on the backend, React (Vite/Tailwind) on the frontend, and an optional Playwright runner for browser-mode schedules.

## Repository Description (2-3 lines)
A full-stack OCR/API testing platform to manage endpoints, test cases, and execution workflows from a single UI.  
It supports manual and scheduled executions, special OCR validations (Aadhaar masking and watermark checks), and bulk document testing with downloadable Excel reports.  
Built with FastAPI, React, SQL Server, and optional Kubernetes cron-driven browser execution.

## Key Features
- API endpoint registry (name, URL, method, headers)
- Test case management with category grouping
- Upload-based request/truth JSON test case creation
- Validation via JSON path key comparison
- Special-case OCR validations:
  - Aadhaar masking detection (ensures Aadhaar number does not appear in OCR raw text)
  - Watermark presence validation with fuzzy similarity threshold
- Manual execution of selected test cases
- Scheduled executions:
  - `DAILY`
  - `EVERY_N_DAYS`
  - `ONCE`
- Dual schedule execution modes:
  - `SERVER` (executed by backend worker)
  - `BROWSER` (executed by Playwright runner/CronJob)
- Execution history and Excel report export
- Bulk testing across local folder or GCS path with selected response fields exported to Excel
- Dashboard metrics (success rate, recent activity, schedule visibility)
- Built-in Postman-like utility page for ad-hoc API calls

## Project Structure
```text
backend/            FastAPI app (API, models, services)
frontend/           React + Vite + Tailwind UI
scheduler-runner/   Playwright-based browser schedule runner
k8s/                Kubernetes manifests (deployments/services/cronjob)
db.sql              SQL bootstrap/migration script
```

## Tech Stack
- Backend: FastAPI, SQLAlchemy, Pydantic, httpx, pandas/openpyxl, pyodbc
- Frontend: React 18, React Router, Vite, TailwindCSS
- Database: Microsoft SQL Server
- Scheduler Runner: Node.js + Playwright
- Deployment: Docker + Kubernetes manifests

## Core Workflow
1. Create API endpoints.
2. Create test cases (request JSON + truth JSON + validation keys).
3. Execute selected test cases manually or schedule them.
4. Review pass/fail status and mismatches in execution history.
5. Download run reports (Excel).
6. Use bulk testing for large document sets and export selected fields.

## Prerequisites
- Python 3.11+ (recommended)
- Node.js 18+ and npm
- SQL Server instance accessible to backend
- ODBC Driver 18 for SQL Server (for `pyodbc`)
- (Optional) Docker and Kubernetes
- (Optional) GCP credentials for GCS bulk source mode

## Environment Variables
### Backend (`backend/.env`)
Copy from `backend/.env.example`.

```env
APP_NAME=API Testing Platform API
API_BASE_PREFIX=/api/testing/v1
API_V1_PREFIX=/api/testing/v1

MSSQL_SERVER=localhost:3307
MSSQL_DATABASE=ocr_testing
MSSQL_USERNAME=sa
MSSQL_PASSWORD=YourStrong@Passw0rd
MSSQL_DRIVER=ODBC Driver 18 for SQL Server

FILESTORE_DIR=/mnt/filestore/payloads
REPORTS_DIR=/mnt/filestore/reports
OCR_RAW_TEXT_API_URL=http://localhost:8001/raw-text-extraction
SCHEDULE_RUNNER_TOKEN=replace-with-strong-token
```

Notes:
- Backend supports legacy `SQLSERVER_*` env names as fallbacks.
- `FILESTORE_DIR` is where uploaded request/truth JSON files are stored.
- `REPORTS_DIR` is where execution and bulk Excel reports are generated.

### Frontend (`frontend/.env`)
Copy from `frontend/.env.example`.

```env
VITE_API_BASE_URL=http://localhost:8000/api/testing/v1
VITE_APP_BASE_PATH=/testing
```

## Local Development Setup
## 1) Database setup
1. Create SQL Server database (for example, `ocr_testing`).
2. Execute `db.sql` to initialize required tables and fields.

## 2) Backend setup
```bash
cd backend
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux/macOS
source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env  # Windows
# cp .env.example .env  # Linux/macOS

uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Health check:
- `GET http://localhost:8000/health`

## 3) Frontend setup
```bash
cd frontend
npm install
copy .env.example .env  # Windows
# cp .env.example .env  # Linux/macOS
npm run dev
```

Default dev UI:
- `http://localhost:8008/testing`

## Optional: Scheduler Browser Runner (local)
```bash
cd scheduler-runner
npm install
# Set env vars before run:
# SCHEDULE_RUNNER_TOKEN=...
# REQUEST_TIMEOUT_MS=60000
npm start
```

Runner behavior:
- Claims due `BROWSER` schedules from backend
- Executes API calls in headless Chromium
- Submits results and finalizes schedules

## API Highlights
Base prefix: `/api/testing/v1`

- Endpoint/Test Case management:
  - `GET/POST /api-endpoints`
  - `GET/POST /test-cases`
  - `GET /test-cases/categories`
- Execution:
  - `POST /execute`
  - `POST /execute/client/start`
  - `POST /execute/client/complete`
- Schedules:
  - `GET/POST /schedules`
  - `POST /schedules/browser/claim-due`
  - `POST /schedules/browser/{schedule_id}/finalize`
- Dashboard & reporting:
  - `GET /dashboard/metrics`
  - `GET /execution-runs`
  - `GET /execution-runs/{execution_run_id}/report`
- Bulk testing:
  - `POST /bulk-tests/run`
  - `GET /bulk-tests/reports`
  - `GET /bulk-tests/reports/{file_name}`

## Docker (High-Level)
Dockerfiles are available for:
- `backend/Dockerfile`
- `frontend/Dockerfile`
- `scheduler-runner/Dockerfile`

Typical flow:
1. Build base images (`backend/Dockerfile.base`, `frontend/Dockerfile.base`).
2. Build runtime images.
3. Push images to your registry.
4. Reference images in Kubernetes manifests.

## Kubernetes Deployment
Manifests under `k8s/` include:
- Backend deployment/service
- Frontend deployment/service
- Browser runner CronJob
- ConfigMap (`test-config`)
- Secret (`schedule-browser-runner-secret`)

Suggested order:
1. Apply ConfigMap and Secret
2. Deploy backend and frontend
3. Deploy browser runner CronJob (if using `BROWSER` execution mode)

## Security Notes
- Move DB credentials from ConfigMap to Secret for production.
- Set a strong `SCHEDULE_RUNNER_TOKEN` and share only with trusted runner jobs.
- Restrict CORS origins in production (backend currently allows all origins).

## Troubleshooting
- `pyodbc` connection failures:
  - Confirm ODBC Driver 18 for SQL Server is installed.
  - Verify `MSSQL_SERVER`, credentials, and network access.
- Frontend cannot call backend:
  - Check `VITE_API_BASE_URL` and backend port.
- Bulk testing local source fails:
  - Ensure backend container/process can access the provided filesystem path.
- OCR special-case checks fail unexpectedly:
  - Validate `OCR_RAW_TEXT_API_URL` reachability and response format (`pages[].text`).

## Future Improvements
- Add authentication and RBAC.
- Add CI pipelines for tests/linting/image builds.
- Add migration tooling (Alembic) for schema evolution.
- Add automated backend/frontend tests and coverage reports.
