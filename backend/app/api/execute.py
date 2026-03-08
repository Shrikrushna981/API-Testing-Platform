import asyncio
import json
import logging
import re
import time
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.db.session import get_db
from app.models.execution_run import ExecutionRun
from app.models.scheduled_execution import ScheduledExecution
from app.models.test_case import TestCase
from app.models.test_result import TestResult
from app.schemas.execution import (
    ClientExecuteCompleteRequest,
    ClientExecuteStartResponse,
    ExecuteAcceptedResponse,
    ExecuteRequest,
    ExecuteResponse,
)

router = APIRouter()
logger = logging.getLogger("ocr-testing-platform.execute")
SECONDS_PER_TEST_CASE_MIN = 15
SECONDS_PER_TEST_CASE_MAX = 20
REQUEST_TIMEOUT_SECONDS = 60.0


def _db_safe_response_payload(value: Any) -> dict[str, Any] | list[Any]:
    if isinstance(value, (dict, list)):
        return value
    # SQL Server check constraint expects valid JSON object/array, not JSON literal null.
    return {}


def _extract_by_path(payload: Any, path: str) -> tuple[bool, Any]:
    current = payload
    if not path:
        return True, current

    for part in path.split("."):
        if isinstance(current, dict):
            if part not in current:
                return False, None
            current = current[part]
            continue

        if isinstance(current, list):
            if not part.isdigit():
                return False, None
            idx = int(part)
            if idx < 0 or idx >= len(current):
                return False, None
            current = current[idx]
            continue

        return False, None

    return True, current


