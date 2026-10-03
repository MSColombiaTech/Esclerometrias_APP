# Backend de sincronización: despliegue y operación

Servicio único (Express 5 + Drizzle + PostgreSQL) que sirve la web (`dist/`) y la API (`/api/*`).
Autenticación: Firebase ID token en `Authorization: Bearer`. Todos los datos se filtran por el `uid`
del token; la clave de las tablas es `(user_uid, id)`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `SQL_HOST`, `SQL_PORT` (opcional), `SQL_DB_NAME` | Conexión a PostgreSQL. En Cloud Run + Cloud SQL, `SQL_HOST` puede ser `/cloudsql/PROYECTO:REGION:INSTANCIA` |
| `SQL_USER`, `SQL_PASSWORD` | Usuario de la aplicación (lectura/escritura de datos) |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Solo para `npm run db:migrate` (necesita permisos de `ALTER`) |
| `SQL_APP_USER` | Opcional. Si migra un rol distinto al de la app, tras migrar se le conceden permisos sobre las tablas |
| `PORT` | Lo inyecta Cloud Run (la imagen usa 8080 por defecto) |

Nada de esto se versiona: va en `.env` local (ignorado por git) o en Secret Manager.
`firebase-admin` usa solo el `projectId` (credenciales por defecto de la plataforma).

## Orden de despliegue sobre una base de producción EXISTENTE

La migración está partida en dos fases para que la web que hoy corre no se rompa en ningún momento:

1. **Fase 1** (compatible con el servidor anterior): `npm run db:migrate -- --until 001`
   Añade columnas (foto/GPS, `deleted_at`, `server_updated_at`), vuelve obligatorio `updated_at` y crea
   índices únicos `(user_uid, id)`. El servidor viejo sigue funcionando (conserva la PK `(id)`).
   Si hay ensayos cuyo `user_uid` no coincide con el dueño de su proyecto, **falla y revierte** con un
   mensaje que incluye la consulta para revisarlos; hay que corregirlos a mano antes de seguir.
2. **Desplegar** la imagen nueva (`docker build` + Cloud Run). Con la fase 1 aplicada, el código nuevo funciona.
3. **Fase 2**, solo cuando ya no quede tráfico hacia revisiones viejas: `npm run db:migrate`
   Cambia la clave primaria a `(user_uid, id)` y añade la FK compuesta. **Rompe al servidor viejo**
   (su `ON CONFLICT (id)` deja de existir): por eso va después. Hasta la fase 2, dos cuentas distintas
   no pueden tener el mismo id (da error de clave duplicada, ya no una sobreescritura silenciosa).

Antes de empezar:
- Haz una copia de seguridad de la base (`pg_dump` / backup de Cloud SQL).
- **Permisos**: las tablas deben pertenecer al rol que migra (`\dt` muestra el dueño). En Cloud SQL `postgres`
  no es superusuario: si las tablas son de otro rol, migra con ese rol. Si migra un rol y la app usa otro,
  define `SQL_APP_USER` para que se le concedan permisos al terminar (si no, `permission denied`).
- **Ventana entre fases**: con la clave global todavía activa, un servidor viejo o una web con datos demo
  puede crear un ensayo con dueño distinto al de su proyecto, y la fase 2 lo rechazaría. Mantén la ventana
  corta; la fase 2 repite la comprobación y, si falla, imprime la consulta para revisar y corregir a mano.
  El servidor nuevo ya comprueba el dueño del proyecto en cada ensayo (409).

Las migraciones son idempotentes y cada una corre en su propia transacción.

## Base nueva (sin datos)

`npm run db:migrate` crea todo (`000` esquema base → `001` → `002`).

## Probar en local

```bash
docker run -d --name escl-pg-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=escl -p 55432:5432 postgres:16-alpine
export SQL_HOST=localhost SQL_PORT=55432 SQL_USER=postgres SQL_PASSWORD=test SQL_DB_NAME=escl
npm run db:migrate && npm run test:db   # integración contra PostgreSQL real
npm run test:sync                       # reglas de fusión y validación (sin base de datos)
docker rm -f escl-pg-test
```

## Contrato de la API (lo que consume la web y consumirá Android)

- `GET /api/projects` y `GET /api/tests`: sin `since` devuelven solo filas vivas. Con `?since=<ms|ISO>`
  devuelven todo lo cambiado en el servidor después de ese instante, **incluidos los borrados**
  (`deletedAt`), y `serverTime` (guárdalo como cursor para la próxima vez; ya trae 5 s de margen).
  `since=0` es el historial completo.
- `POST /api/projects` y `POST /api/tests`: upsert. Gana la edición con `updatedAt` (ms, hora del
  cliente) más reciente; si la entrante es más vieja se ignora y la respuesta trae `applied: false`
  con la versión del servidor. `deletedAt` en el cuerpo equivale a borrar.
- `DELETE /api/projects/:id` y `/api/tests/:id`: borrado lógico (borrar un proyecto borra sus ensayos).
- Un ensayo exige que su proyecto exista para ese usuario: si no, `409`.
- Proyecto: `photoUrl` (data URL de imagen, máx. ~3 MB) y `gpsLocation: { lat, lng, accuracy?, timestamp }`.
- Ensayo: hasta 30 fotos y 200 lecturas. Las fotos con `dataUrl` vacío se omiten.

## Limitaciones conocidas / pendiente

- **Reloj del cliente** decide los conflictos. Un reloj muy atrasado puede perder una edición en silencio
  (la web aún no muestra `applied: false`). Un reloj adelantado se recorta a +5 min.
- **Borrado sin conexión**: la web no recuerda borrados hechos offline; si la nube conserva la fila, reaparece.
- **Tombstones** se acumulan (conservan fotos en la base para poder resucitar, aunque no se envían). Falta
  una purga periódica de borrados antiguos.
- **Datos de ejemplo**: la web marca los demo con `isDemo` (se pierde al editarlos) y no los sincroniza; un
  demo con algún ensayo real colgando cuenta como real. Navegadores con demo generados ANTES de este cambio
  no tienen la marca y se tratan como datos reales (el sync anterior ya los subía).
- **App Android**: aún no sincroniza (sin login ni cliente HTTP) y siembra proyectos demo con IDs fijos;
  deberá aplicar las mismas reglas (`isDemo`, fusión por `updatedAt`, tombstones).
- Un ensayo puede crearse bajo un proyecto ya borrado (queda vivo y huérfano; la web lo oculta). Aceptado.
- `drizzle-kit push` vería diferencias de nombres de constraints con las migraciones; usar siempre `db:migrate`.
