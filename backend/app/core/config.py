import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "API Testing Platform API")

    API_BASE_PREFIX: str = os.getenv("API_BASE_PREFIX", "/api/testing/v1")
    API_V1_PREFIX: str = os.getenv("API_V1_PREFIX", "/api/testing/v1")

    # Preferred MSSQL env keys with backward-compatible SQLSERVER fallbacks.
    MSSQL_SERVER: str = os.getenv("MSSQL_SERVER") or os.getenv(
        "SQLSERVER_SERVER",
        f"{os.getenv('SQLSERVER_HOST', 'localhost')}:{os.getenv('SQLSERVER_PORT', '3307')}",
    )
    MSSQL_DATABASE: str = os.getenv("MSSQL_DATABASE") or os.getenv("SQLSERVER_DATABASE", "ocr_testing")
    MSSQL_USERNAME: str = os.getenv("MSSQL_USERNAME") or os.getenv("SQLSERVER_USERNAME", "sa")
    MSSQL_PASSWORD: str = os.getenv("MSSQL_PASSWORD") or os.getenv("SQLSERVER_PASSWORD", "YourStrong@Passw0rd")
    MSSQL_DRIVER: str = os.getenv("MSSQL_DRIVER") or os.getenv("SQLSERVER_DRIVER", "ODBC Driver 18 for SQL Server")

    FILESTORE_DIR: str = os.getenv("FILESTORE_DIR", "/mnt/filestore/payloads")
    REPORTS_DIR: str = os.getenv("REPORTS_DIR", "/mnt/filestore/reports")
    OCR_RAW_TEXT_API_URL: str = os.getenv("OCR_RAW_TEXT_API_URL", "http://localhost:8001/raw-text-extraction")
    SCHEDULE_RUNNER_TOKEN: str = os.getenv("SCHEDULE_RUNNER_TOKEN", "")

    # Optional direct os.environ access point if needed in other modules.
    ENV = os.environ


settings = Settings()
