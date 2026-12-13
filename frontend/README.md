# Blanket Run — Frontend

Winter relief coordination platform. It connects donors, collection centers,
volunteers, shelters and relief administrators so winter donations reach the
shelters that need them.

> Every blanket has a destination. Every delivery makes a difference.

This is the first phase: a complete, responsive frontend with local mock data.
No AWS resources are required and no cloud credentials are used.

---

## Tech stack

- Next.js 15 (App Router) + React 19
- TypeScript, strict mode
- Tailwind CSS 3
- Lucide React icons
- Local mock services that return Promises, so the UI already handles loading and error states

## Run locally

Requires Node.js 20 or later.

```bash
cd frontend
npm install
npm run dev
```

Open the URL that Next.js prints (default `http://localhost:3000`).

Production check:

```bash
npm run build
npm run start
```

Type check:

```bash
npm run typecheck
```

## Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page: hero, how it works, platform benefits, sample impact data, role sections |
| `/login` | Sign-in screen with demo role access |
| `/register` | Donor, volunteer or shelter registration form |
| `/admin` | Operations overview: metrics, trend chart, recent donations, critical requests, delivery activity, AI panel |
| `/admin/donations` | Full donation register with status filters and search |
| `/admin/inventory` | Stock by item and collection center |
| `/admin/shelters` | Partner shelter cards with occupancy and urgency |
| `/admin/requests` | Shelter requests with approval action |
| `/admin/volunteers` | Volunteer roster |
| `/admin/deliveries` | Delivery route log with status filters |
| `/admin/analytics` | Impact analytics and regional performance |
| `/admin/settings` | Organization profile, alerts, roles, integration status |
| `/donor` | Register a donation, track status, history, collection centers |
| `/volunteer` | Available tasks, claim action, claimed tasks, pickup points |
| `/shelter` | Shelter overview, request form, allocations, confirm receipt |
| `/ai-allocation` | Simulated allocation review with match scores and reasoning |

All navigation is functional. The header has a role switcher for demo review.

## Project structure

```
frontend/
  src/
    app/              Routes and pages (App Router)
    components/
      layout/         Sidebar, Header, DashboardShell, Logo, site navbar/footer
      dashboard/      DashboardCard, DataTable, SectionCard, charts, cards
      ui/             PrimaryButton, StatusBadge, EmptyState, LoadingState, ConfirmationDialog, Toggle
      forms/          DonationForm, RequestForm, LoginForm, RegisterForm
    services/         Mock API layer (one module per domain)
    hooks/            useMockQuery
    lib/              formatting, status labels, navigation config
    types/            Shared TypeScript types
    data/             Demo datasets
```

Shared layout for the dashboard routes lives in `app/*/layout.tsx`.
Pages never fetch directly: they call a service, and the service is the only
place that will change when the backend arrives.

## Demo data

All names, shelters, inventory counts and impact numbers are sample data.
The UI labels them as such in page headers, footers and in the AI view.
New donations and requests created in the UI are kept in memory and disappear
on a reload.

## Connect the backend

Services use the demo stores by default. To call the Python API in
`../backend`, set these values in `frontend/.env.local`:

```bash
NEXT_PUBLIC_API_BASE_URL=https://abc123.execute-api.us-east-1.amazonaws.com/v1
NEXT_PUBLIC_USE_MOCK_DATA=false
```

`NEXT_PUBLIC_API_BASE_URL` must include the `/v1` stage.

When `NEXT_PUBLIC_USE_MOCK_DATA` is `true` or the base URL is empty, the app
stays on the demo data. The AI allocation and analytics views are still local
only.

## Authentication

Sign-in uses Amazon Cognito through AWS Amplify Auth. Add the SAM stack outputs
to `frontend/.env.local`:

```bash
NEXT_PUBLIC_AWS_REGION=us-east-1
NEXT_PUBLIC_COGNITO_USER_POOL_ID=us-east-1_AbCdEf123
NEXT_PUBLIC_COGNITO_CLIENT_ID=1a2b3c4d5e6f7g8h9i0j
NEXT_PUBLIC_API_BASE_URL=https://abc123.execute-api.us-east-1.amazonaws.com/v1
NEXT_PUBLIC_USE_MOCK_DATA=false
```

- With no Cognito values, the app stays in demo mode and the dashboards stay
  open for review.
- With the values, every dashboard needs a session. The role comes from the
  `cognito:groups` claim in the token, never from the page.
- A new account has no group, so the app shows a "role is not assigned"
  message until an administrator adds the group in Cognito.
- The API client sends the ID token as the `Authorization` header value, with
  no `Bearer` prefix. It never sends a token to another host.
- A 401 response clears the session and returns to `/login`.

The auth code is in `src/lib/auth` (Cognito calls, claims, errors),
`src/components/auth` (session provider, route guard), and
`src/services/apiClient.ts`.

Run the frontend tests:

```bash
npm test
```

## Role rules modelled in the UI

- Admin sees the full operation.
- Donor sees only their own donations (`listDonationsByDonor`).
- Volunteer sees open tasks and tasks claimed by them.
- Shelter sees only its own shelter, requests and allocations.
- Sheltered users never see another shelter's records.

These rules are shown in the interface, and each dashboard layout checks the
signed-in role before it renders. The server enforces the same rules again, so
the frontend guard is only a convenience.

## What is not built yet

Sign-in works only after the Cognito user pool exists. Without the Cognito
environment values the app stays in demo mode, with open dashboards and sample
data. Do not deploy the demo mode to the public.

The backend foundation is in `../backend` (SAM template, Lambda handlers,
DynamoDB access, Cognito authorizer, tests). It is not deployed yet.

Pending AWS work:

- A Cognito sign-in flow in this frontend, to fill the token used by the services
- Amazon S3 presigned uploads for donation photographs (the upload field is UI only)
- Amazon Bedrock prompt and response contract for allocation recommendations
- Amazon SNS notifications for critical requests and delivery updates
- AWS Amplify hosting and CI/CD, plus AWS SAM for infrastructure
- Server-side authorization, audit logging and pagination
- Automated tests for services and critical UI flows

## Notes

- Brand colours: navy `#142B45`, winter blue `#477DA8`, accent orange `#F2A65A`, canvas `#F7F9FC`.
- Font stack starts with Inter, then falls back to the system sans-serif.
- Charts are hand-built SVG, so no chart dependency is required.
- The trend chart series can be toggled and shows values on hover.
- Dialogs close on Escape or backdrop click, and focus the confirm action.
- Reduced-motion preferences are respected in `globals.css`.
