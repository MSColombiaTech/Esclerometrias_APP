# Esclerometría Pro Colombia

Herramienta para registrar, calcular y reportar ensayos de esclerometría (ensayo de rebote con martillo Schmidt) sobre elementos de concreto, siguiendo los lineamientos de la **NTC 3692 / ASTM C805** referenciados por la **NSR-10**.

Existen **dos implementaciones independientes** de esta herramienta en este mismo repositorio:

| Implementación | Stack | Carpeta |
|---|---|---|
| App web | React + Vite + TypeScript + Tailwind, backend Express + Drizzle ORM + PostgreSQL + Firebase Auth | raíz del repo (`src/`, `server.ts`) |
| App Android nativa | Kotlin + Jetpack Compose + Room | `app/` |

Cada implementación tiene **su propio motor de cálculo** (ver sección "Estado actual y limitaciones").

---

## ⚠️ Advertencia normativa (léase antes de usar en campo)

**Los resultados de esclerometría generados por esta aplicación NO tienen validez jurídica para aceptar o rechazar concreto bajo la NSR-10.**

El ensayo de esclerometría (índice de rebote) es un **método indirecto y no destructivo** que únicamente da un **indicio de uniformidad y calidad superficial** del concreto. Según la normativa referenciada en el repo (ver `Ensayos De Esclerometría NSR-10 ISO.docx`), la estimación de resistencia a partir del índice de rebote:

- No reemplaza la extracción y ensayo de **núcleos de concreto** (corazones) cuando se requiere una decisión de aceptación/rechazo.
- Debe usarse como herramienta de **diagnóstico preliminar, control de uniformidad o soporte a otros ensayos**, no como prueba única de resistencia.
- Cualquier informe emitido con esta herramienta que se use para una decisión estructural o contractual debe advertir esta limitación y ser revisado/avalado por un ingeniero responsable.

Este README y la app no sustituyen el criterio profesional del ingeniero firmante del informe.

---

## 1. ¿Qué es esto y para quién es?

Esclerometría Pro Colombia resuelve el flujo de trabajo de un técnico o ingeniero que hace control de calidad de concreto en obra:

1. Crear un **proyecto** (obra, cliente, ubicación, ingeniero responsable).
2. Registrar **ensayos** por elemento (columna, viga, losa, muro, etc.), incluyendo lecturas de rebote, ángulo de impacto, condición superficial, profundidad de carbonatación y modelo/curva del esclerómetro.
3. Calcular automáticamente: media corregida, desviación estándar, coeficiente de variación, y resistencia estimada (MPa / kg/cm² / psi) según la curva seleccionada.
4. Generar **informes** (PDF / Word) con los resultados, gráficas de curva y evaluación de cumplimiento frente a la resistencia de diseño.

Está pensado para:
- **Técnicos de obra** que toman las lecturas en campo (idealmente desde la app Android en una tableta).
- **Ingenieros** que revisan los datos, generan el informe final y firman con su responsabilidad profesional.

## 2. Estructura del repositorio

```
Esclerometrias_APP/
├── src/                        # App web (React + TS)
│   ├── components/              # Modales y UI: formularios de proyecto/ensayo, calculadora rápida, export, curvas
│   ├── context/                 # Contextos de React (estado global de la app)
│   ├── db/                      # Esquema Drizzle + conexión PostgreSQL (schema.ts, index.ts, repository.ts)
│   ├── lib/                     # Integraciones externas (ej. firebase-admin)
│   ├── middleware/               # Middleware Express (auth.ts: verificación de token Firebase)
│   ├── types/                    # Tipos TypeScript compartidos del dominio
│   └── utils/                    # Lógica de negocio: sclerometryNorms.ts (motor de cálculo web),
│                                  #   storage.ts (persistencia localStorage/offline), cloudSync.ts,
│                                  #   pdfGenerator.ts, docGenerator.ts, imageCompressor.ts, chartStorage.ts
├── server.ts                    # Servidor Express: sirve la SPA (vía Vite en dev) y expone la API REST
│                                  #   (/api/projects, /api/tests, /api/chart-settings, /api/auth/sync)
├── app/                          # App Android nativa (Kotlin + Compose + Room)
│   └── src/main/java/.../esclerometria/
│       ├── data/                 # Repositorios y acceso a datos (Room) — ej. SclerometryRepository.kt
│       ├── model/                # Modelos de dominio
│       ├── ui/                   # Pantallas Compose
│       └── utils/                # SclerometryNorms.kt (motor de cálculo Android)
│   └── src/test/java/.../esclerometria/SclerometryNormsTest.kt   # pruebas unitarias del motor Android
├── docs/                         # (puede no existir aún) especificación unificada del motor de cálculo
│                                  #   y vectores de prueba — ver nota en "Estado actual" más abajo
├── Ensayos De Esclerometría NSR-10 ISO.docx   # referencia normativa citada en la advertencia de arriba
├── norma_tecnica_colombia.md     # notas/resumen de la norma técnica colombiana aplicable
├── firebase-applet-config.json   # configuración pública del proyecto Firebase (web client config)
├── .env.example                  # variables de entorno de ejemplo para el backend
├── LICENSE                       # MIT License (ver sección 7)
└── package.json                  # scripts y dependencias de la app web
```

