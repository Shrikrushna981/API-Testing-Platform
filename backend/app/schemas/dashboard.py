from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RecentActivityItem(BaseModel):
    execution_run_id: int
    test_case_name: str
    status: str
    error_message: str | None
    duration_ms: int | None
    created_at: datetime


class DashboardMetrics(BaseModel):
    total_apis: int
    total_test_cases: int
    overall_success_rate: float
    total_runs: int
    recent_activity: list[RecentActivityItem]


class ExecutionRunHistoryItem(BaseModel):
    id: int
    status: str
    total_tests: int
    passed_tests: int
    failed_tests: int
    started_at: datetime
    completed_at: datetime | None
    model_config = ConfigDict(from_attributes=True)


class ExecutionRunHistoryResponse(BaseModel):
    runs: list[ExecutionRunHistoryItem]