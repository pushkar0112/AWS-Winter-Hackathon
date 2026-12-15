# Integration Test Plan — Blanket Run

How to prove the pieces work together: frontend, API, Cognito, DynamoDB and S3.

Levels:

- **L** = local automated (runs in this repository, no AWS).
- **M** = mocked AWS (boto3/Amplify/fetch/XHR replaced by fakes).
- **R** = real AWS (requires an approved deploy; incurs small costs).

Status at Phase 6: all L and M tests pass. **No R test has been run.** R is the acceptance gate for the first deployment.

## 1. Environment matrix

| Build | Auth | API | Data | Purpose |
| --- | --- | --- | --- | --- |
| Local dev | Cognito (optional) | localhost API or demo | demo store | UI work |
| Local prod build | none | none | blocked | prove demo cannot leak into production |
| Dev stack | Cognito dev pool | API Gateway | DynamoDB, S3 | integration and E2E |
| Prod stack | Cognito prod pool | API Gateway | DynamoDB, S3 | after F6 and launch checks |

Rules for R tests:

- Use a dedicated `dev` stack and a test donor account. Never run write tests against `prod`.
- Do not upload real personal photos. Use generated images.
- Keep every presigned URL and token out of tickets and screenshots.

## 2. Test data

| Fixture | How to create |
| --- | --- |
| Admin, donor A, donor B, volunteer, shelter users | Cognito admin CLI (runbook section 7) |
| Shelter link | `custom:shelterId` on the shelter user |
| Collection center | Seed row in `CollectionCentersTable` (or seed script) |
| Donation | `POST /donations` as donor A |
| Photo | small JPG/PNG/WebP, under 5 MB, generated locally |
| Inventory and request | seed inventory, then a pending request as the shelter |

## 3. Automated suites (L/M) — current status

| Suite | Command | Tests | Status |
| --- | --- | --- | --- |
| Backend unit/integration (mocked AWS) | `backend/.venv/bin/python -m pytest` | 106 | pass |
| Frontend services/auth/upload | `cd frontend && npm test` | 69 | pass |
| Types | `npm run typecheck` | — | pass |
| Production build | `npm run build` | 19 routes | pass |
| SAM lint | `sam validate --lint` | — | pass |
| SAM build | `sam build` | linux-aarch64 wheels | pass |
| Python audit | `pip-audit -r src/requirements.txt` | no findings | pass |
| Node audit | `npm audit --omit=dev` | 3 findings | **fail (F6)** |

Coverage highlights: role resolution and self-assignment, token expiry, donation and image ownership, upload URL scoping, type/size/count limits, confirm idempotency, missing objects, cross-user reads, API error mapping, production config guard, conditional writes (fakes), route/template wiring.

## 4. Real AWS test cases

Each case has an ID, preconditions, steps and expected result. Record pass/fail, timestamp, stack name, region and request id.

### A. Identity

| ID | Case | Steps | Expected |
| --- | --- | --- | --- |
| A1 | Sign-up and confirm | Register a new email in the hosted app; open the email; enter the code | Account confirmed; sign-in succeeds |
| A2 | No role yet | Sign in before any group is added | Login page says a coordinator must assign a role; `/donor` does not open |
| A3 | Group assignment | `admin-add-user-to-group` → sign out and in | Token carries the group; correct dashboard opens; API returns 200 |
| A4 | Self-assigned admin is ignored | At sign-up, send `custom:role=admin` (or edit it with the CLI) with no group | API returns 403 `FORBIDDEN` on `/donations` |
| A5 | Wrong password and unknown email | Try both | Same message; no account information leaks |
| A6 | Password reset | Request reset, read code, set a new password, sign in | New password works; old one fails |
| A7 | Session restore and sign-out | Reload a signed-in tab; then sign out and open `/donor` | Session restores without login; after sign-out, redirect to `/login?next=...` |
| A8 | Expired token | Wait past the token lifetime (or revoke tokens), call an endpoint | 401 `SESSION_EXPIRED`; the app returns to sign-in |
| A9 | Raw token accepted | `curl -H "Authorization: $TOKEN"` with no `Bearer` on `/dashboard/summary` | 200; with `Bearer` prefix, 401 (document the exact behaviour) |
| A10 | Missing token | `curl` without the header | 401 from API Gateway, no Lambda log line |

### B. Authorization and ownership

| ID | Case | Steps | Expected |
| --- | --- | --- | --- |
| B1 | Donor sees own donations | Donor A lists `/donations` | Only A's rows, even if B has rows |
| B2 | Donor cannot read B's donation | `GET /donations/<B-id>` as A | 403 |
| B3 | Donor cannot change status | `PATCH /donations/<id>` as donor | 403 |
| B4 | Admin sees all | Admin lists `/donations` | All donors' rows |
| B5 | Shelter isolation | Shelter A lists `/requests` | Only A's requests; `GET` B's request → 403 |
| B6 | Volunteer isolation | Volunteer A lists `/deliveries` | Only A's deliveries |
| B7 | Inventory is admin-only | `/inventory` as donor, volunteer, shelter | 403 for all three |
| B8 | Role guard on the client | Donor opens `/admin` | Redirect to `/donor`; the API is still the real control |

### C. S3 upload and images