> Nota: al momento de escribir este README, la carpeta `docs/` **no existe todavía** en el repo. Hay un trabajo en curso para unificar el motor de cálculo entre la web (`src/utils/sclerometryNorms.ts`) y Android (`app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt`), que podría crear `docs/sclerometry-engine-spec.md` y vectores de prueba compartidos. **Si esa carpeta/archivo ya existe cuando lo lees, consúltalo ahí en vez de este README** — es la fuente de verdad sobre cómo deben coincidir ambos motores.

## 3. Cómo levantar el entorno de desarrollo

### 3.1 App web

Requisitos: Node.js (compatible con Vite 6 / TS 5.7) y acceso a una base de datos PostgreSQL (o aceptar que las funciones de backend/nube no funcionarán).

Instalación:

```bash
npm install
```

Scripts disponibles (`package.json`):

| Script | Comando real | Qué hace |
|---|---|---|
| `npm run dev` | `tsx server.ts` | Levanta el servidor Express con Vite en modo middleware (desarrollo, con hot reload) |
| `npm run build` | `vite build && esbuild server.ts ...` | Compila el frontend y empaqueta el servidor para producción (`dist/`) |
| `npm run start` | `node dist/server.cjs` | Corre el servidor ya compilado (producción) |
| `npm run lint` | `echo 'Lint check passed'` | **Placeholder** — no ejecuta un linter real todavía (ver sección 5) |

Variables de entorno (copia `.env.example` a `.env` y complétalas):

**Conexión PostgreSQL** (usadas en `src/db/index.ts`, requeridas para que `/api/*` funcione; sin ellas la app solo puede operar en modo offline):

| Variable | Significado |
|---|---|
| `SQL_HOST` | Host del servidor PostgreSQL |
| `SQL_USER` | Usuario de la base de datos |
| `SQL_PASSWORD` | Contraseña del usuario |
| `SQL_DB_NAME` | Nombre de la base de datos |

**Formato corporativo de informes** (usadas para membretear PDFs/Word, definidas en `.env.example`):

| Variable | Significado |
|---|---|
| `VITE_LPS_COMPANY_NAME` | Nombre de la empresa en el encabezado del informe |
| `VITE_LPS_COMPANY_SUBTITLE` | Subtítulo/razón social complementaria |
| `VITE_LPS_ADDRESS` | Dirección que aparece en el informe |
| `VITE_LPS_PHONE` | Teléfono de contacto en el informe |
| `VITE_LPS_EMAIL` | Correo de contacto en el informe |
| `VITE_LPS_CITY` | Ciudad/departamento para el pie del informe |
| `VITE_LPS_ENGINEER_NAME` | Nombre del ingeniero responsable que firma |
| `VITE_LPS_LICENSE_NUMBER` | Matrícula profesional del ingeniero responsable |

**Firebase Auth**: la configuración del cliente web de Firebase usada por el backend/auth **no se lee de variables `VITE_FIREBASE_*`**, sino del archivo `firebase-applet-config.json` en la raíz del repo (contiene `apiKey`, `authDomain`, `projectId`, etc. del proyecto Firebase). Revísalo/ajústalo si necesitas apuntar a otro proyecto Firebase. La verificación de tokens en el backend (`src/middleware/auth.ts`) usa `firebase-admin` vía `src/lib/firebase-admin.ts` — requiere credenciales de servicio de Firebase configuradas en el entorno de ejecución (no están en `.env.example`; confírmalas con quien administre el proyecto Firebase antes de desplegar).

**Modo sin backend (offline con localStorage)**: la app puede usarse sin PostgreSQL ni Firebase. `src/utils/storage.ts` persiste proyectos y ensayos directamente en `localStorage` del navegador (con manejo de cuota: si se llena, comprime o descarta fotos antes de fallar). Este es el modo típico para trabajo de campo sin conexión; `cloudSync.ts` es el encargado de sincronizar hacia el backend cuando hay sesión y conexión disponibles.

Levantar en desarrollo:

```bash
npm run dev
# Servidor en http://localhost:3000 (ver server.ts)
```

### 3.2 App Android

Requisitos: Android Studio reciente, JDK 17, Android SDK con `compileSdk`/`targetSdk` 35 y `minSdk` 26 instalados (ver `app/build.gradle.kts`).

> **Nota de coordinación**: al momento de escribir este README existe un `gradlew`/`gradlew.bat` y carpeta `gradle/` en la raíz del repo, aparentemente ya generados. Hay trabajo en paralelo en este repo arreglando el build de Android (`app/build.gradle.kts`, el gradle wrapper y el keystore de firma) para poder compilar e instalar en una tableta. **Si al intentar compilar encuentras errores de configuración de Gradle, SDK o firma, es probable que ese trabajo esté en curso o que necesites sincronizar con la persona que lo está haciendo antes de reportarlo como bug nuevo.**

Compilar (desde la raíz del repo, donde está el wrapper):

```bash
./gradlew assembleDebug
```

