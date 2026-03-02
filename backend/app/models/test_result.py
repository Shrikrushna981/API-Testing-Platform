from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.db.base import Base


class TestResult(Base):
    __tablename__ = "test_results"

    id = Column(Integer, primary_key=True, index=True)
    execution_run_id = Column(Integer, ForeignKey("execution_runs.id"), nullable=False, index=True)
    test_case_id = Column(Integer, ForeignKey("test_cases.id"), nullable=True, index=True)
    api_endpoint_id = Column(Integer, ForeignKey("api_endpoints.id"), nullable=True, index=True)
    status = Column(String(32), nullable=False)
    http_status_code = Column(Integer, nullable=True)
    error_message = Column(String(2048), nullable=True)
    mismatches = Column(JSON, nullable=False, default=list)
    response_payload = Column(JSON, nullable=True)
    duration_ms = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    execution_run = relationship("ExecutionRun", back_populates="test_results")
    test_case = relationship("TestCase", back_populates="test_results")
    api_endpoint = relationship("APIEndpoint")