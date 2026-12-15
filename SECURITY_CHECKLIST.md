# Security checklist

Status of this codebase before a first deploy. Last review: 2026-12-13.

Legend: ✅ in place · ⚠️ needs a manual step or has a limit · ❌ not built.

## Identity and tokens

| Check | Status | Notes |
| --- | --- | --- |
| Cognito authorizer on every route | ✅ | `DefaultAuthorizer` on the API. `OPTIONS` is exempt so CORS preflight works. |
| JWT signature check | ✅ | Done by API Gateway with the pool keys. |
| Issuer check | ✅ | API Gateway, then Lambda re-checks `iss` against `COGNITO_ISSUER`. |
| Audience check | ✅ | API Gateway, then Lambda checks `aud` / `client_id` against `COGNITO_CLIENT_ID`. |
| Expiry check | ✅ | API Gateway rejects expired tokens. Lambda also returns 401 `SESSION_EXPIRED`. |
| Role from a trusted claim | ✅ | Role comes from `cognito:groups`. Without a known group the API returns 403. |
| Self-registration cannot grant a role | ✅ | Sign-up cannot add a group. `custom:role` is ignored (`ALLOW_CUSTOM_ROLE_CLAIM=false`). |
| Shelter link is trusted | ⚠️ | `custom:shelterId` is set only by an admin CLI call. There is no self-service link. |
| No browser-supplied role | ✅ | The frontend reads the signed token, and the server checks again. |
| Account enumeration | ✅ | Client `PreventUserExistenceErrors: ENABLED`; one message for wrong email or password. |
| Password policy | ✅ | 10+ characters, upper, lower, number. |
| MFA | ❌ | Off. Decide before a public launch. |
| Token storage in the browser | ⚠️ | Amplify keeps tokens in browser storage. Add a strict CSP to reduce XSS risk. |

## Authorization

| Check | Status | Notes |
| --- | --- | --- |
| Donor sees only own donations | ✅ | Service forces `donorId = caller`; covered by tests. |
| Shelter sees only own shelter data | ✅ | Requests and deliveries filtered by `shelterId`; shelter id from the token. |
| Volunteer sees only own tasks | ✅ | Available tasks or tasks claimed by the caller. |
| Admin-only operations | ✅ | Donation status, request approval, inventory, roster, shelters list. |
| Client route guard | ✅ | `RequireRole` plus per-layout role. Convenience only, not the control. |
| Demo mode cannot be public | ⚠️ | With no Cognito env values the dashboards are open. Keep demo builds off the internet. |

## Data integrity

| Check | Status | Notes |
| --- | --- | --- |
| Duplicate task claim prevented | ✅ | Conditional update on `status` and `claimedBy`. Second claim gets 409. |
| Delivery recorded once | ✅ | Only the single successful `claimed → picked_up → delivered` transition writes a delivery. |
| Inventory cannot oversell | ✅ | `available >= :quantity` in one conditional write. |
| Approval is atomic | ✅ | Request state and stock move in one transaction. |
| Request state guards | ✅ | `pending` before approval, `approved` before receipt. |
| Deletes and updates scoped | ✅ | Repositories only touch rows by their own keys; services check ownership. |

## Secrets and credentials

| Check | Status | Notes |
| --- | --- | --- |
| No AWS keys in the repository | ✅ | Only `NEXT_PUBLIC_*` values in the browser. |
| Lambda credentials | ✅ | From the execution role. No keys in env. |
| Local credentials | ✅ | AWS profile or SSO. `.env` is gitignored. |
| Cognito client secret | ✅ | None. A browser app must not hold one. |
| CI secrets | ⚠️ | Define deploy credentials in the CI system, not in files. |

## Network and API

| Check | Status | Notes |
| --- | --- | --- |
| HTTPS for API calls | ✅ | The client refuses a non-HTTPS API URL, except localhost. |
| Token only to the API host | ✅ | The client rejects paths that change host and builds URLs from one base. |
| CORS limited to one origin | ⚠️ | One exact origin via `CorsAllowOrigin`. Set it to the real frontend origin. |
| CORS allows only needed headers | ✅ | `Authorization, Content-Type`. |
| Throttling | ✅ | 50 req/s, burst 100 per method. |
| Raw token in `Authorization` | ⚠️ | REST API authorizer expects the raw value. Do not add `Bearer` unless you test it. |

