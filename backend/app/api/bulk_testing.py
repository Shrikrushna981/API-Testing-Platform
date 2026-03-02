import asyncio
import base64
import copy
import json
import logging
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

import httpx
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from app.core.config import settings
from app.schemas.bulk_testing import BulkReportListResponse, BulkTestRunRequest, BulkTestRunResponse

router = APIRouter()
logger = logging.getLogger("ocr-testing-platform.bulk-testing")


def _extract_by_path(payload, path: str):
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


def _set_by_path(payload, path: str, value):
    if not path:
        raise ValueError("document_base64_field_path cannot be empty")

    parts = path.split(".")
    current = payload

    for index, part in enumerate(parts[:-1]):
        next_part = parts[index + 1]

        if isinstance(current, dict):
            if part not in current or current[part] is None:
                current[part] = [] if next_part.isdigit() else {}
            current = current[part]
            continue

        if isinstance(current, list):
            if not part.isdigit():
                raise ValueError(f"Invalid list index in path: {part}")
            idx = int(part)
            while len(current) <= idx:
                current.append({} if not next_part.isdigit() else [])
            current = current[idx]
            continue

        raise ValueError(f"Unable to traverse path segment: {part}")

    last = parts[-1]
    if isinstance(current, dict):
        current[last] = value
        return

    if isinstance(current, list):
        if not last.isdigit():
            raise ValueError(f"Invalid final list index: {last}")
        idx = int(last)
        while len(current) <= idx:
            current.append(None)
        current[idx] = value
        return

    raise ValueError("Unable to set value at target path")


def _list_local_documents(folder_path: str):
    logger.info("Loading local documents from %s", folder_path)
    root = Path(folder_path)
    if not root.exists() or not root.is_dir():
        raise HTTPException(status_code=400, detail="Local source_path is not a valid directory")

    files = [file_path for file_path in root.rglob("*") if file_path.is_file()]
    if not files:
        raise HTTPException(status_code=400, detail="No documents found in local directory")

    return [
        {
            "document_name": file_path.name,
            "bytes": file_path.read_bytes(),
        }
        for file_path in files
    ]


def _parse_gcs_path(gcs_path: str):
    if not gcs_path.startswith("gs://"):
        raise HTTPException(status_code=400, detail="GCS source_path must start with gs://")

    parsed = urlparse(gcs_path)
    bucket = parsed.netloc
    prefix = parsed.path.lstrip("/")
    return bucket, prefix


def _list_gcs_documents(gcs_path: str):
    logger.info("Loading GCS documents from %s", gcs_path)
    try:
        from google.cloud import storage
    except ImportError as exc:
        raise HTTPException(status_code=500, detail="google-cloud-storage dependency is not available") from exc

    bucket_name, prefix = _parse_gcs_path(gcs_path)
    client = storage.Client()
    blobs = list(client.list_blobs(bucket_name, prefix=prefix))

    documents = []
    for blob in blobs:
        if blob.name.endswith("/"):
            continue
        documents.append(
            {
                "document_name": Path(blob.name).name,
                "bytes": blob.download_as_bytes(),
            }
        )

    if not documents:
        raise HTTPException(status_code=400, detail="No documents found in GCS path")

    return documents


def _normalize_response_value(value):
    if value is None:
        return ""
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


async def _execute_single_document(document, payload: BulkTestRunRequest, client: httpx.AsyncClient):
    request_payload = copy.deepcopy(payload.sample_request_body)
    document_b64 = base64.b64encode(document["bytes"]).decode("utf-8")

    try:
        _set_by_path(request_payload, payload.document_base64_field_path, document_b64)
    except ValueError as exc:
        return {
            "document_name": document["document_name"],
            "ok": False,
            "error": str(exc),
            "response": None,
        }

    try:
        response = await client.request(
            method=payload.method.upper(),
            url=payload.api_url,
            headers=payload.headers,
            json=request_payload,
        )
        response.raise_for_status()
    except (httpx.RequestError, httpx.HTTPStatusError) as exc:
        logger.warning("Bulk request failed for document=%s error=%s", document["document_name"], str(exc))
        return {
            "document_name": document["document_name"],
            "ok": False,
            "error": str(exc),
            "response": None,
        }

    try:
        response_json = response.json()
    except ValueError:
        return {
            "document_name": document["document_name"],
            "ok": False,
            "error": "API response is not valid JSON",
            "response": None,
        }

    return {
        "document_name": document["document_name"],
        "ok": True,
        "error": None,
        "response": response_json,
    }


