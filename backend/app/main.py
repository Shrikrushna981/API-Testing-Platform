import logging
import time

from fastapi import FastAPI
from fastapi import Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.bulk_testing import router as bulk_testing_router
from app.api.dashboard import router as dashboard_router
from app.api.execute import router as execution_router
from app.api.execution_runs import router as execution_runs_router
from app.api.v1.api import api_router
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine
from app.models import api_endpoint, execution_run, test_case, test_result  # noqa: F401

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("ocr-testing-platform")

app = FastAPI(title=settings.APP_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    logger.info("Application startup initiated")
    Base.metadata.create_all(bind=engine)
    logger.info("Database metadata ensured")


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
app.include_router(execution_runs_router, prefix=settings.API_BASE_PREFIX, tags=["Execution Results"])
app.include_router(dashboard_router, prefix=settings.API_BASE_PREFIX, tags=["Dashboard"])
app.include_router(bulk_testing_router, prefix=settings.API_BASE_PREFIX, tags=["Bulk Testing"])
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
