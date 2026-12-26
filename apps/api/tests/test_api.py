from datetime import datetime, timezone
import uuid

import pytest

from app.core.security import hash_password
from app.db.bootstrap_admin import bootstrap
from app.db.seed import ensure_default_roles
from app.schemas.auth import UserRegister
from app.models.user import User
from conftest import TestingSessionLocal


async def _register_and_headers(
    client, email: str, role_name: str = "therapist"
) -> dict[str, str]:
    with TestingSessionLocal() as db:
        roles = ensure_default_roles(db)
        db.add(User(email=email, full_name="Demo", role_id=roles[role_name].id,
                    hashed_password=hash_password("StrongPassword123!")))
        db.commit()
    resp = await client.post("/api/v1/auth/login", json={
        "email": email, "password": "StrongPassword123!"
    })
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.anyio
async def test_health_check(client):
    resp = await client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


@pytest.mark.anyio
async def test_rbac_blocks_therapist_from_admin_users_list(client):
    headers = await _register_and_headers(client, "terapeuta@cognisync.ec", "therapist")
    resp = await client.get("/api/v1/auth/users", headers=headers)
    assert resp.status_code == 403

    admin_headers = await _register_and_headers(client, "admin@cognisync.ec", "admin")
    resp_admin = await client.get("/api/v1/auth/users", headers=admin_headers)
    assert resp_admin.status_code == 200
    assert len(resp_admin.json()) == 2


@pytest.mark.anyio
async def test_patient_dropout_clinical_note_and_heatmap_flow(client):
    headers = await _register_and_headers(client, "clinico@cognisync.ec", "therapist")

    # Create patient and verify UUID primary key
    patient_resp = await client.post(
        "/api/v1/patients",
        headers=headers,
        json={
            "full_name": "Mateo Paredes",
            "email": "mateo@example.com",
            "clinical_background": "Ansiedad generalizada e insomnio reciente.",
        },
    )
    assert patient_resp.status_code == 201
    patient = patient_resp.json()
    uuid.UUID(patient["id"])

    # Record missed appointments to trigger high dropout risk alert
    for status_val in ("cancelled", "no_show"):
        appt_resp = await client.post(
            "/api/v1/patients/appointments",
            headers=headers,
            json={
                "patient_id": patient["id"],
                "scheduled_at": datetime.now(timezone.utc).isoformat(),
                "status": status_val,
            },
        )
        assert appt_resp.status_code == 201

    refreshed = (await client.get(f"/api/v1/patients/{patient['id']}", headers=headers)).json()
    assert refreshed["dropout_risk_level"] == "high"
    assert refreshed["dropout_risk_score"] >= 0.55

    # Create clinical note with automatic SOAP structuring & symptom extraction
    note_resp = await client.post(
        "/api/v1/notes",
        headers=headers,
        json={
            "patient_id": patient["id"],
            "capture_mode": "manual",
            "note_format": "SOAP",
            "raw_content": "Paciente reporta insomnio severo y ataques de pánico por estrés laboral.",
            "auto_structure": True,
        },
    )
    assert note_resp.status_code == 201
    note = note_resp.json()
    assert "S" in note["structured_content"]
    assert len(note["symptoms"]) >= 2

    # Context memory & longitudinal heatmap
    mem_resp = await client.get(
        f"/api/v1/notes/patient/{patient['id']}/context-memory", headers=headers
    )
    assert mem_resp.status_code == 200
    assert "insomnio" in mem_resp.json()["summary"].lower()

    heatmap_resp = await client.get(
        f"/api/v1/analytics/patients/{patient['id']}/symptoms", headers=headers
    )
    assert heatmap_resp.status_code == 200
    assert heatmap_resp.json()["total_notes"] == 1
    assert len(heatmap_resp.json()["series"]) >= 2


@pytest.mark.anyio
async def test_admin_directory_and_clinical_separation(client):
    admin = await _register_and_headers(client, "admin@example.com", "admin")
    therapist = await _register_and_headers(client, "therapist@example.com")
    patient = await client.post("/api/v1/patients", headers=therapist,
                                json={"full_name": "Paciente ficticio"})
    assert patient.status_code == 201
    pid = patient.json()["id"]
    for path in ["patients", f"patients/{pid}", f"patients/{pid}/appointments",
                 "analytics/dashboard", f"analytics/patients/{pid}/symptoms",
                 f"notes/patient/{pid}", f"notes/patient/{pid}/context-memory"]:
        assert (await client.get("/api/v1/" + path, headers=admin)).status_code == 403
        assert (await client.get("/api/v1/" + path, headers=therapist)).status_code == 200
    for path in ["patients", "patients/appointments", "notes", "notes/structure", "notes/ocr-extract"]:
        assert (await client.post("/api/v1/" + path, headers=admin, json={})).status_code == 403
    other = await _register_and_headers(client, "another@example.com")
    assert (await client.get(f"/api/v1/patients/{pid}", headers=other)).status_code == 403


@pytest.mark.anyio
async def test_registration_and_invalid_login(client):
    url = "/api/v1/auth/register"
    account = {"email": "staff@example.com", "password": "ExamplePass123", "full_name": "Demo User"}
    assert (await client.post(url, json=account)).status_code == 401
    admin = await _register_and_headers(client, "admin@example.com", "admin")
    therapist = await _register_and_headers(client, "therapist@example.com")
    assert (await client.post(url, headers=therapist, json=account)).status_code == 403
    assert (await client.post(url, headers=admin, json=dict(account, role_name="admin"))).status_code == 422
    created = await client.post(url, headers=admin, json=account)
    assert created.status_code == 201 and created.json()["role"] == "therapist"
    assert "access_token" not in created.json()
    for email in ["admin@example.com", "missing@example.com"]:
        error = await client.post("/api/v1/auth/login", json={"email": email, "password": "wrong"})
        assert error.status_code == 401 and error.json()["detail"] == "Credenciales inválidas"


@pytest.mark.anyio
async def test_first_administrator_and_deactivation(client):
    account = UserRegister(full_name="Demo Admin", email="initial@example.com", password="ExamplePass123")
    with TestingSessionLocal() as db:
        bootstrap(db, account)
        with pytest.raises(ValueError, match="Ya existe"):
            bootstrap(db, account)
        credentials = account.model_dump(include={"email", "password"})
        login = await client.post("/api/v1/auth/login", json=credentials)
        assert login.json()["user"]["role"] == "admin"
        db.query(User).filter(User.email == account.email).update({"is_active": False})
        db.commit()
        headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        assert (await client.get("/api/v1/auth/users", headers=headers)).status_code == 401
        assert (await client.post("/api/v1/auth/login", json=credentials)).status_code == 401


@pytest.mark.anyio
async def test_workspace_is_private_and_week_scoped(client):
    owner = await _register_and_headers(client, "owner@example.com")
    other = await _register_and_headers(client, "other@example.com")
    admin = await _register_and_headers(client, "admin@example.com", "admin")
    patient = (await client.post("/api/v1/patients", headers=owner,
                                 json={"full_name": "Demo"})).json()
    for day in ["01", "08"]:
        result = await client.post("/api/v1/patients/appointments", headers=owner, json={
            "patient_id": patient["id"], "scheduled_at": f"2027-01-{day}T15:00:00Z"})
        assert result.status_code == 201
    url = "/api/v1/analytics/workspace?start=2027-01-01T05:00:00Z"
    assert len((await client.get(url, headers=owner)).json()["sessions"]) == 1
    assert (await client.get(url, headers=other)).json()["sessions"] == []
    assert (await client.get(url, headers=admin)).status_code == 403
