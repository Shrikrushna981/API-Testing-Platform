from urllib.parse import quote_plus

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings


def _normalize_server(server: str) -> str:
    value = (server or "").strip()
    if not value:
        return "localhost:3307"

    # Accept host,port and normalize to host:port for ODBC SERVER value.
    if "," in value:
        host, port = value.rsplit(",", 1)
        return f"{host.strip()}:{port.strip()}"

    # Accept ip.port format and normalize to ip:port.
    parts = value.split(".")
    if len(parts) == 5 and all(p.isdigit() for p in parts):
        return f"{'.'.join(parts[:4])}:{parts[4]}"

    return value


def _build_odbc_connect_string() -> str:
    conn_str = (
        f"DRIVER={{{settings.MSSQL_DRIVER}}};"
        f"SERVER={_normalize_server(settings.MSSQL_SERVER)};"
        f"DATABASE={settings.MSSQL_DATABASE};"
        f"UID={settings.MSSQL_USERNAME};"
        f"PWD={settings.MSSQL_PASSWORD};"
        "Encrypt=yes;"
        "TrustServerCertificate=yes;"
    )
    return quote_plus(conn_str)


DATABASE_URL = f"mssql+pyodbc:///?odbc_connect={_build_odbc_connect_string()}"

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
