from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.test_case import TestCase
from app.models.scheduled_execution import ScheduledExecution
from app.schemas.scheduled_execution import ScheduledExecutionCreate, ScheduledExecutionRead
from app.services.scheduled_runner import compute_next_run_at

router = APIRouter()


def _to_schedule_read(item: ScheduledExecution) -> dict:
    return {
        "id": item.id,
        "schedule_type": item.schedule_type,
        "execution_mode": item.execution_mode,
        "interval_days": item.interval_days,
        "run_date": item.run_date,
        "run_time": item.run_time.isoformat(timespec="minutes"),
        "description": item.description,
        "test_case_ids": item.test_case_ids or [],
        "is_active": item.is_active,
        "next_run_at": item.next_run_at,
        "last_executed_at": item.last_executed_at,
        "last_execution_run_id": item.last_execution_run_id,
        "created_at": item.created_at,
    }


def _require_runner_token(x_schedule_runner_token: str | None = Header(default=None)) -> None:
    required = (settings.SCHEDULE_RUNNER_TOKEN or "").strip()
    if not required:
        return
    if x_schedule_runner_token != required:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid schedule runner token")


@router.get("/schedules", response_model=list[ScheduledExecutionRead])
def list_schedules(db: Session = Depends(get_db)):
    schedules = db.query(ScheduledExecution).order_by(ScheduledExecution.id.desc()).all()
    return [_to_schedule_read(item) for item in schedules]


@router.post("/schedules", response_model=ScheduledExecutionRead, status_code=status.HTTP_201_CREATED)
def create_schedule(payload: ScheduledExecutionCreate, db: Session = Depends(get_db)):
    if payload.schedule_type == "EVERY_N_DAYS" and not payload.interval_days:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="interval_days is required for EVERY_N_DAYS")
    if payload.schedule_type == "ONCE" and not payload.run_date:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="run_date is required for ONCE")

    existing = (
        db.query(TestCase.id)
        .filter(TestCase.id.in_(payload.test_case_ids), TestCase.is_active.is_(True))
        .order_by(TestCase.id.asc())
        .all()
    )
    existing_ids = {item[0] for item in existing}
    missing = [case_id for case_id in payload.test_case_ids if case_id not in existing_ids]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Invalid or inactive test case ids: {missing}",
        )

    next_run_at = compute_next_run_at(
        payload.schedule_type,
        payload.run_time.isoformat(timespec="seconds"),
        interval_days=payload.interval_days,
        run_date=datetime.combine(payload.run_date, payload.run_time) if payload.run_date else None,
    )
    if next_run_at is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Schedule time is in the past")

    schedule = ScheduledExecution(
        schedule_type=payload.schedule_type,
        execution_mode=payload.execution_mode,
        interval_days=payload.interval_days,
        run_date=datetime.combine(payload.run_date, payload.run_time) if payload.run_date else None,
        run_time=payload.run_time,
        description=payload.description.strip(),
        test_case_ids=payload.test_case_ids,
        is_active=True,
        next_run_at=next_run_at,
    )

    db.add(schedule)
    db.commit()
    db.refresh(schedule)

    return _to_schedule_read(schedule)


@router.post("/schedules/browser/claim-due", response_model=list[ScheduledExecutionRead])
def claim_due_browser_schedules(
    limit: int = 10,
    x_schedule_runner_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_runner_token(x_schedule_runner_token)
    now = datetime.utcnow()

    due = (
        db.query(ScheduledExecution)
        .filter(
            ScheduledExecution.is_active.is_(True),
            ScheduledExecution.execution_mode == "BROWSER",
            ScheduledExecution.next_run_at.is_not(None),
            ScheduledExecution.next_run_at <= now,
            ((ScheduledExecution.lock_expires_at.is_(None)) | (ScheduledExecution.lock_expires_at < now)),
        )
        .order_by(ScheduledExecution.next_run_at.asc(), ScheduledExecution.id.asc())
        .limit(limit)
        .all()
    )

    lock_until = now + timedelta(minutes=30)
    for item in due:
        item.lock_expires_at = lock_until
        db.add(item)
    if due:
        db.commit()

    return [_to_schedule_read(item) for item in due]


@router.post("/schedules/browser/{schedule_id}/finalize")
def finalize_browser_schedule(
    schedule_id: int,
    payload: dict,
    x_schedule_runner_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_runner_token(x_schedule_runner_token)
    schedule = (
        db.query(ScheduledExecution)
        .filter(ScheduledExecution.id == schedule_id)
        .order_by(ScheduledExecution.id.asc())
        .first()
    )
    if not schedule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")

    success = bool(payload.get("success"))
    now = datetime.utcnow()

    if success:
        schedule.last_executed_at = now
        schedule.last_execution_run_id = payload.get("execution_run_id")
        schedule.next_run_at = compute_next_run_at(
            schedule.schedule_type,
            schedule.run_time.isoformat(),
            interval_days=schedule.interval_days,
            run_date=schedule.run_date,
            now=now,
        )
        if schedule.schedule_type == "ONCE":
            schedule.is_active = False

    schedule.lock_expires_at = None
    db.add(schedule)
    db.commit()
    db.refresh(schedule)

    return _to_schedule_read(schedule)