Instalar en un dispositivo/tableta conectado por USB con depuración habilitada:

```bash
adb devices                       # confirma que el dispositivo aparece listado
./gradlew installDebug             # o: adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Las pruebas unitarias del motor de cálculo Android están en `app/src/test/java/com/example/esclerometria/SclerometryNormsTest.kt` y se ejecutan con:

```bash
./gradlew testDebugUnitTest
```

## 4. Estado actual del proyecto y limitaciones conocidas

Este proyecto es un **prototipo avanzado / MVP**, no un producto terminado. Antes de usarlo para informes con peso profesional o de producción, ten en cuenta:

- **Dos motores de cálculo que no coinciden históricamente.** `src/utils/sclerometryNorms.ts` (web) y `app/src/main/java/com/example/esclerometria/utils/SclerometryNorms.kt` (Android) implementan el mismo cálculo de forma independiente y **han producido resultados distintos para los mismos datos de entrada**. Hay un esfuerzo en curso para unificar ambos motores bajo una especificación común (potencialmente `docs/sclerometry-engine-spec.md` con vectores de prueba compartidos — verifica si ya existe). **No asumas que los dos motores dan el mismo número hasta confirmar que esa unificación se completó y fue probada.**
- **Generador de lecturas aleatorias de ejemplo.** El formulario de registro de ensayos (`TestFormModal.tsx`) incluye una utilidad para generar lecturas de rebote aleatorias de ejemplo/demo (buscar "Random Values Generator" en el componente). **Esto es solo para pruebas de UI/demo — nunca debe usarse para generar un informe de un ensayo real.**
- **Build de Android en estabilización.** El wrapper de Gradle y la configuración de firma/keystore para compilar e instalar en dispositivo estaban siendo corregidos al momento de escribir esto. Si el build falla, no asumas que es un bug nuevo sin antes revisar si hay cambios recientes en curso sobre `app/build.gradle.kts`, el wrapper o el keystore.
- **Sin suite de tests automatizados completa en el lado web.** No existen archivos `*.test.*` en `src/` a la fecha. El script `npm run lint` es un placeholder (`echo 'Lint check passed'`) y no ejecuta un linter real. La única cobertura de pruebas automatizadas verificada en el repo está del lado Android (`SclerometryNormsTest.kt`).
- **Seguridad del backend pendiente de endurecer antes de producción.** El servidor Express (`server.ts`) valida presencia de algunos campos obligatorios, pero no hay validación de esquema/tipos exhaustiva de los payloads (`req.body` se usa en gran parte directamente), ni límites de tasa (rate limiting). El control de acceso por usuario se basa en comparar el `uid` del token Firebase decodificado contra el dato guardado (`userUid`) en cada operación — revisa `src/db/repository.ts` para confirmar que esa comprobación se aplica de forma consistente en cada consulta antes de considerar el backend listo para multiusuario en producción.
- Las credenciales de servicio de Firebase Admin requeridas por `src/middleware/auth.ts` no están documentadas en `.env.example`; deben gestionarse por fuera del control de versiones.

## 5. Cómo contribuir / flujo de trabajo

- **Historial de commits**: el repo usa mensajes de commit al estilo [Conventional Commits](https://www.conventionalcommits.org/) de forma informal (prefijos `feat:`, `refactor:` observados en `git log`). Sigue ese mismo patrón (`feat: ...`, `fix: ...`, `refactor: ...`) para mantener el historial legible.
- **Lint/tests**:
  - Web: `npm run lint` es actualmente un placeholder; no hay tests automatizados (`npm test` no existe). Si agregas lógica de cálculo o de persistencia, considera agregar pruebas antes de que el proyecto crezca más.
  - Android: ejecuta `./gradlew testDebugUnitTest` antes de subir cambios que toquen `SclerometryNorms.kt` u otra lógica de dominio.
- **Cambios al motor de cálculo o a la interpretación de la norma**: dado que esta herramienta emite informes con implicaciones profesionales/legales (ver advertencia al inicio), **cualquier cambio en `sclerometryNorms.ts`, `SclerometryNorms.kt`, o en la lógica de corrección/estimación de resistencia debe ser validado contra la norma de referencia** (`Ensayos De Esclerometría NSR-10 ISO.docx`, `norma_tecnica_colombia.md`, y la especificación unificada en `docs/` si ya existe) y, de ser posible, revisado por el ingeniero responsable del proyecto antes de fusionarse. Si encuentras una discrepancia entre los dos motores o un error de interpretación normativa, documéntala explícitamente en el PR/commit y avisa al equipo — no la corrijas en silencio, porque puede afectar informes ya emitidos.
- Dado que hay trabajo concurrente en el build de Android y en la unificación del motor de cálculo, revisa el estado de `app/build.gradle.kts`, `docs/` y los archivos `SclerometryNorms.*` antes de empezar un cambio relacionado, para evitar pisar trabajo en curso.

## 6. Licencia

Este proyecto está licenciado bajo la **Licencia MIT** (ver archivo [`LICENSE`](./LICENSE)). Copyright (c) 2026 Fredy Piraquive.
