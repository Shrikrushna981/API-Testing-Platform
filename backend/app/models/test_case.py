from sqlalchemy import Boolean, Column, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.db.base import Base


class TestCase(Base):
    __tablename__ = "test_cases"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    category_id = Column(Integer, ForeignKey("test_case_categories.id"), nullable=False, index=True)
    api_endpoint_id = Column(Integer, ForeignKey("api_endpoints.id"), nullable=False, index=True)
    request_json_path = Column(String(2048), nullable=False)
    truth_json_path = Column(String(2048), nullable=False)
    validation_rules = Column(JSON, nullable=False, default=list)
    special_cases = Column(JSON, nullable=False, default=dict)
    is_active = Column(Boolean, nullable=False, default=True)

    api_endpoint = relationship("APIEndpoint", back_populates="test_cases")
    category = relationship("TestCaseCategory", back_populates="test_cases")
    test_results = relationship("TestResult", back_populates="test_case", cascade="all, delete-orphan")
