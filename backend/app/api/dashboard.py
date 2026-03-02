from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from fastapi import APIRouter, Depends

from app.db.session import get_db
from app.models.api_endpoint import APIEndpoint
from app.models.execution_run import ExecutionRun
from app.models.test_case import TestCase
from app.models.test_result import TestResult
from app.schemas.dashboard import DashboardMetrics

router = APIRouter()


@router.get("/dashboard/metrics", response_model=DashboardMetrics)
def get_dashboard_metrics(db: Session = Depends(get_db)):
    total_apis = db.query(func.count(APIEndpoint.id)).scalar() or 0
    total_test_cases = db.query(func.count(TestCase.id)).scalar() or 0
    total_runs = db.query(func.count(ExecutionRun.id)).scalar() or 0

    total_results = db.query(func.count(TestResult.id)).scalar() or 0
    passed_results = db.query(func.count(TestResult.id)).filter(TestResult.status == "PASSED").scalar() or 0

    success_rate = (passed_results / total_results * 100.0) if total_results > 0 else 0.0

    recent_results = (
        db.query(TestResult)
        .options(joinedload(TestResult.test_case))
        .order_by(TestResult.created_at.desc())
        .limit(8)
        .all()
    )

    recent_activity = [
        {
            "execution_run_id": result.execution_run_id,
            "test_case_name": result.test_case.name if result.test_case else f"TestCase ID {result.test_case_id or 'N/A'}",
            "status": result.status,
            "error_message": result.error_message,
            "duration_ms": result.duration_ms,
            "created_at": result.created_at,
        }
        for result in recent_results
    ]

    return {
        "total_apis": total_apis,
        "total_test_cases": total_test_cases,
        "overall_success_rate": round(success_rate, 2),
        "total_runs": total_runs,
        "recent_activity": recent_activity,
    }