import json
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.crud.test_case import create_test_case, list_test_cases
from app.db.session import get_db
from app.models.api_endpoint import APIEndpoint
from app.schemas.test_case import TestCaseRead, UploadResponse
from app.core.config import settings

router = APIRouter()


def _validate_json_file(file: UploadFile, field_name: str) -> None:
    if not file.filename or not file.filename.lower().endswith(".json"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_name} must be a JSON file",
        )


def _parse_json_field(raw_value: str, field_name: str):
    try:
        return json.loads(raw_value)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid JSON provided for {field_name}",
        ) from exc


def _save_upload(file: UploadFile, prefix: str, payload_dir: Path) -> str:
    safe_name = file.filename or "payload.json"
    destination = payload_dir / f"{prefix}_{uuid4().hex}_{safe_name}"
    content = file.file.read()
    destination.write_bytes(content)
    return str(destination)


@router.post("/", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
def create_test_case_with_uploads(
    name: str = Form(...),
    api_endpoint_id: int = Form(...),
    validation_rules: str = Form("[]"),
    special_cases: str = Form("{}"),
    request_json: UploadFile = File(...),
    truth_json: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    endpoint = db.query(APIEndpoint).filter(APIEndpoint.id == api_endpoint_id).first()
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")

    _validate_json_file(request_json, "request_json")
    _validate_json_file(truth_json, "truth_json")

    parsed_rules = _parse_json_field(validation_rules, "validation_rules")
    parsed_special_cases = _parse_json_field(special_cases, "special_cases")

    if not isinstance(parsed_rules, list) or not all(isinstance(item, str) for item in parsed_rules):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="validation_rules must be a list of strings")

    if not isinstance(parsed_special_cases, dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="special_cases must be an object")

    payload_dir = Path(settings.FILESTORE_DIR)
    payload_dir.mkdir(parents=True, exist_ok=True)

    request_path = _save_upload(request_json, "request", payload_dir)
    truth_path = _save_upload(truth_json, "truth", payload_dir)

    test_case = create_test_case(
        db,
        name=name,
        api_endpoint_id=api_endpoint_id,
        request_json_path=request_path,
        truth_json_path=truth_path,
        validation_rules=parsed_rules,
        special_cases=parsed_special_cases,
    )

    return {
        "test_case": test_case,
        "meta": {
            "api_endpoint_name": endpoint.name,
            "validation_rule_count": len(parsed_rules),
        },
    }


@router.get("/", response_model=list[TestCaseRead])
def read_test_cases(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return list_test_cases(db, skip=skip, limit=limit)