def _build_download_url(request: Request, file_name: str) -> str:
    base_url = str(request.base_url).rstrip("/")
    return f"{base_url}{settings.API_BASE_PREFIX}/bulk-tests/reports/{file_name}"


@router.post("/bulk-tests/run", response_model=BulkTestRunResponse)
async def run_bulk_test(payload: BulkTestRunRequest, request: Request):
    logger.info(
        "Bulk test run started | source_type=%s source_path=%s selected_fields=%s",
        payload.source_type,
        payload.source_path,
        len(payload.selected_response_fields),
    )
    if payload.source_type == "local":
        documents = await asyncio.to_thread(_list_local_documents, payload.source_path)
    else:
        documents = await asyncio.to_thread(_list_gcs_documents, payload.source_path)

    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=20.0)) as client:
        results = await asyncio.gather(*[_execute_single_document(doc, payload, client) for doc in documents])

    rows = []
    success_count = 0
    failed_count = 0

    for result in results:
        row = {"Document Name": result["document_name"]}

        if result["ok"] and result["response"] is not None:
            success_count += 1
            for field_path in payload.selected_response_fields:
                found, value = _extract_by_path(result["response"], field_path)
                row[field_path] = _normalize_response_value(value) if found else ""
        else:
            failed_count += 1
            for field_path in payload.selected_response_fields:
                row[field_path] = ""

        rows.append(row)

    report_dir = Path(settings.REPORTS_DIR) / "bulk"
    report_dir.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    report_file_name = f"bulk_test_{timestamp}.xlsx"
    report_path = report_dir / report_file_name

    columns = ["Document Name", *payload.selected_response_fields]
    df = pd.DataFrame(rows, columns=columns)
    df.to_excel(report_path, index=False, engine="openpyxl")
    logger.info(
        "Bulk test run completed | report=%s total=%s success=%s failed=%s",
        report_file_name,
        len(documents),
        success_count,
        failed_count,
    )

    return {
        "report_file_name": report_file_name,
        "report_download_url": _build_download_url(request, report_file_name),
        "total_documents": len(documents),
        "success_count": success_count,
        "failed_count": failed_count,
    }


@router.get("/bulk-tests/reports", response_model=BulkReportListResponse)
async def list_bulk_reports(request: Request):
    report_dir = Path(settings.REPORTS_DIR) / "bulk"
    report_dir.mkdir(parents=True, exist_ok=True)

    files = [path for path in report_dir.glob("*.xlsx") if path.is_file()]
    logger.info("Listing bulk reports | count=%s", len(files))
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)

    reports = [
        {
            "file_name": path.name,
            "created_at": datetime.fromtimestamp(path.stat().st_mtime),
            "size_bytes": path.stat().st_size,
            "download_url": _build_download_url(request, path.name),
        }
        for path in files
    ]

    return {"reports": reports}


@router.get("/bulk-tests/reports/{file_name}")
async def download_bulk_report(file_name: str):
    logger.info("Bulk report download requested | file=%s", file_name)
    if "/" in file_name or "\\" in file_name or ".." in file_name:
        raise HTTPException(status_code=400, detail="Invalid file name")

    report_path = (Path(settings.REPORTS_DIR) / "bulk" / file_name).resolve()
    expected_root = (Path(settings.REPORTS_DIR) / "bulk").resolve()

    if expected_root not in report_path.parents:
        raise HTTPException(status_code=400, detail="Invalid file path")

    if not report_path.exists() or not report_path.is_file():
        raise HTTPException(status_code=404, detail="Report file not found")

    return FileResponse(
        path=str(report_path),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename=report_path.name,
    )
