# Phase 6 — AWS Integration Readiness Report

Date: 2026-12-13
Scope: the whole repository after Phase 5.
Status: **not ready for a production deploy**. One production dependency advisory blocks it (F6). Everything else is verified locally or with mocked AWS.

**No AWS call was made in this phase.** No stack was deployed, no bucket, table, pool or function was created, and no paid service was used. Every "AWS" result below comes from a mock, a static template check, or the SAM build running on this machine.

## 1. What was run

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `backend/.venv/bin/python -m pytest` | **106 passed** |
| Frontend tests | `npm test` | **69 passed** (7 files) |
| TypeScript | `npm run typecheck` | **pass** |
| Production build | `npm run build` | **pass** (19 routes) |
| SAM lint | `sam validate --lint` | **pass** |
| SAM build | `sam build` | **pass** |
| Lambda wheel platform | inspect `.aws-sam/build` | `cpython-312-aarch64-linux-gnu.so` — correct for `python3.12` / `arm64` |
| Python dependencies | `pip-audit -r src/requirements.txt` | no known vulnerabilities |
| Frontend dependencies | `npm audit` (prod) | **3 vulnerabilities: 1 critical, 2 high** |
| Frontend dev dependencies | `npm audit` (all) | 6 total, adds vitest/tinypool (dev only) |
| Production config guard | `npm start` on a build with no env | HTTP 200, page shows "This build is not configured" |

Docker was not running, so `sam build --use-container` was not run. Plain `sam build` resolved Linux ARM64 wheels, so the result is still usable for the `arm64` runtime.

## 2. Verified locally

These results come from code that ran on this machine. No AWS endpoint was contacted.

### S3 upload flow
- The upload URL request body (`donationId`, `files[{fileName, contentType, size}]`) is built by `uploadDonationPhotos` and matches `UploadRequest` on the backend (camelCase aliases).
- The client sends exactly `Content-Type` and `x-amz-server-side-encryption: AES256` from the response headers. It sends no `Authorization` header to S3 and refuses a non-HTTPS upload URL (localhost excepted).
- Presigned PUT signs `Bucket`, `Key`, `ContentType`, `ServerSideEncryption=AES256` and `ExpiresIn=300`. A unit test asserts the exact parameter map.
- Confirm re-checks the real object metadata with HEAD: `ContentType`, `ContentLength`, existence. It now also checks that the key extension matches the stored content type.
- Confirm checks the key with a strict regex and compares the donor and donation in the key to the donation record. A key outside that namespace returns 403.
- Image reads only sign keys that pass the same namespace regex and still exist. Anything else is returned in `missing`, never signed.
- Duplicate confirmation is idempotent: already-stored keys are skipped and the photo count does not grow.
- A failed upload never calls confirm, so no photo record is written. The donation itself stays, without photos.
- A cancelled donation cannot request new upload URLs.
- 4 photos per donation and 5 MB per file are enforced on request and again on confirm.
- The production frontend build blocks silent demo mode (`NEXT_PUBLIC_ALLOW_DEMO_MODE` opt-in only).

### Cognito and API authorization
- Registration writes `custom:role` as a request only. Role resolution reads `cognito:groups` and ignores `custom:role` (`ALLOW_CUSTOM_ROLE_CLAIM=false` in the template).
- Tests cover: groups set the role, group names are case-insensitive, comma strings work, `custom:role=admin` alone gets 403, groups win over the attribute, expired tokens get 401 `SESSION_EXPIRED`, wrong issuer/audience/token type get 401, unknown group gets 403.
- Email confirmation, resend, sign-in, session restore, sign-out, password reset request and reset confirmation are unit-tested against mocked Amplify Auth.
- Session restore returns an empty session on error and a 401 clears the session and redirects to `/login?reason=session`.
- Route roles are checked in the router and again in each service. Ownership checks exist for donations, donation images, shelters, requests, deliveries and tasks; tests cover cross-user denials for donations and images.

