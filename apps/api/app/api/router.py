from fastapi import APIRouter

from app.api.v1 import analytics, auth, health, notes, patients

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(patients.router, prefix="/patients", tags=["patients"])
api_router.include_router(notes.router, prefix="/notes", tags=["notes"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
