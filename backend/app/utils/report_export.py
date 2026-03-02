import json
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session, joinedload

from app.models.execution_run import ExecutionRun
from app.models.test_result import TestResult


def _derive_error_category(result: TestResult) -> str:
    if result.status == "PASSED":
        return ""
    if result.error_message:
        return result.error_message
    if result.mismatches:
        first_reason = result.mismatches[0].get("reason")
        return str(first_reason or "validation_mismatch")
    return "unknown"


def _serialize_mismatch_values(mismatches: list[dict], value_key: str) -> str:
    values = [json.dumps(item.get(value_key), ensure_ascii=True) for item in mismatches if value_key in item]
    return "; ".join(values)


def _serialize_mismatch_fields(mismatches: list[dict]) -> str:
    fields = [str(item.get("path")) for item in mismatches if item.get("path")]
    return ", ".join(fields)


def build_execution_report(db: Session, execution_run_id: int, reports_dir: str) -> tuple[ExecutionRun | None, Path]:
    run = db.query(ExecutionRun).filter(ExecutionRun.id == execution_run_id).first()
    if not run:
        return None, Path()

    results = (
        db.query(TestResult)
        .options(joinedload(TestResult.test_case))
        .filter(TestResult.execution_run_id == execution_run_id)
        .order_by(TestResult.id.asc())
        .all()
    )

    rows: list[dict] = []
    for result in results:
        mismatches = result.mismatches or []
        if result.test_case:
            test_case_name = result.test_case.name
        elif result.test_case_id:
            test_case_name = f"TestCase#{result.test_case_id}"
        else:
            test_case_name = "Unknown/Inactive Test Case"

        rows.append(
            {
                "Test Case Name": test_case_name,
                "Status": result.status,
                "Error Category": _derive_error_category(result),
                "Expected Value": _serialize_mismatch_values(mismatches, "expected"),
                "Actual Value": _serialize_mismatch_values(mismatches, "actual"),
                "Mismatched Fields": _serialize_mismatch_fields(mismatches),
                "Execution Time": result.duration_ms,
            }
        )

    report_dir_path = Path(reports_dir)
    report_dir_path.mkdir(parents=True, exist_ok=True)
    report_path = report_dir_path / f"execution_run_{execution_run_id}.xlsx"

    df = pd.DataFrame(
        rows,
        columns=[
            "Test Case Name",
            "Status",
            "Error Category",
            "Expected Value",
            "Actual Value",
            "Mismatched Fields",
            "Execution Time",
        ],
    )
    df.to_excel(report_path, index=False, engine="openpyxl")

    return run, report_path
