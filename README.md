# Checkin Server

API de control de asistencia (entradas, salidas, comida, incidencias, vacaciones) alineada a la LFT mexicana.
Node.js + Express + PostgreSQL. El cliente web está en el repositorio **checkin-client**.

## Requisitos
- Node.js 18 o superior
- PostgreSQL 13 o superior

## Instalación
```bash
createdb checkin                      # o desde pgAdmin
cp .env.example .env                  # edita los valores
npm install
npm run setup                         # crea tablas, roles y usuario admin (se puede repetir sin riesgo)
npm run dev                           # http://localhost:3000
```

`.env`:
```
DATABASE_URL=postgres://USUARIO:PASSWORD@localhost:5432/checkin
JWT_SECRET=texto_largo_y_aleatorio
PORT=3000
```
Usuario inicial: `admin@demo.com` / `admin123` (cámbialo al entrar).

## Scripts
| Comando | Qué hace |
|---|---|
| `npm run setup` | Aplica `schema.sql`, crea/actualiza roles y permisos, migra datos de versiones anteriores |
| `npm run dev` | Servidor con recarga automática |
| `npm start` | Servidor para producción |

## Estructura
```
src/
  index.js     rutas de la API
  calc.js      motor LFT: horas ordinarias/extra, horarios, saldo de vacaciones
  events.js    bitácora inmutable con cadena de hashes
  setup.js     inicialización y migraciones
  schema.sql   tablas y triggers
  db.js        conexión a PostgreSQL
```

## Qué incluye
- **Marcaciones:** inicio/fin de jornada e inicio/fin de comida, con NIP y QR dinámico (cambia cada 5 min). QR personal en días de home office.
- **Bitácora inmutable:** los eventos solo se agregan (triggers bloquean UPDATE, DELETE y TRUNCATE) y cada uno encadena el hash del anterior; `GET /api/audit/verify` detecta alteraciones. Las correcciones agregan un evento que reemplaza al original y guardan quién, cuándo, dispositivo, IP y justificación.
- **Roles y permisos editables** por vista.
- **Horarios:** días, entrada, salida y comida por día. No se puede guardar un horario que exceda el máximo semanal del año (48 h en 2026, 46 en 2027, 44, 42, 40 en 2030) ni el diario (diurna 8 h, nocturna 7, mixta 7.5). Descansos y home office por empleado.
- **Cálculo LFT:** horas ordinarias, extra dobles y triples, retardos, inasistencias (desde la fecha de ingreso) y alertas de límites de horas extra.
- **Incidencias:** falta justificada, vacaciones, incapacidad, lactancia, Ley Silla.
- **Vacaciones:** solicitudes con folio, autorización, notificaciones y saldo por antigüedad (Art. 76 LFT), acumulable o no según configuración. Las del personal de RH las autoriza solo quien tenga ese permiso; nadie autoriza la propia.
- **Aviso de privacidad** con firma por usuario y versión.
- **Exportación a nómina** por API key (`GET /api/payroll`).

## Permisos
`records.view_all`, `records.view_own`, `records.export`, `users.manage`, `roles.manage`, `settings.manage`, `qr.view`, `checkin`, `incidences.manage`, `events.correct`, `audit.view`, `payroll.export`, `profiles.view_all`, `schedules.manage`, `vacations.request`, `vacations.approve`, `vacations.approve_hr`, `vacations.adjust`.

Roles por defecto: **administrador** (todos), **rrhh** (todos menos configuración, roles y autorizar vacaciones de RH), **empleado** (marcar, ver lo propio, solicitar vacaciones), **moderador** (ver registros y auditoría, solo lectura).

## API (resumen)
| Ruta | Descripción |
|---|---|
| `POST /api/login`, `GET /api/me` | Sesión |
| `GET/PUT /api/settings`, `/settings/admin` | Marca pública y configuración |
| `GET /api/qr`, `POST /api/checkin`, `GET /api/checkin/next` | QR y marcación |
| `GET /api/report` | Registros con horas, extra y estatus |
| `POST /api/events/correct`, `GET /api/audit`, `/audit/verify` | Correcciones y auditoría |
| `/api/users`, `/api/roles`, `/api/profile/:id` | Usuarios, roles y perfiles |
| `PUT /api/users/:id/days-off` | Descansos y home office |
| `/api/incidences` | Incidencias |
| `/api/vacations`, `/vacations/balance/:id`, `/vacations/balances`, `/vacations/adjust` | Vacaciones |
| `/api/notifications` | Notificaciones |
| `GET /api/payroll?from=&to=&format=csv\|json` | Nómina (header `x-api-key` o sesión con permiso) |

## Integración con nómina
En Configuración, "Generar API key". Tu sistema de nómina consulta:
```
GET /api/payroll?from=2027-01-01&to=2027-01-15&format=csv
x-api-key: <tu key>
```
Devuelve por empleado: horas ordinarias, extra dobles, extra triples, faltas, retardos y días justificados. No hay conectores directos con CONTPAQi, Aspel o FiscoClic; este endpoint es el punto de integración.

## Producción
- Detrás de HTTPS (Nginx o Caddy con proxy a `localhost:3000`). Con proxy, ya está activo `trust proxy` para registrar la IP real.
- `JWT_SECRET` largo y aleatorio. Respaldos periódicos de la base: la bitácora es evidencia.
- Conecta la app con un rol de PostgreSQL que **no sea dueño** de las tablas; un superusuario podría quitar los triggers de inmutabilidad.
- Si agregas biometría o geolocalización, cifra la base (disco o pgcrypto), usa SSL hacia PostgreSQL y actualiza el aviso de privacidad.

## Cifras LFT y alcance
Los límites por año y los topes de horas extra están en `src/calc.js` (constante `LEY`). Verifícalos con tu abogado o contador: es una base técnica, no asesoría legal. No incluye: multiempresa, horarios distintos por empleado (solo descansos y home office), festivos, constancia anual de vacaciones (Art. 81) ni recuperación de contraseña.
