import logging
import time
from contextlib import suppress
import asyncio

from fastapi import FastAPI
from fastapi import Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.bulk_testing import router as bulk_testing_router
from app.api.dashboard import router as dashboard_router
from app.api.execute import router as execution_router
from app.api.execution_runs import router as execution_runs_router
from app.api.scheduled_executions import router as scheduled_executions_router
from app.api.v1.api import api_router
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine
from sqlalchemy import text
from app.db.session import SessionLocal
from app.models import api_endpoint, execution_run, scheduled_execution, test_case, test_case_category, test_result  # noqa: F401
from app.services.execution_queue import consume_execution_queue
from app.services.scheduled_runner import process_due_schedules

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("ocr-testing-platform")

app = FastAPI(title=settings.APP_NAME)
app.state.scheduler_task = None
app.state.execution_consumer_task = None
app.state.execution_consumer_stop = asyncio.Event()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _apply_sqlserver_compat_migrations() -> None:
    # Compatibility guard: if DB was not upgraded via db.sql, add missing columns used by current code.
    statements = [
        """
        IF COL_LENGTH('dbo.execution_runs', 'description') IS NULL
        BEGIN
            ALTER TABLE dbo.execution_runs
            ADD description NVARCHAR(1024) NOT NULL CONSTRAINT DF_execution_runs_description DEFAULT N'';
        END
        """,
        """
        IF COL_LENGTH('dbo.execution_runs', 'trigger_type') IS NULL
        BEGIN
            ALTER TABLE dbo.execution_runs
            ADD trigger_type NVARCHAR(32) NOT NULL CONSTRAINT DF_execution_runs_trigger_type DEFAULT N'MANUAL';
        END
        """,
        """
        IF COL_LENGTH('dbo.execution_runs', 'scheduled_execution_id') IS NULL
        BEGIN
            ALTER TABLE dbo.execution_runs
            ADD scheduled_execution_id INT NULL;
        END
        """,
    ]

    with engine.begin() as conn:
        for statement in statements:
            conn.execute(text(statement))


@app.on_event("startup")
def on_startup() -> None:
    logger.info("Application startup initiated")
    Base.metadata.create_all(bind=engine)
    _apply_sqlserver_compat_migrations()
    logger.info("Database metadata ensured")
    app.state.execution_consumer_stop = asyncio.Event()
    app.state.execution_consumer_task = asyncio.create_task(consume_execution_queue(app.state.execution_consumer_stop))
    app.state.scheduler_task = asyncio.create_task(_scheduled_worker())


@app.on_event("shutdown")
async def on_shutdown() -> None:
    consumer_stop = app.state.execution_consumer_stop
    consumer_task = app.state.execution_consumer_task
    if consumer_stop:
        consumer_stop.set()
    if consumer_task:
        consumer_task.cancel()
        with suppress(asyncio.CancelledError):
            await consumer_task

    task = app.state.scheduler_task
    if task:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


async def _scheduled_worker() -> None:
    while True:
        await asyncio.sleep(30)
        db = SessionLocal()
        try:
            await process_due_schedules(db)
        except Exception:
            logger.exception("Scheduled execution worker failed")
        finally:
            db.close()


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    start = time.perf_counter()
    method = request.method
    path = request.url.path

    try:
        response = await call_next(request)
    except Exception:
        duration_ms = int((time.perf_counter() - start) * 1000)
        logger.exception("Unhandled error | method=%s path=%s duration_ms=%s", method, path, duration_ms)
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    duration_ms = int((time.perf_counter() - start) * 1000)
    logger.info(
        "HTTP %s %s -> %s (%sms)",
        method,
        path,
        response.status_code,
        duration_ms,
    )
    return response


@app.get("/health")
def health_check():
    logger.debug("Health check requested")
    return {"status": "ok"}


app.include_router(execution_router, prefix=settings.API_BASE_PREFIX, tags=["Execution"])
app.include_router(scheduled_executions_router, prefix=settings.API_BASE_PREFIX, tags=["Scheduled Executions"])
app.include_router(execution_runs_router, prefix=settings.API_BASE_PREFIX, tags=["Execution Results"])
app.include_router(dashboard_router, prefix=settings.API_BASE_PREFIX, tags=["Dashboard"])
app.include_router(bulk_testing_router, prefix=settings.API_BASE_PREFIX, tags=["Bulk Testing"])
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
