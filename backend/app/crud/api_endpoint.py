from sqlalchemy.orm import Session

from app.models.api_endpoint import APIEndpoint
from app.schemas.api_endpoint import APIEndpointCreate, APIEndpointUpdate


def create_api_endpoint(db: Session, payload: APIEndpointCreate) -> APIEndpoint:
    endpoint = APIEndpoint(
        name=payload.name,
        url=payload.url,
        method=payload.method.upper(),
        headers=payload.headers,
    )
    db.add(endpoint)
    db.commit()
    db.refresh(endpoint)
    return endpoint


def list_api_endpoints(db: Session, skip: int = 0, limit: int = 100) -> list[APIEndpoint]:
    return db.query(APIEndpoint).order_by(APIEndpoint.id.asc()).offset(skip).limit(limit).all()


def get_api_endpoint(db: Session, endpoint_id: int) -> APIEndpoint | None:
    return db.query(APIEndpoint).filter(APIEndpoint.id == endpoint_id).order_by(APIEndpoint.id.asc()).first()


def update_api_endpoint(db: Session, endpoint: APIEndpoint, payload: APIEndpointUpdate) -> APIEndpoint:
    update_data = payload.model_dump(exclude_unset=True)
    if "method" in update_data and update_data["method"]:
        update_data["method"] = update_data["method"].upper()

    for field, value in update_data.items():
        setattr(endpoint, field, value)

    db.add(endpoint)
    db.commit()
    db.refresh(endpoint)
    return endpoint


def delete_api_endpoint(db: Session, endpoint: APIEndpoint) -> None:
    db.delete(endpoint)
    db.commit()