def _flatten_to_strings(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    if isinstance(value, (int, float, bool)):
        return [str(value)]
    if isinstance(value, list):
        out: list[str] = []
        for item in value:
            out.extend(_flatten_to_strings(item))
        return out
    return [str(value)]


def _normalize_digits(text: str) -> str:
    return re.sub(r"\D", "", text)


def _normalize_text(text: str) -> str:
    return " ".join(text.lower().split())


def _fuzzy_contains(text: str, needle: str, threshold: float) -> bool:
    haystack = _normalize_text(text)
    target = _normalize_text(needle)

    if not target:
        return True
    if target in haystack:
        return True

    n = len(target)
    if n < 4:
        return False

    best = 0.0
    step = max(1, n // 6)
    for idx in range(0, max(1, len(haystack) - n + 1), step):
        window = haystack[idx : idx + n]
        score = SequenceMatcher(None, target, window).ratio()
        if score > best:
            best = score
        if best >= threshold:
            return True

    return best >= threshold


async def _call_ocr_raw_text(client: httpx.AsyncClient, base64_content: str) -> list[str]:
    logger.debug("Calling OCR raw text API")
    response = await client.post(
        settings.OCR_RAW_TEXT_API_URL,
        json={"base64_content": base64_content},
        timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=10.0),
    )
    response.raise_for_status()

    payload = response.json()
    pages = payload.get("pages", []) if isinstance(payload, dict) else []
    page_texts: list[str] = []
    for page in pages:
        if isinstance(page, dict):
            page_texts.append(str(page.get("text", "")))

    return page_texts


async def _evaluate_aadhaar_masking(
    actual_payload: Any,
    case_id: int,
    config: dict[str, Any],
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    if not isinstance(config, dict) or not config.get("enabled"):
        return []

    base64_paths = [item for item in config.get("base64_fields", []) if isinstance(item, str)]
    aadhaar_paths = [item for item in config.get("aadhaar_number_fields", []) if isinstance(item, str)]

    if not base64_paths or not aadhaar_paths:
        return [
            {
                "path": "special_cases.aadhaar_masking",
                "reason": "special_case_config_error",
                "expected": "base64_fields and aadhaar_number_fields must be configured",
                "actual": None,
            }
        ]

    base64_values: list[str] = []
    aadhaar_values: list[str] = []

    for path in base64_paths:
        ok, value = _extract_by_path(actual_payload, path)
        if ok:
            base64_values.extend([v for v in _flatten_to_strings(value) if v])

    for path in aadhaar_paths:
        ok, value = _extract_by_path(actual_payload, path)
        if ok:
            aadhaar_values.extend([v for v in _flatten_to_strings(value) if v])

    if not base64_values or not aadhaar_values:
        return [
            {
                "path": "special_cases.aadhaar_masking",
                "reason": "special_case_input_missing",
                "expected": {
                    "base64_fields": base64_paths,
                    "aadhaar_number_fields": aadhaar_paths,
                },
                "actual": {
                    "base64_found": len(base64_values),
                    "aadhaar_found": len(aadhaar_values),
                },
            }
        ]

    mismatches: list[dict[str, Any]] = []

    for base64_item in base64_values:
        try:
            texts = await _call_ocr_raw_text(client, base64_item)
        except (httpx.RequestError, httpx.HTTPStatusError, ValueError) as exc:
            mismatches.append(
                {
                    "path": "special_cases.aadhaar_masking",
                    "reason": "special_case_ocr_error",
                    "expected": "OCR raw text extraction should succeed",
                    "actual": str(exc),
                }
            )
            continue

        merged_text = "\n".join(texts)
        normalized_raw = _normalize_digits(merged_text)

        for aadhaar in aadhaar_values:
            normalized_aadhaar = _normalize_digits(aadhaar)
            if normalized_aadhaar and normalized_aadhaar in normalized_raw:
                mismatches.append(
                    {
                        "path": "special_cases.aadhaar_masking",
                        "reason": "aadhaar_unmasked",
                        "expected": "Aadhaar number should not appear in OCR raw text",
                        "actual": {
                            "test_case_id": case_id,
                            "aadhaar_number": aadhaar,
                        },
                    }
                )

    return mismatches


async def _evaluate_watermarking(
    actual_payload: Any,
    config: dict[str, Any],
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    if not isinstance(config, dict) or not config.get("enabled"):
        return []

    base64_paths = [item for item in config.get("base64_fields", []) if isinstance(item, str)]
    watermark_text = str(config.get("watermark_text", "")).strip()
    threshold = float(config.get("threshold", 0.8) or 0.8)

    if not base64_paths or not watermark_text:
        return [
            {
                "path": "special_cases.watermarking",
                "reason": "special_case_config_error",
                "expected": "base64_fields and watermark_text must be configured",
                "actual": None,
            }
        ]

    base64_values: list[str] = []
    for path in base64_paths:
        ok, value = _extract_by_path(actual_payload, path)
        if ok:
            base64_values.extend([v for v in _flatten_to_strings(value) if v])

    if not base64_values:
        return [
            {
                "path": "special_cases.watermarking",
                "reason": "special_case_input_missing",
                "expected": {"base64_fields": base64_paths},
                "actual": {"base64_found": 0},
            }
        ]

    mismatches: list[dict[str, Any]] = []

    for base64_item in base64_values:
        try:
            texts = await _call_ocr_raw_text(client, base64_item)
        except (httpx.RequestError, httpx.HTTPStatusError, ValueError) as exc:
            mismatches.append(
                {
                    "path": "special_cases.watermarking",
                    "reason": "special_case_ocr_error",
                    "expected": "OCR raw text extraction should succeed",
                    "actual": str(exc),
                }
            )
            continue

        merged_text = "\n".join(texts)
        if not _fuzzy_contains(merged_text, watermark_text, threshold):
            mismatches.append(
                {
                    "path": "special_cases.watermarking",
                    "reason": "watermark_not_found",
                    "expected": {
                        "watermark_text": watermark_text,
                        "threshold": threshold,
                    },
                    "actual": "Watermark text did not meet similarity threshold in OCR raw text",
                }
            )

    return mismatches


async def _evaluate_custom_special_cases(
    actual_payload: Any,
    special_cases: dict[str, Any],
    case_id: int,
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    mismatches: list[dict[str, Any]] = []
    mismatches.extend(await _evaluate_aadhaar_masking(actual_payload, case_id, special_cases.get("aadhaar_masking", {}), client))
    mismatches.extend(await _evaluate_watermarking(actual_payload, special_cases.get("watermarking", {}), client))
    return mismatches


async def _read_json_file(path: str) -> Any:
    file_path = Path(path)

    def _reader() -> Any:
        with file_path.open("r", encoding="utf-8") as handle:
            return json.load(handle)

    return await asyncio.to_thread(_reader)


async def _execute_single_test(case_snapshot: dict[str, Any], client: httpx.AsyncClient) -> dict[str, Any]:
    started = time.perf_counter()

    try:
        request_json, truth_json = await asyncio.gather(
            _read_json_file(case_snapshot["request_json_path"]),
            _read_json_file(case_snapshot["truth_json_path"]),
        )
    except FileNotFoundError as exc:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": f"Input file not found: {exc.filename}",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }
    except json.JSONDecodeError:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": "Invalid JSON found in request or truth payload file",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }
    except OSError as exc:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": f"Failed reading payload file: {exc}",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }

    method = case_snapshot["method"].upper()
    url = case_snapshot["url"]
    headers = case_snapshot.get("headers") or {}

    try:
        response = await client.request(method=method, url=url, json=request_json, headers=headers)
    except httpx.TimeoutException:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": "Time Out",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }
    except httpx.RequestError as exc:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": f"Network error: {exc}",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }

    if response.status_code >= 400:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "FAILED",
            "http_status_code": response.status_code,
            "error_message": f"HTTP {response.status_code}",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }

    try:
        actual_payload = response.json()
    except ValueError:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "FAILED",
            "http_status_code": response.status_code,
            "error_message": "Response is not valid JSON",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }

    mismatches: list[dict[str, Any]] = []
    for path in case_snapshot.get("validation_rules") or []:
        expected_ok, expected_value = _extract_by_path(truth_json, path)
        actual_ok, actual_value = _extract_by_path(actual_payload, path)

        if not expected_ok:
            mismatches.append(
                {
                    "path": path,
                    "reason": "missing_in_truth",
                    "expected": None,
                    "actual": actual_value if actual_ok else None,
                }
            )
            continue

        if not actual_ok:
            mismatches.append(
                {
                    "path": path,
                    "reason": "missing_in_response",
                    "expected": expected_value,
                    "actual": None,
                }
            )
            continue

        if expected_value != actual_value:
            mismatches.append(
                {
                    "path": path,
                    "reason": "value_mismatch",
                    "expected": expected_value,
                    "actual": actual_value,
                }
            )

    custom_special_case_mismatches = await _evaluate_custom_special_cases(
        actual_payload,
        case_snapshot.get("special_cases") or {},
        case_snapshot["id"],
        client,
    )
    mismatches.extend(custom_special_case_mismatches)

    status = "PASSED" if not mismatches else "FAILED"
    return {
        "test_case_id": case_snapshot["id"],
        "api_endpoint_id": case_snapshot["api_endpoint_id"],
        "status": status,
        "http_status_code": response.status_code,
        "error_message": None,
        "mismatches": mismatches,
        "response_payload": actual_payload,
        "duration_ms": int((time.perf_counter() - started) * 1000),
    }


async def _evaluate_client_result(
    case_snapshot: dict[str, Any],
    provided_result: dict[str, Any] | None,
    client: httpx.AsyncClient,
) -> dict[str, Any]:
    started = time.perf_counter()
    duration_ms = (provided_result or {}).get("duration_ms")

    if not provided_result:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": None,
            "error_message": "Client did not submit execution result for selected test case",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": duration_ms,
        }

    if provided_result.get("error_message"):
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": provided_result.get("http_status_code"),
            "error_message": provided_result.get("error_message"),
            "mismatches": [],
            "response_payload": None,
            "duration_ms": duration_ms,
        }

    http_status_code = provided_result.get("http_status_code")
    if http_status_code is not None and http_status_code >= 400:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "FAILED",
            "http_status_code": http_status_code,
            "error_message": f"HTTP {http_status_code}",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": duration_ms,
        }

    actual_payload = provided_result.get("response_payload")
    if not isinstance(actual_payload, dict):
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "FAILED",
            "http_status_code": http_status_code,
            "error_message": "Response is not valid JSON object",
            "mismatches": [],
            "response_payload": None,
            "duration_ms": duration_ms,
        }

    try:
        truth_json = await _read_json_file(case_snapshot["truth_json_path"])
    except (FileNotFoundError, json.JSONDecodeError, OSError) as exc:
        return {
            "test_case_id": case_snapshot["id"],
            "api_endpoint_id": case_snapshot["api_endpoint_id"],
            "status": "ERROR",
            "http_status_code": http_status_code,
            "error_message": f"Failed reading truth file: {exc}",
            "mismatches": [],
            "response_payload": actual_payload,
            "duration_ms": duration_ms or int((time.perf_counter() - started) * 1000),
        }

    mismatches: list[dict[str, Any]] = []
    for path in case_snapshot.get("validation_rules") or []:
        expected_ok, expected_value = _extract_by_path(truth_json, path)
        actual_ok, actual_value = _extract_by_path(actual_payload, path)

        if not expected_ok:
            mismatches.append(
                {
                    "path": path,
                    "reason": "missing_in_truth",
                    "expected": None,
                    "actual": actual_value if actual_ok else None,
                }
            )
            continue

        if not actual_ok:
            mismatches.append(
                {
                    "path": path,
                    "reason": "missing_in_response",
                    "expected": expected_value,
                    "actual": None,
                }
            )
            continue

        if expected_value != actual_value:
            mismatches.append(
                {
                    "path": path,
                    "reason": "value_mismatch",
                    "expected": expected_value,
                    "actual": actual_value,
                }
            )

    custom_special_case_mismatches = await _evaluate_custom_special_cases(
        actual_payload,
        case_snapshot.get("special_cases") or {},
        case_snapshot["id"],
        client,
    )
    mismatches.extend(custom_special_case_mismatches)
    status = "PASSED" if not mismatches else "FAILED"

    return {
        "test_case_id": case_snapshot["id"],
        "api_endpoint_id": case_snapshot["api_endpoint_id"],
        "status": status,
        "http_status_code": http_status_code,
        "error_message": None,
        "mismatches": mismatches,
        "response_payload": actual_payload,
        "duration_ms": duration_ms or int((time.perf_counter() - started) * 1000),
    }


