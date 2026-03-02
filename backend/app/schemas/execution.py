from pydantic import BaseModel, Field


class ExecuteRequest(BaseModel):
    test_case_ids: list[int] = Field(..., min_length=1)


class ExecuteItem(BaseModel):
    test_case_id: int | None
    api_endpoint_id: int | None
    status: str
    http_status_code: int | None = None
    error_message: str | None = None
    mismatches: list[dict] = Field(default_factory=list)
    duration_ms: int | None = None


class ExecuteResponse(BaseModel):
    execution_run_id: int
    status: str
    total_tests: int
    passed_tests: int
    failed_tests: int
    results: list[ExecuteItem]