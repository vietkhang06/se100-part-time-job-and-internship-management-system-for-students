# Acceptance Deliverables — FIN-M01-02 & MP-04

- **Branch:** `fix/fin-m01-admin-users-rbac-audit`
- **Reviewers:** Gia Khang, Vạn Khải
- **Priority:** P1

## 1. Related Tasks & Requirements

- **FIN-M01-02:** Admin Users & Audit Log (C-02, W-M01-04) — pagination after mutation, audit role/status before/after, legacy metadata compatibility, allowed fields only.
- **MP-04:** M01/M05 Role Management & RBAC (FR-19, UC55, P-TC-031/047) — Moderator grant/revoke confirmation, duplicate-submit protection, sanction target search by name/email, backend RBAC, report closed workflow per policy.

## 2. Implementation Summary

- **Moderator Grant/Revoke Confirmation & Duplicate-Submit Protection (`apps/web/src/app/admin/users/page.tsx`):**
  - Added shared `Dialog` confirmation showing target user's `fullName`, `email`, action, and role transition before calling `PATCH /admin/users/:id/moderator`.
  - Cancel closes the dialog without sending any request.
  - Added `moderatorPendingRef` + `busyId` + `moderatorSeqRef` to prevent duplicate submissions on double-click and stale dialog state when switching between users.
- **Audit Log UI (`apps/web/src/app/admin/users/page.tsx`, `apps/web/src/lib/admin-users-api.ts`):**
  - Added `listAuditLogs` client method calling `GET /api/v1/admin/audit-logs`.
  - Added "Nhật ký kiểm toán (Audit Log)" tab in `/admin/users` with `action` and `entityType` filters, pagination, and safe formatting for `fromRole -> toRole`, `fromStatus -> toStatus`, and legacy metadata.
- **Sanction Target Search by Name/Email (`apps/web/src/app/admin/sanctions/page.tsx`):**
  - Replaced manual UUID input with live search by name or email via `adminUsersApi.list({ search, page: 1, pageSize: 10 })`, including loading/empty/error states, duplicate-name disambiguation (`email`, `role`, `status`), and stale-response protection.

## 3. Acceptance Matrix

| AC ID | Status | Evidence | Remaining Gap |
|---|---|---|---|
| FIN01-AC01 | PASS | Page clamping & reload in [page.tsx](file:///d:/campusjob/apps/web/src/app/admin/users/page.tsx) + BV-01..BV-06 PASS | None |
| FIN01-AC02 | PASS | [list-admin-audit-logs.use-case.ts](file:///d:/campusjob/apps/api/src/modules/users/application/use-cases/list-admin-audit-logs.use-case.ts) + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| FIN01-AC03 | PASS | [list-admin-audit-logs.use-case.ts](file:///d:/campusjob/apps/api/src/modules/users/application/use-cases/list-admin-audit-logs.use-case.ts) + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| FIN01-AC04 | PASS | [list-admin-audit-logs.use-case.ts](file:///d:/campusjob/apps/api/src/modules/users/application/use-cases/list-admin-audit-logs.use-case.ts) + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| FIN01-AC05 | PASS | [list-admin-audit-logs.use-case.ts](file:///d:/campusjob/apps/api/src/modules/users/application/use-cases/list-admin-audit-logs.use-case.ts) + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| FIN01-AC06 | PASS | [ADMIN_AUDIT_LOGS_API_CONTRACT.md](file:///d:/campusjob/docs/api/ADMIN_AUDIT_LOGS_API_CONTRACT.md) + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| MP04-AC01 | PASS | Confirmation `Dialog` in [page.tsx](file:///d:/campusjob/apps/web/src/app/admin/users/page.tsx) + BV-02..BV-04 PASS | None |
| MP04-AC02 | PASS | Cancel closes dialog without mutation + BV-02 PASS | None |
| MP04-AC03 | PASS | Uses exact `moderatorConfirm.user.id` + `moderatorSeqRef` + BV-03/BV-04 PASS | None |
| MP04-AC04 | PASS | `moderatorPendingRef` + `busyId` + BV-05 PASS | None |
| MP04-AC05 | PASS | Name/email search in [page.tsx](file:///d:/campusjob/apps/web/src/app/admin/sanctions/page.tsx) + BV-09..BV-11 PASS | None |
| MP04-AC06 | PASS | [admin-users.controller.ts](file:///d:/campusjob/apps/api/src/modules/users/presentation/controllers/admin-users.controller.ts) + `test/rbac.e2e-spec.ts` + `test/admin-users.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| MP04-AC07 | PASS | Allowlisted DTOs + `test/admin-audit-logs.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| MP04-AC08 | PASS | Transactional audit write in `admin-users.service.ts` + `test/admin-users.e2e-spec.ts` (real PostgreSQL E2E PASS) | None |
| MP04-AC09 | EXTERNAL DECISION REQUIRED | No `reopen` endpoint/policy in repo (`DECISION_LOG.md`, `report-rules.policy.ts`) | Owner/Vạn Khải decision on report reopening policy |

## 4. External Policy Decisions

- **MP04-AC09 (Incorrectly Closed Reports):** Currently, there is no approved `reopen` workflow or endpoint in `apps/api/src/modules/reports/` or `docs/decisions/DECISION_LOG.md`. Per constraints, no reopen endpoint or state machine change was implemented. Owner/Vạn Khải confirmation is requested on the PR regarding whether to keep the current closed-report finality or approve a reopen policy.
