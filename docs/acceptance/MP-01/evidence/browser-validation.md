# Browser Validation (MP-01)

## Runtime Environment

- **OS**: Windows
- **Browser**: Playwright `Desktop Chrome`
- **Web Server**: `next dev -p 13000`

## Browser Verification Criteria (6 Criteria, 4 Unique Screenshots)

| ID | Scenario | Result | Screenshot |
|---|---|---|---|
| BV-01 | Long moderation content with accessible footer | PASS | [bv-01-desktop-long-content.png](./screenshots/bv-01-desktop-long-content.png) |
| BV-02 | Constrained viewport (390x640) with correct scrolling | PASS | [bv-02-constrained-viewport-scroll.png](./screenshots/bv-02-constrained-viewport-scroll.png) |
| BV-03 | ADMIN JOB approval-only decision options | PASS | [bv-01-desktop-long-content.png](./screenshots/bv-01-desktop-long-content.png) (shared with BV-01) |
| BV-04 | MODERATOR decision options | PASS | [bv-02-constrained-viewport-scroll.png](./screenshots/bv-02-constrained-viewport-scroll.png) (shared with BV-02) |
| BV-05 | Validation error and recovery | PASS | [bv-05-validation-error.png](./screenshots/bv-05-validation-error.png) |
| BV-06 | Successful moderation decision and resulting state | PASS | [bv-06-decision-success.png](./screenshots/bv-06-decision-success.png) |
| — | Admin approval keeps detail on error and refreshes a decision made elsewhere | PASS | `admin-job-moderation.smoke.spec.ts` |