def prepare_case_snapshots(db: Session, requested_ids: list[int]) -> tuple[list[dict[str, Any]], list[int]]:
    test_cases = (
        db.query(TestCase)
        .options(joinedload(TestCase.api_endpoint))
        .filter(TestCase.id.in_(requested_ids), TestCase.is_active == True)
        .order_by(TestCase.id.asc())
        .all()
    )

    case_by_id = {case.id: case for case in test_cases}
    missing_ids = [case_id for case_id in requested_ids if case_id not in case_by_id]

    snapshots: list[dict[str, Any]] = []
    for case_id in requested_ids:
        case = case_by_id.get(case_id)
        if not case:
            continue

        snapshots.append(
            {
                "id": case.id,
                "name": case.name,
                "api_endpoint_id": case.api_endpoint_id,
                "request_json_path": case.request_json_path,
                "truth_json_path": case.truth_json_path,
                "validation_rules": case.validation_rules or [],
                "special_cases": case.special_cases or {},
                "url": case.api_endpoint.url,
                "method": case.api_endpoint.method,
                "headers": case.api_endpoint.headers or {},
            }
        )

    return snapshots, missing_ids


async def execute_test_cases_internal(
    db: Session,
    test_case_ids: list[int],
    description: str,
    *,
    trigger_type: str = "MANUAL",
    scheduled_execution_id: int | None = None,
    execution_run_id: int | None = None,
) -> dict[str, Any]:
    logger.info("Execution requested for %s test case ids", len(test_case_ids))
    requested_ids = list(dict.fromkeys(test_case_ids))
    normalized_description = description.strip()

    if execution_run_id is not None:
        run = db.get(ExecutionRun, execution_run_id)
        if not run:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution run not found")
        run.description = normalized_description
        run.trigger_type = trigger_type
        run.scheduled_execution_id = scheduled_execution_id
        run.status = "RUNNING"
        run.requested_test_case_ids = requested_ids
        run.total_tests = len(requested_ids)
        run.passed_tests = 0
        run.failed_tests = 0
        run.completed_at = None
        db.add(run)
        db.commit()
        db.refresh(run)
    else:
        run = ExecutionRun(
            description=normalized_description,
            trigger_type=trigger_type,
            scheduled_execution_id=scheduled_execution_id,
            status="RUNNING",
            requested_test_case_ids=requested_ids,
            total_tests=len(requested_ids),
            passed_tests=0,
            failed_tests=0,
        )
        db.add(run)
        db.commit()
        db.refresh(run)

    snapshots, missing_ids = prepare_case_snapshots(db, requested_ids)
    if missing_ids:
        logger.warning("Execution requested with missing/inactive test cases: %s", missing_ids)

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=10.0)) as client:
            execution_results = await asyncio.gather(*[_execute_single_test(snapshot, client) for snapshot in snapshots])
    except Exception as exc:
        logger.exception("Execution engine failed")
        run.status = "FAILED"
        run.passed_tests = 0
        run.failed_tests = len(requested_ids)
        run.completed_at = datetime.utcnow()
        db.add(run)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Execution engine failed: {exc}",
        ) from exc

    db_results: list[TestResult] = []
    for result in execution_results:
        db_results.append(
            TestResult(
                execution_run_id=run.id,
                test_case_id=result["test_case_id"],
                api_endpoint_id=result["api_endpoint_id"],
                status=result["status"],
                http_status_code=result["http_status_code"],
                error_message=result["error_message"],
                mismatches=result["mismatches"],
                response_payload=_db_safe_response_payload(result["response_payload"]),
                duration_ms=result["duration_ms"],
            )
        )

    if db_results:
        db.add_all(db_results)

    passed_tests = sum(1 for result in execution_results if result["status"] == "PASSED")
    failed_tests = len(requested_ids) - passed_tests

    run.status = "COMPLETED"
    run.passed_tests = passed_tests
    run.failed_tests = failed_tests
    run.completed_at = datetime.utcnow()

    db.add(run)
    db.commit()
    db.refresh(run)

    response_results = [
        {
            "test_case_id": result["test_case_id"],
            "api_endpoint_id": result["api_endpoint_id"],
            "status": result["status"],
            "http_status_code": result["http_status_code"],
            "error_message": result["error_message"],
            "mismatches": result["mismatches"],
            "duration_ms": result["duration_ms"],
        }
        for result in execution_results
    ]

    response_results.extend(
        [
            {
                "test_case_id": missing_id,
                "api_endpoint_id": None,
                "status": "ERROR",
                "http_status_code": None,
                "error_message": "Test case not found or inactive",
                "mismatches": [],
                "duration_ms": None,
            }
            for missing_id in missing_ids
        ]
    )

    for missing_id in missing_ids:
        db_results.append(
            TestResult(
                execution_run_id=run.id,
                test_case_id=None,
                api_endpoint_id=None,
                status="ERROR",
                http_status_code=None,
                error_message=f"Selected test case ID {missing_id} not found or inactive",
                mismatches=[],
                response_payload={},
                duration_ms=None,
            )
        )

    if missing_ids:
        db.add_all(db_results[len(execution_results) :])
        db.commit()

    return {
        "execution_run_id": run.id,
        "status": run.status,
        "total_tests": run.total_tests,
        "passed_tests": run.passed_tests,
        "failed_tests": run.failed_tests,
        "results": response_results,
    }


