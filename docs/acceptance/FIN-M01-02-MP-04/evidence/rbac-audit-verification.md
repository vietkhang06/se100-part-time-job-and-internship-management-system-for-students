# RBAC & Audit Verification — FIN-M01-02 & MP-04

## 1. Backend RBAC Matrix (Source Verified)

- `GET /api/v1/admin/users`: `JwtAuthGuard` + `RolesGuard` + `@Roles(UserRole.ADMIN)` (`apps/api/src/modules/users/presentation/controllers/admin-users.controller.ts`)
- `GET /api/v1/admin/users/:id`: `JwtAuthGuard` + `RolesGuard` + `@Roles(UserRole.ADMIN)`
- `PATCH /api/v1/admin/users/:id/status`: `JwtAuthGuard` + `RolesGuard` + `@Roles(UserRole.ADMIN)`
- `PATCH /api/v1/admin/users/:id/moderator`: `JwtAuthGuard` + `RolesGuard` + `@Roles(UserRole.ADMIN)`
- `GET /api/v1/admin/audit-logs`: `JwtAuthGuard` + `RolesGuard` + `@Roles(UserRole.ADMIN)` (`apps/api/src/modules/users/presentation/controllers/admin-audit-logs.controller.ts`)

## 2. Audit Before/After, Legacy Metadata & Allowed Fields

- `apps/api/src/modules/users/application/use-cases/list-admin-audit-logs.use-case.ts` implements `sanitizeSummaryByAction`:
  - `USER_STATUS_CHANGED`: prefers `fromStatus`/`toStatus`, falls back to legacy `previousStatus`/`nextStatus`.
  - `MODERATOR_ROLE_GRANTED` / `MODERATOR_ROLE_REVOKED`: prefers `fromRole`/`toRole`, falls back to legacy `previousRole`/`nextRole`.
  - Redacts `ipAddress`, `email`, `campusEmail`, passwords, tokens, nested objects, and free-text `reason`/`note` (only emits `hasReason: true` when non-empty).

## 3. Report Lifecycle (MP04-AC09)

- No `reopen` endpoint or approved reopen policy exists in `apps/api/src/modules/reports/` or `docs/decisions/DECISION_LOG.md`.
- Per constraints, no reopen endpoint or state machine change was implemented. External decision requested from Owner/Vạn Khải on the PR.
