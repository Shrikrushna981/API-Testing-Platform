from sqlalchemy.orm import Session

from app.models.test_case import TestCase


def create_test_case(
    db: Session,
    *,
    name: str,
    api_endpoint_id: int,
    request_json_path: str,
    truth_json_path: str,
    validation_rules: list[str],
    special_cases: dict[str, bool],
) -> TestCase:
    test_case = TestCase(
        name=name,
        api_endpoint_id=api_endpoint_id,
        request_json_path=request_json_path,
        truth_json_path=truth_json_path,
        validation_rules=validation_rules,
        special_cases=special_cases,
    )
    db.add(test_case)
    db.commit()
    db.refresh(test_case)
    return test_case


def list_test_cases(db: Session, skip: int = 0, limit: int = 100) -> list[TestCase]:
    return db.query(TestCase).offset(skip).limit(limit).all()