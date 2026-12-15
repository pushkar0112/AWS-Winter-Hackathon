# AWS Deployment Runbook — Blanket Run

Operational steps for the first deploy and for later releases.

**Status: nothing in this runbook has been executed.** No stack exists. Do not run `sam deploy` until the owner approves, and resolve the Next.js advisory in `docs/archive/PHASE_6_AWS_READINESS_REPORT.md` (F6) before a production deploy.

## 0. Facts to fix before you start

| Item | Value for this project |
| --- | --- |
| Stack name | `blanket-run-dev` (use `-staging` / `-prod`) |
| Region | one region everywhere, e.g. `us-east-1` |
| Environment name | `dev`, `staging` or `prod` (template parameter) |
| Frontend origin | one exact origin, no trailing slash |
| Lambda runtime | `python3.12`, `arm64`, 512 MB, 10 s |
| API stage | `v1` |
| S3 bucket | `blanket-run-images-<AccountId>-<Region>` (retained on delete) |
| Tables | 8, CloudFormation-generated names, retained on delete |

## 1. Preconditions

- AWS account with permission to create CloudFormation, IAM roles, Lambda, API Gateway, DynamoDB, Cognito, S3 and CloudWatch Logs.
- AWS CLI v2 signed in with a profile or SSO. **No long-lived keys in files.**
- SAM CLI installed (`sam --version`). A temporary install:
  ```bash
  python3.12 -m venv /tmp/br-sam-venv
  /tmp/br-sam-venv/bin/pip install aws-sam-cli
  ```
