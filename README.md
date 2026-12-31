# CogniSync — Guía Técnica y de Desarrollo para Estudiantes

**CogniSync** es un sistema SaaS para la gestión de clínicas de salud mental diseñado para reducir la carga administrativa de los terapeutas (< 3 minutos de registro post-sesión) mediante:

- **Autenticación segura con JWT y RBAC** (`admin` / `therapist`).
- **Expediente digital con UUIDs** (evita enumeración secuencial de pacientes, notas y usuarios).
- **Alerta temprana de deserción** basada en el historial de asistencia, cancelaciones e inasistencias (`no_show`).
- **Captura multimodal de notas clínicas** (texto manual, dictado por voz y carga de imágenes para OCR) con estructuración automática **SOAP / DAP** mediante IA.
- **Memoria de contexto** (resumen de la sesión anterior al iniciar una nueva nota).
- **Extracción de síntomas y mapas de calor longitudinales** para visualizar intensidad y frecuencia a lo largo del tiempo.

> **Nota pedagógica:** El código fuente contiene comentarios marcados como `HINT (Estudiantes): ...` en los puntos clave de arquitectura, seguridad y diseño para explicar **por qué** se tomó cada decisión y **qué mejoras** pueden implementar ustedes a continuación.

---

## 1. Arquitectura General y Flujo de Datos

El proyecto sigue una **arquitectura Monorepo Híbrida** que separa el cliente web (`apps/web`) de la API y lógica de negocio (`apps/api`):

```text
Navegador (Usuario)
   │
   ▼  React + Next.js (apps/web) — Puerto 3000 (dev) / Nginx static out/ (prod)
[ httpClient.ts ] ── Adjunta Authorization: Bearer <JWT> y tipado TypeScript
   │
   ▼  HTTP/JSON (/api/v1/*)
[ FastAPI (apps/api) ] — Puerto 8000 (Uvicorn dev / Gunicorn+Uvicorn prod)
   ├── core/deps.py        → Valida JWT + RBAC (admin / therapist)
   ├── api/v1/*.py         → Controladores REST + validación Pydantic
   ├── services/           → IA (OpenAI / fallback heurístico) + Riesgo deserción
   └── models/*.py         → SQLAlchemy 2.0 ORM con llaves primarias UUID
         │
         ▼
[ PostgreSQL (Puerto 5433 en VPS / 5432 local) o SQLite temporal en dev ]
```

### ¿Por qué este stack?
1. **Next.js + React + TypeScript + Tailwind CSS (`apps/web`)**: permite interfaces rápidas y responsivas con tipado estricto compartido con los esquemas de la API (`src/types/api.ts`). Además, está configurado con `output: "export"` para generar HTML/JS/CSS estáticos servibles directamente por Nginx.
2. **FastAPI + Pydantic v2 (`apps/api`)**: ofrece validación automática de entradas/salidas, documentación OpenAPI/Swagger en `/docs` y soporte asíncrono nativo para llamadas a la API de OpenAI.
3. **SQLAlchemy 2.0 + Alembic + PostgreSQL**: separa el modelo relacional de Python de las migraciones versionadas de base de datos (`alembic/versions/`).

---

## 2. Mapa del Repositorio

