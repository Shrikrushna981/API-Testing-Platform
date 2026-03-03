from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from app.db.base import Base


class TestCaseCategory(Base):
    __tablename__ = "test_case_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, unique=True, index=True)

    test_cases = relationship("TestCase", back_populates="category")
