# M03 API demo and FE handoff — DELIVERABLE 3 / W-QA-03

Scope: employer company/branch setup, private job authoring, C-16 submission and Admin decision, public/student visibility, rejection/resubmission, and tenant ownership. The executable is [scripts/m03-api-demo.ps1](../scripts/m03-api-demo.ps1). This deliverable adds documentation/demo files only. It does not implement Trust Score/UC30, a full eight-report API, or sanction-policy changes.

This is a source-derived HTTP acceptance runbook, not a claim that the API has been exercised. During implementation, only static/syntax checks are permitted; do not run this demo or DB-backed tests against the current database. An operator may subsequently run the demo against an explicitly selected local demo environment.

## 1. Contract authority and implementation differences

Read the running implementation when integrating. Relevant sources:

- [Shared enums and response contracts](../packages/contracts/src/index.ts).
- [Companies](../apps/api/src/modules/companies/presentation/controllers/companies.controller.ts), [branches](../apps/api/src/modules/companies/presentation/controllers/company-branches.controller.ts), [employer jobs](../apps/api/src/modules/companies/presentation/controllers/jobs.controller.ts), [public jobs](../apps/api/src/modules/companies/presentation/controllers/public-jobs.controller.ts), [Admin companies](../apps/api/src/modules/companies/presentation/controllers/admin-companies.controller.ts), [moderation](../apps/api/src/modules/moderation/presentation/controllers/moderation.controller.ts), and [auth](../apps/api/src/modules/auth/presentation/controllers/auth.controller.ts) controllers.
- [Company/job request DTO directory](../apps/api/src/modules/companies/application/dto), [moderation DTO](../apps/api/src/modules/moderation/application/dto/moderation.dto.ts), [submit use case](../apps/api/src/modules/companies/application/use-cases/submit-job-posting.use-case.ts), [job decision handler](../apps/api/src/modules/companies/application/use-cases/job-moderation-target.handler.ts), [resume use case](../apps/api/src/modules/companies/application/use-cases/resume-job-posting.use-case.ts), and [Prisma visibility predicate](../apps/api/src/modules/companies/infrastructure/persistence/prisma-job-posting.repository.ts).
- Existing [Admin verification contract](ADMIN_COMPANIES_API_CONTRACT.md), [auth contract](api/AUTH_API_CONTRACT.md), [moderation contract](api/MODERATION_API_CONTRACT.md), and [setup instructions](../README.md).

Important differences from older planning docs:

1. **No persisted `DRAFT` JobStatus.** `POST /employer/jobs` creates `PENDING_APPROVAL` immediately; it does not enqueue moderation. Here, “draft” means the employer's private authoring stage before explicit `POST /submit`. Do not send `status`, `companyId`, `userId`, or `employerId` in create/update job DTOs.
2. Job statuses are exactly `PENDING_APPROVAL`, `OPEN`, `PAUSED`, `CLOSED`. The older [roles/state diagram](ROLES_AND_STATES.md) uses `DRAFT`, `PUBLISHED`, `REJECTED_BY_MOD`, and other planning labels that are not the current API enum.
3. A rejected moderation item is `REJECTED`; its **job remains `PENDING_APPROVAL`** with `rejectionReason` and `rejectedAt`. A hidden moderation item is `HIDDEN`; its job is `PAUSED` with `hiddenByModeration=true`.
4. Company verification decisions are **ADMIN only**, despite older prose suggesting Moderator verification. JOB moderation accepts `ADMIN` or `MODERATOR`; this demo deliberately uses Admin.
5. **No job DELETE endpoint exists.** Do not build a “delete job” control from a presumed `DELETE /employer/jobs/:id`. A framework 404 on that unregistered route is not evidence of ownership enforcement. Existing job edit/read ownership is tested separately from the real branch edit/delete boundary.
6. `POST /moderation/items/:id/decision` may return **200 while target sync failed**. Require `decision.targetSynced === true` and read the job/public result back. No HTTP resync endpoint is exposed by the inspected moderation controller.

## 2. Setup dependencies and safe fixture rules

Prerequisites:

- PowerShell **7+** (`pwsh`): the demo uses `-SkipHttpErrorCheck`, multipart `-Form`, and `ConvertFrom-Json -AsHashtable`. Windows PowerShell 5.1 is unsupported.
- Running Nest API, matching built contracts, PostgreSQL schema already migrated, JWT configuration, writable file storage, and the M05 moderation module/registered JOB handler. Default base URL is `http://localhost:8080/api/v1`; Swagger is `http://localhost:8080/docs`.
- Node >=20 and pnpm as pinned in the root `package.json`; PostgreSQL 16 and Mailpit/SMTP for account provisioning/notifications. See the root README for environment values and port overrides. Set a sufficiently long `JWT_ACCESS_SECRET`; use normal development configuration. In production configuration, anonymous detail requires `VIEW_HASH_SALT`.
- Four distinct `ACTIVE`, email-verified users: Employer A, Employer B, Admin, and Student. Both employers must be **fresh, without active company memberships**. Company creation makes each creator an `ACTIVE` `OWNER` member. The script fails before fixture writes if either employer already owns/belongs to a company.
- A nonempty, non-sensitive **synthetic** PDF, PNG, JPG, or JPEG fixture of at most 10 MiB supplied through `-LegalDocumentPath`. It is uploaded as multipart field `file`; the returned `FileAsset.id` is attached as `BUSINESS_LICENSE`. Do not use private legal documents for a demo. This demonstrates the attachment/approval contract, not authenticity review.

For a newly provisioned, explicitly selected **local demo** environment, these existing commands prepare dependencies. They are setup instructions, not commands executed for this deliverable:

```powershell
# From repository root; ensure .env points to the intended demo database first.
pnpm install
pnpm infra:up
pnpm --filter @campusjob/contracts build
pnpm db:generate
pnpm db:deploy
# Separate terminal:
pnpm dev:api
```