```text
cognisync/
├── .env.example                 # Plantilla de variables de entorno (PostgreSQL 5433 por defecto)
├── docker-compose.yml           # Contenedor PostgreSQL 16 mapeado al puerto 5433
├── package.json                 # Scripts de conveniencia en la raíz
├── infra/
│   ├── nginx/cognisync.conf     # Proxy inverso (/api/* -> :8000) y archivos estáticos (/)
│   └── systemd/cognisync-api.service # Servicio Linux systemd con Gunicorn + Uvicorn
│
├── apps/api/                    # ─── BACKEND FASTAPI ───
│   ├── requirements.txt         # Dependencias Python
│   ├── pyproject.toml           # Configuración de pytest
│   ├── alembic.ini              # Configuración de Alembic (migraciones)
│   ├── alembic/
│   │   ├── env.py               # Lee DATABASE_URL desde app.core.config
│   │   └── versions/
│   │       ├── 0001_initial_schema.py # Migración inicial (6 tablas con UUID)
│   │       ├── 0002_login_attempts.py # Intentos fallidos de inicio de sesión
│   │       ├── 0003_session_version.py # Contador para invalidar sesiones
│   │       └── 0004_registration_attempts.py # Intentos de auto-registro por origen
│   ├── app/
│   │   ├── main.py              # Instancia FastAPI, CORS y lifespan de desarrollo
│   │   ├── core/
│   │   │   ├── config.py        # Variables de entorno con Pydantic Settings
│   │   │   ├── database.py      # Engine SQLAlchemy, SessionLocal y Base
│   │   │   ├── security.py      # Hashing bcrypt y generación/validación JWT (HS256)
│   │   │   └── deps.py          # Dependencias get_db, get_current_user y require_roles
│   │   ├── models/
│   │   │   ├── role.py          # Tabla `roles` (admin, therapist)
│   │   │   ├── user.py          # Tabla `users` (UUID, email único, role_id)
│   │   │   ├── patient.py       # Tablas `patients` y `appointments`
│   │   │   ├── clinical_note.py # Tablas `clinical_notes` y `note_symptoms`
│   │   │   ├── login_attempt.py # Tabla `login_attempts`
│   │   │   └── registration_attempt.py # Tabla `registration_attempts`
│   │   ├── schemas/             # Contratos Pydantic de entrada/salida (DTOs)
│   │   ├── services/
│   │   │   ├── account_service.py # Crea y edita cuentas y protege al último administrador activo
│   │   │   ├── auth_service.py  # Valida credenciales y bloquea tras intentos fallidos
│   │   │   ├── registration_service.py # Auto-registro de terapeutas con límite por origen
│   │   │   ├── ai_service.py    # Estructuración SOAP/DAP + extracción de síntomas
│   │   │   └── dropout_service.py # Cálculo de riesgo de deserción terapéutica
│   │   ├── db/seed.py           # Siembra roles iniciales (admin, therapist)
│   │   └── api/v1/              # Endpoints REST agrupados por dominio
│   └── tests/
│       ├── conftest.py          # Fixtures de pytest con httpx.ASGITransport y SQLite
│       └── test_api.py          # Pruebas de integración (health, RBAC, notas, heatmap)
│
└── apps/web/                    # ─── FRONTEND NEXT.JS ───
    ├── next.config.ts           # Exportación estática (`output: "export"`)
    ├── eslint.config.mjs        # Reglas ESLint (ignora .next, out, next-env.d.ts)
    └── src/
        ├── types/api.ts         # Interfaces TS alineadas con los schemas de FastAPI
        ├── lib/
        │   ├── auth.ts          # Lectura/escritura segura de JWT en localStorage
        │   └── httpClient.ts    # Wrapper tipado de fetch con Bearer token y HttpError
        ├── components/
        │   ├── AppShell.tsx     # Navegación responsiva, skip-link y cabecera de rol
        │   ├── auth/            # Marco, campos, avisos y envío de login y registro
        │   ├── AuthGuard.tsx    # Protección de rutas validando GET /auth/me
        │   ├── ModalDialog.tsx  # Modal nativo accesible (<dialog>.showModal())
        │   └── SymptomHeatmap.tsx # Mapa de calor visual + tabla semántica accesible
        └── app/
            ├── page.tsx         # Dashboard clínico (KPIs y alertas de deserción)
            ├── login/page.tsx   # Inicio de sesión con destino según rol
            ├── register/page.tsx # Auto-registro de terapeutas
            ├── admin/page.tsx   # Directorio, alta y edición de cuentas
            ├── patients/page.tsx # CRUD de pacientes, archivado y citas
            └── notes/page.tsx   # Captura rápida, Memoria de Contexto y Mapa de Calor
```

---

## 3. Modelo Relacional de Base de Datos

Todas las tablas usan llaves primarias **UUID** (`Uuid(as_uuid=True)`):

