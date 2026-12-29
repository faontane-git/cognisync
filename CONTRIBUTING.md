# Guía de contribución

Gracias por aportar a CogniSync. Esta guía resume cómo trabajamos para que cada cambio llegue pequeño, revisable y ligado a una issue de Jira.

## Regla principal

**Todo PR debe tener una historia o tarea en Jira (proyecto `CS`).** Si no existe, créala primero. Un PR sin issue no se sube.

La clave de la issue (`CS-<n>`) va en la rama, en el commit y en el título del PR; así Jira enlaza el trabajo solo.

## Flujo de trabajo

1. Toma una issue del tablero de Jira y pásala a **En curso**. Si no hay issue para lo que quieres hacer, créala.
2. Crea tu rama desde `release/1.0.0`.
3. Trabaja solo lo que pide la issue. Si descubres algo más, abre otra issue.
4. Sube la rama y abre un PR hacia `release/1.0.0`.
5. Al aprobarse el PR, pasa la issue a **Listo**.

## Nombres

| Qué | Formato | Ejemplo |
|---|---|---|
| Rama | `feature/CS-<n>-<resumen-corto>` | `feature/CS-2-login` |
| Commit | `CS-<n>: <qué cambia, en infinitivo>` | `CS-2: rediseñar el inicio de sesión según el prototipo` |
| Título del PR | `CS-<n> \| <título de la issue>` | `CS-2 \| Inicio de sesión con el diseño del prototipo` |

Esto aplica también a correcciones y documentación: cada una tiene su issue (tipo Error o Tarea).

## Pull requests

Un PR por issue y con solo lo que la issue pide. Usa la plantilla `feature.md` de `fc-app-corporativa` (para correcciones, `bugfix.md`):

```markdown
## Descripción de la funcionalidad

Qué hace, para quién es y por qué se necesita. Enlace a la issue de Jira.

## Historia de usuario

Como [tipo de usuario], quiero [objetivo] para [motivo].

## Detalles de implementación

Enfoque técnico y decisiones clave.

## Checklist

- [ ] El código sigue las convenciones de estilo del proyecto
- [ ] Revisé mi propio código
- [ ] Agregué pruebas unitarias para la nueva funcionalidad
- [ ] Agregué pruebas de integración donde aplica
- [ ] Las pruebas existentes pasan localmente
- [ ] Actualicé la documentación
- [ ] Probado en móvil (si hay cambios de UI)
- [ ] No se introducen nuevos warnings ni errores en consola
- [ ] Compatible con versiones anteriores (o plan de migración documentado)

## Capturas (Opcional)

Imagen de la pantalla cuando el cambio es visual.
```

Marca solo lo que de verdad hiciste.

No mezcles en el mismo PR cambios de varias issues ni rediseños ajenos a la issue.

## Estructura del proyecto

Respeta el mapa de carpetas del [README](README.md#2-mapa-del-repositorio). Antes de crear un archivo nuevo, revisa si el cambio cabe en uno existente.

- `apps/api/`: FastAPI. Endpoints en `app/api/v1/`, modelos en `app/models/`, contratos en `app/schemas/`, lógica en `app/services/`, migraciones en `alembic/versions/`.
- `apps/web/src/`: Next.js. Páginas en `app/`, componentes compartidos en `components/`, utilidades en `lib/`, tipos en `types/`.

## Convenciones de código

1. Llama al backend siempre con `httpClient` (`apps/web/src/lib/httpClient.ts`), nunca con `fetch` directo.
2. Usa rutas estáticas compatibles con `output: "export"`: parámetros de consulta (`/notes?patientId=<uuid>`) en lugar de carpetas dinámicas `[id]`.
3. Toda tabla nueva usa `Uuid(as_uuid=True)` como llave primaria y lleva su migración de Alembic.
4. Mantén la accesibilidad: `<label htmlFor>`, `type="button"` en botones que no envían formularios, `<dialog>` nativo en modales y tablas semánticas junto a las gráficas.
5. Los textos de la interfaz y los mensajes de error van en español.
6. Escribe código que se explique solo, con nombres claros, y evita los comentarios.
7. Nunca subas `.env`, claves ni datos reales de pacientes.

## Antes de abrir el PR

Desde la raíz del repositorio:

```powershell
pnpm lint:web
pnpm --dir apps/web exec tsc --noEmit
pnpm test:api
```

Si cambiaste la base de datos, corre `alembic upgrade head` y revisa que la migración sea reversible.

## Cómo probarlo en local

Sigue la instalación del [README](README.md). Para probar sin PostgreSQL puedes apuntar la API a una base SQLite temporal con la variable `DATABASE_URL`.
