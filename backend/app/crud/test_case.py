from sqlalchemy.orm import Session

from app.models.test_case import TestCase
from app.models.test_case_category import TestCaseCategory


def get_or_create_category(db: Session, *, name: str) -> TestCaseCategory:
    normalized = name.strip()
    matches = (
        db.query(TestCaseCategory)
        .filter(TestCaseCategory.name == normalized)
        .order_by(TestCaseCategory.id.asc())
        .all()
    )
    category = matches[0] if matches else None
    if category:
        return category

    category = TestCaseCategory(name=normalized)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


def list_categories(db: Session) -> list[TestCaseCategory]:
    return db.query(TestCaseCategory).order_by(TestCaseCategory.name.asc()).all()


def create_test_case(
    db: Session,
    *,
    name: str,
    category_id: int,
    api_endpoint_id: int,
    request_json_path: str,
    truth_json_path: str,
    validation_rules: list[str],
    special_cases: dict,
) -> TestCase:
    test_case = TestCase(
        name=name,
        category_id=category_id,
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
    return (
        db.query(TestCase)
        .join(TestCaseCategory, TestCase.category_id == TestCaseCategory.id)
        .order_by(TestCaseCategory.name.asc(), TestCase.id.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )
