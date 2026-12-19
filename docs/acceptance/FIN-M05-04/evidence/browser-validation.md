# FIN-M05-04 — Browser Validation

- **Command**: `pnpm exec playwright test fin-m05-public-reviews.smoke --project 'Desktop Chrome' --workers=1 --retries=0 --reporter=list`
- **Result**: 1 passed (6.4s), exit code 0.
- **Environment**: Production Next.js (`http://localhost:13000`) + NestJS API (`http://localhost:8090/api/v1`) + PostgreSQL 16 (`localhost:5435`).

## Screenshot-to-AC Mapping

| Screenshot | Scenarios / ACs Covered |
|---|---|
| `screenshots/01-public-company-reviews-desktop.png` | `BV-01`, `BV-06`, `BV-08`, `BV-09`, `FIN04-AC01`, `FIN04-AC12` (Desktop 1440px, unauthenticated, no NaN/Infinity, no overflow) |
| `screenshots/02-public-company-reviews-mobile.png` | `BV-10`, `FIN04-AC12` (Mobile 375x812, no horizontal overflow) |
| `screenshots/03-public-company-b-isolation.png` | `BV-07`, `FIN04-AC12` (Company A -> B navigation resets review state) |
