from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class TestCaseRead(BaseModel):
    id: int
    name: str
    category_id: int
    category_name: str
    api_endpoint_id: int
    request_json_path: str
    truth_json_path: str
    validation_rules: list[str] = Field(default_factory=list)
    special_cases: dict[str, Any] = Field(default_factory=dict)
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class TestCaseCreateForm(BaseModel):
    name: str
    category_id: int
    api_endpoint_id: int
    validation_rules: list[str]
    special_cases: dict[str, Any]


class TestCaseConfigPayload(BaseModel):
    validation_rules: list[str]
    special_cases: dict[str, Any]


class TestCaseUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    category_id: int
    api_endpoint_id: int
    validation_rules: list[str] = Field(default_factory=list)
    special_cases: dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True


class UploadResponse(BaseModel):
    test_case: TestCaseRead
    meta: dict[str, Any]


class TestCaseCategoryRead(BaseModel):
    id: int
    name: str

    model_config = ConfigDict(from_attributes=True)
