from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String, Time

from app.db.base import Base


class ScheduledExecution(Base):
    __tablename__ = "scheduled_executions"

    id = Column(Integer, primary_key=True, index=True)
    schedule_type = Column(String(32), nullable=False)
    execution_mode = Column(String(32), nullable=False, default="SERVER")
    interval_days = Column(Integer, nullable=True)
    run_date = Column(DateTime, nullable=True)
    run_time = Column(Time, nullable=False)
    description = Column(String(1024), nullable=False, default="")
    test_case_ids = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, nullable=False, default=True)
    next_run_at = Column(DateTime, nullable=True, index=True)
    last_executed_at = Column(DateTime, nullable=True)
    last_execution_run_id = Column(Integer, nullable=True)
    lock_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
