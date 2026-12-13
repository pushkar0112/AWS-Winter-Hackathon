# Blanket Run backend

Python 3.12 API for the Blanket Run frontend.

Stack: API Gateway (REST), Lambda, DynamoDB, Cognito, SAM.

No AWS credentials are in the code or the repository. Lambda uses its
execution role. Locally, boto3 uses your AWS profile or DynamoDB Local.

## Layout

```
src/
  requirements.txt  Lambda build dependencies (used by sam build)
  common/           config, auth, router, errors, logging, ids, clock
  models/           enums and Pydantic request/response models
  repositories/     every boto3 call lives here
  services/         business rules and role scoping
  handlers/         one Lambda entry point per resource
tests/              pytest suite with mocked AWS
scripts/            local dev server and demo data seeder
template.yaml       SAM template (tables, Cognito, API, 8 functions)
```

Handlers never import boto3. Services never build AWS clients. This keeps the
rules testable and the storage code in one layer.

## Endpoints

All routes require a Cognito JWT, except that the local dev server accepts
`x-dev-user-*` headers when `ENVIRONMENT=local` and `ALLOW_DEV_AUTH=true`.

| Method | Path                            | Roles                |
| ------ | ------------------------------- | -------------------- |
| GET    | `/donations`                    | admin, donor         |
| POST   | `/donations`                    | admin, donor         |
| GET    | `/donations/{donationId}`       | admin, donor (own)   |
| PATCH  | `/donations/{donationId}`       | admin                |
| POST   | `/donations/upload-url`         | admin, donor (own)   |
| POST   | `/donations/{donationId}/confirm-upload` | admin, donor (own) |
| GET    | `/donations/{donationId}/images` | admin, donor (own)  |
| GET    | `/collection-centers`           | all                  |
| GET    | `/shelters`                     | admin                |
| GET    | `/shelters/me`                  | shelter              |
| GET    | `/shelters/{shelterId}`         | admin, shelter (own) |
| GET    | `/requests`                     | admin, shelter (own) |
| POST   | `/requests`                     | shelter              |
| GET    | `/requests/{requestId}`         | admin, shelter (own) |
| POST   | `/requests/{requestId}/approve` | admin                |
| POST   | `/requests/{requestId}/receive` | shelter (own)        |
| GET    | `/inventory`                    | admin                |
| GET    | `/inventory/summary`            | admin                |
| GET    | `/tasks`                        | admin, volunteer     |
| POST   | `/tasks/{taskId}/claim`         | volunteer            |
| PATCH  | `/tasks/{taskId}`               | volunteer (own task) |
| GET    | `/deliveries`                   | admin, shelter, volunteer |
| GET    | `/deliveries/{deliveryId}`      | scoped by role       |
| POST   | `/deliveries/{deliveryId}/confirm` | shelter (own)     |
| GET    | `/volunteers`                   | admin                |
| GET    | `/dashboard/summary`            | all (role scoped)    |

The API prefix is `/v1`. So the frontend base URL is
`https://<api-id>.execute-api.<region>.amazonaws.com/v1`.

### Response shape

Success:

```json
{ "data": {}, "meta": { "nextCursor": "..." }, "requestId": "..." }
```

Error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is not valid.",
    "details": [{ "field": "quantity", "message": "Input should be >= 1" }]
  },
  "requestId": "..."
}
```

Codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
`METHOD_NOT_ALLOWED`, `TASK_ALREADY_CLAIMED`, `INSUFFICIENT_INVENTORY`,
`REQUEST_NOT_PENDING`, `INTERNAL_ERROR`.

## Authentication

Amazon Cognito handles sign-up, email verification, sign-in and password reset.
The frontend uses AWS Amplify Auth. The API trusts no role from the browser.

Request flow:

1. The browser signs in and receives ID and access tokens.
2. The client sends a token in the `Authorization` header. It sends the raw
token, with no `Bearer` prefix, because the REST API authorizer reads the
header value as the token.
3. API Gateway validates the JWT signature with the user pool keys, plus the
issuer, the audience and the expiry. A bad token never reaches Lambda.
4. The handler reads claims from `requestContext.authorizer.claims`, then
resolves the role from `cognito:groups`.
5. Lambda checks the token again (`token_use`, `iss`, `aud`/`client_id`, `exp`)
and each route checks the role. An expired token returns 401
`SESSION_EXPIRED`.

Roles come from Cognito groups: `admin`, `donor`, `volunteer`, `shelter`.
A new account has no group, so it gets 403 until an administrator adds it.
The `custom:role` attribute that sign-up writes is a request only.
`ALLOW_CUSTOM_ROLE_CLAIM` is `false`, so Lambda ignores it. If Lambda trusted
that attribute, any user could claim the admin role at sign-up.

Assign a role after a user signs up:

```bash
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username maya@example.test \
  --group-name donor