`db:deploy` applies committed migrations without requesting a reset. If a migration fails, stop and diagnose it; do not reset the database. The demo itself runs none of these commands and never reads `.env`, invokes Prisma/SQL, truncates tables, seeds accounts, or resets Docker volumes. Do not run `pnpm test`, `test:e2e`, or `verify` as part of this acceptance exercise. Opt-in DB integration-suite variables elsewhere in the repository do not make this demo safe for arbitrary databases: it is a live HTTP mutation script.

### Provision the four accounts

Use unique emails per run, for example `m03-a-<stamp>@example.test`, `m03-b-<stamp>@example.test`, and `m03-student-<stamp>@example.test`. Mailpit accepts these local fixture recipients. Provision a demo Admin using the existing `pnpm admin:create --email <demo-admin-email> --name "M03 Demo Admin"` CLI; use its password prompt or a temporary `ADMIN_PASSWORD`, then clear the variable. Do not self-register an Admin or change roles directly in the database.

For each fresh employer/student, call public `POST /api/v1/auth/register` with this shape (change email, fullName, role, and password):

```json
{
  "email": "m03-a-unique@example.test",
  "password": "DemoOnly123!",
  "fullName": "M03 Employer A",
  "role": "EMPLOYER"
}
```

Use `STUDENT` for the student account. Registration returns 201 with `{ "message": "...", "user": { "id": "...", "role": "EMPLOYER", "status": "PENDING_VERIFICATION", "emailVerified": false, "email": "...", "fullName": "..." } }`. Obtain the raw token from that recipient's verification email in the configured Mailpit UI (default `http://localhost:8026`), then call public `POST /api/v1/auth/verify-email` with `{ "token": "<raw token from email>" }` (200). There is no supported verification bypass. Reusing an existing Student/Admin is acceptable in this local environment; fresh A/B employers are mandatory.

### Run the demo

Set credentials in the current PowerShell process. Replace every sample value before running. The script never prints passwords or access tokens; avoid terminal transcripts that record secret assignment commands.

```powershell
$env:M03_EMPLOYER_A_EMAIL = 'm03-a-unique@example.test'
$env:M03_EMPLOYER_A_PASSWORD = '<A password>'
$env:M03_EMPLOYER_B_EMAIL = 'm03-b-unique@example.test'
$env:M03_EMPLOYER_B_PASSWORD = '<B password>'
$env:M03_ADMIN_EMAIL = '<local demo Admin email>'
$env:M03_ADMIN_PASSWORD = '<Admin password>'
$env:M03_STUDENT_EMAIL = 'm03-student-unique@example.test'
$env:M03_STUDENT_PASSWORD = '<Student password>'

pwsh -NoProfile -File ./scripts/m03-api-demo.ps1 `
  -BaseUrl 'http://localhost:8080/api/v1' `
  -LegalDocumentPath 'C:\demo-fixtures\synthetic-license.pdf' `
  -ExpirySeconds 45