### Frontend, API and configuration
- Every live endpoint the frontend calls exists in the template: `/donations`, `/donations/{id}`, `/donations/upload-url`, `/donations/{id}/confirm-upload`, `/donations/{id}/images`, `/collection-centers`, `/shelters`, `/shelters/me`, `/requests`, `/requests?status=approved`, `/requests/{id}/approve`, `/requests/{id}/receive`, `/inventory`, `/tasks`, `/tasks/{id}/claim`, `/tasks/{id}`, `/deliveries`, `/volunteers`.
- Request and response field names match the Pydantic aliases (`photoKeys`, `photoCount`, `collectionCenter`, `shelterName`, …).
- The API base URL is trimmed, must be HTTPS, must stay on one origin, and path traversal to another host is refused.
- Loading, empty, error and unauthorized states exist in the shared table, query hook, auth guard and 401 handler.
- No AWS keys, secrets or tokens are in frontend code. The only public values are region, pool id, client id and API URL.
- A production build with missing Cognito or API values now renders a configuration notice instead of demo dashboards; this was checked against a real `next start`.

### Infrastructure
- All 26 routes are wired to a Lambda event; the test set equals the route table.
- Default Cognito authorizer on every method, preflight exempt, throttling 50/100.
- Per-function IAM: each function can reach only its tables. The donations function can sign only `donations/*` in the images bucket.
- Bucket: all public-access blocks on, owner enforced, SSE-S3 default, TLS-only bucket policy, PUT-only CORS now limited to the two signed headers, 1-day abort of incomplete multipart uploads, retained on delete.
- Eight log groups, 14-day retention, one JSON line per request, no tokens or bodies.
- Cognito client: no secret, SRP + refresh only, existence errors prevented, token revocation on, password policy 10+ with upper/lower/number.
- Outputs include the API URL, pool id, client id, eight table names and the images bucket name.

## 3. Verified with mocked AWS services

| Area | What the mock proves | What it cannot prove |
| --- | --- | --- |
| S3 presign | Parameter set, expiry, header list, URL construction | That S3 accepts the signature |
| S3 HEAD | Missing object → `UPLOAD_NOT_FOUND`; wrong type/size → 400 | Real metadata and eventual consistency |
| DynamoDB | Conditional expressions, ownership condition, update shapes | Real condition evaluation and GSIs |
| Cognito JWT | Claim checks, role mapping, expiry | Real token claims produced by Cognito |
| API Gateway | Route table, authorizer config, CORS config in the template | That a real preflight or token is accepted |
| Browser upload | XHR request shape, progress events, error mapping | Real CORS response and S3 error body |
| Frontend auth | Amplify call shapes and error mapping | Real sign-up email, codes, reset delivery |

Fakes used: `backend/tests/fakes.py` (in-memory repositories, `FakeS3Repository`), `MagicMock` boto3 clients in repository tests, a fake `XMLHttpRequest` in `frontend/tests/presigned-upload.test.ts`, and mocked Amplify modules.

## 4. Requires real AWS testing

None of these has been run. They are the acceptance tests for the first deploy (see `INTEGRATION_TEST_PLAN.md`).

1. **Presigned PUT accepted by S3** with the exact headers the API returns, including SSE.
2. **Bucket CORS preflight** from the real frontend origin, with the two headers, and the browser PUT.
3. **TLS-only bucket policy** rejects a plain HTTP request.
4. **Public access** to an object URL returns 403.
5. **Expired URL** (wait 5 minutes) returns 403 and the UI shows the expired-link message.
6. **Cognito sign-up** sends a real verification email; confirmation, resend and password reset work with a real inbox.
7. **Real group claim**: after `admin-add-user-to-group`, a fresh token carries `cognito:groups` and the API returns 200; before that, 403.
8. **API Gateway authorizer** accepts the raw ID token in `Authorization` and rejects a missing or expired token.
9. **DynamoDB** conditional writes, transactions, GSIs and pagination cursors against real tables.
10. **IAM**: the donations function can sign for the bucket prefix and cannot read tables or prefixes it should not.
11. **CloudWatch**: one request produces one JSON log line; no token or body appears.
12. **Throttling** returns 429 above the configured rate.
13. **Cold start and timeout** stay under 10 s with the packaged dependencies.
14. **Frontend hosted build** with real env values: sign-in, role routing, upload, history images.

## 5. Blocks deployment