| ID | Case | Steps | Expected |
| --- | --- | --- | --- |
| C1 | Presigned PUT works | Create donation as A; `POST /donations/upload-url`; `curl -X PUT` the file to `uploadUrl` with the returned headers | 200; object exists at the returned key |
| C2 | Confirm stores keys | `POST /donations/<id>/confirm-upload` with the key | Donation shows `photoCount=1`, `photoKeys=[key]` |
| C3 | Browser CORS | Upload from the hosted origin with a real photo | Preflight passes; progress reaches 100%; no CORS error |
| C4 | Private bucket | `curl` the object URL without a signature | 403 |
| C5 | Signed read | `GET /donations/<id>/images`; open `images[0].url` | Image displays; URL has a short expiry |
| C6 | Expired upload URL | Wait 6 minutes, then PUT to C1's URL | 403; app shows "The upload link has expired" |
| C7 | Invalid type at API | Request URL for a GIF or PDF | 400 `VALIDATION_ERROR` |
| C8 | Size limit at API | Request URL for a 6 MB file | 400 with the 5 MB message |
| C9 | Disguised content type | Object stored with a non-image `ContentType` (put it with the AWS CLI), then confirm | 400; key is not stored |
| C10 | Missing object | Confirm a well-formed key that was never uploaded | 404 `UPLOAD_NOT_FOUND`; `photoCount` unchanged |
| C11 | Foreign key | Confirm a key under donor B's prefix | 403; nothing stored |
| C12 | Cross-user images | Donor B calls `GET /donations/<A-id>/images` | 403 |
| C13 | Duplicate confirm | Send the same keys twice | Second call is a no-op; count stays 4 or fewer |
| C14 | Five photos | Request uploads beyond the limit | 400 before any key is signed |
| C15 | Cancelled donation | Cancel (admin patch), then request an upload URL | 409 |
| C16 | Interrupted upload | Abort the browser upload, then check the donation | Donation exists, `photoCount=0`; no confirm happened |
| C17 | Missing object at read | Delete an object with the CLI, reopen the dialog | `missing` contains the key; no signed URL for it |
| C18 | TLS-only bucket | `curl http://<bucket>.s3.amazonaws.com/...` | Denied |
| C19 | SSE required | PUT without `x-amz-server-side-encryption` using the signed URL | 403 (signature mismatch) |

### D. API contracts and error handling

| ID | Case | Steps | Expected |
| --- | --- | --- | --- |
| D1 | Create donation | POST with valid body | 201; response has `id`, `donorId`, `collectionCenter`, `photoKeys` |
| D2 | Unknown field | POST with `photoNames` | 400 (extra fields are forbidden) |
| D3 | Bad quantity | POST quantity 0 or 501 | 400 with field details |
| D4 | Unknown route | GET `/nope` | 404 envelope |
| D5 | Wrong method | DELETE `/donations` | 405 envelope |
| D6 | Bad JSON | POST malformed body | 400 `VALIDATION_ERROR` |
| D7 | Pagination | Request `limit=1` with several rows | `meta.nextCursor`; next page returns the next row |
| D8 | Throttle | Burst above 50 req/s | 429 from API Gateway |
| D9 | Error envelope | Any 4xx | `{"error":{"code","message","details"}}` with request id |
| D10 | CORS headers | Call from the hosted origin | Response allows that origin; headers match the template |

### E. Data integrity

| ID | Case | Expected |
| --- | --- | --- |
| E1 | Two volunteers claim one task | One 200, one 409 |
| E2 | Request approval with short stock | 409 `INSUFFICIENT_INVENTORY`; no partial write |
| E3 | Double approval | Second call 409 |
| E4 | Receive before approval | 409 |
| E5 | Confirm delivery twice | One success; second is a conflict or no-op (confirm actual behaviour) |
| E6 | Inventory distributed matches | Reserved decreases, distributed increases by the same quantity |

### F. Operations

| ID | Case | Expected |
| --- | --- | --- |
| F1 | Logs | One JSON line per request; no token, body or signed URL |
| F2 | Cold start | Under 10 s; measure with a first request after idle |
| F3 | Lambda errors | A forced error logs an exception line and returns the generic 500 envelope |
| F4 | IAM | Donations function cannot read `/shelters/*`; cannot write outside `donations/*` in S3 |
| F5 | Bucket config | Public access blocks all true; SSE default AES256; CORS PUT only |
| F6 | Retention | Log groups 14 days; tables and bucket survive a stack delete |
| F7 | Frontend misconfiguration | Build with one env value missing → configuration notice |

## 5. Order of execution

1. L tests on the exact commit.
2. Deploy `dev` (approved).
3. A1–A4 to create accounts and prove group enforcement.
4. B1–B8 with those accounts.
5. C1–C19; use generated images.
6. D1–D10 with curl, then repeat D1/D10 through the UI.
7. E1–E6 with seeded rows.
8. F1–F7.
9. Record results in the deployment record. Fix, redeploy, repeat only the failed cases.

## 6. Exit criteria

A deployment is accepted when:

- Every L and M suite passes on the deployed commit.
- A1–A10, B1–B8, C1–C19, D1–D10, E1–E6 and F1–F7 pass, or each failure has a written, accepted exception.
- No token, credential or personal photo is exposed in logs, the repository or a screenshot.
- Rollback is proven once on the dev stack (deploy a trivial change, then roll back).
- The production blockers in `docs/archive/PHASE_6_AWS_READINESS_REPORT.md` are closed or accepted in writing.

## 7. Evidence to capture

For each R case: case id, UTC time, stack name, region, account id (last 4), request id, HTTP status, and a short note. Keep screenshots free of tokens and signed URLs. Store the record with the deployment, not in git if it contains account details.

## 8. Out of scope

- Bedrock or any AI allocation service.
- Load testing at production volume (one throttle burst test only).
- Multi-region, DR, custom domain, WAF, SES domain setup.
- Mobile browsers beyond the current Chromium preview.