if ($LASTEXITCODE -ne 0) { throw 'W-QA-03 demo failed; inspect its retained fixture IDs and error.' }
```

Clear the eight credential variables after the run using `Remove-Item Env:M03_*_PASSWORD` and `Remove-Item Env:M03_*_EMAIL` if they are no longer needed. Do not save actual credentials to a tracked file.

Every run uses a UTC timestamp plus random GUID suffix in company names, **synthetic tax IDs**, branch names, and job titles. The actual taxId DTO only requires a nonempty string; the demo's `M03-A-<runId>`/`M03-B-<runId>` values are intentional fixtures, not real tax identifiers. Jobs get dynamic ISO-8601 deadlines: seven days ahead for the main flow, 45 seconds ahead by default for expiry. A new run needs two fresh employers because the application permits one active company membership per employer.

The script prints `PASS METHOD /route -> status`, assertion/request counts, and final JSON containing `runId`, base URL, and created resource IDs. On any failure it prints partial fixture IDs and exits **1**. Preserve that output as evidence; never claim PASS from the exit code alone if the final result is missing. A slow API/clock mismatch may cause the short expiry fixture to expire before the initial visible check; that is a failed run, not a silently skipped assertion. Increase `-ExpirySeconds` up to 60 if needed.

Retained data: two companies, their memberships/history, one uploaded asset, the primary branch, two jobs, moderation rounds/decisions, auth sessions, public view logs, and potentially notifications/email. The main job ends `CLOSED`; expiry is hidden immediately after its deadline and may later be changed to `CLOSED` by the scheduler. Only a separately created **unused branch from this same run** is successfully deleted to demonstrate the real DELETE contract. There is no broad cleanup. Do not delete existing companies/jobs, reset the database, or remove Docker volumes for reruns. Close a partial run's known own jobs through the supported close endpoint if appropriate; retain history for inspection.

## 3. Executed scenario and expected assertions

| Step | Action | Required outcome |
|---|---|---|
| 1 | Login A, B, Admin, Student; `GET /auth/me`; preflight both company profiles | Exact roles, `ACTIVE`, verified emails, distinct IDs; employers receive 404 `EMPLOYER_HAS_NO_COMPANY` before writes. Missing employer auth = 401; Student employer access = 403. |
| 2 | A uploads the synthetic document; A and B create their own companies | 201; both companies start `PENDING_REVIEW`; A attaches its own asset, B intentionally has no documents. |
| 3 | Admin approves documentless B; A tries to self-verify; Admin rejects A without reason | Respectively 400 `DOCUMENTS_REQUIRED`, 403 `FORBIDDEN`, 400 `REJECTION_REASON_REQUIRED`; pending company public detail = 404. |
| 4 | Admin rejects A with reason; A resubmits `{}`; Admin verifies A | History grows by one; old rejection remains; latest documents carry forward; `PENDING_REVIEW -> VERIFIED`; repeat VERIFIED = 400 `INVALID_VERIFICATION_STATE`; Admin detail is available; public company omits `taxId`. |
| 5 | A creates a coordinate-bearing branch; B targets A company/branch | Existing foreign company/branch edits and branch delete = 403 `FORBIDDEN`; nonexistent branch PATCH/DELETE = 404 `BRANCH_NOT_FOUND`. A read-back proves its company/branch were unchanged. A creates/deletes a separate unused branch successfully and verifies 404 afterward. |
| 6 | A creates its private authoring job; B reads/edits it | 201 `PENDING_APPROVAL`; anonymous and Student list omit it and detail returns 404 `JOB_NOT_FOUND`. B GET/PATCH existing foreign job = 403 `JOB_NOT_OWNED`; missing job PATCH = 404 `JOB_NOT_FOUND`. A read-back is unchanged. Referenced branch DELETE by A = 409 `BRANCH_IN_USE_CANNOT_DELETE`. |
| 7 | A submits twice; Admin rejects without/with reason | First `CREATED`, duplicate `ALREADY_PENDING` with identical item/round; absent reason = 400 `MODERATION_REASON_REQUIRED`; successful REJECT has `targetSynced=true`; job remains pending with rejection metadata and hidden publicly. |
| 8 | A fixes description and resubmits; Admin approves | New item, round increments exactly one, job rejection fields clear, previous moderation reason remains in history. APPROVE has `targetSynced=true`; item `APPROVED`, public/Student list and detail now return the job. Re-deciding same item = 409; submitting OPEN job = 400. |
| 9 | A pauses/resumes | `OPEN -> PAUSED -> OPEN`; both viewers see hidden -> visible. |
| 10 | A pauses/submits; Admin HIDE; A attempts resume; resubmit + Admin APPROVE | HIDE sets `PAUSED` plus `hiddenByModeration=true`; both viewers cannot see it; employer resume = 403 `JOB_HIDDEN_BY_MODERATION`; a new moderation approval restores visibility. |
| 11 | Admin rejects A company while job remains OPEN, then A resubmits and Admin verifies | Isolated company gate: OPEN job still disappears from both list/detail; public company = 404; verification restoration makes job visible again. |
| 12 | Create/submit/approve separate short-lived job; wait past deadline | Initially visible to both viewers; then list absent/detail 404 without any direct DB manipulation or dependency on expiry scheduler timing. |
| 13 | A closes primary job and tries edit/submit/resume | `CLOSED`, hidden for both viewers; each later operation = 400 `JOB_INVALID_STATE_TRANSITION`. |

The demo sends requests sequentially. Assertions fail on wrong status/code, invalid JSON, missing DTO fields, changed resource ownership, missing history, failed sync, transport errors, or unexpected visibility. It does not catch an assertion and continue to a false PASS. It uses no Pester/Jest/DB test runner.

## 4. FE handoff: headers, roles, routes, payloads

All table paths are relative to **`/api/v1`**. IDs are opaque strings returned by earlier responses; moderation `:itemId` must be a UUID and is **not** the job ID. Do not hardcode resource IDs or discover the pending item from an unfiltered shared queue: use `submit.moderation.itemId`.

Header conventions used below:

- **J**: `Accept: application/json`; for a JSON body, `Content-Type: application/json; charset=utf-8`.
- **B**: `Authorization: Bearer <accessToken>` with the role stated in the row. No tenant/header override is accepted; company identity is resolved through the authenticated employer's active membership.
- **M**: multipart/form-data field `file`; let the HTTP library set the boundary. Add J's Accept header and B, but do not manually set JSON Content-Type.
- Optional `x-correlation-id` (or `x-request-id`) is included in errors. No CSRF, admin secret, `x-user-role`, or company-ID header is required for these endpoints.
- Protected employer mutations require `EMPLOYER` plus an active company member role of `OWNER`, company `ADMIN`, or `HR_MANAGER`. A new company creator receives `OWNER`. System `ADMIN` is not a substitute for employer membership on `/employer/jobs` or branch endpoints.
- Public routes accept no credentials. For the Student detail check, send the actual Student bearer token; detail uses an optional JWT guard. There is no separate `/student/jobs` browse route. List is public and does not establish an authenticated identity from its header.

### Auth and company/branch handoff

Response snippets are representative JSON shapes, with placeholders for runtime IDs/timestamps and localized message strings. `E(code,status)` below means the standard complete error envelope shown in section 6, not a different response format. Authentication failures can additionally occur on every B row (401 `UNAUTHORIZED`; account status can cause 403); wrong role is 403 `FORBIDDEN`.

| Exact method / route | Headers; role | Input / transition | Success JSON / status | Representative errors |
|---|---|---|---|---|
| `POST /auth/register` | J; public | `{ "email":"...", "password":"DemoOnly123!", "fullName":"M03 Employer A", "role":"EMPLOYER" }`; only EMPLOYER/STUDENT self-registration | 201 `{ "message":"...", "user":{ "id":"userA", "email":"...", "fullName":"...", "role":"EMPLOYER", "status":"PENDING_VERIFICATION", "emailVerified":false } }` | E(`ROLE_DISALLOWED`,400), E(`WEAK_PASSWORD`,400), E(`VALIDATION_ERROR`,400), E(`EMAIL_ALREADY_EXISTS`,409) |
| `POST /auth/verify-email` | J; public | `{ "token":"raw-email-token" }`; pending user -> ACTIVE | 200 `{ "message":"...", "email":"m03-a-unique@example.test" }` | E(`VALIDATION_ERROR`,400) invalid/expired/used token; inspect auth error contract for detailed flow |
| `POST /auth/login` | J; public | `{ "email":"...", "password":"..." }` | 200 `{ "accessToken":"jwt", "user":{ "id":"userA", "email":"...", "fullName":"...", "role":"EMPLOYER", "status":"ACTIVE", "emailVerified":true } }`; also Set-Cookie refresh token | E(`INVALID_CREDENTIALS`,401); E(`ACCOUNT_PENDING_VERIFICATION`,403), E(`ACCOUNT_LOCKED`,403), E(`ACCOUNT_SUSPENDED`,403) |
| `GET /auth/me` | J+B; any authenticated role | No body | 200 `{ "user":{ "id":"userA", "role":"EMPLOYER", "status":"ACTIVE", "email":"...", "fullName":"...", "emailVerified":true } }` (AuthContext may also include phone/sessionId) | E(`UNAUTHORIZED`,401) |
| `POST /companies/upload-document` | M+B; EMPLOYER | `file=<PDF/PNG/JPEG>` <=10 MiB; upload before attachment | 201 `{ "id":"assetA", "ownerUserId":"userA", "originalName":"synthetic-license.pdf", "mimeType":"application/pdf", "sizeBytes":1234, "checksumSha256":"...", "storageKey":"...", "status":"PERMANENT", "uploadedAt":"...", "updatedAt":"..." }` | 400 invalid/missing file; 413 oversized file. Upload metadata is internal; never reuse it as a public company DTO. |
| `POST /companies` | J+B; EMPLOYER without company | `{ "name":"M03 A", "taxId":"M03-A-unique", "documents":[{ "fileAssetId":"assetA", "documentType":"BUSINESS_LICENSE" }] }`; creates PENDING_REVIEW + OWNER membership | 201 `{ "message":"...", "company":{ "id":"companyA", "name":"M03 A", "taxId":"M03-A-unique", "verificationStatus":"PENDING_REVIEW", "createdAt":"...", "updatedAt":"..." } }` | E(`TAX_ID_ALREADY_EXISTS`,409); existing membership E(`VALIDATION_ERROR`,409); asset ownership/not-found failure |
| `GET /companies/profile` | J+B; EMPLOYER | Own membership lookup; alias `/companies/me` | 200 `{ "message":"...", "company":{ "id":"companyA", "verificationStatus":"PENDING_REVIEW" } }` | E(`EMPLOYER_HAS_NO_COMPANY`,404) |
| `PATCH /companies/profile` or `PATCH /companies/:companyId` | J+B; EMPLOYER manager | Partial allowed company fields, e.g. `{ "description":"Revised" }`; alias `/companies/me`; no status/taxId mutation | 200 `{ "message":"...", "company":{ "id":"companyA", "description":"Revised" } }` | Foreign explicit company ID E(`FORBIDDEN`,403); no membership E(`EMPLOYER_HAS_NO_COMPANY`,404); DTO E(`VALIDATION_ERROR`,400) |
| `PATCH /companies/:companyId/verification-status` | J+B; **ADMIN** | `{ "status":"VERIFIED" }` or `{ "status":"REJECTED", "rejectionReason":"Unreadable license" }`; alias `/verification` | 200 `{ "message":"...", "company":{ "id":"companyA", "verificationStatus":"VERIFIED" } }` | E(`DOCUMENTS_REQUIRED`,400), E(`REJECTION_REASON_REQUIRED`,400), E(`INVALID_VERIFICATION_STATE`,400), E(`COMPANY_NOT_FOUND`,404); employer/moderator E(`FORBIDDEN`,403) |
| `POST /companies/resubmit-verification` | J+B; EMPLOYER manager | `{}` carries latest documents; or `{ "documents":[{ "fileAssetId":"newOwnedAsset", "documentType":"BUSINESS_LICENSE" }] }`; appends PENDING_REVIEW history | 200 `{ "message":"...", "company":{ "id":"companyA", "verificationStatus":"PENDING_REVIEW" } }` | E(`EMPLOYER_HAS_NO_COMPANY`,404), manager/asset access 403. Current use case does **not** restrict source verification status. |
| `GET /companies/verification-history` | J+B; EMPLOYER or ADMIN | Employer always gets own history; Admin must supply `?companyId=companyA` (path alias `/verification-history/:companyId`) | 200 `{ "data":[{ "id":"v1", "companyId":"companyA", "status":"REJECTED", "rejectionReason":"Unreadable license", "reviewerId":"adminId", "submittedAt":"...", "reviewedAt":"...", "documents":[{ "id":"doc1", "fileAssetId":"assetA", "documentType":"BUSINESS_LICENSE" }] }] }`; Admin supplying an unknown company ID receives 200 `{ "data":[] }` | Employer no membership E(`EMPLOYER_HAS_NO_COMPANY`,404); Admin missing companyId E(`COMPANY_NOT_FOUND`,404) |
| `GET /admin/companies?status=PENDING_REVIEW&keyword=M03&page=1&limit=20` | J+B; ADMIN | status enum; keyword max100; page1..100000; limit1..100 | 200 `{ "items":[{ "id":"companyA", "verificationStatus":"PENDING_REVIEW", "verifications":[] }], "total":1, "page":1, "limit":20, "totalPages":1 }` (latest verification only) | E(`VALIDATION_ERROR`,400); non-Admin E(`FORBIDDEN`,403) |
| `GET /admin/companies/:companyId` | J+B; ADMIN | Read-only review workspace | 200 `{ "company":{ "id":"companyA", "verificationStatus":"PENDING_REVIEW", "branches":[], "verifications":[] } }`; includes all verification history and safe document metadata | E(`COMPANY_NOT_FOUND`,404) |
| `POST /companies/branches` | J+B; EMPLOYER manager | `{ "branchName":"Campus", "addressLine":"1 Demo Road", "city":"Ho Chi Minh City", "latitude":10.7769, "longitude":106.7009, "isHeadquarter":true }` | 201 `{ "message":"...", "branch":{ "id":"branchA", "companyId":"companyA", "branchName":"Campus", "addressLine":"1 Demo Road", "city":"Ho Chi Minh City", "country":"Vietnam", "latitude":10.7769, "longitude":106.7009, "isHeadquarter":true, "createdAt":"...", "updatedAt":"..." } }` | E(`VALIDATION_ERROR`,400) invalid coordinates/DTO; E(`EMPLOYER_HAS_NO_COMPANY`,404) |
| `GET /companies/branches` | J+B; EMPLOYER | Own branches only | 200 `{ "message":"...", "data":[{ "id":"branchA", "companyId":"companyA", "branchName":"Campus" }], "total":1 }` | E(`EMPLOYER_HAS_NO_COMPANY`,404) |
| `GET /companies/branches/:branchId` | J+B; EMPLOYER | Own branch detail | 200 `{ "message":"...", "branch":{ "id":"branchA", "companyId":"companyA" } }` | Foreign existing E(`FORBIDDEN`,403); nonexistent E(`BRANCH_NOT_FOUND`,404) |
| `PATCH /companies/branches/:branchId` | J+B; EMPLOYER manager | Partial branch DTO, e.g. `{ "branchName":"Campus revised" }` | 200 `{ "message":"...", "branch":{ "id":"branchA", "branchName":"Campus revised" } }` | Foreign existing E(`FORBIDDEN`,403); nonexistent E(`BRANCH_NOT_FOUND`,404); invalid DTO E(`VALIDATION_ERROR`,400) |
| `DELETE /companies/branches/:branchId` | J+B; EMPLOYER manager | No body; no referenced jobs permitted (including closed jobs) | 200 `{ "message":"...", "deletedBranchId":"unusedBranchId" }` | Foreign existing E(`FORBIDDEN`,403); nonexistent E(`BRANCH_NOT_FOUND`,404); referenced branch E(`BRANCH_IN_USE_CANNOT_DELETE`,409) |

Company attachment caveat: the current profile PATCH validates `documents` ownership but does not attach them to a verification record. To submit replacement verification documents, use `POST /companies/resubmit-verification` with its `documents` array. Do not assume profile PATCH is the attachment submission step.

### Employer job, moderation, and public handoff

| Exact method / route | Headers; role | Input / transition | Success JSON / status | Representative errors |
|---|---|---|---|---|
| `POST /employer/jobs` | J+B; EMPLOYER manager | Full `CreateJobPostingDto`, see section 5; server derives company; private creation -> PENDING_APPROVAL | 201 `{ "job":{ "id":"jobA", "companyId":"companyA", "branchId":"branchA", "status":"PENDING_APPROVAL", "rejectionReason":null, "rejectedAt":null, "hiddenByModeration":false } }` | E(`JOB_BRANCH_NOT_OWNED`,403) for nonexistent/foreign branch; E(`VALIDATION_ERROR`,400) for past deadline, salary/DTO; no membership404 |
| `GET /employer/jobs?status=PENDING_APPROVAL&page=1&limit=20` | J+B; EMPLOYER | Own jobs; optional status enum/pagination (limit max100) | 200 `{ "jobs":[{ "id":"jobA", "status":"PENDING_APPROVAL" }], "total":1, "page":1, "limit":20 }` | E(`VALIDATION_ERROR`,400); no membership404 |
| `GET /employer/jobs/:jobId` | J+B; EMPLOYER | Own private detail, including rejection/moderation flags | 200 `{ "job":{ "id":"jobA", "status":"PENDING_APPROVAL", "rejectionReason":"Clarify duties", "rejectedAt":"...", "hiddenByModeration":false } }` | Foreign existing E(`JOB_NOT_OWNED`,403); nonexistent E(`JOB_NOT_FOUND`,404) |
| `PATCH /employer/jobs/:jobId` | J+B; EMPLOYER manager | Partial `UpdateJobPostingDto`, e.g. `{ "description":"Clarified responsibilities" }`; status unchanged, no automatic re-enqueue | 200 `{ "job":{ "id":"jobA", "description":"Clarified responsibilities", "status":"PENDING_APPROVAL" } }` | Foreign existing E(`JOB_NOT_OWNED`,403); missing E(`JOB_NOT_FOUND`,404); CLOSED E(`JOB_INVALID_STATE_TRANSITION`,400); invalid branch403/DTO400 |
| `POST /employer/jobs/:jobId/submit` | J+B; EMPLOYER manager | No body; allowed for PENDING_APPROVAL or PAUSED when unexpired; clears old rejection metadata; status itself unchanged | 200 `{ "message":"...", "job":{ "id":"jobA", "status":"PENDING_APPROVAL", "rejectionReason":null, "rejectedAt":null }, "moderation":{ "itemId":"item-uuid", "round":1, "outcome":"CREATED" } }`; repeated pending -> `ALREADY_PENDING` | OPEN/CLOSED E(`JOB_INVALID_STATE_TRANSITION`,400); expiry E(`JOB_EXPIRED_CANNOT_ACTIVATE`,400) and job -> CLOSED; queue unavailable E(`MODERATION_SERVICE_UNAVAILABLE`,503); ownership403/404 |
| `GET /moderation/queue?targetType=JOB&status=PENDING&page=1&limit=20` | J+B; ADMIN or MODERATOR | Optional `assignedToMe=true`; max limit50; queue oldest first | 200 `{ "data":[{ "id":"item-uuid", "targetType":"JOB", "targetId":"jobA", "round":1, "status":"PENDING" }], "meta":{ "page":1, "limit":20, "totalItems":1, "totalPages":1, "hasNextPage":false, "hasPrevPage":false } }` | E(`VALIDATION_ERROR`,400); employer/student403 |
| `GET /moderation/items/:itemId` | J+B; ADMIN or MODERATOR | UUID moderation item ID | 200 `{ "id":"item-uuid", "targetType":"JOB", "targetId":"jobA", "round":1, "status":"REJECTED", "decisions":[{ "id":"decisionId", "decision":"REJECT", "reason":"Clarify duties", "proposedAction":null, "reviewerId":"adminId", "createdAt":"...", "targetSynced":true }] }` | E(`MODERATION_ITEM_NOT_FOUND`,404); malformed UUID E(`VALIDATION_ERROR`,400) |
| `POST /moderation/items/:itemId/claim` | J+B; ADMIN or MODERATOR | No body; optional workflow, unassigned item can be decided directly; Admin can intervene in another assignee's item | 200 `{ "id":"item-uuid", "targetType":"JOB", "targetId":"jobA", "status":"PENDING", "assigneeId":"adminId", "assignedAt":"..." }` | E(`MODERATION_ALREADY_ASSIGNED`,409), E(`MODERATION_ALREADY_DECIDED`,409) |
| `POST /moderation/items/:itemId/decision` | J+B; ADMIN or MODERATOR | `{ "decision":"APPROVE" }`, `{ "decision":"REJECT", "reason":"Clarify duties" }`, or `{ "decision":"HIDE", "reason":"Hidden pending review" }`; pending item only | 200 `{ "item":{ "id":"item-uuid", "targetType":"JOB", "targetId":"jobA", "status":"APPROVED", "round":2 }, "decision":{ "id":"decisionId", "decision":"APPROVE", "reason":null, "proposedAction":null, "reviewerId":"adminId", "createdAt":"...", "targetSynced":true } }` | Missing reason E(`MODERATION_REASON_REQUIRED`,400); illegal decision E(`MODERATION_DECISION_NOT_ALLOWED`,400); proposedAction on JOB E(`MODERATION_PROPOSED_ACTION_NOT_ALLOWED`,400); other assignee Moderator403; decided item409; **sync failure may still be200 with targetSynced=false** |
| `PATCH /employer/jobs/:jobId/pause` | J+B; EMPLOYER manager | No body; OPEN -> PAUSED; already PAUSED idempotent | 200 `{ "job":{ "id":"jobA", "status":"PAUSED" } }` | Other state E(`JOB_INVALID_STATE_TRANSITION`,400); ownership403/404 |
| `PATCH /employer/jobs/:jobId/resume` | J+B; EMPLOYER manager | No body; PAUSED -> OPEN if unhidden, unexpired, company VERIFIED; already OPEN idempotent | 200 `{ "job":{ "id":"jobA", "status":"OPEN" } }` | HIDE flag E(`JOB_HIDDEN_BY_MODERATION`,403); expiry E(`JOB_EXPIRED_CANNOT_ACTIVATE`,400) plus CLOSED; unverified E(`JOB_COMPANY_NOT_ACTIVE`,400); invalid state400; ownership403/404 |
| `PATCH /employer/jobs/:jobId/close` | J+B; EMPLOYER manager | No body; own job -> CLOSED; already CLOSED idempotent | 200 `{ "job":{ "id":"jobA", "status":"CLOSED" } }` | ownership E(`JOB_NOT_OWNED`,403)/E(`JOB_NOT_FOUND`,404) |
| `GET /jobs?keyword=M03&page=1&limit=50` | J; public (Student may send B) | Only eligible jobs; other supported query fields below; alias `/public/jobs` | 200 `{ "jobs":[{ "id":"jobA", "status":"OPEN", "companyName":"M03 A", "branchCity":"Ho Chi Minh City" }], "total":1, "page":1, "limit":50, "totalPages":1 }`; ineligible = 200 with no matching item | E(`VALIDATION_ERROR`,400) invalid filters/page/limit |
| `GET /jobs/:jobId` | J; public; optional B for Student | Same eligibility as list; alias `/public/jobs/:jobId`; valid detail can record a deduplicated public view | 200 `{ "job":{ "id":"jobA", "status":"OPEN", "companyName":"M03 A", "companyLogoUrl":null, "branchCity":"Ho Chi Minh City", "branchName":"Campus" } }` | Missing/ineligible E(`JOB_NOT_FOUND`,404); invalid optional bearer is ignored as anonymous by current optional guard |
| `GET /companies?keyword=M03&page=1&limit=10` | J; public | Verified companies only; alias `/public/companies` | 200 `{ "companies":[{ "id":"companyA", "name":"M03 A" }], "total":1, "page":1, "limit":10, "totalPages":1 }` | E(`VALIDATION_ERROR`,400) invalid query |
| `GET /companies/:companyId` | J; public | Verified company; includes branches and eligible `activeJobs`; alias `/public/companies/:companyId` | 200 `{ "company":{ "id":"companyA", "name":"M03 A", "branches":[], "activeJobs":[{ "id":"jobA", "status":"OPEN" }], "reviewSummary":null } }` | Nonpublic/missing E(`COMPANY_NOT_FOUND`,404); use `/companies/profile` or Admin detail for private data |

## 5. DTO constraints and exact transitions

Full representative job create JSON (substitute **returned** branch ID and a future deadline):

```json
{
  "branchId": "<returned-branch-id>",
  "title": "M03 Job unique-run-id",
  "description": "Assist the campus software team with supervised TypeScript tasks.",
  "industry": "Software",
  "type": "INTERNSHIP",
  "skills": ["TypeScript", "Communication"],
  "quantity": 2,
  "salary": "3000000-5000000 VND/month",
  "salaryMin": 3000000,
  "salaryMax": 5000000,
  "isSalaryNegotiable": false,
  "schedule": "Monday-Friday mornings",
  "benefits": "Mentoring",
  "deadline": "<UTC-now-plus-seven-days-as-ISO-8601>"
}
```

The script generates the deadline dynamically; angle-bracket placeholders above are documentation, not literal runnable date values. The response `job` also contains `id`, derived `companyId`, all accepted fields, `status`, `viewCount`, `rejectionReason`, `rejectedAt`, `hiddenByModeration`, `createdAt`, and `updatedAt`; `saveCount` is optional. There is no generic `{data:...}` wrapper around job detail/create/update. Public job DTO includes the authoring fields and company/branch display data but excludes private rejection fields, moderation flag, and counters.

| DTO/query | Required and optional constraints |
|---|---|
| Company create | Required nonempty string `name`, `taxId` (unique). Optional `legalName`, `representativeName`, `website` (URL), `industry`, `companySize`, `description`, `logoUrl`, `email` (email), `phone`, `address`, `documents`. Each document requires string `fileAssetId`; optional `documentType` = `BUSINESS_LICENSE`, `TAX_REGISTRATION`, `OPERATION_PERMIT`, `OTHER`. Assets must belong to the caller. |
| Company profile update | Optional allowed company profile fields; no `taxId`, `verificationStatus`, or ownership fields. See document-attachment caveat above. |
| Branch create/update | Create requires `branchName`, `addressLine`, `city`; update fields are optional. Optional ward/district/country/phone/email, `latitude` number -90..90, `longitude` number -180..180, `isHeadquarter` boolean. A newly marked headquarter unsets the previous headquarter within the same company. |
| Job create/update | Create requires owned `branchId`, title length3..255, description length>=10, nonempty industry, `type` enum `PART_TIME`/`INTERNSHIP`/`FULL_TIME`, string-array `skills`, integer `quantity`>=1, ISO8601 `deadline` strictly future. Optional salary/schedule/benefits strings, nonnegative numeric salaryMin/Max with min<=max, boolean isSalaryNegotiable. Update permits the same fields optionally, rejects CLOSED, and does not change status/re-enqueue. |
| Employer job query | Optional JobStatus, integer page>=1, limit1..100 (default20). Response uses `jobs`, not `items`/`data`. |
| Public job query | Optional keyword (title/description substring), industry (case-insensitive exact match), city or alias location (city wins), type, numeric salaryMin/Max, schedule substring; page>=1 default1; limit1..50 default10. No companyId/status filter. Negotiable salary jobs can match salary filters; do not assume these filters exclude negotiable salaries. |
| Public company query | Optional keyword, industry, city; page>=1 default1, limit1..50 default10. No private status filter; use Admin list for status. |
| Moderation decision | Enum `decision`; optional string reason<=1000, trimmed nonblank required for REJECT/HIDE on JOB. `proposedAction` is for REPORT only and must be omitted on JOB. |

All HTTP inputs pass `ValidationPipe({whitelist:true, transform:true, forbidNonWhitelisted:true})`: unknown body/query fields fail 400 rather than being silently accepted. Send numbers/booleans as JSON numbers/booleans, not strings.

| Entity / operation | Actual transition or invariant |
|---|---|
| Company create | -> `PENDING_REVIEW`; document attachment is optional at create, mandatory for approval. |
| Admin company decision | `UNVERIFIED -> PENDING_REVIEW/VERIFIED/REJECTED`; `PENDING_REVIEW -> VERIFIED/REJECTED`; `REJECTED -> PENDING_REVIEW/VERIFIED`; `VERIFIED -> REJECTED`. Same-state transition is rejected. DTO permits the full enum, but the normal review UI should offer VERIFIED/REJECTED only. |
| Employer company resubmit | Appends a new PENDING_REVIEW record and sets company PENDING_REVIEW, preserving old records. Empty/omitted documents carry forward latest documents. The current use case has no source-status gate; FE should present this after rejection and avoid unintended verified-company resubmits that remove public eligibility. |
| Job create | -> `PENDING_APPROVAL`; no moderation item is created until submit. |
| Job submit/resubmit | Rejects OPEN/CLOSED. Expired job -> CLOSED plus400. Otherwise pending/paused status is retained; previous rejection fields are cleared before enqueue; enqueue reuses pending round or creates next round after decision. Enqueue failure503 can occur after rejection fields have cleared; read back before retry. |
| Moderation APPROVE | Item PENDING -> APPROVED; target -> OPEN, clears hidden flag and rejection fields; requires unexpired job + VERIFIED company. Target precondition failure is persisted as unsynced decision200, not necessarily an HTTP400. |
| Moderation REJECT | Item PENDING -> REJECTED; job -> PENDING_APPROVAL, stores trimmed rejectionReason/rejectedAt; does not introduce a REJECTED JobStatus. |
| Moderation HIDE | Item PENDING -> HIDDEN; job -> PAUSED + hiddenByModeration=true. Employer cannot resume. Resubmit hidden/paused job, then a new APPROVE restores OPEN and clears hidden flag. `RESTORE` is not an allowed JOB decision. |
| Pause/resume/close | OPEN -> PAUSED; PAUSED -> OPEN with verification/deadline/hidden checks; any own job -> CLOSED; CLOSED cannot be edited/submitted/resumed. Pause/resume/close same-state calls are idempotent as implemented. |
| Public eligibility | **status=OPEN AND deadline>server-now AND company.verificationStatus=VERIFIED AND hiddenByModeration=false**. List excludes; detail404. Employer private detail continues to show ineligible own jobs. Deadline equality is not public. Visibility does not wait for scheduler state updates. |

Current implementation caveat: update permits edits while OPEN without automatically returning to moderation. The UI must not claim an automatic re-review workflow. This runbook documents observed behavior; it does not change that policy.

## 6. Representative failures and FE behavior

The global exception filter emits this envelope; localized messages and `error` labels can differ by origin. Match **HTTP status plus `code`**, not exact translated text. `message` may be a string array for DTO failures. `correlationId` is optional unless provided/established on the request.

Foreign job edit by Employer B (real registered route):

```http
PATCH /api/v1/employer/jobs/<A-job-id>
Authorization: Bearer <B-access-token>
Content-Type: application/json
x-correlation-id: m03-ownership-example