def create_execution_run(
    db: Session,
    *,
    description: str,
    trigger_type: str,
    test_case_ids: list[int],
    scheduled_execution_id: int | None = None,
) -> ExecutionRun:
    requested_ids = list(dict.fromkeys(test_case_ids))
    run = ExecutionRun(
        description=description.strip(),
        trigger_type=trigger_type,
        scheduled_execution_id=scheduled_execution_id,
        status="RUNNING",
        requested_test_case_ids=requested_ids,
        total_tests=len(requested_ids),
        passed_tests=0,
        failed_tests=0,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


async def _enqueue_execution_job(
    *,
    execution_run_id: int,
    test_case_ids: list[int],
    description: str,
    trigger_type: str,
    scheduled_execution_id: int | None = None,
) -> None:
    # Local import avoids circular dependency between API execution module and queue consumer.
    from app.services.execution_queue import enqueue_execution_message

    await enqueue_execution_message(
        {
            "execution_run_id": execution_run_id,
            "test_case_ids": list(dict.fromkeys(test_case_ids)),
            "description": description.strip(),
            "trigger_type": trigger_type,
            "scheduled_execution_id": scheduled_execution_id,
        }
    )


@router.post("/execute", response_model=ExecuteAcceptedResponse)
async def execute_test_cases(payload: ExecuteRequest, db: Session = Depends(get_db)):
    requested_ids = list(dict.fromkeys(payload.test_case_ids))
    normalized_description = payload.description.strip()
    run = create_execution_run(
        db,
        description=normalized_description,
        trigger_type="MANUAL",
        test_case_ids=requested_ids,
    )
    try:
        await _enqueue_execution_job(
            execution_run_id=run.id,
            test_case_ids=requested_ids,
            description=normalized_description,
            trigger_type="MANUAL",
        )
    except Exception as exc:
        logger.exception("Failed to enqueue execution run_id=%s", run.id)
        run.status = "FAILED"
        run.passed_tests = 0
        run.failed_tests = run.total_tests
        run.completed_at = datetime.utcnow()
        db.add(run)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Failed to enqueue execution: {exc}",
        ) from exc

    estimated_min = len(requested_ids) * SECONDS_PER_TEST_CASE_MIN
    estimated_max = len(requested_ids) * SECONDS_PER_TEST_CASE_MAX
    return {
        "execution_run_id": run.id,
        "status": run.status,
        "estimated_seconds_min": estimated_min,
        "estimated_seconds_max": estimated_max,
        "message": "Execution started. Check execution results page after the estimated time.",
    }


