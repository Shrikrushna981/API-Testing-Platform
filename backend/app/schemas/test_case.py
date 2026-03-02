from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class TestCaseRead(BaseModel):
    id: int
    name: str
    api_endpoint_id: int
    request_json_path: str
    truth_json_path: str
    validation_rules: list[str] = Field(default_factory=list)
    special_cases: dict[str, Any] = Field(default_factory=dict)
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class TestCaseCreateForm(BaseModel):
    name: str
    api_endpoint_id: int
    validation_rules: list[str]
    special_cases: dict[str, Any]


class TestCaseConfigPayload(BaseModel):
    validation_rules: list[str]
    special_cases: dict[str, Any]


class UploadResponse(BaseModel):
    test_case: TestCaseRead
    meta: dict[str, Any]