```

Link a shelter coordinator to a shelter:

```bash
aws cognito-idp admin-update-user-attributes \
  --user-pool-id <UserPoolId> \
  --username maya@example.test \
  --user-attributes Name=custom:shelterId,Value=shelter-01
```

Local runs keep the `x-dev-user-*` header identity. It maps the header role to
a group claim, so the local path matches the hosted path.

## Safety rules in the storage layer

- Task claim: `#status = :available AND attribute_not_exists(claimedBy)`.
  Two volunteers cannot both claim a task.
- Inventory reserve: `available >= :quantity`. Stock cannot be oversold.
- Request approval: one `transact_write_items` sets the request to `approved`
  and moves stock from `available` to `reserved`. If either condition fails,
  nothing is written.
- Pagination cursors are signed only by the data key, not by a user. Every
  query is scoped first by role in the service layer.

## Local setup

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env          # then edit the values
set -a && source .env && set +a
.venv/bin/python -m pytest
```

`python3.12` is the interpreter. The system `python3` may be older.

### Run the API locally

```bash
set -a && source .env && set +a
./scripts/dev_server.py --port 8080
```

```bash
curl -s http://127.0.0.1:8080/v1/dashboard/summary \
  -H 'x-dev-user-role: admin' -H 'x-dev-user-id: admin-1' | jq

curl -s -X POST http://127.0.0.1:8080/v1/donations \
  -H 'content-type: application/json' \
  -H 'x-dev-user-role: donor' -H 'x-dev-user-id: donor-1' \
  -H 'x-dev-user-name: Maya Chen' \
  -d '{"category":"blanket","quantity":4,"condition":"new","collectionCenterId":"center-1","notes":""}' | jq
```

Seed demo rows with DynamoDB Local:

```bash
DYNAMODB_ENDPOINT_URL=http://127.0.0.1:8000 ./scripts/seed_local.py
```

## Environment variables

| Name                       | Purpose                                              |
| -------------------------- | ---------------------------------------------------- |
| `ENVIRONMENT`              | `local`, `test`, `dev`, `staging`, `prod`            |
| `LOG_LEVEL`                | `INFO` by default                                    |
| `AWS_REGION`               | Region for boto3                                     |
| `DYNAMODB_ENDPOINT_URL`    | Optional. DynamoDB Local endpoint                    |
| `TABLE_*`                  | Table names (donations, shelters, requests, ...)     |
| `CORS_ALLOW_ORIGIN`        | Allowed browser origin                               |
| `ALLOW_DEV_AUTH`           | Local only. Header identity. SAM sets `false`        |
| `IMAGES_BUCKET`            | Private S3 bucket for donation photos. Empty means 503 |
| `UPLOAD_EXPIRY_SECONDS`    | Presigned URL lifetime, default 300                  |
| `MAX_UPLOAD_BYTES`         | Largest image, default 5242880 (5 MB)                |

Never put access keys in `.env`, in the frontend, or in git.

## Tests

```bash
.venv/bin/python -m pytest
```

The suite mocks DynamoDB. It covers auth and role checks, request validation,
donation scoping, approval conflicts and short stock, duplicate task claims,
scoped dashboards, and the SAM template routes and indexes.

## Deploy

The template is ready, but nothing is deployed. A deploy creates real AWS
resources and costs money. Run it only with clear approval. Full setup and
deploy steps are in `../AWS_SETUP.md` and `../DEPLOYMENT.md`:

```bash
sam validate
sam build
sam deploy --guided
```

### Install the SAM CLI on macOS

```bash
brew tap aws/tap
brew install aws-sam-cli
sam --version
```

Then check the template without a deploy:

```bash
cd backend
sam validate --lint
```

Then copy the `ApiBaseUrl`, `UserPoolId` and `UserPoolClientId` outputs into
your frontend configuration. Use `NEXT_PUBLIC_USE_MOCK_DATA=false` for a real
deployment. A production build without Cognito and the API refuses to serve
demo data.

`sam validate`, `sam build` and the full test suites run locally. No deploy has
been made from this repository.
