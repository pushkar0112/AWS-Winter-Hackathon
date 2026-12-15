# Phase 7B — Deployment Preflight Report

Date: 2026-12-13
Scope: audit and preparation for a first development AWS deployment.
Status: **no deploy was run, no AWS resource was created, no cost was incurred.**

## 1. Current state

Phase 7A is complete. The Next.js upgrade is done and the production dependency audit is clean. All local checks pass. No AWS stack exists yet.

## 2. Recommendation

- Region: **ap-south-1 (Mumbai)**.
- Stack name: **blanket-run-dev**.
- Environment name: **dev**.
- First deploy target: dev only. Production launch still needs the items in section 8.

## 3. Configuration status

| Item | Status | Notes |
| --- | --- | --- |
| Region | NEEDS CONFIGURATION | Choose ap-south-1 in the AWS CLI profile and in SAM. |
| Stack name | READY | `blanket-run-dev`. |
| Environment name | READY | `dev`. |
| S3 bucket name formula | READY | `blanket-run-images-<AccountId>-<Region>`. |
| S3 public access blocks | READY | All four blocks are on. |
| S3 default encryption | READY | SSE-S3 AES256. |
| S3 TLS-only policy | READY | Denies non-HTTPS requests. |
| S3 CORS | NEEDS CONFIGURATION | Set `CorsAllowOrigin` to the exact frontend origin. |
| S3 lifecycle (abort incomplete uploads) | READY | 1 day. |
| S3 retained on delete | READY | Bucket and tables stay after stack delete. |
| Cognito user pool | READY | Password policy 10+, groups admin/donor/volunteer/shelter. |
| Cognito app client | READY | No secret, SRP + refresh, revocation on. |
| Cognito MFA | NEEDS CONFIGURATION | Off for dev. Decide before a public launch. |
| Cognito email (SES) | NEEDS CONFIGURATION | Default sender has a daily quota. Add SES for production. |
| Cognito admin bootstrap | NEEDS CONFIGURATION | Manual CLI step after deploy (section 6). |
| API Gateway authorizer | READY | Cognito authorizer on every route. |
| API Gateway CORS | NEEDS CONFIGURATION | Same origin as S3. |
| API Gateway throttling | READY | 50 req/s, burst 100. |
| API stage | READY | `v1`. |
| Lambda runtime | READY | python3.12, arm64, 512 MB, 10 s. |
| Lambda IAM | READY | Least privilege per function. |
| CloudWatch log groups | READY | 8 groups, 14-day retention. |
| CloudWatch alarms | NEEDS CONFIGURATION | None exist. Add before production. |
| DynamoDB tables | READY | 8 tables, on-demand, retained, GSIs present. |
| DynamoDB PITR/backup | NEEDS CONFIGURATION | Not enabled. Recommended for production. |
| Frontend origin | NEEDS CONFIGURATION | Exact origin, no trailing slash. |
| Production config guard | READY | Missing env shows the configuration notice. |

## 4. Required AWS permissions

The deployer needs permission to create and manage these services through CloudFormation:

- CloudFormation: create, update, delete and describe stacks.
- IAM: create roles, attach and put inline policies, pass roles to Lambda.
- Lambda: create and update functions, code and configuration.
- Amazon API Gateway: create and update REST APIs, stages, authorizers.
- DynamoDB: create tables and indexes.
- Amazon Cognito: create user pools, clients and groups.
- Amazon S3: create buckets, set policy, CORS, lifecycle and encryption.
- Amazon CloudWatch Logs: create log groups and set retention.

Use an AWS profile or SSO. Do not put long-lived keys in files. SAM needs `CAPABILITY_IAM` because it creates IAM roles.

For a first dev deploy, an account administrator can grant `PowerUserAccess` plus IAM role creation. Narrow it later.

## 5. Cost and security review

Assumptions for low-volume hackathon testing: about 100 users, about 1,000 API calls per day, a few dozen image uploads, images of a few megabytes.

| Service | Expected monthly cost | Notes |
| --- | --- | --- |
| Lambda | about $0 | Free tier covers 1 million requests and 400,000 GB-seconds. |
| API Gateway (REST) | about $0 | Free tier for the first 12 months; then about $3.50 per million calls. |
| DynamoDB (on-demand) | about $0 to $1 | Free tier covers 25 GB storage. Low request volume costs very little. |
| S3 | about $0.10 to $1 | Storage at about $0.023 per GB plus small request fees. |
| Cognito | about $0 | Free tier covers 50,000 monthly active users. |
| CloudWatch Logs | about $0.50 to $2 | Ingestion and storage. 14-day retention limits this. |
| Data transfer | about $0 | Minimal for dev. |