{"title":"UNAUTHORIZED CHANGE"}
```

```json
{
  "statusCode": 403,
  "message": "Bạn không có quyền chỉnh sửa tin tuyển dụng của doanh nghiệp khác.",
  "error": "Forbidden",
  "code": "JOB_NOT_OWNED",
  "timestamp": "2026-12-05T17:00:00.000Z",
  "path": "/api/v1/employer/jobs/<A-job-id>",
  "correlationId": "m03-ownership-example"
}
```

Foreign branch DELETE is 403 `FORBIDDEN` on `/api/v1/companies/branches/<A-branch-id>`. A nonexistent branch on the **same registered route** is:

```json
{
  "statusCode": 404,
  "message": "Không tìm thấy chi nhánh.",
  "error": "Not Found",
  "code": "BRANCH_NOT_FOUND",
  "timestamp": "2026-12-05T17:00:00.000Z",
  "path": "/api/v1/companies/branches/<missing-branch-id>"
}
```

Ineligible public job detail (pending/rejected/paused/hidden/closed/expired/unverified company):

```json
{
  "statusCode": 404,
  "message": "Tin tuyển dụng không tồn tại hoặc chưa công khai.",
  "error": "Not Found",
  "code": "JOB_NOT_FOUND",
  "timestamp": "2026-12-05T17:00:00.000Z",
  "path": "/api/v1/jobs/<ineligible-job-id>"
}
```

Rejection without reason on an undecided moderation item:

```json
{
  "statusCode": 400,
  "message": "Cần nhập lý do cho quyết định này.",
  "error": "BadRequestException",
  "code": "MODERATION_REASON_REQUIRED",
  "timestamp": "2026-12-05T17:00:00.000Z",
  "path": "/api/v1/moderation/items/<item-uuid>/decision"
}
```

| HTTP/code | FE response |
|---|---|
| 400 `VALIDATION_ERROR` | Display field/general validation errors; do not retry unchanged payload. |
| 400 `REJECTION_REASON_REQUIRED` / `MODERATION_REASON_REQUIRED` | Require a trimmed reason; keep the decision form open. |
| 400 `DOCUMENTS_REQUIRED` | Require a submitted verification document before company approval. |
| 400 `INVALID_VERIFICATION_STATE` / `JOB_INVALID_STATE_TRANSITION` | Refetch state and update available actions; do not assume the old screen's action still applies. |
| 400 `JOB_EXPIRED_CANNOT_ACTIVATE` | Refetch private job; it may now be CLOSED. |
| 401 `UNAUTHORIZED` | Use the existing auth refresh/login flow. Login response body does not contain refreshToken; the controller sets HttpOnly `campusjob_refresh_token` cookie (default, configurable). Browser refresh/logout calls require credentials/cookie handling; mutation APIs here use the access-token B header. |
| 403 `FORBIDDEN` / `JOB_NOT_OWNED` | Deny action; do not fall back to an unrestricted tenant route. |
| 403 `JOB_HIDDEN_BY_MODERATION` | Offer employer correction/resubmission workflow, not a resume bypass. |
| 404 `EMPLOYER_HAS_NO_COMPANY` | Onboarding is required; in this demo, preflight expects this exactly. |
| 404 `JOB_NOT_FOUND` on public detail | Unavailable screen; list/detail deliberately do not distinguish hidden from nonexistent. |
| 404 `BRANCH_NOT_FOUND` | Remove stale branch selection/refetch list. |
| 409 `BRANCH_IN_USE_CANNOT_DELETE` | Retain branch and explain referenced jobs block deletion, even if those jobs are closed. |
| 409 `MODERATION_ALREADY_DECIDED` / `MODERATION_ALREADY_ASSIGNED` | Refetch item/queue; do not overwrite a concurrent reviewer decision. |
| 503 `MODERATION_SERVICE_UNAVAILABLE` | Preserve employer input; show unavailable state; read back job and retry submit after service recovery. |
| 200 decision with `targetSynced=false` | Show decision recorded / publication not confirmed; inspect Admin item + logs and arrange backend operator resync. Do not show “job published” or keep issuing decisions on the already decided item. |

## 7. Verification record and caveats

Implementation verification must remain offline: PowerShell parser checks, route/DTO/source inspection, focused static checks of helper/assertion behavior, and `git diff --check`. This deliverable does not require application-code changes, commits, pushes, DB reset, migration, or running the demo. No DB-backed execution evidence is supplied by these files. To record an operator-run result later, retain its runId, base URL, final PASS/FAIL JSON, exit code, date/time, and any relevant request correlation IDs outside the repository if sensitive.

Authoring checks passed: available PowerShell parser (zero syntax errors and an explicit required runtime of 7), 20 local documentation links, six fenced JSON examples, and whitespace checks on both new files. Offline mocks verified success handling and rejection of wrong status/code, malformed JSON, unsynced moderation decisions, and duplicate leaked list rows; visible/hidden list checks and dynamic expiry argument handling also passed. The supplied shell is Windows PowerShell 5.1 and has no `pwsh` executable, so the HTTP helper mock checks used a JSON parsing compatibility shim. These are control-flow/static checks, **not a PowerShell 7 end-to-end run**. Install/provide PowerShell 7 before an operator executes the demo.

Expected setup failures are deliberate hard failures: missing credentials, reused employers, wrong roles/account state, absent file storage/moderation handler, short-lived JWT expiry during a slow run, invalid file fixture, API/network failures, and expiry timing/clock skew. There are no default Admin credentials or credential/verification bypasses. Logged fixture IDs enable inspection after a partial failure; there is no rollback transaction over the HTTP sequence.

Remaining boundaries: no personal student eligibility/matching/application rules are inferred from browse visibility; “ineligible” here means the implemented M03 publication predicate. Saved jobs, applications, interviews, job metrics, violation reports, Trust Score/UC30, full eight-report APIs, and sanctions are outside this demo. The runnable ownership delete test is **branch DELETE**, because the current job API supports close rather than delete. No modifications to `sanction-rules.policy.ts` are part of this deliverable.
