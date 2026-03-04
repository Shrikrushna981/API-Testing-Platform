from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.execution_run import ExecutionRun
from app.schemas.dashboard import ExecutionRunHistoryResponse
from app.utils.report_export import build_execution_report

router = APIRouter()


@router.get("/execution-runs", response_model=ExecutionRunHistoryResponse)
def list_execution_runs(limit: int = Query(default=50, ge=1, le=500), db: Session = Depends(get_db)):
    runs = (
        db.query(ExecutionRun)
        .filter(ExecutionRun.status != "RUNNING")
        .order_by(ExecutionRun.id.desc())
        .limit(limit)
        .all()
    )
    return {
        "runs": runs,
    }


@router.get("/execution-runs/{execution_run_id}/report")
def download_execution_report(execution_run_id: int, db: Session = Depends(get_db)):
    run, report_path = build_execution_report(db, execution_run_id, settings.REPORTS_DIR)
    if not run:
        raise HTTPException(status_code=404, detail="Execution run not found")
    if run.status != "COMPLETED":
        raise HTTPException(status_code=400, detail="Report is available only for COMPLETED execution runs")

    if not report_path.exists():
        raise HTTPException(status_code=500, detail="Failed to generate report")

    return FileResponse(
        path=str(report_path),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename=report_path.name,
    )
