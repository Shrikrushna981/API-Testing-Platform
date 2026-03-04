from pydantic import BaseModel, Field


class ExecuteRequest(BaseModel):
    test_case_ids: list[int] = Field(..., min_length=1)
    description: str = Field(..., min_length=1, max_length=1024)
    scheduled_execution_id: int | None = None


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


class ExecuteAcceptedResponse(BaseModel):
    execution_run_id: int
    status: str
    estimated_seconds_min: int
    estimated_seconds_max: int
    message: str


class ClientExecuteCase(BaseModel):
    test_case_id: int
    api_endpoint_id: int
    url: str
    method: str
    headers: dict = Field(default_factory=dict)
    request_payload: dict


class ClientExecuteStartResponse(BaseModel):
    execution_run_id: int
    test_cases: list[ClientExecuteCase]
    missing_test_case_ids: list[int] = Field(default_factory=list)


class ClientExecuteResultItem(BaseModel):
    test_case_id: int
    http_status_code: int | None = None
    error_message: str | None = None
    response_payload: dict | None = None
    duration_ms: int | None = None


class ClientExecuteCompleteRequest(BaseModel):
    execution_run_id: int
    results: list[ClientExecuteResultItem] = Field(default_factory=list)
