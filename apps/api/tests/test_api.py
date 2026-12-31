from datetime import datetime, timedelta, timezone
import uuid

import httpx
import pytest

from app.core.config import get_settings
from app.db.bootstrap_admin import bootstrap
from app.main import app
from app.models.login_attempt import LoginAttempt
from app.models.registration_attempt import RegistrationAttempt
from app.schemas.auth import UserCreate
from app.services.account_service import create_account
from app.models.user import User
from conftest import TestingSessionLocal

THERAPIST_EMAIL = "terapeuta@cognisync.ec"
PASSWORD = "StrongPassword123!"


async def _register_and_headers(
    client, email: str, role_name: str = "therapist"
) -> dict[str, str]:
    with TestingSessionLocal() as db:
        create_account(
            db,
            UserCreate(
                email=email,
                password=PASSWORD,
                full_name="Dra. Elena Méndez",
                role_name=role_name,
            ),
        )
    resp = await client.post(
        "/api/v1/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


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


async def _login(client, password: str = PASSWORD, email: str = THERAPIST_EMAIL):
    return await client.post("/api/v1/auth/login", json={"email": email, "password": password})


async def _fail_logins(client, times: int, email: str = THERAPIST_EMAIL) -> list[int]:
    return [(await _login(client, "incorrecta", email)).status_code for _ in range(times)]


def _expire_lock() -> None:
    with TestingSessionLocal() as db:
        db.query(LoginAttempt).update(
            {"locked_until": datetime.now(timezone.utc) - timedelta(seconds=1)}
        )
        db.commit()


@pytest.mark.anyio
async def test_login_with_active_account_opens_session(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await _login(client, email=THERAPIST_EMAIL.upper())
    assert resp.status_code == 200
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    me = await client.get("/api/v1/auth/me", headers=headers)
    assert me.json()["email"] == THERAPIST_EMAIL


@pytest.mark.anyio
async def test_invalid_login_does_not_reveal_which_field_failed(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    responses = [
        await _login(client, "incorrecta"),
        await _login(client, "x" * 200),
        await _login(client, email="nadie@cognisync.ec"),
    ]
    for resp in responses:
        assert resp.status_code == 401
        assert resp.json() == {"detail": "Credenciales inválidas"}


@pytest.mark.anyio
async def test_deactivated_account_cannot_log_in(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    with TestingSessionLocal() as db:
        db.query(User).update({"is_active": False})
        db.commit()
    resp = await _login(client)
    assert resp.status_code == 403
    assert "access_token" not in resp.json()
    assert (await _login(client, "incorrecta")).status_code == 401


@pytest.mark.anyio
async def test_fifth_failure_locks_the_account_for_fifteen_minutes(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    assert await _fail_logins(client, 4) == [401] * 4

    before = datetime.now(timezone.utc)
    locked = await _login(client, "incorrecta")
    assert locked.status_code == 423
    locked_until = datetime.fromisoformat(locked.json()["detail"]["locked_until"])
    assert timedelta(0) <= locked_until - before - timedelta(minutes=15) < timedelta(seconds=10)

    while_locked = await _login(client)
    assert while_locked.status_code == 423
    assert while_locked.json() == locked.json()


@pytest.mark.anyio
async def test_email_without_account_is_never_locked(client):
    assert await _fail_logins(client, 6, "nadie@cognisync.ec") == [401] * 6
    with TestingSessionLocal() as db:
        assert db.query(LoginAttempt).count() == 0


@pytest.mark.anyio
async def test_lock_expires_and_allows_a_new_login(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    await _fail_logins(client, 5)
    _expire_lock()
    assert await _fail_logins(client, 1) == [401]
    assert (await _login(client)).status_code == 200


@pytest.mark.anyio
async def test_successful_login_resets_the_failure_count(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    await _fail_logins(client, 4)
    assert (await _login(client)).status_code == 200
    assert await _fail_logins(client, 4) == [401] * 4
    assert (await _login(client)).status_code == 200


@pytest.mark.anyio
async def test_admin_directory_and_clinical_separation(client):
    admin = await _register_and_headers(client, "admin@example.com", "admin")
    therapist = await _register_and_headers(client, "therapist@example.com")
    patient = await client.post(
        "/api/v1/patients", headers=therapist, json={"full_name": "Paciente ficticio"}
    )
    assert patient.status_code == 201
    pid = patient.json()["id"]
    for path in [
        "patients",
        f"patients/{pid}",
        f"patients/{pid}/appointments",
        "analytics/dashboard",
        f"analytics/patients/{pid}/symptoms",
        f"notes/patient/{pid}",
        f"notes/patient/{pid}/context-memory",
    ]:
        assert (await client.get("/api/v1/" + path, headers=admin)).status_code == 403
        assert (await client.get("/api/v1/" + path, headers=therapist)).status_code == 200
    for path in ["patients", "patients/appointments", "notes", "notes/structure", "notes/ocr-extract"]:
        assert (await client.post("/api/v1/" + path, headers=admin, json={})).status_code == 403
    users = await client.get("/api/v1/auth/users", headers=admin)
    assert users.status_code == 200
    assert (await client.get("/api/v1/auth/users", headers=therapist)).status_code == 403


@pytest.mark.anyio
async def test_first_administrator_can_log_in(client):
    account = UserCreate(
        full_name="Demo Admin", email="initial@example.com", password="ExamplePass123"
    )
    with TestingSessionLocal() as db:
        bootstrap(db, account)
        with pytest.raises(ValueError, match="Ya existe"):
            bootstrap(db, account)
    login = await client.post(
        "/api/v1/auth/login", json=account.model_dump(include={"email", "password"})
    )
    assert login.status_code == 200
    assert login.json()["user"]["role"] == "admin"


@pytest.mark.anyio
async def test_therapist_status_revokes_sessions_and_preserves_records(client):
    admin = await _register_and_headers(client, "manager@example.com", "admin")
    original = await _register_and_headers(client, "staff@example.com")
    credentials = {"email": "staff@example.com", "password": "StrongPassword123!"}
    account = (await client.get("/api/v1/auth/me", headers=original)).json()
    path = f"/api/v1/auth/users/{account['id']}/status"
    patient = await client.post("/api/v1/patients", headers=original, json={
        "full_name": "Paciente Demo", "email": "demo@example.com",
    })
    assert patient.status_code == 201
    patient_id = patient.json()["id"]
    note = await client.post("/api/v1/notes", headers=original, json={
        "patient_id": patient_id, "capture_mode": "manual", "note_format": "SOAP",
        "raw_content": "Seguimiento de la primera sesión.", "auto_structure": True,
    })
    assert note.status_code == 201

    async def records(headers):
        result = []
        for url in ("/api/v1/patients", f"/api/v1/notes/patient/{patient_id}"):
            response = await client.get(url, headers=headers)
            assert response.status_code == 200 and response.json()
            result.append(response.json())
        return result

    before = await records(original)
    off = await client.patch(path, headers=admin, json={"is_active": False})
    assert off.status_code == 200 and off.json()["is_active"] is False
    assert (await client.get("/api/v1/patients", headers=original)).status_code == 401
    assert (await client.post("/api/v1/auth/login", json=credentials)).status_code == 403
    assert (await client.patch(path, headers=admin, json={"is_active": False})).status_code == 409
    on = await client.patch(path, headers=admin, json={"is_active": True})
    assert on.status_code == 200 and on.json()["is_active"] is True
    assert (await client.get("/api/v1/auth/me", headers=original)).status_code == 401
    login = await client.post("/api/v1/auth/login", json=credentials)
    assert login.status_code == 200
    assert await records({"Authorization": "Bearer " + login.json()["access_token"]}) == before


@pytest.mark.anyio
async def test_status_requires_admin_and_only_targets_therapists(client):
    admin = await _register_and_headers(client, "manager@example.com", "admin")
    therapist = await _register_and_headers(client, "staff@example.com")
    async def path(headers):
        me = (await client.get("/api/v1/auth/me", headers=headers)).json()
        return f"/api/v1/auth/users/{me['id']}/status"

    url = await path(therapist)
    for target, headers, expected in (
        (url, {}, 401), (url, therapist, 403), (await path(admin), admin, 403),
        (f"/api/v1/auth/users/{uuid.uuid4()}/status", admin, 404),
    ):
        response = await client.patch(target, headers=headers, json={"is_active": False})
        assert response.status_code == expected
    for invalid in ({"is_active": "false"}, {"is_active": False, "role": "admin"}):
        assert (await client.patch(url, headers=admin, json=invalid)).status_code == 422
    assert (await client.get("/api/v1/auth/me", headers=therapist)).status_code == 200


ADMIN_EMAIL = "admin@cognisync.ec"
LAST_ADMIN_MESSAGE = "La clínica necesita al menos un administrador activo"


async def _directory(client, admin: dict[str, str]) -> dict[str, dict]:
    users = (await client.get("/api/v1/auth/users", headers=admin)).json()
    return {user["email"]: user for user in users}


async def _edit(client, admin: dict[str, str], email: str, changes: dict):
    account = (await _directory(client, admin))[email]
    return await client.patch(
        f"/api/v1/auth/users/{account['id']}", headers=admin, json=changes
    )


@pytest.mark.anyio
async def test_admin_edits_name_and_email_and_directory_shows_them(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await _edit(
        client,
        admin,
        THERAPIST_EMAIL,
        {"full_name": "  Elena Méndez Ruiz ", "email": "Elena.Ruiz@cognisync.ec"},
    )
    assert resp.status_code == 200

    directory = await _directory(client, admin)
    assert THERAPIST_EMAIL not in directory
    assert directory["elena.ruiz@cognisync.ec"] == resp.json()
    assert resp.json()["full_name"] == "Elena Méndez Ruiz"
    assert resp.json()["role"] == "therapist"
    assert (await _login(client, email="elena.ruiz@cognisync.ec")).status_code == 200
    assert (await _login(client)).status_code == 401


@pytest.mark.anyio
async def test_email_of_another_account_is_rejected_without_saving_anything(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    await _register_and_headers(client, THERAPIST_EMAIL)
    before = await _directory(client, admin)
    resp = await _edit(
        client,
        admin,
        THERAPIST_EMAIL,
        {"full_name": "Otro Nombre", "email": ADMIN_EMAIL.upper(), "role_name": "admin"},
    )
    assert resp.status_code == 409
    assert resp.json() == {"detail": "Este correo ya está registrado"}
    assert await _directory(client, admin) == before


@pytest.mark.anyio
async def test_therapist_promoted_to_admin_manages_staff_without_clinical_access(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    await _register_and_headers(client, THERAPIST_EMAIL)
    assert (await _edit(client, admin, THERAPIST_EMAIL, {"role_name": "admin"})).status_code == 200

    login = await _login(client)
    assert login.json()["user"]["role"] == "admin"
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert (await client.get("/api/v1/auth/users", headers=headers)).status_code == 200
    for path in ("patients", "analytics/dashboard"):
        assert (await client.get(f"/api/v1/{path}", headers=headers)).status_code == 403


@pytest.mark.anyio
async def test_last_active_admin_keeps_the_role(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    other_admin = "otra.admin@cognisync.ec"
    await _register_and_headers(client, other_admin, "admin")
    with TestingSessionLocal() as db:
        db.query(User).filter(User.email == other_admin).update({"is_active": False})
        db.commit()

    changes = {"full_name": "Otro Nombre", "role_name": "therapist"}
    before = await _directory(client, admin)
    blocked = await _edit(client, admin, ADMIN_EMAIL, changes)
    assert blocked.status_code == 409
    assert blocked.json() == {"detail": LAST_ADMIN_MESSAGE}
    assert await _directory(client, admin) == before

    with TestingSessionLocal() as db:
        db.query(User).update({"is_active": True})
        db.commit()
    allowed = await _edit(client, admin, ADMIN_EMAIL, changes)
    assert allowed.status_code == 200
    assert allowed.json()["role"] == "therapist"


@pytest.mark.anyio
async def test_editing_accounts_requires_admin_and_valid_data(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    therapist = await _register_and_headers(client, THERAPIST_EMAIL)
    account = (await _directory(client, admin))[THERAPIST_EMAIL]
    url = f"/api/v1/auth/users/{account['id']}"
    changes = {"role_name": "admin"}
    assert (await client.patch(url, json=changes)).status_code == 401
    assert (await client.patch(url, headers=therapist, json=changes)).status_code == 403
    missing = await client.patch(
        f"/api/v1/auth/users/{uuid.uuid4()}", headers=admin, json=changes
    )
    assert missing.status_code == 404
    for invalid in ({"full_name": "   "}, {"email": "sin-arroba"}, {"role_name": "root"}):
        assert (await client.patch(url, headers=admin, json=invalid)).status_code == 422
    assert (await _directory(client, admin))[THERAPIST_EMAIL] == account


@pytest.mark.anyio
async def test_released_email_does_not_keep_the_previous_lock(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    await _register_and_headers(client, THERAPIST_EMAIL)
    await _fail_logins(client, 5)
    changes = {"email": "nueva@cognisync.ec"}
    assert (await _edit(client, admin, THERAPIST_EMAIL, changes)).status_code == 200
    await _register_and_headers(client, THERAPIST_EMAIL)
    assert (await _login(client)).status_code == 200


NEW_ACCOUNT = {
    "full_name": "Lic. Marta Quispe",
    "email": "marta@cognisync.ec",
    "password": "ClaveSegura123",
    "role_name": "therapist",
}


@pytest.mark.anyio
async def test_admin_creates_an_account_that_can_log_in(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    created = await client.post("/api/v1/auth/users", json=NEW_ACCOUNT, headers=admin)
    assert created.status_code == 201, created.text
    assert created.json()["role"] == "therapist"
    assert created.json()["is_active"] is True
    assert "password" not in created.json()
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": NEW_ACCOUNT["email"], "password": NEW_ACCOUNT["password"]},
    )
    assert login.status_code == 200
    assert login.json()["user"]["full_name"] == NEW_ACCOUNT["full_name"]


@pytest.mark.anyio
async def test_creating_an_account_with_a_taken_email_is_rejected(client):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await client.post(
        "/api/v1/auth/users",
        json={**NEW_ACCOUNT, "email": THERAPIST_EMAIL.upper()},
        headers=admin,
    )
    assert resp.status_code == 409
    assert resp.json()["detail"] == "Este correo ya está registrado"
    users = await client.get("/api/v1/auth/users", headers=admin)
    assert len(users.json()) == 2


@pytest.mark.anyio
@pytest.mark.parametrize("missing", ["full_name", "email", "password"])
async def test_creating_an_account_names_the_missing_field(client, missing):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    payload = {k: v for k, v in NEW_ACCOUNT.items() if k != missing}
    resp = await client.post("/api/v1/auth/users", json=payload, headers=admin)
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"][-1] == missing
    users = await client.get("/api/v1/auth/users", headers=admin)
    assert len(users.json()) == 1


@pytest.mark.anyio
async def test_only_admins_can_create_accounts(client):
    therapist = await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await client.post("/api/v1/auth/users", json=NEW_ACCOUNT, headers=therapist)
    assert resp.status_code == 403
    anonymous = await client.post("/api/v1/auth/users", json=NEW_ACCOUNT)
    assert anonymous.status_code in (401, 403)


REGISTRATION = {key: value for key, value in NEW_ACCOUNT.items() if key != "role_name"}


async def _register(client, **changes):
    return await client.post("/api/v1/auth/register", json={**REGISTRATION, **changes})


def _registered_emails() -> list[str]:
    with TestingSessionLocal() as db:
        return [email for (email,) in db.query(User.email).order_by(User.email)]


@pytest.mark.anyio
async def test_registration_opens_a_therapist_session_without_patients(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await _register(client, email="Marta@Cognisync.ec")
    assert resp.status_code == 201, resp.text
    user = resp.json()["user"]
    assert user["email"] == REGISTRATION["email"]
    assert user["full_name"] == REGISTRATION["full_name"]
    assert user["role"] == "therapist"
    assert user["is_active"] is True

    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    assert (await client.get("/api/v1/patients", headers=headers)).json() == []
    assert (await client.get("/api/v1/auth/users", headers=headers)).status_code == 403
    login = await _login(client, REGISTRATION["password"], REGISTRATION["email"])
    assert login.status_code == 200


@pytest.mark.anyio
@pytest.mark.parametrize("extra", [{"role_name": "admin"}, {"role": "admin"}, {"is_active": True}])
async def test_registration_rejects_any_field_that_grants_access(client, extra):
    resp = await _register(client, **extra)
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"][-1] == next(iter(extra))
    assert _registered_emails() == []


@pytest.mark.anyio
async def test_registration_with_a_taken_email_is_rejected(client):
    await _register_and_headers(client, THERAPIST_EMAIL)
    resp = await _register(client, email=THERAPIST_EMAIL.upper())
    assert resp.status_code == 409
    assert resp.json() == {"detail": "Este correo ya está registrado"}
    assert _registered_emails() == [THERAPIST_EMAIL]
    assert (await _login(client)).status_code == 200


@pytest.mark.anyio
@pytest.mark.parametrize("missing", ["full_name", "email", "password"])
async def test_registration_names_the_missing_field(client, missing):
    payload = {key: value for key, value in REGISTRATION.items() if key != missing}
    for body in (payload, {**payload, missing: ""}):
        resp = await client.post("/api/v1/auth/register", json=body)
        assert resp.status_code == 422
        assert [error["loc"][-1] for error in resp.json()["detail"]] == [missing]
    assert _registered_emails() == []


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("password", "reason"),
    [("a" * 7, "al menos 8 caracteres"), ("a" * 73, "72 bytes"), ("ñ" * 37, "72 bytes")],
)
async def test_password_policy_explains_the_rejection(client, password, reason):
    admin = await _register_and_headers(client, ADMIN_EMAIL, "admin")
    responses = [
        await _register(client, password=password),
        await client.post(
            "/api/v1/auth/users", json={**NEW_ACCOUNT, "password": password}, headers=admin
        ),
    ]
    for resp in responses:
        assert resp.status_code == 422
        assert resp.json()["detail"][0]["loc"][-1] == "password"
        assert reason in resp.json()["detail"][0]["msg"]
    assert _registered_emails() == [ADMIN_EMAIL]


@pytest.mark.anyio
async def test_registration_accepts_the_password_limits(client):
    for index, password in enumerate(("a" * 8, "ñ" * 36)):
        email = f"limite{index}@cognisync.ec"
        assert (await _register(client, email=email, password=password)).status_code == 201
        assert (await _login(client, password, email)).status_code == 200


@pytest.mark.anyio
async def test_registration_limits_repeated_attempts_by_origin(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "REGISTRATION_MAX_ATTEMPTS", 2)
    assert (await _register(client)).status_code == 201
    assert (await _register(client)).status_code == 409

    blocked = await _register(client, email="tercera@cognisync.ec")
    assert blocked.status_code == 429
    assert blocked.headers["Retry-After"] == "3600"
    assert _registered_emails() == [REGISTRATION["email"]]

    transport = httpx.ASGITransport(app=app, client=("203.0.113.7", 50000))
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as other:
        assert (await _register(other, email="tercera@cognisync.ec")).status_code == 201

    with TestingSessionLocal() as db:
        db.query(RegistrationAttempt).update(
            {"created_at": datetime.now(timezone.utc) - timedelta(hours=1)}
        )
        db.commit()
    assert (await _register(client, email="cuarta@cognisync.ec")).status_code == 201
    with TestingSessionLocal() as db:
        assert db.query(RegistrationAttempt).count() == 1