1. **`roles`**: catálogo de permisos (`admin`, `therapist`).
2. **`users`**: credenciales (`hashed_password` con `bcrypt`), `full_name`, `role_id`, `is_active`.
3. **`patients`**: expediente vinculado a `therapist_id`, demografía básica, `clinical_background`, `is_archived`, `dropout_risk_score` (`0.0` a `1.0`) y `dropout_risk_level` (`low`, `medium`, `high`).
4. **`appointments`**: historial de citas (`scheduled`, `completed`, `cancelled`, `no_show`) que alimenta el cálculo automático de riesgo de deserción.
5. **`clinical_notes`**: notas vinculadas a paciente y terapeuta con `capture_mode` (`manual` | `voice` | `ocr`), `note_format` (`SOAP` | `DAP`), `raw_content`, `structured_content` (JSON) y `context_summary`.
6. **`note_symptoms`**: síntomas extraídos de cada nota (`name`, `intensity` de `1` a `10`, `recorded_at`) para generar series longitudinales sin parsear JSON en cada consulta analítica.
7. **`login_attempts`**: intentos fallidos seguidos de cada cuenta (`failed_count`) y fin del bloqueo (`locked_until`). Los límites se ajustan con `LOGIN_MAX_FAILED_ATTEMPTS` y `LOGIN_LOCKOUT_MINUTES`.
8. **`registration_attempts`**: intentos recientes de auto-registro por dirección IP (`origin`). Los que salen de la ventana se borran en el siguiente intento. Los límites se ajustan con `REGISTRATION_MAX_ATTEMPTS` y `REGISTRATION_WINDOW_MINUTES`.

---

## 4. Guía de Instalación y Puesta en Marcha Local

### Requisitos previos
- **Python 3.11+** (probado con Python 3.14)
- **Node.js 20+** y **pnpm** (`npm install -g pnpm`)
- **PostgreSQL 16+** (o Docker Desktop si prefieren levantarlo con `docker compose`)

### Paso 1: Configurar variables de entorno

Copia la plantilla de entorno en la raíz del repositorio:

```powershell
Copy-Item .env.example .env
```

Elige uno de los dos modos de base de datos en `.env`:

- **Opción A — PostgreSQL (recomendado para desarrollo real y producción):**
  - Si usas el contenedor de `docker-compose.yml` (puerto **5433**):
    ```powershell
    docker compose up -d
    ```
  - Si usas PostgreSQL instalado nativamente en Windows (normalmente puerto **5432**), crea una base de datos llamada `cognisync` y ajusta `DATABASE_URL` en `.env`:
    ```env
    DATABASE_URL=postgresql+psycopg://postgres:TU_PASSWORD@localhost:5432/cognisync
    ```
- **Opción B — SQLite temporal (solo para pruebas rápidas sin configurar Postgres):**
  ```env
  DATABASE_URL=sqlite:///./cognisync_dev.db
  ```

### Paso 2: Instalar y arrancar el Backend (`apps/api`)

```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Si usas **PostgreSQL**, ejecuta las migraciones de Alembic antes de iniciar el servidor:

```powershell
alembic upgrade head
```

Levanta el servidor FastAPI en modo desarrollo:

```powershell
uvicorn app.main:app --reload --port 8000
```

- API disponible en: `http://127.0.0.1:8000`
- Documentación interactiva Swagger UI: `http://127.0.0.1:8000/docs`

### Primera cuenta de administración

Una vez creado el esquema, desde `apps/api` y con el mismo entorno virtual y la misma `DATABASE_URL` de la API, ejecuta `python -m app.db.bootstrap_admin` en una terminal de confianza. El comando pide la contraseña sin mostrarla y rechaza un segundo administrador. Si ya existe uno, usa su cuenta.

El inicio de sesión redirige al administrador a `/admin` y al terapeuta a `/`. El administrador no accede a pacientes, notas ni analíticas clínicas, y el terapeuta que abre `/admin` recibe un mensaje de acceso denegado.