## Logging and monitoring

| Check | Status | Notes |
| --- | --- | --- |
| Lambda logs in CloudWatch | ✅ | JSON line per request: request id, route, status, duration, role. |
| Log retention | ✅ | 14 days per function. |
| No tokens or bodies in logs | ✅ | The logger writes IDs, not payloads. |
| API Gateway access logs | ❌ | Needs the account-level CloudWatch role. |
| Alarms | ❌ | No error-rate or throttle alarms. Add before a real launch. |

## Storage

| Check | Status | Notes |
| --- | --- | --- |
| DynamoDB encryption at rest | ✅ | AWS-owned key by default. |
| Least-privilege table access | ✅ | Each function has only the tables and actions it needs. |
| Deletion protection for data | ✅ | `DeletionPolicy: Retain` on all tables. |
| Point-in-time recovery | ❌ | Not enabled. Costs extra; recommended for production. |

## S3 and photo uploads

| Check | Status | Notes |
| --- | --- | --- |
| Private bucket | ✅ | `ImagesBucket`: block public access on, owner enforced, no public policy. |
| Encryption at rest | ✅ | SSE-S3 default, and each presigned PUT requires `AES256`. |
| TLS only | ✅ | Bucket policy denies `aws:SecureTransport = false`. |
| Presigned uploads | ✅ | PUT for 300 s, content type locked in the signature, no AWS keys in the browser. |
| Short-lived image reads | ✅ | Signed GET URLs for 300 s, generated per request. |
| Key scoping | ✅ | Keys are `donations/{donorId}/{donationId}/{hex}.{ext}`; the API generates them. |
| Key ownership check | ✅ | Confirm and read compare the key prefix to the donation owner, then the donor and donation inside the key pattern. Other keys get 403 or are listed as missing. |
| Object type matches key | ✅ | Confirm checks the stored `ContentType` against the key extension as well as the allowed list. |
| Upload type check | ✅ | JPG/PNG/WebP only, extension must match the MIME type, on request and again on HEAD. |
| Upload size check | ✅ | 5 MB per file and 4 photos per donation, checked before signing and after upload. |
| Missing object handling | ✅ | Confirm returns 404 `UPLOAD_NOT_FOUND`; the images endpoint lists missing keys instead of signing them. |
| No upload bytes through Lambda | ✅ | The browser uploads to S3 directly; Lambda only signs URLs and reads metadata. |
| Bucket CORS | ✅ | `PUT` from `CorsAllowOrigin` only, with exactly the two signed headers. Set the real frontend origin before launch. |
| Demo mode in production | ✅ | A production build without Cognito/API shows a configuration notice. Demo needs `NEXT_PUBLIC_ALLOW_DEMO_MODE=true`. |
| Orphaned objects | ⚠️ | No cleanup job. A confirmed photo stays private but is not deleted when a donation is cancelled. |

## Dependencies

| Check | Status | Notes |
| --- | --- | --- |
| Backend pins | ✅ | boto3 and pydantic with upper bounds. |
| Frontend audit | ✅ | `next@16.5.1`, `react@19.3.1`: `npm audit --omit=dev` reports 0 vulnerabilities. See `docs/archive/PHASE_7A_SECURITY_UPGRADE_REPORT.md`. |
| Frontend dev tooling | ⚠️ | `npm audit` still reports `vitest`/`tinypool`/`@vitest/mocker` (dev only). Fix needs `vitest@5`, a separate change. |
| Python audit | ✅ | `pip-audit -r src/requirements.txt` reports no known vulnerabilities. |
| Lambda build platform | ✅ | `sam build` resolved Linux ARM64 wheels for pydantic. |

## Before a production launch

1. Set `EnvironmentName=prod` and an exact `CorsAllowOrigin`.
2. Add SES for Cognito email, and verify the domain.
3. Add DynamoDB point-in-time recovery.
4. Add CloudWatch alarms for Lambda errors and API 5xx.
5. Add API Gateway access logs, or keep Lambda logs only and accept less detail.
6. Add a strict Content-Security-Policy to the frontend.
7. Decide on MFA for admin accounts.
8. Keep demo mode off the public internet.
9. Run `npm audit` and update the tooling.