- Node.js 20+ and Python 3.12.
- Docker running, **or** accept a host build (this project's host build produced usable Linux ARM64 wheels).

Check the identity and region:

```bash
aws sts get-caller-identity
aws configure get region
```

## 2. Preflight (must pass on the exact commit to deploy)

```bash
cd backend
.venv/bin/python -m pytest
sam validate --lint
sam build
ls .aws-sam/build/DonationsFunction/pydantic_core/*.so   # must be *-linux-gnu.so

cd ../frontend
npm test
npm run typecheck
npm run build
npm audit --omit=dev
```

Expected: 106 backend tests, 69 frontend tests, typecheck and build pass, `sam` build succeeds, the native `.so` ends with `aarch64-linux-gnu.so`.

Stop here if `npm audit --omit=dev` reports Next.js critical or high findings that are not accepted in writing.

## 3. Choose the browser origin

`CorsAllowOrigin` is used twice: API Gateway CORS and S3 bucket CORS. It must be the exact origin that serves the frontend.

- Local test: `http://localhost:3000`
- Hosted: `https://<your-domain>` — no trailing slash, no path.

Changing this later needs a stack update; the bucket CORS changes with it.

## 4. Build the backend

```bash
cd backend
sam build
```

If Docker is available, prefer:

```bash
sam build --use-container
```

Do not edit files under `.aws-sam/build`; they are regenerated.

## 5. Deploy

Only with approval. This creates billable resources.

```bash
sam deploy --guided \
  --stack-name blanket-run-dev \
  --parameter-overrides \
    EnvironmentName=dev \
    CorsAllowOrigin=http://localhost:3000 \
  --capabilities CAPABILITY_IAM
```

Guided answers:

| Prompt | Answer |
| --- | --- |
| Stack name | `blanket-run-dev` |
| Region | your chosen region |
| Confirm changes before deploy | yes |
| Allow SAM CLI IAM role creation | yes |
| Disable rollback | no |
| Save arguments to config file | yes |

Later deploys: `sam deploy` (reads `samconfig.toml`).

## 6. Record the outputs

```bash
aws cloudformation describe-stacks \
  --stack-name blanket-run-dev \
  --query "Stacks[0].Outputs" --output table
```

| Output | Use |
| --- | --- |
| `ApiBaseUrl` | frontend `NEXT_PUBLIC_API_BASE_URL` (ends with `/v1`) |
| `UserPoolId` | frontend pool id, admin CLI |
| `UserPoolClientId` | frontend client id |
| `Region` | frontend region |
| `ImagesBucketName` | bucket checks, cleanup |
| `*TableName` (8) | seeding, inspection, alarms |

Store them in the deployment record, not in git.

## 7. Create and link the first administrator

Groups are the only source of a role. A new account has no group and gets 403.

```bash
POOL=<UserPoolId>

aws cognito-idp admin-create-user \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --user-attributes Name=email,Value=admin@example.org \
                   Name=email_verified,Value=true \
                   Name=name,Value="Admin"

aws cognito-idp admin-set-user-password \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --password '<strong-password>' --permanent

aws cognito-idp admin-add-user-to-group \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --group-name admin
```

For every other user, add the group `donor`, `volunteer` or `shelter`. Shelter coordinators also need the shelter link:

```bash
aws cognito-idp admin-update-user-attributes \
  --user-pool-id "$POOL" \
  --username coordinator@example.org \
  --user-attributes Name=custom:shelterId,Value=shelter-01
```

The user must sign out and in again to get claims with the new group.

## 8. Configure and deploy the frontend

Set these at build time (env file or hosting build settings). `NEXT_PUBLIC_*` values are frozen into the bundle.

```bash
NEXT_PUBLIC_AWS_REGION=<Region>
NEXT_PUBLIC_COGNITO_USER_POOL_ID=<UserPoolId>
NEXT_PUBLIC_COGNITO_CLIENT_ID=<UserPoolClientId>
NEXT_PUBLIC_API_BASE_URL=<ApiBaseUrl>
NEXT_PUBLIC_USE_MOCK_DATA=false
# Only for a deliberate demo deployment:
# NEXT_PUBLIC_ALLOW_DEMO_MODE=true
```

Then:

```bash
cd frontend
npm ci
npm run build
```

A production build with missing values shows "This build is not configured" and does not serve demo data. That is intentional.

AWS Amplify Hosting example: root directory `frontend`, build command `npm ci && npm run build`, Node 20; add the five variables; then add the Amplify domain to `CorsAllowOrigin` and redeploy the stack.

## 9. Post-deploy verification

Run these in order. The full matrix is in `INTEGRATION_TEST_PLAN.md`.

**API authorization**

```bash
API=<ApiBaseUrl>
curl -s -o /dev/null -w "%{http_code}\n" "$API/dashboard/summary"      # 401
curl -s "$API/dashboard/summary" -H "Authorization: $TOKEN" | jq      # 200
```

Use a donor token on `$API/inventory` — expect 403. Use a shelter token on `$API/requests` — expect own requests only.

**S3 upload**

```bash
# 1. create a donation as a donor, note the id
curl -s -X POST "$API/donations" \
  -H "Authorization: $TOKEN" -H "Content-Type: application/json" \
  -d '{"category":"blanket","quantity":2,"condition":"new","collectionCenterId":"<id>","notes":""}' | jq

# 2. ask for an upload URL
curl -s -X POST "$API/donations/upload-url" \
  -H "Authorization: $TOKEN" -H "Content-Type: application/json" \
  -d '{"donationId":"DON-XXXX","files":[{"fileName":"a.jpg","contentType":"image/jpeg","size":1200}]}' | jq
```

Then in the hosted app: open `/donor`, add 2 photos, submit, open the Photos dialog, confirm both images load. Check:

```bash
aws s3 ls "s3://<ImagesBucketName>/donations/" --recursive | head
aws s3api get-public-access-block --bucket <ImagesBucketName>   # all true
aws s3api get-bucket-cors --bucket <ImagesBucketName>
```

Expected: keys under `donations/<sub>/<DON-id>/`, all public-access blocks true, CORS allows PUT from the frontend origin with `Content-Type` and `x-amz-server-side-encryption`.

Reject checks:

- Upload a GIF or a 6 MB file from the API: 400.
- Use another donor's donation id: 403.
- Confirm a key that was never uploaded: 404 `UPLOAD_NOT_FOUND`.
- Wait 6 minutes, then PUT to the old URL: S3 403; the UI shows "The upload link has expired."

**Logs**

```bash
aws logs tail /aws/lambda/dev-blanket-run-donations --since 10m
```

Expected: one JSON line per request with request id, route, status, duration, role. No tokens, bodies or URLs with signatures.

**Cognito**

- Register a new account, receive the code, confirm, sign in.
- Before group assignment: dashboard shows "role is not assigned".
- After group assignment and refresh: correct dashboard opens.
- Sign out, reload `/donor` → redirected to `/login?next=%2Fdonor`.
- Request a password reset, set a new password, sign in.

## 10. First-hour checks

| Check | Command / place |
| --- | --- |
| API 4xx/5xx | CloudWatch → API Gateway metrics (access logs are not enabled) |
| Lambda errors, duration | CloudWatch → Lambda metrics |
| Throttles | API Gateway `4XXError` / `429` |
| DynamoDB consumed capacity | DynamoDB metrics |
| S3 object count and size | `aws s3 ls --recursive --summarize` |
| Cognito sign-up quota | Cognito metrics; default email sender has a daily quota |

There are no alarms yet. While the stack is new, watch the console after the first real use, or add alarms first (see report F7).

## 11. Rollback

CloudFormation rolls back a failed update automatically when rollback is enabled.

```bash
aws cloudformation describe-stack-events \
  --stack-name blanket-run-dev \
  --query "StackEvents[?ResourceStatus=='UPDATE_FAILED']" \
  --output table
```

To remove the stack:

```bash
aws cloudformation delete-stack --stack-name blanket-run-dev
```

Retained: the 8 DynamoDB tables and the S3 bucket, including all uploaded photos. Delete them only with explicit approval and a backup:

```bash
aws dynamodb list-tables
aws s3 ls "s3://<ImagesBucketName>" --recursive --summarize
```

## 12. Redeploy after a change

1. Repeat the preflight in section 2.
2. `sam build`
3. `sam deploy` (same parameters)
4. Repeat the S3 smoke test if the change touched `template.yaml`, upload code, or Cognito.
5. Frontend: rebuild with the same env values, redeploy, then re-test login and one upload.

Frontend-only changes do not need a stack update. Template changes that alter the bucket name would create a new bucket (the name includes account and region, so this only happens on account/region change).

## 13. Known gaps at deploy time

- No CloudWatch alarms (F7).
- No DynamoDB PITR/backup (F8).
- Abandoned uploads leave private orphan objects (F9).
- Cognito uses its default email sender until SES is configured.
- `next@15.5.4` advisory (F6) blocks production; upgrade before a public launch.
- Analytics and AI-allocation pages stay demo data (F14).

## 14. Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| Browser upload fails with CORS error | Origin not in `CorsAllowOrigin`, or headers changed | Check bucket CORS; update the parameter and redeploy |
| Upload returns 403 after a pause | Presigned URL expired (300 s) | Add the photos again; the UI says the link expired |
| `UPLOAD_NOT_FOUND` on confirm | PUT did not finish or used a different key | Check the network tab; retry the upload |
| API 401 for a valid sign-in | Token not raw in `Authorization`, or expired | The client sends the raw token; sign in again |
| API 403 with no role | User not in a Cognito group | `admin-add-user-to-group`, then sign in again |
| Shelter endpoints 403 | No `custom:shelterId` | Set the attribute, sign in again |
| `StorageNotConfigured` 503 | `IMAGES_BUCKET` unset (local run) | Set it, or use demo mode locally |
| Lambda import error | Host wheels packaged | Rebuild with `--use-container`, or confirm the `.so` is `linux-gnu` |
| Images dialog shows "could not be loaded" | Objects deleted, or key/namespace mismatch | Check `missing` in the API response and the S3 keys |
| Frontend shows "This build is not configured" | Missing Cognito/API env at build | Set all five variables and rebuild |
