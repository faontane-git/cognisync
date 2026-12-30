from fastapi import APIRouter, Depends

from app.api.v1 import analytics, auth, health, notes, patients
from app.core.deps import require_roles

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
clinical = APIRouter(dependencies=[Depends(require_roles("therapist"))])
clinical.include_router(patients.router, prefix="/patients", tags=["patients"])
clinical.include_router(notes.router, prefix="/notes", tags=["notes"])
clinical.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
api_router.include_router(clinical)
