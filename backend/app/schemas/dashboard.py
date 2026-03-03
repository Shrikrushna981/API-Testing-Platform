from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RecentActivityItem(BaseModel):
    execution_run_id: int
    test_case_name: str
    status: str
    error_message: str | None
    duration_ms: int | None
    created_at: datetime


class ExecutionRunHistoryItem(BaseModel):
    id: int
    description: str
    status: str
    total_tests: int
    passed_tests: int
    failed_tests: int
    started_at: datetime
    completed_at: datetime | None
    model_config = ConfigDict(from_attributes=True)


class ExecutionRunHistoryResponse(BaseModel):
    runs: list[ExecutionRunHistoryItem]


class ScheduledRunItem(BaseModel):
    id: int
    schedule_type: str
    execution_mode: str
    interval_days: int | None
    run_date: datetime | None
    run_time: str
    description: str
    test_case_count: int
    next_run_at: datetime | None
    last_executed_at: datetime | None
    last_execution_run_id: int | None
    is_active: bool


class DashboardMetrics(BaseModel):
    total_apis: int
    total_test_cases: int
    overall_success_rate: float
    total_runs: int
    recent_activity: list[RecentActivityItem]
    scheduled_runs: list[ScheduledRunItem]
