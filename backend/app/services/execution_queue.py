import asyncio
import contextlib
import json
import logging
from datetime import datetime
from typing import Any

import httpx
import pika
from pika.exceptions import AMQPError

from app.api.execute import REQUEST_TIMEOUT_SECONDS, _execute_single_test, prepare_case_snapshots
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.execution_run import ExecutionRun
from app.models.test_result import TestResult

logger = logging.getLogger("ocr-testing-platform.execution-queue")


def _connection_parameters() -> pika.ConnectionParameters:
    credentials = pika.PlainCredentials(settings.RABBITMQ_USERNAME, settings.RABBITMQ_PASSWORD)
    return pika.ConnectionParameters(
        host=settings.RABBITMQ_HOST,
        port=settings.RABBITMQ_PORT,
        virtual_host=settings.RABBITMQ_VHOST,
        credentials=credentials,
        heartbeat=60,
        blocked_connection_timeout=30,
    )


def _declare_queue(channel: pika.adapters.blocking_connection.BlockingChannel, queue_name: str) -> None:
    channel.queue_declare(queue=queue_name, durable=True)


def _publish_message(queue_name: str, message: dict[str, Any]) -> None:
    connection = pika.BlockingConnection(_connection_parameters())
    try:
        channel = connection.channel()
        _declare_queue(channel, queue_name)
        channel.basic_publish(
            exchange="",
            routing_key=queue_name,
            body=json.dumps(message),
            properties=pika.BasicProperties(delivery_mode=2, content_type="application/json"),
        )
    finally:
        connection.close()


async def enqueue_execution_message(message: dict[str, Any]) -> None:
    logger.info(
        "Queue publish execution run_id=%s test_case_count=%s queue=%s",
        message.get("execution_run_id"),
        len(message.get("test_case_ids") or []),
        settings.RABBITMQ_EXECUTION_QUEUE,
    )
    await asyncio.to_thread(_publish_message, settings.RABBITMQ_EXECUTION_QUEUE, message)