### Creación de cuentas

Hay dos formas de crear una cuenta. En ambas el correo no puede repetirse, la contraseña lleva de 8 caracteres a 72 bytes y la cuenta queda activa de inmediato:

- **Auto-registro:** el enlace **Crear cuenta** del inicio de sesión (`POST /api/v1/auth/register`, público) registra nombre, correo y contraseña, y abre la sesión. El rol es siempre `therapist`: la API rechaza la petición si incluye otro campo, como `role_name`. Cada dirección IP admite 10 intentos por hora.
- **Administración:** desde **Usuarios y roles**, el botón **Crear cuenta** (`POST /api/v1/auth/users`, solo administradores) registra además el rol.

### Estado de las cuentas de terapeutas

En bases gestionadas por Alembic, aplica `python -m alembic upgrade head` desde `apps/api` antes de iniciar la API. La migración `0003_session_version` añade un contador por cuenta. Para bases de desarrollo existentes creadas con `create_all`, verifica primero que el esquema corresponda a la revisión inicial antes de establecer la línea base de Alembic. Una base de desarrollo vacía ya recibe la columna con `create_all`.

Desde **Usuarios y roles**, usa la acción de la fila de un terapeuta y confirma **Desactivar cuenta** o **Reactivar cuenta**. La desactivación invalida las sesiones anteriores en la siguiente petición autenticada. La reactivación requiere un nuevo inicio de sesión. Ninguna operación modifica expedientes o notas.

### Edición de cuentas

Desde **Usuarios y roles**, el botón **Editar** cambia el nombre, el correo y el rol de una cuenta (`PATCH /api/v1/auth/users/{id}`). El nuevo rol se aplica de inmediato, también a las sesiones abiertas. No se puede quitar el rol al último administrador activo ni usar el correo de otra cuenta.

### Paso 3: Instalar y arrancar el Frontend (`apps/web`)

En otra terminal desde la raíz del proyecto:

```powershell
pnpm --dir apps/web install
pnpm --dir apps/web dev
```

- Aplicación web disponible en: `http://localhost:3000`
- Si quieres verificar lint y compilación estática para Nginx:
  ```powershell
  pnpm --dir apps/web lint
  pnpm --dir apps/web build
  ```

### Paso 4: Ejecutar pruebas del Backend

```powershell
apps\api\.venv\Scripts\python.exe -m pytest apps\api\tests -v
```

*(Las pruebas usan una base de datos SQLite aislada y `httpx.ASGITransport` en memoria para no tocar su base de desarrollo).*

---

## 5. Mapa de `HINT (Estudiantes)` y Tareas Pendientes del Proyecto

Busquen la palabra **`HINT (Estudiantes)`** en todo el repositorio para encontrar explicaciones detalladas en el código. Aquí tienen la lista de funcionalidades que están preparadas como base y deben completar o mejorar como equipo:

| Módulo | Qué hay hoy en la base | Reto / Extensión para los estudiantes | Archivos clave |
| :--- | :--- | :--- | :--- |
| **IA & Notas Clínicas** | Si existe `OPENAI_API_KEY`, llama a ChatGPT (`AsyncOpenAI`); si está vacía, usa un fallback heurístico por palabras clave. | Ajustar *prompt engineering* clínico, permitir edición manual de cada sección SOAP/DAP guardada y añadir validación clínica. | `apps/api/app/services/ai_service.py` |
| **OCR de Libretas** | Endpoint `POST /api/v1/notes/ocr-extract` recibe la imagen y devuelve texto simulado. | Conectar **OpenAI Vision** o **Tesseract** (`pytesseract` + `Pillow`) para extraer texto real de fotos de libretas. | `apps/api/app/api/v1/notes.py` |
| **Dictado por Voz** | En `notes/page.tsx` usa la **Web Speech API** nativa del navegador (solo Chrome/Edge). | Agregar grabación con `MediaRecorder` + endpoint `POST /api/v1/notes/voice-transcribe` usando **OpenAI Whisper**. | `apps/web/src/app/notes/page.tsx` |
| **Alerta de Deserción** | Heurística ponderada según tasa de `cancelled` y `no_show`. | Incorporar días sin asistir, variación de intensidad de síntomas o un modelo de ML (`scikit-learn`). | `apps/api/app/services/dropout_service.py` |
| **Cruce Bibliográfico (Futuro)** | Requerimiento funcional planteado en la especificación. | Implementar **RAG** con `pgvector` en PostgreSQL para cruzar síntomas del paciente con manuales terapéuticos (DSM-5 / TCC). | `apps/api/app/services/ai_service.py` |
| **Seguridad JWT** | Emite `access_token` HS256 guardado en `localStorage`. | Agregar `refresh_token`, tabla de revocación / logout real y almacenamiento en cookies `HttpOnly`. | `apps/api/app/core/security.py`, `apps/web/src/lib/auth.ts` |
| **Contrato de Respuestas** | FastAPI devuelve modelos Pydantic directos y errores `{ "detail": ... }`. | Opcional: crear un *envelope* unificado (`ApiResponse[T]`) + *exception handlers* globales en FastAPI y adaptarlo en `httpClient.ts`. | `apps/api/app/main.py`, `apps/web/src/lib/httpClient.ts` |
| **Panel Administrador** | Directorio de cuentas con búsqueda, filtros, alta y edición. Acceso clínico restringido a terapeutas. | Sin pendientes registrados. | `apps/api/app/api/v1/auth.py`, `apps/web/src/app/admin/page.tsx` |

---

## 6. Convenciones de Código y Problemas Frecuentes (Troubleshooting)

### Convenciones que deben respetar al hacer commits/PRs
1. **No usar `fetch()` directo en componentes React**: usen siempre `httpClient` en `apps/web/src/lib/httpClient.ts`.
2. **Mantener las rutas estáticas compatibles con `output: "export"`**: en `apps/web/src/app/`, usen query parameters (`/notes?patientId=<uuid>`) en lugar de carpetas dinámicas `[id]` a menos que cambien la estrategia de despliegue en Nginx.
3. **Nunca exponer IDs enteros autoincrementales**: todas las tablas nuevas deben usar `Uuid(as_uuid=True)` como llave primaria.
4. **No romper la accesibilidad**: mantengan `<label htmlFor=...>`, botones con `type="button"` cuando no envían formularios, `<dialog>` nativo para modales y tablas semánticas acompañando gráficas.

### Problemas frecuentes en Windows
- **Error `DLL load failed while importing _util_cy` (Control de aplicaciones de Windows):**
  Si Windows bloquea las extensiones compiladas `.pyd` de SQLAlchemy, reinstalen SQLAlchemy en modo Python puro dentro del `.venv`:
  ```powershell
  apps\api\.venv\Scripts\python.exe -m pip install --no-binary sqlalchemy --force-reinstall "sqlalchemy>=2.0.36"
  ```
- **Error `No such file or directory` al correr `alembic` desde la raíz:**
  Ejecuten `alembic` siempre desde la carpeta `apps/api` (donde vive `alembic.ini`).
- **Puerto de PostgreSQL ocupado o incorrecto:**
  En producción VPS el motor usa el puerto `5433`, pero en instalaciones locales de Windows suele escuchar en `5432`. Verifiquen `DATABASE_URL` en su `.env`.

---

## 7. Despliegue en Producción (VPS Ubuntu)

1. Compilar el frontend estático (`pnpm --dir apps/web build`) y copiar `apps/web/out/` a `/var/www/cognisync/web`.
2. Configurar PostgreSQL nativo en el puerto **5433** y ejecutar `alembic upgrade head` con `APP_ENV=production`.
3. Instalar `infra/systemd/cognisync-api.service` en `/etc/systemd/system/cognisync-api.service` (Gunicorn + Uvicorn workers).
4. Configurar `infra/nginx/cognisync.conf` en `/etc/nginx/sites-available/cognisync` y emitir certificado SSL con Certbot (`https://`).
