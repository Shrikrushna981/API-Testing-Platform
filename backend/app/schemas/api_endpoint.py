from typing import Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


class APIEndpointBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    url: str = Field(..., min_length=1, max_length=1024)
    method: str = Field(..., min_length=3, max_length=16)
    headers: Optional[Dict[str, str]] = None


class APIEndpointCreate(APIEndpointBase):
    pass


class APIEndpointUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    url: Optional[str] = Field(default=None, min_length=1, max_length=1024)
    method: Optional[str] = Field(default=None, min_length=3, max_length=16)
    headers: Optional[Dict[str, str]] = None


class APIEndpointRead(APIEndpointBase):
    id: int

    model_config = ConfigDict(from_attributes=True)