# Deployment guide

Deploy sequence for the Blanket Run stack. Read `AWS_SETUP.md` first.

**No deployment has happened.** These steps are ready, but they are not run.
Run them only after explicit approval.

## 1. Pre-flight checks

Run from the repository root.

```bash
# Backend: unit tests and template validation
cd backend
.venv/bin/python -m pytest
sam validate --lint

# Frontend: tests, types and production build
cd ../frontend
npm test
npm run typecheck
npm run build
npm audit --omit=dev
```

All of these must pass. Do not deploy on a failed check. Section 2 of
`docs/archive/PHASE_6_AWS_READINESS_REPORT.md` records the current results, including the
open Next.js advisory that blocks a production deploy.

The step-by-step operational sequence, post-deploy checks and rollback are in
`AWS_DEPLOYMENT_RUNBOOK.md`.

Confirm the account and region:

```bash
aws sts get-caller-identity
aws configure get region
```

## 2. Build

```bash
cd backend
sam build
```

`sam build` installs `src/requirements.txt` and places the packages next to the
handler code. The Phase 6 build produced
`pydantic_core/_pydantic_core.cpython-312-aarch64-linux-gnu.so`, so the package
fits the `arm64` Lambda runtime. Check that file name after every build; a
`macosx` or `darwin` wheel would fail on Lambda.

If a future dependency has no manylinux wheel, build in a container instead:

```bash
sam build --use-container
```

That needs a running Docker daemon.

## 3. Deploy

```bash
sam deploy --guided \
  --stack-name blanket-run-dev \
  --parameter-overrides \
    EnvironmentName=dev \
    CorsAllowOrigin=http://localhost:3000 \
  --capabilities CAPABILITY_IAM
```

Answers for the guided prompt:

| Prompt | Answer |
| --- | --- |
| Stack name | `blanket-run-dev` |
| AWS region | your chosen region |
| Confirm changes before deploy | yes |
| Allow SAM CLI IAM role creation | yes |
| Disable rollback | no |
| Save arguments to config file | yes (`samconfig.toml`) |

Use `dev`, `staging` or `prod` for `EnvironmentName`. The value prefixes the
Lambda names and the API name.

`CorsAllowOrigin` must be one exact origin, with no trailing slash.

For later deploys, repeat without `--guided`:

```bash
sam deploy
```

## 4. Read the outputs

```bash
aws cloudformation describe-stacks \
  --stack-name blanket-run-dev \
  --query "Stacks[0].Outputs" \
  --output table
```

| Output | Used by |
| --- | --- |
| `ApiBaseUrl` | `NEXT_PUBLIC_API_BASE_URL` (already ends with `/v1`) |
| `UserPoolId` | `NEXT_PUBLIC_COGNITO_USER_POOL_ID`, admin CLI |
| `UserPoolClientId` | `NEXT_PUBLIC_COGNITO_CLIENT_ID` |
| `Region` | `NEXT_PUBLIC_AWS_REGION` |
| `ImagesBucketName` | checking the bucket, clearing test uploads |
| `*TableName` (8) | seeding, inspection |

## 5. Smoke test the API

A token is needed. Check that the authorizer rejects a missing token first:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "$API_BASE_URL/dashboard/summary"
# expected: 401 (no token)
```

Sign in through the frontend, copy the ID token from the Amplify session, then:

```bash
TOKEN=<id-token>
curl -s "$API_BASE_URL/dashboard/summary" -H "Authorization: $TOKEN" | jq
# expected: 200 with data.metrics
```

The header carries the raw token, with no `Bearer` prefix.

Check the photo upload routes. Create a donation first, then ask for an upload
URL (use a real donation id owned by the signed-in donor):

```bash
curl -s -X POST "$API_BASE_URL/donations/upload-url" \
  -H "Authorization: $TOKEN" -H "Content-Type: application/json" \
  -d '{"donationId":"DON-XXXX","files":[{"fileName":"a.jpg","contentType":"image/jpeg","size":1200}]}' | jq
# expected: 201 with data.uploads[0].uploadUrl and .key
```

A donation that belongs to another donor returns 403, and a GIF or a file over
5 MB returns 400. The presigned URL is only valid for 5 minutes.

Expected role checks after login:

| Account group | `/dashboard/summary` | `/inventory` | `/requests` |
| --- | --- | --- | --- |
| `admin` | 200 | 200 | 200 |
| `donor` | 200 | 403 | 403 |
| `volunteer` | 200 | 403 | 403 |
| `shelter` | 200 | 403 | 200 |

## 6. Deploy the frontend

The `NEXT_PUBLIC_*` values are fixed at build time. Set them in the hosting
build settings, then build.

AWS Amplify Hosting (example):

1. Connect the repository.
2. Root directory: `frontend`.
3. Build command: `npm ci && npm run build`.
4. Set the five `NEXT_PUBLIC_*` variables.
5. Add the Amplify domain to `CorsAllowOrigin` and redeploy the stack.

Any static host works: `npm run build` produces a static and server build for
Next.js 15. Server rendering needs a Node host.

## 7. Verify after deploy

- Open `/login` on the hosted origin. Sign in as the admin user.
- The admin dashboard loads; the browser network tab shows the API request with
  an `Authorization` header.
- Open `/donor` as the admin. The app moves you to `/admin`.
- Sign out. `/admin` sends you to `/login?next=%2Fadmin`.
- Refresh a signed-in tab. The session restores without a new login.
- Check one Lambda log:

  ```bash
  aws logs tail /aws/lambda/dev-blanket-run-dashboard --follow
  ```

## 8. Rollback

```bash
aws cloudformation describe-stack-events \
  --stack-name blanket-run-dev \
  --query "StackEvents[?ResourceStatus=='UPDATE_FAILED']" \
  --output table
```

CloudFormation rolls back a failed update by itself when rollback is enabled.
DynamoDB tables use `DeletionPolicy: Retain`, so table data survives a stack
delete.

To delete the demo stack:

```bash
aws cloudformation delete-stack --stack-name blanket-run-dev
```

Then delete the retained tables by hand, because the template keeps them:

```bash
aws dynamodb list-tables
```

## 9. What is not part of this deploy

- No Amazon Bedrock.
- No API Gateway access logs. These need an account-level CloudWatch role.
- No custom domain, WAF or SES sender.
- No production backups or point-in-time recovery.

The S3 bucket is part of the stack, but no bucket content is deployed. The
bucket stays empty until a donor uploads a photo. Its name includes the account
and region, so a stack delete retains it (`DeletionPolicy: Retain`).

These are listed again in `SECURITY_CHECKLIST.md` and `AWS_RESOURCES.md`.
