# MP-02 — Contextual Violation Reporting: Acceptance Documentation

- **Branch:** `fix/mp-02-contextual-reporting` (PR #109)
- **Reviewer:** Ngọc Huyền
- **References:** FR-14/15/17, P-TC-024/025/026/036, UC48/49/52, C-17 (`docs/api/VIOLATION_REPORT_API_CONTRACT.md`)

---

## 1. Scope & Upload Decision

- **In scope:** Contextual report CTAs (`/companies/[id]`, `/jobs/[id]`, `/employer/applications`, `/employer/reviews`), auto-populated `targetType` / `targetId` / `targetLabel`, removal of manual UUID input, Vietnamese validation & whitespace trimming, backend object-level authorization (Anti-IDOR), Moderator/Admin reception, duplicate-submit & modal lifecycle protection, and existing evidence security.
- **Upload scope decision:** File upload UI/endpoint for report evidence remains **out of scope** (pending UC64–66 storage approval) per `VIOLATION_REPORT_API_CONTRACT.md`. URL evidence (max 5) and existing `fileAssetId` ownership/download authorization are preserved.

---

## 2. Review Findings Resolution (PR #109)

| Finding | Root cause | Resolution | Status |
|---|---|---|---|
| **P1 — Object-level authorization / Anti-IDOR** | `resolveTargetContext` only checked `canReportTarget(role, targetType)` and resolver existence, allowing an `EMPLOYER` to resolve/report any `STUDENT` or `REVIEW` by UUID; `JobReportTargetResolver` also resolved `PENDING_APPROVAL` jobs without checking publication status. | Added `assertObjectLevelAuthorization()` in `CreateViolationReportUseCase` (shared by `GET /reports/target-context` and `POST /reports`): `EMPLOYER` can only access `STUDENT` with an `Application` to their `ACTIVE` company's `JobPosting` and `REVIEW` belonging to their `ACTIVE` company; fail-closed `503 REPORT_TARGET_UNAVAILABLE` if `PrismaService` unavailable; `404 REPORT_TARGET_NOT_FOUND` for out-of-scope targets. In `JobReportTargetResolver`, `PENDING_APPROVAL` jobs (identified via M03 `findPublicById` / `JobStatus` as never published) return `null` (`404 REPORT_TARGET_NOT_FOUND` on both `GET` and `POST`). Note: pre-fix `PENDING_APPROVAL` behavior was identified by source inspection; regression E2E (`5/5`) was run post-fix. `CLOSED` is verified at resolver unit-test level (`job-report-target.resolver.spec.ts`); `PAUSED` and `hiddenByModeration` remain `PENDING BUSINESS DECISION` if stricter restriction is needed by Owner. | **RESOLVED** |
| **P2 — Async modal lifecycle** | `activeTargetKeyRef` only compared `targetType:targetId`, so closing and reopening the modal on the same target did not invalidate stale in-flight callbacks. | Replaced with `sessionIdRef` in `ViolationReportForm` (incremented on mount/unmount and target change) to ignore stale success/error/loading resets while preserving `submittingRef` double-submit protection. | **RESOLVED** |
| **P2 — API contract** | `GET /api/v1/reports/target-context` was not documented. | Documented `GET /api/v1/reports/target-context` (auth, roles, object-level authorization, query/response, error codes) in `docs/api/VIOLATION_REPORT_API_CONTRACT.md`. | **RESOLVED** |

### PR #111 Compatibility Note
- Both PR #109 and PR #111 touch `apps/web/tests/smoke/gk-live.smoke.spec.ts`.
- PR #109's change is isolated to `GK employer rejects reschedule` (lines 76–102: Interview Calendar navigation `Tuần sau`, `Browser Student` slot button, `Từ chối đề nghị đổi lịch`, `Xác nhận xử lý đổi lịch` dialog, `{ timeout: 30_000 }`). Keep this block alongside any non-overlapping PR #111 changes during merge.

---

## 3. Acceptance Matrix

| AC ID | Criterion | Status | Evidence |
|---|---|---|---|
| **MP02-AC01** | CTA báo cáo đúng role và context | **PASS** | Student (`/companies/[id]`, `/jobs/[id]`) & Employer (`/employer/applications`, `/employer/reviews`) CTAs verified in `mp02-contextual-reporting.smoke.spec.ts` (`01`, `07`, `08`, `09`). |
| **MP02-AC02** | Target type/ID được truyền tự động | **PASS** | Auto-passed in `ViolationReportDialog` & `GET /api/v1/reports/target-context` (`02`, `08`, `09`). |
| **MP02-AC03** | Hiển thị đúng tên đối tượng | **PASS** | `targetLabel` rendered in `data-testid="report-target-context"` (`02`, `04`, `08`, `09`). |
| **MP02-AC04** | Không yêu cầu nhập UUID thủ công | **PASS** | Manual UUID input removed; `input[placeholder*="xxxx"]` count = 0 in live Playwright. |
| **MP02-AC05** | Validation đúng contract | **PASS** | `CreateViolationReportDto` trims `description`; 400 on whitespace-only (`mp02-contextual-reporting.e2e-spec.ts`) & `03-validation-errors-vi.png`. |
| **MP02-AC06** | Backend chặn target tampering trái quyền | **PASS** | `mp02-contextual-reporting.e2e-spec.ts` (5/5) verified 401/403/400/404 on tampered `targetType`/`targetId`, mismatch, unauthorized roles, Employer out-of-scope `STUDENT`/`REVIEW`, and Student `PENDING_APPROVAL` `JOB` with 0 DB mutations. |
| **MP02-AC07** | Report lưu đúng reporter và target | **PASS** | `mp02-contextual-reporting.e2e-spec.ts` verified PostgreSQL `ViolationReport` row (`reporterId`, `targetType`, `targetId`, `evidence`). |
| **MP02-AC08** | Moderator/Admin nhận đúng report | **PASS** | Live Moderator queue/dialog (`05-moderator-report-detail.png`) + `mp02-contextual-reporting.e2e-spec.ts` (Moderator & Admin reception). |
| **MP02-AC09** | Evidence access an toàn | **PASS** | `reports.controller.spec.ts` (9/9) + `mp02-contextual-reporting.e2e-spec.ts` verified Anti-IDOR (404) and no `storageKey` leakage. |
| **MP02-AC10** | Upload chỉ triển khai khi được duyệt | **PASS** | URL-only evidence preserved; no unapproved upload UI/endpoint added. |
| **MP02-AC11** | Không duplicate report do submit lặp | **PASS** | `submittingRef` + `sessionIdRef` (`reports-context.spec.ts` 8/8, `P2 Modal lifecycle` Playwright PASS, `dblclick` -> single 201, `409 REPORT_DUPLICATE`). |
| **MP02-AC12** | Có E2E và visual evidence thực tế | **PASS** | `mp02-contextual-reporting.e2e-spec.ts` (4/4), `mp02-contextual-reporting.smoke.spec.ts` (3/3, 9.5s), and 9 screenshots (`01`–`09`). |

---

## 4. Final Validation & Test Results (V01–V05: PASS)

| Suite / Check | Result | Notes |
|---|---|---|
| `pnpm --filter @campusjob/api test:e2e mp02-contextual-reporting` | **5/5 PASS** | Real `AppModule` + PostgreSQL (includes `PENDING_APPROVAL` JOB block) |
| `pnpm --filter @campusjob/api test:e2e m05-trust-integration` | **36/36 PASS** | Real `AppModule` + PostgreSQL (`V01`) |
| `pnpm --filter @campusjob/api test -- --testPathPattern=job-report-target.resolver.spec.ts` | **5/5 PASS** | `JobReportTargetResolver` (`PENDING_APPROVAL` blocked, `CLOSED` preserved) |
| `pnpm --filter @campusjob/api test -- --testPathPattern=reports` | **57/57 PASS** | 7 suites |
| `pnpm --filter @campusjob/web test` | **167/167 PASS** | 23 suites (includes `reports-context.spec.ts` 8/8) |
| `apps/web/tests/smoke/mp02-contextual-reporting.smoke.spec.ts` | **3/3 PASS (9.5s)** | Live API + Web + PostgreSQL (`V03`, `V04`) |
| `pnpm build` / `pnpm lint` / `pnpm typecheck` | **PASS** | 0 errors (`V05`) |
| GitHub Actions CI (`f21a4f5b3738567097e0eacc15394ae2941f276f`) | **SUCCESS** | Workflow: `CampusJob CI Quality Gate`, Run ID: `50446274492`, Status: `Completed`, URL: https://github.com/vietkhang06/se100-part-time-job-and-internship-management-system-for-students/actions/runs/50446274492 (CI of reviewed commit; post-fix commit awaiting push) |

---

## 5. Visual Evidence (`docs/acceptance/MP-02/evidence/screenshots/`)

- `01-company-report-cta.png` (MP02-AC01)
- `02-report-form-auto-context.png` (MP02-AC02, AC03, AC04)
- `03-validation-errors-vi.png` (MP02-AC05)
- `04-report-submitted-success.png` (MP02-AC03, AC11)
- `05-moderator-report-detail.png` (MP02-AC08)
- `06-mobile-viewport-report.png` (BV-12, `360x740`)
- `07-employer-applications-cta.png` (MP02-AC01)
- `08-employer-student-report-submitted.png` (MP02-AC01, AC02, AC03, AC07)
- `09-employer-reviews-cta.png` (MP02-AC01, AC02, AC03, AC07)