@router.post("/execute/client/start", response_model=ClientExecuteStartResponse)
async def start_client_side_execution(payload: ExecuteRequest, db: Session = Depends(get_db)):
    requested_ids = list(dict.fromkeys(payload.test_case_ids))
    if payload.scheduled_execution_id is not None:
        schedule = db.get(ScheduledExecution, payload.scheduled_execution_id)
        if not schedule:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scheduled execution not found")
    run = ExecutionRun(
        description=payload.description.strip(),
        trigger_type="SCHEDULED" if payload.scheduled_execution_id else "MANUAL_CLIENT",
        scheduled_execution_id=payload.scheduled_execution_id,
        status="RUNNING",
        requested_test_case_ids=requested_ids,
        total_tests=len(requested_ids),
        passed_tests=0,
        failed_tests=0,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    test_cases = (
        db.query(TestCase)
        .options(joinedload(TestCase.api_endpoint))
        .filter(TestCase.id.in_(requested_ids), TestCase.is_active == True)
        .order_by(TestCase.id.asc())
        .all()
    )
    case_by_id = {case.id: case for case in test_cases}
    missing_ids = [case_id for case_id in requested_ids if case_id not in case_by_id]

    prepared_cases: list[dict[str, Any]] = []
    for case_id in requested_ids:
        case = case_by_id.get(case_id)
        if not case:
            continue

        try:
            request_payload = await _read_json_file(case.request_json_path)
        except (FileNotFoundError, json.JSONDecodeError, OSError):
            missing_ids.append(case_id)
            continue

        if not isinstance(request_payload, dict):
            missing_ids.append(case_id)
            continue

        prepared_cases.append(
            {
                "test_case_id": case.id,
                "api_endpoint_id": case.api_endpoint_id,
                "url": case.api_endpoint.url,
                "method": case.api_endpoint.method.upper(),
                "headers": case.api_endpoint.headers or {},
                "request_payload": request_payload,
            }
        )

    return {
        "execution_run_id": run.id,
        "test_cases": prepared_cases,
        "missing_test_case_ids": sorted(set(missing_ids)),
    }


@router.post("/execute/client/complete", response_model=ExecuteResponse)
async def complete_client_side_execution(payload: ClientExecuteCompleteRequest, db: Session = Depends(get_db)):
    run = db.get(ExecutionRun, payload.execution_run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution run not found")
    if run.status != "RUNNING":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Execution run is not in RUNNING state")

    requested_ids = list(dict.fromkeys(run.requested_test_case_ids or []))
    test_cases = (
        db.query(TestCase)
        .options(joinedload(TestCase.api_endpoint))
        .filter(TestCase.id.in_(requested_ids), TestCase.is_active == True)
        .order_by(TestCase.id.asc())
        .all()
    )
    case_by_id = {case.id: case for case in test_cases}
    missing_ids = [case_id for case_id in requested_ids if case_id not in case_by_id]

    provided_result_map: dict[int, dict[str, Any]] = {}
    for item in payload.results:
        provided_result_map[item.test_case_id] = item.model_dump()

    snapshots: list[dict[str, Any]] = []
    for case_id in requested_ids:
        case = case_by_id.get(case_id)
        if not case:
            continue
        snapshots.append(
            {
                "id": case.id,
                "name": case.name,
                "api_endpoint_id": case.api_endpoint_id,
                "request_json_path": case.request_json_path,
                "truth_json_path": case.truth_json_path,
                "validation_rules": case.validation_rules or [],
                "special_cases": case.special_cases or {},
            }
        )

    async with httpx.AsyncClient(timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=10.0)) as client:
        execution_results = await asyncio.gather(
            *[
                _evaluate_client_result(snapshot, provided_result_map.get(snapshot["id"]), client)
                for snapshot in snapshots
            ]
        )

    db_results: list[TestResult] = []
    for result in execution_results:
        db_results.append(
            TestResult(
                execution_run_id=run.id,
                test_case_id=result["test_case_id"],
                api_endpoint_id=result["api_endpoint_id"],
                status=result["status"],
                http_status_code=result["http_status_code"],
                error_message=result["error_message"],
                mismatches=result["mismatches"],
                response_payload=_db_safe_response_payload(result["response_payload"]),
                duration_ms=result["duration_ms"],
            )
        )

    response_results = [
        {
            "test_case_id": result["test_case_id"],
            "api_endpoint_id": result["api_endpoint_id"],
            "status": result["status"],
            "http_status_code": result["http_status_code"],
            "error_message": result["error_message"],
            "mismatches": result["mismatches"],
            "duration_ms": result["duration_ms"],
        }
        for result in execution_results
    ]

    for missing_id in missing_ids:
        db_results.append(
            TestResult(
                execution_run_id=run.id,
                test_case_id=None,
                api_endpoint_id=None,
                status="ERROR",
                http_status_code=None,
                error_message=f"Selected test case ID {missing_id} not found or inactive",
                mismatches=[],
                response_payload={},
                duration_ms=None,
            )
        )
        response_results.append(
            {
                "test_case_id": missing_id,
                "api_endpoint_id": None,
                "status": "ERROR",
                "http_status_code": None,
                "error_message": "Test case not found or inactive",
                "mismatches": [],
                "duration_ms": None,
            }
        )

    if db_results:
        db.add_all(db_results)

    passed_tests = sum(1 for result in response_results if result["status"] == "PASSED")
    failed_tests = len(requested_ids) - passed_tests
    run.status = "COMPLETED"
    run.passed_tests = passed_tests
    run.failed_tests = failed_tests
    run.completed_at = datetime.utcnow()
    db.add(run)
    db.commit()
    db.refresh(run)

    return {
        "execution_run_id": run.id,
        "status": run.status,
        "total_tests": run.total_tests,
        "passed_tests": run.passed_tests,
        "failed_tests": run.failed_tests,
        "results": response_results,
    }
