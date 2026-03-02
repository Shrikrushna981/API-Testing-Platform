from sqlalchemy import JSON, Column, Integer, String
from sqlalchemy.orm import relationship

from app.db.base import Base


class APIEndpoint(Base):
    __tablename__ = "api_endpoints"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, unique=True)
    url = Column(String(1024), nullable=False)
    method = Column(String(16), nullable=False)
    headers = Column(JSON, nullable=True)

    test_cases = relationship("TestCase", back_populates="api_endpoint", cascade="all, delete-orphan")