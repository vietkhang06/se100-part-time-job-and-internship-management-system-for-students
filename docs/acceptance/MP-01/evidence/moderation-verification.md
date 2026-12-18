# Moderation Verification (MP-01)

## Role / Action Matrix

| Role | Queue (`GET /moderation/queue`) | Detail (`GET /moderation/items/:id`) | Claim (`POST .../claim`) | Decide (`POST .../decision`) |
|---|---|---|---|---|
| `MODERATOR` | Allowed | Allowed | Allowed | Allowed (if unassigned or assigned to self) |
| `ADMIN` | Allowed | Allowed | Allowed (can override) | Allowed (`JOB`: `APPROVE` only; `REPORT`/`REVIEW`: all allowed) |
| `EMPLOYER` | 403 Forbidden | 403 Forbidden | 403 Forbidden | 403 Forbidden |
| `STUDENT` | 403 Forbidden | 403 Forbidden | 403 Forbidden | 403 Forbidden |
| Unauthenticated | 401 Unauthorized | 401 Unauthorized | 401 Unauthorized | 401 Unauthorized |

## VK-01 / C-16 Decision Contract Alignment

| Field | Current Implementation | Approved Contract (C-16) | Status |
|---|---|---|---|
| `item.id` | UUID | UUID | Aligned |
| `item.targetType` | `JOB \| REPORT \| REVIEW` | `JOB \| REPORT \| REVIEW` | Aligned |
| `item.targetId` | UUID | UUID | Aligned |
| `decision.decision` | `APPROVE \| REJECT \| HIDE \| RESTORE \| SUBSTANTIATE \| DISMISS` | Same | Aligned |
| `decision.reason` | `string \| null` (trimmed, max 1000; required for `REJECT`, `HIDE`, `SUBSTANTIATE`, `DISMISS`) | Same | Aligned |
| `decision.proposedAction` | `string \| null` (optional for `REPORT`, max 500) | Same | Aligned |
| `decision.targetSynced` | `boolean` | `boolean` | Aligned |
| Employer reason delivery | `JobModerationTargetHandler` persists `rejectionReason` on `JobPosting` + `DecideModerationItemUseCase` sends `JOB_APPROVED` / `JOB_REJECTED` / `JOB_HIDDEN` notification | Same (C-16 / C-20) | Aligned |
