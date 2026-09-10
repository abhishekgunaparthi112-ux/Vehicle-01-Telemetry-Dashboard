# Vehicle 01 Telemetry Dashboard

A real-time automotive operations console for demonstrating Vehicle 01 movement, sensors, drive systems, and V2X telemetry.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/vehicle-01-dashboard/src/pages/dashboard.tsx` — dashboard composition, demo simulator, LIVE snapshot integration, and chart history.
- `artifacts/vehicle-01-dashboard/src/index.css` — dark automotive command-center theme and telemetry motion.
- `lib/api-spec/openapi.yaml` — source of truth for the normalized `TelemetrySnapshot` contract.
- `artifacts/api-server/src/routes/telemetry.ts` — development snapshot endpoint used by LIVE mode.

## Architecture decisions

- DEMO mode is the default so the engineering dashboard is useful without hardware.
- LIVE mode consumes the generated `TelemetrySnapshot` client hook and keeps the adapter seam open for future WebSocket/MQTT transport.
- The API snapshot route validates its payload with generated Zod schemas.
- Chart history is client-side and bounded to a rolling 60-second window to keep the demo responsive.

## Product

The dashboard gives operators an at-a-glance view of Vehicle 01 state, speed, lane and road geometry, steering, obstacle distances, V2V communication, motor/wheel telemetry, ambient light, system health, event history, and live charts. DEMO mode generates realistic moving telemetry; LIVE mode is ready for the normalized API payload.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Auto-refresh intentionally starts off and never offers intervals shorter than five minutes.
- Use `pnpm --filter @workspace/api-spec run codegen` after changing the OpenAPI telemetry contract.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
