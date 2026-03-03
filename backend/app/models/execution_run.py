from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, JSON, String
from sqlalchemy.orm import deferred, relationship

from app.db.base import Base


class ExecutionRun(Base):
    __tablename__ = "execution_runs"

    id = Column(Integer, primary_key=True, index=True)
    description = Column(String(1024), nullable=False, default="")
    trigger_type = Column(String(32), nullable=False, default="MANUAL")
    scheduled_execution_id = deferred(Column(Integer, nullable=True, index=True))
    status = Column(String(32), nullable=False, default="RUNNING")
    requested_test_case_ids = Column(JSON, nullable=False, default=list)
    total_tests = Column(Integer, nullable=False, default=0)
    passed_tests = Column(Integer, nullable=False, default=0)
    failed_tests = Column(Integer, nullable=False, default=0)
    started_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    test_results = relationship("TestResult", back_populates="execution_run", cascade="all, delete-orphan")
