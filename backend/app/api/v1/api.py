from fastapi import APIRouter

from app.api.v1.endpoints import api_endpoints, test_cases

api_router = APIRouter()
api_router.include_router(api_endpoints.router, prefix="/api-endpoints", tags=["API Endpoints"])
api_router.include_router(test_cases.router, prefix="/test-cases", tags=["Test Cases"])