### F6 — Next.js production advisory (open, decision needed)
`npm audit --omit=dev` reports **3 vulnerabilities** in production dependencies: `next` (critical, range `<=16.3.0-preview.10`), `sharp` (high) and `postcss` (high, pulled by Next). The installed version is `next@15.5.4`; the fixed line is `next@16.5.1`, a major upgrade. `npm audit fix --force` would cross that major boundary.

This is a blocker for a production deploy. The upgrade is a framework migration (React 19.2, config, build output) and must be done and retested before launch. It was **not** attempted in this phase because it needs approval and a full regression run.

No other item blocks a first **dev/staging** deploy. The following do block a **production** launch until they are decided or added:

- CloudWatch alarms for Lambda errors, API 5xx and throttles (none exist).
- DynamoDB point-in-time recovery / backup (not enabled).
- SES verified sender for Cognito (default sender has a daily quota and a generic From address).
- A real CSP and the hosted origin in `CorsAllowOrigin`.
- A rule for orphaned S3 objects from abandoned uploads (only incomplete multipart uploads are aborted).

## 6. Findings

| ID | Severity | Area | Finding | Status |
| --- | --- | --- | --- | --- |
| F1 | High | S3 | Confirm trusted the key prefix and object metadata but did not compare the key extension to the stored `ContentType`. | **Fixed**; test added |
| F2 | High | Frontend | A production build without Cognito/API env silently served demo dashboards and mock data. | **Fixed**; guard + 7 tests, checked against `next start` |
| F3 | Medium | S3 | Bucket CORS allowed every request header (`*`) instead of the two signed headers. | **Fixed**; test added |
| F4 | Medium | Frontend | An expired presigned URL showed "The image upload failed." with no hint. | **Fixed**; 403 → "The upload link has expired"; 400 mapped too |
| F5 | Low | S3 | The images endpoint signed any stored key under the prefix without re-checking the key pattern. | **Fixed**; test added |
| F6 | Critical | Dependencies | `next@15.5.4` has a critical advisory; fixed line is major `16.5.1`. | **Open — blocks production** |
| F7 | Medium | Ops | No CloudWatch alarms for errors, 5xx or throttling. | Open — production launch |
| F8 | Medium | Data | No DynamoDB PITR or backup plan. | Open — production launch |
| F9 | Low | S3 | Abandoned uploads leave private orphan objects (no expiration rule on confirmed objects). | Open — accepted for now |
| F10 | Low | Build | `boto3` is bundled (37 MB unzipped) although the Python 3.12 runtime provides it. | Open — size only |
| F11 | Medium | Ops | A new account has no Cognito group, so it gets 403 until an admin assigns one. The UI explains this, but it is a manual step per user. | Open — runbook step |
| F12 | Low | Dev deps | `vitest`/`tinypool` and `postcss` advisories in build/test tooling. | Open — dev only |
| F13 | Low | Docs | Backend README still said the frontend had no login screen and listed `photoNames`. | **Fixed** |
| F14 | Low | Frontend | Analytics and AI-allocation pages stay on demo data in live mode; no API exists for them. Labelled as demo in the UI. | Open — known limit |
| F15 | Low | Contracts | `/dashboard/summary`, `/inventory/summary`, `/shelters/{id}`, `/deliveries/{id}` and `/deliveries/{id}/confirm` exist but have no frontend caller yet. | Open — not a defect |

## 7. Detailed review notes

### S3 upload integration
- Flow: create donation → `POST /donations/upload-url` → browser PUT per file → `POST /donations/{id}/confirm-upload` → `GET /donations/{id}/images`.
- Keys: `donations/{donorId}/{donationId}/{32 hex}.{jpg|jpeg|png|webp}`. The API generates them; the browser never chooses a key.
- Client headers: `Content-Type` exactly as signed, `x-amz-server-side-encryption: AES256`. The server signs both, so a client that drops the SSE header fails the PUT rather than storing an unencrypted object.
- CORS: `PUT` from `CorsAllowOrigin`, `Content-Type` and `x-amz-server-side-encryption` allowed, `ETag` exposed, 50-minute preflight cache. The app does not yet read `ETag`, so exposing it is harmless.
- Expiry: 300 s for PUT and GET. The images endpoint signs on demand, so the history view gets fresh URLs each time it opens the dialog.
- Interrupted upload: the loop stops at the first failure, confirm is not called, no keys are stored. The donor page still adds the created donation, without photos.
- Duplicate confirm: idempotent by key. Re-confirming 4 photos with the same keys does not exceed the limit.
- Failed upload record: no confirmed record is written on any failure path (missing object, wrong type, wrong size, foreign key, storage error).
- Orphans: a partial upload leaves private objects with no record. They are not public and cannot be read without a signature, but nothing deletes them (F9).

