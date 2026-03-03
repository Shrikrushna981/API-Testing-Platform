from datetime import date, datetime, time

from pydantic import BaseModel, Field, field_validator


class ScheduledExecutionCreate(BaseModel):
    test_case_ids: list[int] = Field(..., min_length=1)
    schedule_type: str
    execution_mode: str = "SERVER"
    interval_days: int | None = None
    run_date: date | None = None
    run_time: time
    description: str = Field(..., min_length=1, max_length=1024)

    @field_validator("schedule_type")
    @classmethod
    def validate_schedule_type(cls, value: str) -> str:
        normalized = value.strip().upper()
        allowed = {"DAILY", "EVERY_N_DAYS", "ONCE"}
        if normalized not in allowed:
            raise ValueError("schedule_type must be DAILY, EVERY_N_DAYS, or ONCE")
        return normalized

    @field_validator("execution_mode")
    @classmethod
    def validate_execution_mode(cls, value: str) -> str:
        normalized = value.strip().upper()
        allowed = {"SERVER", "BROWSER"}
        if normalized not in allowed:
            raise ValueError("execution_mode must be SERVER or BROWSER")
        return normalized

    @field_validator("interval_days")
    @classmethod
    def validate_interval_days(cls, value: int | None) -> int | None:
        if value is not None and value < 1:
            raise ValueError("interval_days must be >= 1")
        return value


class ScheduledExecutionRead(BaseModel):
    id: int
    schedule_type: str
    execution_mode: str
    interval_days: int | None
    run_date: datetime | None
    run_time: str
    description: str
    test_case_ids: list[int]
    is_active: bool
    next_run_at: datetime | None
    last_executed_at: datetime | None
    last_execution_run_id: int | None
    created_at: datetime