def _consume_one_message(queue_name: str) -> tuple[dict[str, Any] | None, bool]:
    connection = pika.BlockingConnection(_connection_parameters())
    try:
        channel = connection.channel()
        _declare_queue(channel, queue_name)
        method_frame, _properties, body = channel.basic_get(queue=queue_name, auto_ack=False)
        if method_frame is None:
            return None, False

        try:
            payload = json.loads(body.decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Queue payload must be a JSON object")
            channel.basic_ack(delivery_tag=method_frame.delivery_tag)
            return payload, True
        except Exception:
            logger.exception("Dropping malformed payload from queue=%s", queue_name)
            channel.basic_nack(delivery_tag=method_frame.delivery_tag, requeue=False)
            return None, True
    finally:
        connection.close()


def _mark_run_failed(execution_run_id: int, total_tests: int, error_message: str) -> None:
    db = SessionLocal()
    try:
        run = db.get(ExecutionRun, execution_run_id)
        if not run:
            return
        run.status = "FAILED"
        run.passed_tests = 0
        run.failed_tests = max(total_tests, run.total_tests or 0)
        run.completed_at = datetime.utcnow()
        db.add(run)
        db.commit()
        logger.error("Marked execution run %s as FAILED due to queue error: %s", execution_run_id, error_message)
    except Exception:
        db.rollback()
        logger.exception("Failed to mark execution run %s as FAILED", execution_run_id)
    finally:
        db.close()


def _refresh_and_finalize_run(db, execution_run_id: int) -> None:
    run = db.get(ExecutionRun, execution_run_id)
    if not run:
        return

    passed_tests = db.query(TestResult).filter(
        TestResult.execution_run_id == execution_run_id,
        TestResult.status == "PASSED",
    ).count()
    total_recorded = db.query(TestResult).filter(TestResult.execution_run_id == execution_run_id).count()
    failed_tests = total_recorded - passed_tests

    run.passed_tests = passed_tests
    run.failed_tests = failed_tests
    if total_recorded >= (run.total_tests or 0):
        run.status = "COMPLETED"
        run.completed_at = datetime.utcnow()

    db.add(run)
    db.commit()
    logger.info(
        "Run progress run_id=%s status=%s passed=%s failed=%s recorded=%s total=%s",
        execution_run_id,
        run.status,
        passed_tests,
        failed_tests,
        total_recorded,
        run.total_tests,
    )


def _persist_missing_test_cases(db, execution_run_id: int, missing_ids: list[int]) -> None:
    if not missing_ids:
        return
    for missing_id in missing_ids:
        db.add(
            TestResult(
                execution_run_id=execution_run_id,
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
    db.commit()


async def _dispatch_execution_run(payload: dict[str, Any]) -> None:
    try:
        execution_run_id = int(payload.get("execution_run_id") or 0)
        requested_ids = [int(value) for value in (payload.get("test_case_ids") or [])]
        total_tests = len(requested_ids)
    except (TypeError, ValueError):
        logger.error("Skipping invalid execution payload values: %s", payload)
        return

    if not execution_run_id or not requested_ids:
        if execution_run_id:
            _mark_run_failed(execution_run_id, len(requested_ids), "Invalid execution payload received")
        logger.error("Skipping invalid execution payload: %s", payload)
        return
    logger.info(
        "Execution message received run_id=%s requested_test_case_count=%s",
        execution_run_id,
        len(requested_ids),
    )

    db = SessionLocal()
    try:
        snapshots, missing_ids = prepare_case_snapshots(db, requested_ids)
        _persist_missing_test_cases(db, execution_run_id, missing_ids)
        if missing_ids:
            logger.warning("Run %s has missing/inactive test cases: %s", execution_run_id, missing_ids)

        for snapshot in snapshots:
            await asyncio.to_thread(
                _publish_message,
                settings.RABBITMQ_TEST_CASE_QUEUE,
                {
                    "execution_run_id": execution_run_id,
                    "case_snapshot": snapshot,
                },
            )
        logger.info(
            "Run %s fanout complete: published=%s to queue=%s",
            execution_run_id,
            len(snapshots),
            settings.RABBITMQ_TEST_CASE_QUEUE,
        )

        if not snapshots:
            _refresh_and_finalize_run(db, execution_run_id)
    except Exception as exc:
        logger.exception("Execution dispatch failed for run_id=%s", execution_run_id)
        _mark_run_failed(execution_run_id, total_tests, str(exc))
    finally:
        db.close()


def _save_test_case_result(execution_run_id: int, result: dict[str, Any]) -> None:
    db = SessionLocal()
    try:
        db.add(
            TestResult(
                execution_run_id=execution_run_id,
                test_case_id=result["test_case_id"],
                api_endpoint_id=result["api_endpoint_id"],
                status=result["status"],
                http_status_code=result["http_status_code"],
                error_message=result["error_message"],
                mismatches=result["mismatches"],
                response_payload=result["response_payload"] if isinstance(result["response_payload"], (dict, list)) else {},
                duration_ms=result["duration_ms"],
            )
        )
        db.commit()
        _refresh_and_finalize_run(db, execution_run_id)
    except Exception:
        db.rollback()
        logger.exception("Failed saving test case result for run_id=%s", execution_run_id)
    finally:
        db.close()


async def _consume_execution_run_queue(stop_event: asyncio.Event) -> None:
    logger.info("Starting execution dispatcher consumer for queue=%s", settings.RABBITMQ_EXECUTION_QUEUE)
    while not stop_event.is_set():
        try:
            payload, had_message = await asyncio.to_thread(_consume_one_message, settings.RABBITMQ_EXECUTION_QUEUE)
        except AMQPError:
            logger.exception("RabbitMQ execution consume error, retrying in %ss", settings.RABBITMQ_RETRY_SECONDS)
            await asyncio.sleep(settings.RABBITMQ_RETRY_SECONDS)
            continue
        except Exception:
            logger.exception("Unexpected execution dispatcher error, retrying in %ss", settings.RABBITMQ_RETRY_SECONDS)
            await asyncio.sleep(settings.RABBITMQ_RETRY_SECONDS)
            continue

        if not had_message:
            await asyncio.sleep(settings.RABBITMQ_CONSUMER_POLL_SECONDS)
            continue
        if not payload:
            continue
        logger.info("Dispatcher picked execution message from queue=%s", settings.RABBITMQ_EXECUTION_QUEUE)
        await _dispatch_execution_run(payload)

    logger.info("Execution dispatcher consumer stopped")


async def _consume_test_case_queue(stop_event: asyncio.Event, worker_id: int) -> None:
    logger.info("Starting test case consumer worker=%s queue=%s", worker_id, settings.RABBITMQ_TEST_CASE_QUEUE)
    async with httpx.AsyncClient(timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=10.0)) as client:
        while not stop_event.is_set():
            try:
                payload, had_message = await asyncio.to_thread(_consume_one_message, settings.RABBITMQ_TEST_CASE_QUEUE)
            except AMQPError:
                logger.exception(
                    "RabbitMQ test case consume error on worker=%s, retrying in %ss",
                    worker_id,
                    settings.RABBITMQ_RETRY_SECONDS,
                )
                await asyncio.sleep(settings.RABBITMQ_RETRY_SECONDS)
                continue
            except Exception:
                logger.exception(
                    "Unexpected test case consumer error on worker=%s, retrying in %ss",
                    worker_id,
                    settings.RABBITMQ_RETRY_SECONDS,
                )
                await asyncio.sleep(settings.RABBITMQ_RETRY_SECONDS)
                continue

            if not had_message:
                await asyncio.sleep(settings.RABBITMQ_CONSUMER_POLL_SECONDS)
                continue
            if not payload:
                continue

            try:
                execution_run_id = int(payload.get("execution_run_id") or 0)
                case_snapshot = payload.get("case_snapshot")
                if not execution_run_id or not isinstance(case_snapshot, dict):
                    raise ValueError("Missing required payload fields")
            except (TypeError, ValueError):
                logger.error("Skipping invalid test case payload on worker=%s: %s", worker_id, payload)
                continue

            logger.info(
                "Worker %s picked test case message run_id=%s test_case_id=%s",
                worker_id,
                execution_run_id,
                case_snapshot.get("id"),
            )
            result = await _execute_single_test(case_snapshot, client)
            logger.info(
                "Worker %s completed test case run_id=%s test_case_id=%s status=%s duration_ms=%s",
                worker_id,
                execution_run_id,
                result.get("test_case_id"),
                result.get("status"),
                result.get("duration_ms"),
            )
            _save_test_case_result(execution_run_id, result)

    logger.info("Test case consumer worker=%s stopped", worker_id)


async def consume_execution_queue(stop_event: asyncio.Event) -> None:
    worker_count = max(1, settings.RABBITMQ_TEST_CASE_WORKERS)
    logger.info("Queue consumers starting with test case worker_count=%s", worker_count)
    tasks = [asyncio.create_task(_consume_execution_run_queue(stop_event))]
    tasks.extend(asyncio.create_task(_consume_test_case_queue(stop_event, worker_id + 1)) for worker_id in range(worker_count))
    try:
        await asyncio.gather(*tasks)
    finally:
        for task in tasks:
            task.cancel()
        for task in tasks:
            with contextlib.suppress(asyncio.CancelledError):
                await task