### Cognito integration
- Sign-up: email + password + name + requested role attribute. `custom:role` is never trusted.
- Confirmation: code, resend, handling of `CONFIRM_SIGN_UP` at sign-in.
- Login: Amplify SRP, friendly errors, same message for wrong password and unknown email.
- Logout: Amplify sign-out, session cleared even if the call fails.
- Restore: `fetchAuthSession` on load; empty session on any error.
- Reset: `resetPassword` then `confirmResetPassword`.
- Roles: groups only, admin wins in the UI; backend resolves the first known group, so a multi-group token is resolved consistently enough for the route checks (no privilege escalation: each route checks the resolved role).
- Self-assignment: blocked. Sign-up cannot add a group. `custom:role=admin` alone gives 403 (tested). A user cannot grant themself volunteer or shelter either.
- Ownership: donations and images compare `donorId`/key namespace; shelters compare `custom:shelterId`; requests compare `shelterId`; deliveries compare shelter or volunteer; tasks compare `claimedBy`.

### Frontend/API integration
- One client (`apiClient.ts`) adds the token, enforces HTTPS, same-origin paths and maps errors.
- 401 clears the session and redirects; 403 shows the API message; network failures show a network message.
- Upload progress is combined across files and reaches 100% before confirm.
- Production demo guard added; demo remains the default in `next dev` and in builds with the explicit opt-in.
- Known contract gaps: none for the existing pages. Analytics/AI pages are demo-only (F14).

### Infrastructure
- 8 functions, `python3.12`, `arm64`, 512 MB, 10 s. Built wheels are Linux ARM64.
- 8 tables, on-demand, retained on delete, GSIs matching the queries.
- REST API stage `v1`, default authorizer, preflight exempt, throttling.
- Bucket and policy as listed above; CORS narrowed this phase.
- Logging: JSON, 14 days, no payloads. No alarms (F7), no PITR (F8), no S3 access logs, no WAF, no custom domain.
- The template has no `AWS::SNS` topic or alarm resources, so nothing pages an operator on failure.

## 8. Changes made in Phase 6

Backend:
- `services/uploads.py`: strict key namespace comparison via `key_extension`, extension ↔ content-type check on confirm, namespace check before signing a stored key.
- `template.yaml`: S3 CORS `AllowedHeaders` narrowed to `Content-Type` and `x-amz-server-side-encryption`.
- Tests: 7 new backend tests (106 total) covering type mismatch, unknown extension, forged stored key, CORS headers, upload env vars, API URL output, Cognito groups.
- `backend/README.md`: upload routes, new env vars, removed `photoNames`, corrected deploy status.

Frontend:
- `services/apiClient.ts`: 403 → `UPLOAD_URL_EXPIRED`, 400 → `UPLOAD_REJECTED`, other statuses keep `UPLOAD_FAILED`.
- `lib/runtime.ts`: production demo guard helpers.
- `components/system/RuntimeConfigGuard.tsx`: full-page configuration notice.
- `app/layout.tsx`: guard wraps the app.
- `components/auth/RequireRole.tsx`: demo branch refused outside allowed demo mode.
- Tests: 9 new frontend tests (69 total).

No AWS resource, deployment or paid service was touched.

## 9. Decision needed

1. Approve or reject the Next.js major upgrade (F6). Until it is done and retested, treat production deploy as blocked.
2. Decide the production origin(s) for `CorsAllowOrigin` and the bucket CORS.
3. Decide alarm thresholds and the notification target (F7), and PITR (F8).
4. Decide whether orphan objects need cleanup (F9) or are acceptable.
5. Approve the first dev deploy when ready; the runbook is `AWS_DEPLOYMENT_RUNBOOK.md`.