Likely total: under $5 per month for dev testing.

Services that can charge even during low activity:

- CloudWatch Logs: storage continues while logs exist.
- Amazon S3: stored objects and incomplete multipart uploads.
- DynamoDB: stored data (requests are pay per use).
- Data transfer out of AWS.

Budget alerts:

- Create an AWS Budget for $5 or $10 per month.
- Alert at 50% and 100% of the budget by email.
- Turn on AWS Cost Anomaly Detection for the account.

Cleanup procedures (run only with approval):

```bash
aws cloudformation delete-stack --stack-name blanket-run-dev
aws s3 rm "s3://blanket-run-images-<AccountId>-ap-south-1" --recursive
aws s3 rb "s3://blanket-run-images-<AccountId>-ap-south-1"
aws dynamodb list-tables
# delete each retained table only after a backup or explicit approval
aws logs describe-log-groups --log-group-name-prefix /aws/lambda/dev-blanket-run
```

Retained items (tables and bucket) are not removed by stack delete. Delete them only with explicit approval.

## 6. Deployment configuration prepared

New files:

- `frontend/.env.development.example`: development build values for the dev stack.
- `backend/samconfig.toml.example`: example SAM deploy settings.

Required SAM parameters:

| Parameter | Dev value |
| --- | --- |
| `EnvironmentName` | `dev` |
| `CorsAllowOrigin` | exact frontend origin, for example `http://localhost:3000` |

Frontend environment checklist (all are public `NEXT_PUBLIC_*` values):

- `NEXT_PUBLIC_API_BASE_URL` — from stack output `ApiBaseUrl`.
- `NEXT_PUBLIC_AWS_REGION` — from stack output `Region`.
- `NEXT_PUBLIC_COGNITO_USER_POOL_ID` — from stack output `UserPoolId`.
- `NEXT_PUBLIC_COGNITO_CLIENT_ID` — from stack output `UserPoolClientId`.
- `NEXT_PUBLIC_USE_MOCK_DATA` — `false`.
- `NEXT_PUBLIC_ALLOW_DEMO_MODE` — `false` unless a deliberate demo build.

Cognito admin bootstrap (run after deploy, with the pool id from the outputs):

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

For each other user, add group `donor`, `volunteer` or `shelter`. For a shelter coordinator, also set `custom:shelterId`. The user must sign out and in again.

Deployment commands (run only with approval):

```bash
cd backend
.venv/bin/python -m pytest
sam validate --lint
sam build
sam deploy --guided \
  --stack-name blanket-run-dev \
  --parameter-overrides \
    EnvironmentName=dev \
    CorsAllowOrigin=http://localhost:3000 \
  --capabilities CAPABILITY_IAM
```

Guided answers: stack name `blanket-run-dev`, region `ap-south-1`, confirm changes before deploy yes, allow IAM role creation yes, disable rollback no, save arguments yes.

After deploy, record outputs:

```bash
aws cloudformation describe-stacks \
  --stack-name blanket-run-dev \
  --query "Stacks[0].Outputs" --output table
```

Frontend build:

```bash
cd frontend
npm ci
npm run build
```

Rollback commands:

```bash
aws cloudformation describe-stack-events \
  --stack-name blanket-run-dev \
  --query "StackEvents[?ResourceStatus=='UPDATE_FAILED']" \
  --output table

aws cloudformation delete-stack --stack-name blanket-run-dev
```

CloudFormation rolls back a failed update when rollback is enabled.

## 7. Final verification

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `backend/.venv/bin/python -m pytest` | 106 passed |
| SAM validation | `sam validate --lint` | pass |
| SAM build | `sam build` | pass; Linux ARM64 wheel present |
| Frontend tests | `npm test` | 69 passed |
| TypeScript | `npm run typecheck` | pass |
| Production build | `npm run build` | pass, 18 routes |
| Production audit | `npm audit --omit=dev` | 0 vulnerabilities |

## 8. Blockers and next steps

Blockers for a production launch:

- CloudWatch alarms (F7).
- DynamoDB point-in-time recovery (F8).
- SES verified sender (default Cognito sender has a daily quota).
- A real content security policy and the hosted origin in CORS.
- Orphaned upload cleanup policy (F9).
- MFA decision for admin accounts.

Blockers for a dev deploy: none. The remaining items are configuration steps.

Known limits that stay open:

- Analytics and AI-allocation pages use demo data (F14).
- Dev-only advisories in `vitest` remain (separate change).
- API Gateway access logs are not enabled.

## 9. Approval

No deployment was run in this phase. Wait for explicit approval before running `sam deploy` or any AWS resource creation command.
