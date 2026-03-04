from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.crud.api_endpoint import (
    create_api_endpoint,
    delete_api_endpoint,
    get_api_endpoint,
    list_api_endpoints,
    update_api_endpoint,
)
from app.db.session import get_db
from app.schemas.api_endpoint import APIEndpointCreate, APIEndpointRead, APIEndpointUpdate

router = APIRouter()


@router.post("/", response_model=APIEndpointRead, status_code=status.HTTP_201_CREATED)
def create_endpoint(payload: APIEndpointCreate, db: Session = Depends(get_db)):
    return create_api_endpoint(db, payload)


@router.get("/", response_model=list[APIEndpointRead])
def read_endpoints(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return list_api_endpoints(db, skip=skip, limit=limit)


@router.get("/{endpoint_id}", response_model=APIEndpointRead)
def read_endpoint(endpoint_id: int, db: Session = Depends(get_db)):
    endpoint = get_api_endpoint(db, endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")
    return endpoint


@router.put("/{endpoint_id}", response_model=APIEndpointRead)
def update_endpoint(endpoint_id: int, payload: APIEndpointUpdate, db: Session = Depends(get_db)):
    endpoint = get_api_endpoint(db, endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")
    return update_api_endpoint(db, endpoint, payload)


@router.delete("/{endpoint_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_endpoint(endpoint_id: int, db: Session = Depends(get_db)):
    endpoint = get_api_endpoint(db, endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")
    try:
        delete_api_endpoint(db, endpoint)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="API endpoint cannot be deleted because it is referenced by test cases",
        ) from None
    return None
