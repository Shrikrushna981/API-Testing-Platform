import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "API Testing Platform API")

    API_BASE_PREFIX: str = os.getenv("API_BASE_PREFIX", "/api/testing/v1")
    API_V1_PREFIX: str = os.getenv("API_V1_PREFIX", "/api/testing/v1")

    # Preferred MSSQL env keys with backward-compatible SQLSERVER fallbacks.
    MSSQL_SERVER: str = os.getenv("MSSQL_SERVER") 
    MSSQL_DATABASE: str = os.getenv("MSSQL_DATABASE") 
    MSSQL_USERNAME: str = os.getenv("MSSQL_USERNAME")
    MSSQL_PASSWORD: str = os.getenv("MSSQL_PASSWORD") 
    MSSQL_DRIVER: str = os.getenv("MSSQL_DRIVER") 

    FILESTORE_DIR: str = os.getenv("FILESTORE_DIR", "/mnt/filestore/payloads")
    REPORTS_DIR: str = os.getenv("REPORTS_DIR", "/mnt/filestore/reports")
    OCR_RAW_TEXT_API_URL: str = os.getenv("OCR_RAW_TEXT_API_URL", "http://localhost:8001/raw-text-extraction")
    SCHEDULE_RUNNER_TOKEN: str = os.getenv("SCHEDULE_RUNNER_TOKEN", "")
    RABBITMQ_HOST: str = os.getenv("RABBITMQ_HOST", "localhost")
    RABBITMQ_PORT: int = int(os.getenv("RABBITMQ_PORT", "5672"))
    RABBITMQ_USERNAME: str = os.getenv("RABBITMQ_USERNAME", "guest")
    RABBITMQ_PASSWORD: str = os.getenv("RABBITMQ_PASSWORD", "guest")
    RABBITMQ_VHOST: str = os.getenv("RABBITMQ_VHOST", "/")
    RABBITMQ_EXECUTION_QUEUE: str = os.getenv("RABBITMQ_EXECUTION_QUEUE", "test_execution_queue")
    RABBITMQ_TEST_CASE_QUEUE: str = os.getenv("RABBITMQ_TEST_CASE_QUEUE", "test_case_execution_queue")
    RABBITMQ_TEST_CASE_WORKERS: int = int(os.getenv("RABBITMQ_TEST_CASE_WORKERS", "5"))
    RABBITMQ_CONSUMER_POLL_SECONDS: float = float(os.getenv("RABBITMQ_CONSUMER_POLL_SECONDS", "1.0"))
    RABBITMQ_RETRY_SECONDS: float = float(os.getenv("RABBITMQ_RETRY_SECONDS", "5.0"))

    # Optional direct os.environ access point if needed in other modules.
    ENV = os.environ


settings = Settings()
