# AWS setup for Blanket Run

One-time setup for a new AWS account or a new region.

Nothing in this guide is done yet. No AWS resource exists for this project.

## 1. What you need

| Item | Why | Check |
| --- | --- | --- |
| AWS account | Owns the stack | `aws sts get-caller-identity` |
| Deploy permission | Create tables, Lambda, API, Cognito, logs | IAM policy below |
| Region | Pick one, for example `us-east-1` | Use the same region everywhere |
| AWS CLI v2 | Deploy and inspect | `aws --version` |
| SAM CLI | Build and deploy | `sam --version` |
| Node.js 20 or later | Frontend build | `node --version` |
| Python 3.12 | Backend tests | `python3.12 --version` |
| Docker (optional) | `sam build --use-container` | `docker info` |

Node 20, Python 3.12 and Docker are already on this machine. The Docker daemon
is not running.

## 2. Install the SAM CLI on macOS

```bash
brew tap aws/tap
brew install aws-sam-cli
sam --version
```

A local install also works when Homebrew is not available:

```bash
python3.12 -m venv /tmp/br-sam-venv
/tmp/br-sam-venv/bin/pip install aws-sam-cli
/tmp/br-sam-venv/bin/sam --version
```

The second form is how the template was validated during development. It is
temporary and does not change the system.

Turn off telemetry if you want:

```bash
export SAM_CLI_TELEMETRY=0
```

## 3. Sign in without long-lived keys

Use a profile or SSO. Do not put access keys in `.env`, in the repository or in
the frontend.

```bash
aws configure sso
export AWS_PROFILE=<profile-name>
aws sts get-caller-identity
```

The deploy role needs, at minimum:

- `cloudformation:*` on the stack
- `iam:*Role`, `iam:*Policy`, `iam:PassRole` for the function roles
- `lambda:*`, `apigateway:*`, `dynamodb:*`, `cognito-idp:*`, `logs:*`
- `s3:*` on the SAM artifact bucket (or let `sam deploy --guided` create it)

For a first run, an administrator account is simpler. Tighten the deploy role
after the stack works.

## 4. Before the first deploy

1. Backend checks pass:

   ```bash
   cd backend
   .venv/bin/python -m pytest
   sam validate --lint
   ```

2. Frontend checks pass:

   ```bash
   cd frontend
   npm test
   npm run typecheck
   npm run build
   ```

3. Choose the browser origin. It must be one exact origin, with no trailing
   slash, for example `https://blanket-run.example.org`. For local testing,
   `http://localhost:3000`.

4. Choose a stack name and an environment name: `dev`, `staging` or `prod`.

## 5. Email for Cognito

The pool uses the Cognito default sender. That sender is fine for tests. It
has a daily quota and a generic From address.

For real users, add an Amazon SES verified domain and set
`EmailConfiguration` on the user pool. This step needs DNS records and a
verified identity. It is not in the template yet.

## 6. First deploy

This creates real resources and costs money. Run it only with approval. The
full sequence is in `DEPLOYMENT.md`.

```bash
cd backend
sam validate --lint
sam build
sam deploy --guided \
  --stack-name blanket-run-dev \
  --parameter-overrides EnvironmentName=dev CorsAllowOrigin=http://localhost:3000 \
  --capabilities CAPABILITY_IAM
```

Write down the stack outputs. They are needed for the frontend and for user
setup.

## 7. Create the first administrator

Groups are the only source of a role. A new account has no group, so it cannot
open a dashboard. The first administrator must be added by hand.

```bash
POOL=<UserPoolId>

# Create the account, then set a permanent password.
aws cognito-idp admin-create-user \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --user-attributes Name=email,Value=admin@example.org Name=email_verified,Value=true Name=name,Value="Admin"

aws cognito-idp admin-set-user-password \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --password '<strong-password>' \
  --permanent

aws cognito-idp admin-add-user-to-group \
  --user-pool-id "$POOL" \
  --username admin@example.org \
  --group-name admin
```

Then, for each other user, add the group `donor`, `volunteer` or `shelter`.

Shelter coordinators also need a shelter link, set only by an administrator:

```bash
aws cognito-idp admin-update-user-attributes \
  --user-pool-id "$POOL" \
  --username coordinator@example.org \
  --user-attributes Name=custom:shelterId,Value=shelter-01
```

The user must sign in again to get a new token with the changed claims.

## 8. Seed demo data (optional)

Seeding writes rows to the deployed tables. Use it only for a demo stack.

```bash
cd backend
set -a && source .env && set +a
DYNAMODB_ENDPOINT_URL= ./scripts/seed_local.py
```

Set the `TABLE_*` values to the physical table names from the stack outputs
first. The template does not fix table names. CloudFormation generates them.

## 9. Connect the frontend

In `frontend/.env.local` (or the hosting build settings):

```bash
NEXT_PUBLIC_AWS_REGION=<region>
NEXT_PUBLIC_COGNITO_USER_POOL_ID=<UserPoolId>
NEXT_PUBLIC_COGNITO_CLIENT_ID=<UserPoolClientId>
NEXT_PUBLIC_API_BASE_URL=<ApiBaseUrl>
NEXT_PUBLIC_USE_MOCK_DATA=false
```

These values are read at build time. Set them before `npm run build`.

## 10. Costs to expect

Small demo traffic:

- Lambda: usually free tier.
- API Gateway: about $3.50 per million requests.
- DynamoDB on-demand: pennies at demo volume.
- Cognito: free for the first 10,000 monthly active users (email sign-in).
- CloudWatch Logs: small, with 14 day retention.

No resource is created by this repository until you deploy.
