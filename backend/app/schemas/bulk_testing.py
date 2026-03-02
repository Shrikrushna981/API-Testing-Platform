from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class BulkTestRunRequest(BaseModel):
    api_url: str
    method: str = "POST"
    headers: dict[str, str] = Field(default_factory=dict)
    sample_request_body: dict[str, Any] = Field(default_factory=dict)
    document_base64_field_path: str
    source_type: Literal["local", "gcs"]
    source_path: str
    sample_response: dict[str, Any] = Field(default_factory=dict)
    selected_response_fields: list[str] = Field(default_factory=list)


class BulkTestRunResponse(BaseModel):
    report_file_name: str
    report_download_url: str
    total_documents: int
    success_count: int
    failed_count: int


class BulkReportItem(BaseModel):
    file_name: str
    created_at: datetime
    size_bytes: int
    download_url: str


class BulkReportListResponse(BaseModel):
    reports: list[BulkReportItem]