from datetime import UTC, date, datetime, timedelta

from sqlalchemy.orm import Session

from app.api.execute import execute_test_cases_internal
from app.models.scheduled_execution import ScheduledExecution


def _combine_utc(target_date: date, time_text: str) -> datetime:
    return datetime.fromisoformat(f"{target_date.isoformat()}T{time_text}").replace(tzinfo=UTC).replace(tzinfo=None)


def compute_next_run_at(
    schedule_type: str,
    run_time_text: str,
    *,
    interval_days: int | None = None,
    run_date: datetime | None = None,
    now: datetime | None = None,
) -> datetime | None:
    current = now or datetime.utcnow()
    today = current.date()

    if schedule_type == "DAILY":
        candidate = _combine_utc(today, run_time_text)
        if candidate <= current:
            candidate = candidate + timedelta(days=1)
        return candidate

    if schedule_type == "EVERY_N_DAYS":
        step_days = interval_days or 1
        candidate = _combine_utc(today, run_time_text)
        while candidate <= current:
            candidate = candidate + timedelta(days=step_days)
        return candidate

    if schedule_type == "ONCE":
        if not run_date:
            return None
        candidate = _combine_utc(run_date.date(), run_time_text)
        if candidate <= current:
            return None
        return candidate

    return None


async def process_due_schedules(db: Session) -> None:
    now = datetime.utcnow()
    due_schedules = (
        db.query(ScheduledExecution)
        .filter(
            ScheduledExecution.is_active == True,
            ScheduledExecution.next_run_at.is_not(None),
            ScheduledExecution.next_run_at <= now,
        )
        .order_by(ScheduledExecution.next_run_at.asc(), ScheduledExecution.id.asc())
        .all()
    )

    for schedule in due_schedules:
        if schedule.execution_mode != "SERVER":
            schedule.execution_mode = "SERVER"

        result = await execute_test_cases_internal(
            db,
            schedule.test_case_ids or [],
            schedule.description,
            trigger_type="SCHEDULED",
            scheduled_execution_id=schedule.id,
        )

        schedule.last_executed_at = now
        schedule.last_execution_run_id = result["execution_run_id"]
        schedule.next_run_at = compute_next_run_at(
            schedule.schedule_type,
            schedule.run_time.isoformat(),
            interval_days=schedule.interval_days,
            run_date=schedule.run_date,
            now=now,
        )
        if schedule.schedule_type == "ONCE":
            schedule.is_active = False

        db.add(schedule)
        db.commit()
