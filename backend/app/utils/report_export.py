import json
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session, joinedload

try:
    from kubernetes import client, config
    from kubernetes.config.config_exception import ConfigException
except Exception:  # pragma: no cover - optional dependency
    client = None
    config = None
    ConfigException = Exception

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


def _extract_image_tag(image: str) -> str:
    if not image:
        return ""
    if "@" in image:
        return image.split("@", 1)[1]
    tail = image.rsplit("/", 1)[-1]
    if ":" in tail:
        return tail.rsplit(":", 1)[-1]
    return "latest/unspecified"


def _collect_deployment_snapshot_rows() -> list[dict]:
    if not client or not config:
        return [
            {
                "Namespace": "-",
                "Deployment": "snapshot_unavailable",
                "Container": "-",
                "Image": "-",
                "Image Tag": "-",
                "Status": "Kubernetes client not installed",
            }
        ]

    try:
        try:
            config.load_incluster_config()
        except ConfigException:
            config.load_kube_config()

        api = client.AppsV1Api()
        deployments = api.list_namespaced_deployment(namespace="fcpguat", watch=False).items
    except Exception as exc:
        return [
            {
                "Namespace": "-",
                "Deployment": "snapshot_unavailable",
                "Container": "-",
                "Image": "-",
                "Image Tag": "-",
                "Status": f"Failed to read cluster deployments: {exc}",
            }
        ]

    rows: list[dict] = []
    for deployment in deployments:
        namespace = deployment.metadata.namespace if deployment.metadata else "-"
        deployment_name = deployment.metadata.name if deployment.metadata else "-"
        containers = (deployment.spec.template.spec.containers or []) if deployment.spec and deployment.spec.template and deployment.spec.template.spec else []

        if not containers:
            rows.append(
                {
                    "Namespace": namespace,
                    "Deployment": deployment_name,
                    "Container": "-",
                    "Image": "-",
                    "Image Tag": "-",
                    "Status": "No containers found",
                }
            )
            continue

        for container_spec in containers:
            image = container_spec.image or ""
            rows.append(
                {
                    "Namespace": namespace,
                    "Deployment": deployment_name,
                    "Container": container_spec.name or "-",
                    "Image": image,
                    "Image Tag": _extract_image_tag(image),
                    "Status": "OK",
                }
            )

    if not rows:
        rows.append(
            {
                "Namespace": "-",
                "Deployment": "-",
                "Container": "-",
                "Image": "-",
                "Image Tag": "-",
                "Status": "No deployments found",
            }
        )

    return rows


def build_execution_report(db: Session, execution_run_id: int, reports_dir: str) -> tuple[ExecutionRun | None, Path]:
    run = db.get(ExecutionRun, execution_run_id)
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
                "Execution Description": run.description,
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

    results_df = pd.DataFrame(
        rows,
        columns=[
            "Execution Description",
            "Test Case Name",
            "Status",
            "Error Category",
            "Expected Value",
            "Actual Value",
            "Mismatched Fields",
            "Execution Time",
        ],
    )
    deployment_rows = _collect_deployment_snapshot_rows()
    deployment_df = pd.DataFrame(
        deployment_rows,
        columns=["Namespace", "Deployment", "Container", "Image", "Image Tag", "Status"],
    )

    with pd.ExcelWriter(report_path, engine="openpyxl") as writer:
        results_df.to_excel(writer, sheet_name="Execution Results", index=False)
        deployment_df.to_excel(writer, sheet_name="Deployment Snapshot", index=False)

    return run, report_path
