> Cập nhật 03/12/2026: Matching Score hiện theo [đặc tả Core 1.0](../matching/MATCHING_SCORE_SPEC.md), thay quyết định giữ UNAVAILABLE do chưa duyệt trước đó. Endpoint `POST /jobs/:jobId/matching-preview` nhận cvId, kiểm tra ownership, không ghi DB. Chi tiết hai vai trò và danh sách trả MatchingResultDto đã lưu; `sortBy=matchingScore` xếp hạng trước phân trang. Hồ sơ lịch sử thiếu JD/policy trả INPUT_NOT_CAPTURED. Các mô tả công thức PENDING bên dưới là lịch sử.


# M04 Application & Interview — contract and implementation boundary

Status (03-12-2026): **integrated into the production AppModule and verified on a dedicated local PostgreSQL database**. M04 binds the real M02 CvSnapshotSourceAdapter, M03 JobAccessSourceAdapter, M05 notifications/sanctions/reviews and transactional outbox. Reproduction and current boundaries: [DATABASE_M04_ACCEPTANCE.md](../testing/DATABASE_M04_ACCEPTANCE.md). Older Sprint 3 reports describe historical checkouts, not the current runtime.

## Sources and precedence

- Project workbook is the primary M04 scope source: `Module 4 - Gia Khang` rows 15–18 and 24–29; `P2_05_DacTaYeuCau` rows 16–18; `P2_02_TuDiemMien` rows 13, 20, 22 and 24; original UC36–UC44.
- SRS supplied by the project team, sections 1.5–1.6, UT01–UT08, PV01–PV07 and HT04 (pages 2–3, 55–69, 98), supplies detail where the workbook does not define a rule.
- Repository `docs/ROLES_AND_STATES.md`, `docs/api/CV_API_CONTRACT.md`, `docs/api/RBAC_MATRIX.md`, and `packages/contracts/src/index.ts`.

The M04 base sheet maps withdrawal to original UC39 but gives no state matrix. The workbook's `P3A_01_CaSuDung` uses a different `UC-15` mapping and refers to `OFFERED`, which is absent from the repository's Application states. The SRS specifies withdrawal from pending and viewed applications (UT03); `docs/ROLES_AND_STATES.md` only draws withdrawal from `SUBMITTED`. The M04 domain rule uses the specific SRS precondition and implements `SUBMITTED`/`REVIEWING` → `WITHDRAWN`. The conflicting state documentation still needs reconciliation before the API contract is finalized.

## Application contract, confirmed portion

| Concern | Rule | Source |
| --- | --- | --- |
| Creation | Student chooses a CV for an open, unexpired job; store the submitted CV as an immutable snapshot. | UT01; workbook FR-12; CV contract C-03 |
| Repeat application | One student may submit only once to a given job, including after withdrawal or rejection. | Workbook FR-12; domain glossary GL-16 |
| Initial state | `SUBMITTED`. | UT01; repository state diagram |
| Ownership | Student may read only their own applications; employer may read only applications of jobs they manage. | UT02, UT04; UC36–UC37 |
| View | Employer viewing an application moves `SUBMITTED` → `REVIEWING` and records history. | UT06; state diagram |
| Withdraw | Student may move `SUBMITTED` or `REVIEWING` → `WITHDRAWN`. | UT03; SRS 1.5 |
| Reject before interview | Employer may move `REVIEWING` → `REJECTED`; rejection reason is required by workbook FR-13. | UT07; workbook FR-13 |
| Invite | Employer may move `REVIEWING` → `INTERVIEW_SCHEDULED` only with a valid interview. | PV01; state diagram |
| Final result | Employer may move `INTERVIEW_SCHEDULED` → `ACCEPTED` or `REJECTED` only after the interview occurred. | PV06–PV07 |
| Terminal states | `WITHDRAWN`, `ACCEPTED`, `REJECTED` cannot be changed by these M04 actions. | SRS 1.5; UT07; PV06–PV07 |

`application-state.ts` implements the role/state rules, and `application-submission-policy.ts` implements the one-student/one-job rule. `M04Workflow` checks CV and job ownership through required ports. `PrismaM04Repository` writes status/history in transactions and the Application migration adds a unique `(studentId, jobId)` constraint. PostgreSQL concurrency and production HTTP tests verify these paths.

### Actor, permission and validation matrix

| Actor | Action | Required resource check | Required validation |
| --- | --- | --- | --- |
| Student | Submit | CV belongs to the student; job is open and accepting applications | CV selected; immutable snapshot available; no earlier application to that job; at most five active applications; no application lock |
| Student | List/detail | Application belongs to the student | No cross-user data returned |
| Student | Withdraw | Application belongs to the student | Current state is `SUBMITTED` or `REVIEWING` |
| Employer/HR | List/detail for job | Employer manages the actual job | No cross-company data returned; CV is read through the submitted snapshot |
| Employer/HR | Mark viewed | Employer manages the actual job | Current state is `SUBMITTED` |
| Employer/HR | Reject | Employer manages the actual job | Current state is `REVIEWING`; nonblank reason |
| Employer/HR | Invite | Employer manages the actual job | Current state is `REVIEWING`; valid future interview schedule |
| Employer/HR | Record final result | Employer manages the actual job | Interview occurred; application is `INTERVIEW_SCHEDULED` and has no final result |

Every successful status change writes a history entry with application ID, actor ID, prior state, new state and time. A rejection retains its reason. The controller uses the existing JWT/role guards and maps M04 workflow errors through `M04ExceptionFilter`. Original UC37 lists Moderator/Admin as detail viewers, but the M04 sheet does not grant their resource-level access rule, so no broad read permission is inferred here.

