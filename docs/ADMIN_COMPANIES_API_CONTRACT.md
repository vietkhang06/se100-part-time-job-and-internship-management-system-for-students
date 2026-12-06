# W-M03-03 — Admin company verification API contract

All paths below are prefixed with `/api/v1`. Admin endpoints require a valid access token and role `ADMIN`. The verification history endpoint allows `EMPLOYER` and `ADMIN`; a document download allows only `EMPLOYER` and `ADMIN`. Missing or invalid authentication returns `401` with `code: "UNAUTHORIZED"`; an authenticated but disallowed role or unauthorized company/document access returns `403` with `code: "FORBIDDEN"`.

Example error envelope for a company-access denial (message text may be localized). The `statusCode` and `code` are stable; the `error` label depends on the source and may be `Forbidden`, `ForbiddenException`, or `UnauthorizedException` for authentication/access failures:

```json
{
  "statusCode": 403,
  "message": "...",
  "error": "Forbidden",
  "code": "FORBIDDEN",
  "timestamp": "2026-12-05T00:00:00.000Z",
  "path": "/api/v1/..."
}
```

## Admin company list

`GET /admin/companies`

| Query | Type | Default | Constraints / behavior |
|---|---|---:|---|
| `status` | enum | omitted | `UNVERIFIED`, `PENDING_REVIEW`, `VERIFIED`, or `REJECTED`; exact status filter |
| `keyword` | string | omitted | Case-insensitive substring search on company `name` or `taxId`, trimmed; max 100 characters |
| `page` | integer | `1` | Minimum 1, maximum 100000 |
| `limit` | integer | `20` | Minimum 1, maximum 100 |

Results are ordered by `createdAt DESC, id ASC` (stable tie-breaker). Invalid query validation returns `400` (`VALIDATION_ERROR` where supplied by the global validation layer).

`200 OK`:

```json
{
  "items": [
    {
      "id": "company-id",
      "name": "Example Company",
      "legalName": "Example Company LLC",
      "representativeName": "Example Representative",
      "taxId": "0123456789",
      "industry": "Technology",
      "companySize": "51-200",
      "email": "contact@example.test",
      "phone": "0900000000",
      "address": "Hanoi",
      "verificationStatus": "PENDING_REVIEW",
      "createdAt": "2026-12-05T00:00:00.000Z",
      "updatedAt": "2026-12-05T00:00:00.000Z",
      "verifications": [
        {
          "id": "verification-id",
          "status": "PENDING_REVIEW",
          "rejectionReason": null,
          "submittedAt": "2026-12-05T00:00:00.000Z",
          "reviewedAt": null,
          "documents": [
            {
              "id": "document-id",
              "fileAssetId": "asset-id",
              "documentType": "BUSINESS_LICENSE",
              "createdAt": "2026-12-05T00:00:00.000Z"
            }
          ]
        }
      ]
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20,
  "totalPages": 1
}
```

`verifications` contains at most the latest record, ordered by `submittedAt DESC, id DESC`. Document metadata does not include storage keys or document contents.

## Admin company detail

`GET /admin/companies/:id`

`:id` is the company ID. `200 OK` returns `{ "company": { ... } }` with company profile metadata, branches ordered by `createdAt ASC, id ASC`, and all verification history ordered by `submittedAt DESC, id DESC`. Each verification includes its decision metadata and documents; each document's embedded `fileAsset` is limited to `id`, `originalName`, `mimeType`, `sizeBytes`, `uploadedAt`, and `updatedAt`. No storage key or file contents are returned.

Unknown company: `404`, `code: "COMPANY_NOT_FOUND"`.

## Verification history

`GET /companies/verification-history`

`GET /companies/verification-history?companyId=:companyId` (Admin selection)

`GET /companies/verification-history/:companyId` (Admin selection alias)

- `ADMIN` must provide a company ID through query or path. The query value takes precedence if both are supplied. The response is `{ "data": [CompanyVerificationDto, ...] }`.
- `EMPLOYER` always receives history for their own company, resolved through their active company membership. Any `companyId` query value is ignored; they cannot choose another company's history.
- An Admin request with no company ID returns `404 COMPANY_NOT_FOUND`. An Employer without active company membership returns `404 EMPLOYER_HAS_NO_COMPANY`.
- History document file metadata is sanitized: owner ID, checksum, storage key are blanked, and contents are never returned.

## Verification decision

`PATCH /companies/:id/verification`

`PATCH /companies/:id/verification-status` (alias)

Required JSON body:

```json
{ "status": "VERIFIED" }
```

or

```json
{ "status": "REJECTED", "rejectionReason": "The license is unreadable." }
```

`status` is required and must be a `CompanyVerificationStatus`. On `REJECTED`, `rejectionReason` is required and must contain at least one non-whitespace character. `200 OK` returns `{ "message": "...", "company": CompanyDto }`.

Errors: `400 REJECTION_REASON_REQUIRED` when rejecting without a reason; `400 DOCUMENTS_REQUIRED` when approving without verification documents; `400 INVALID_VERIFICATION_STATE` for a disallowed transition; `404 COMPANY_NOT_FOUND` for an unknown company; `401 UNAUTHORIZED`; `403 FORBIDDEN` for roles other than Admin.

## Verification document download

`GET /verification/documents/:id`

- `ADMIN` may download any existing verification document.
- `EMPLOYER` may download only if they have an `ACTIVE` membership in the company owning that document (any active company member role is sufficient).
- Student, Moderator, another company's Employer, and Employers with no active membership receive `403 FORBIDDEN`. Missing or invalid credentials receive `401 UNAUTHORIZED`.
- Existing document: `200 OK`, `Content-Type: application/octet-stream`, attachment filename `document.pdf`, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`.
- Unknown document: `404 Not Found`.

The list/detail endpoints are read-only; decisions must use the existing verification decision endpoint so the status transition, required rejection reason, reviewer, and review timestamp remain enforced by the existing use case.
