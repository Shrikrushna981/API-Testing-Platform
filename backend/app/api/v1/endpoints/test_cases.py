import json
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.crud.test_case import create_test_case, get_or_create_category, list_categories, list_test_cases
from app.db.session import get_db
from app.models.api_endpoint import APIEndpoint
from app.models.test_case import TestCase
from app.models.test_case_category import TestCaseCategory
from app.schemas.test_case import TestCaseCategoryRead, TestCaseRead, TestCaseUpdate, UploadResponse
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


def _serialize_test_case(test_case: TestCase) -> dict:
    return {
        "id": test_case.id,
        "name": test_case.name,
        "category_id": test_case.category_id,
        "category_name": test_case.category.name if test_case.category else "Uncategorized",
        "api_endpoint_id": test_case.api_endpoint_id,
        "request_json_path": test_case.request_json_path,
        "truth_json_path": test_case.truth_json_path,
        "validation_rules": test_case.validation_rules or [],
        "special_cases": test_case.special_cases or {},
        "is_active": test_case.is_active,
    }


@router.post("/", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
def create_test_case_with_uploads(
    name: str = Form(""),
    category_id: int | None = Form(None),
    category_name: str | None = Form(None),
    api_endpoint_id: int = Form(...),
    validation_rules: str = Form("[]"),
    special_cases: str = Form("{}"),
    request_json: UploadFile = File(...),
    truth_json: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    endpoint = db.get(APIEndpoint, api_endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")

    normalized_category_name = (category_name or "").strip()
    if category_id is None and not normalized_category_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either category_id or category_name is required",
        )

    if normalized_category_name:
        category = get_or_create_category(db, name=normalized_category_name)
    else:
        category = db.get(TestCaseCategory, category_id)
        if not category:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case category not found")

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

    generated_name = name.strip()
    if not generated_name:
        existing_count = db.query(TestCase).filter(TestCase.category_id == category.id).count()
        generated_name = f"{category.name} - Case {existing_count + 1}"

    test_case = create_test_case(
        db,
        name=generated_name,
        category_id=category.id,
        api_endpoint_id=api_endpoint_id,
        request_json_path=request_path,
        truth_json_path=truth_path,
        validation_rules=parsed_rules,
        special_cases=parsed_special_cases,
    )

    return {
        "test_case": _serialize_test_case(test_case),
        "meta": {
            "api_endpoint_name": endpoint.name,
            "validation_rule_count": len(parsed_rules),
        },
    }


@router.get("/", response_model=list[TestCaseRead])
def read_test_cases(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    cases = list_test_cases(db, skip=skip, limit=limit)
    return [_serialize_test_case(test_case) for test_case in cases]


@router.get("/categories", response_model=list[TestCaseCategoryRead])
def read_test_case_categories(db: Session = Depends(get_db)):
    return list_categories(db)


@router.put("/{test_case_id}", response_model=TestCaseRead)
def update_test_case(test_case_id: int, payload: TestCaseUpdate, db: Session = Depends(get_db)):
    test_case = db.get(TestCase, test_case_id)
    if not test_case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case not found")

    endpoint = db.get(APIEndpoint, payload.api_endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")

    category = db.get(TestCaseCategory, payload.category_id)
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case category not found")

    test_case.name = payload.name.strip()
    test_case.category_id = payload.category_id
    test_case.api_endpoint_id = payload.api_endpoint_id
    test_case.validation_rules = payload.validation_rules
    test_case.special_cases = payload.special_cases
    test_case.is_active = payload.is_active

    db.add(test_case)
    db.commit()
    db.refresh(test_case)
    return _serialize_test_case(test_case)


@router.delete("/{test_case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test_case(test_case_id: int, db: Session = Depends(get_db)):
    test_case = db.get(TestCase, test_case_id)
    if not test_case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test case not found")

    try:
        db.delete(test_case)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Test case cannot be deleted because it has related execution history",
        ) from None
    return None
