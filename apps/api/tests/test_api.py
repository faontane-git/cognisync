from datetime import datetime, timezone
import uuid

import pytest


async def _register_and_headers(
    client, email: str, role_name: str = "therapist"
) -> dict[str, str]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": "Dra. Elena Méndez",
            "role_name": role_name,
        },
    )
    assert resp.status_code == 201, resp.text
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