## Interview contract, confirmed portion

| Concern | Rule | Source |
| --- | --- | --- |
| Invitation | HR supplies future date/time, onsite location or online link, and may include a message. | PV01; workbook FR-14 |
| Read | Candidate sees only interviews attached to their own applications; latest accepted schedule is shown. | PV02 |
| Response | Candidate may confirm an effective invitation that has not received a final response. | PV03 |
| Change request | Candidate may submit at most one change request per interview, before the interview occurs. | PV04; UC43 |
| Change decision | HR managing the job may approve or reject a pending request only once; approval updates the visible schedule for both parties. | PV05; UC44 |
| Result | HR records a final decision after the interview and before a final application result exists. | PV06–PV07 |

`interview-rules.ts` covers schedule validity, the one-request limit, one-time decision, and result timing. `M04Workflow` checks ownership, and `PrismaM04Repository` persists invitations, confirmations, requests, decisions and results. Confirmation also requires an INTERVIEW_SCHEDULED application. Notification events are committed with business writes and dispatched through M05. Response expiry, invitation rejection and cancellation remain unspecified; UC44 rejection concerns a change request.

## Matching Score (M04-04)

The workbook's glossary GL-18 describes the score as the proportion of job-required skills found in the CV. It does not define the score scale, skill normalization, priority weighting, or behavior when the required-skill list is empty. UT08 says the score supports HR sorting, does not decide recruitment, and is absent when skill data is missing. The SRS section 1.6 also leaves the formula open. `matching-score.ts` defines `AVAILABLE`/`UNAVAILABLE` output and currently returns **unavailable**, with a reason, even when skills exist because the numeric formula is unapproved. Candidate time sorting is implemented. No fabricated numeric value is produced.

## Dependencies and unresolved decisions

1. **M02 CV:** real binding is active. Authenticated identity and CvSnapshotDto.studentId are User.id; Cv.studentProfileId is a different namespace, resolved by M02. C-03 has sixteen fields; snapshots are stored in Application.cvSnapshot.
2. **M03 Job/Employer:** JobPosting/API and the real JobAccessSourceAdapter exist. M04 workflow uses the port for job eligibility, employer membership/role and capacity. Canonical skill IDs, preferred skills and the numeric Matching Score formula still require owner approval; display strings must not be treated as approved canonical IDs.
3. **M05 Notification:** the production outbox is bound to the real publisher and local Mailpit delivery has been verified. Notification contract numbering/sign-off remains a coordination item; delivery evidence is in the current acceptance report, not a claim that the draft contract has been approved.
4. **Quota & State Reconciliation (S3-M04-03 / S3-M04-04 - Resolved in Sprint 3):** Quota is formally defined as at most 5 active/in-progress applications (`SUBMITTED`, `REVIEWING`, `INTERVIEW_SCHEDULED`). Terminal states (`ACCEPTED`, `REJECTED`, `WITHDRAWN`) do not count against this quota. The 6th submission fails with code `QUOTA_EXCEEDED` (HTTP 409). Concurrency race conditions are guarded with transaction-scoped atomic locks. Re-apply to the same job remains prohibited by unique constraint `(studentId, jobId)`. Vietnamese curriculum labels ('Đã nộp', 'Đã xem', 'Hẹn phỏng vấn', 'Trúng tuyển', 'Không trúng tuyển', 'Đã rút hồ sơ') are mapped to existing enums without adding redundant database enums.
5. **Contract IDs:** the workbook associates C-05 with M04 CV submission, while `docs/api/CV_API_CONTRACT.md` defines C-05 for M01→M02 account ownership. Confirm the ID mapping before updating shared contracts.
6. **Interview response deadline and cancellation:** PV03 mentions a response that can expire or be cancelled but provides no deadline or cancellation rule. These must not be invented.

## Verification status

The domain rules and isolated workflow have unit coverage. `apps/api/test/m04-contract.e2e-spec.ts` remains a fixture-adapter HTTP test. Actual runtime verification uses `m04-persistence.integration-spec.ts`, `m04-production.e2e-spec.ts` and `database-acceptance.e2e-spec.ts` on the guarded local database. Production AppModule routes are active. Do not use mock-test results or older reports as evidence of live database behavior.

### Submission error codes

| HTTP | Code | Meaning |
| --- | --- | --- |
| 409 | JOB_NOT_ACCEPTING_APPLICATIONS | Job closed, expired, hidden or otherwise ineligible; replaces the former generic INVALID_STATE for the job eligibility adapter |
| 409 | QUOTA_EXCEEDED | Five active applications already exist |
| 409 | DUPLICATE_APPLICATION | A previous application for this student/job exists, including terminal states |
| 403 | APPLICATION_LOCKED | SanctionQuery reports an effective application lock; lockedUntil is included when known |
| 403 | ACCOUNT_LOCKED / ACCOUNT_SUSPENDED | Account state is blocked by the shared authentication boundary |

Other invalid workflow transitions retain INVALID_STATE (409). Blank rejection reasons use INVALID_INPUT (400); unknown/mismatched-owned student records return 404. Numeric matching remains UNAVAILABLE, as confirmed by the user on 03-12-2026.

### Adapter binding

`M04Module.register(cvProvider, jobProvider)` requires the providers to bind `M04_CV_SOURCE` and `M04_JOB_SOURCE`. The CV adapter must return an owned, immutable `CvSnapshotDto`; the Job adapter must check active/unexpired acceptance and the actual employer-to-job relationship. `PrismaM04Repository` is the default M04 persistence provider. The module cannot be activated without those two real adapters.
