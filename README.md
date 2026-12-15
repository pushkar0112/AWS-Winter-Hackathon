# Blanket Run

A winter-donation platform. Donors register blankets, jackets and sweaters,
collection centers hold stock, and shelters request what they need. Four roles
share one app: `admin`, `donor`, `shelter` and `volunteer`.

Nothing is deployed yet. The code runs locally, against a demo data store or a
deployed API.

## Stack

| Part | Technology |
| --- | --- |
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript, Tailwind CSS |
| Backend | Python 3.12 on AWS Lambda, boto3, pydantic |
| API | Amazon API Gateway (REST), Cognito authorizer |
| Data | 8 Amazon DynamoDB tables |
| Images | Private Amazon S3 bucket, presigned uploads |
| Infra | AWS SAM (`backend/template.yaml`) |

## Layout

```
backend/    Lambda handlers, services, repositories, SAM template, pytest
frontend/   Next.js app, components, services, Vitest
```

## Run locally

Frontend (demo data, no AWS needed):

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
```

Backend tests:

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest
```

Frontend checks:

```bash
cd frontend
npm test
npm run typecheck
npm run build
```

## Donation photos

Photos go straight from the browser to a private S3 bucket. The API never sees
the bytes.

1. The donor creates a donation (name, quantity, center, notes).
2. `POST /donations/upload-url` returns one presigned PUT per file. The API
   checks the owner, the type (JPG/PNG/WebP), the size (5 MB) and the limit of
   four photos per donation.
3. The browser PUTs each file to S3 with the signed headers and shows progress.
4. `POST /donations/{id}/confirm-upload` HEADs each object and stores the keys
   on the donation.
5. `GET /donations/{id}/images` returns short-lived signed GET URLs, which the
   donation history uses to show the photos.

Keys always look like `donations/{donorId}/{donationId}/{random}.{ext}`. A key
outside the caller's donation namespace is refused. Signed URLs expire after
300 seconds, and the bucket blocks all public access.

## Docs

- `AWS_SETUP.md` — account, CLI and Cognito setup.
- `AWS_DEPLOYMENT_RUNBOOK.md` — the operational deploy, verification and rollback steps.
- `DEPLOYMENT.md` — build, deploy, smoke test and rollback steps.
- `AWS_RESOURCES.md` — every resource the template creates.
- `SECURITY_CHECKLIST.md` — what is protected and what is still open.
- `docs/archive/PHASE_6_AWS_READINESS_REPORT.md` — what is verified, mocked, untested or blocking.
- `INTEGRATION_TEST_PLAN.md` — the local and real-AWS test matrix.

## Status

- Backend: 106 pytest tests pass.
- Frontend: 69 Vitest tests pass, typecheck and production build pass.
- SAM template validates and builds (`sam validate --lint`, `sam build`).
- Not deployed. No Bedrock integration.
- A production build without Cognito and API settings shows a configuration notice; it does not serve demo data.
- Next.js 16.5.1 upgrade done; production `npm audit` is clean. See `docs/archive/PHASE_7A_SECURITY_UPGRADE_REPORT.md`.
- Production deploy still waits on the Phase 6 operational items (alarms, backups, SES) and real-AWS tests.
