# Phase 8 — Core Application Workflows (Local-First)

Date: December 13, 2026  
Mode: Local development only. No AWS resources, IAM, or deployments were created.

## 1. Summary

All four portals can now run against a persistent local database and a local file store:

- Donor: create donations, upload and preview photos, track status, view history.
- Shelter: create requests, track approval, confirm receipt.
- Admin: review donations, manage inventory and requests, assign/track deliveries, view stats.
- Volunteer: claim tasks, mark pickup and delivery, upload proof, view history.

The backend keeps using DynamoDB and the existing service/repository architecture. AWS adapters remain untouched.

## 2. Features completed

- Local file storage adapter: `backend/src/repositories/local_storage.py`
  - Implements the same interface as the S3 adapter.
  - Stores files under `.local/storage`.
  - Upload and read URLs point at the local dev server.
- Storage selection in `UploadService`: uses S3 when `IMAGES_BUCKET` is set, otherwise local storage.
- Local dev server serves `/files/...` with PUT and GET handling.
- Local notification provider: `backend/src/services/notifications.py` (logs only).
- Local AI allocation provider: `backend/src/services/ai_allocation.py` (returns no recommendations until Bedrock is added).
- Configuration additions: `STORAGE_BACKEND`, `LOCAL_STORAGE_DIR`, `LOCAL_STORAGE_BASE_URL`.
- Persistent local database setup:
  - DynamoDB Local running in Docker on port 8001.
  - `backend/scripts/create_local_tables.py` creates all eight tables and indexes.
  - `backend/scripts/seed_local.py` seeds centers, shelters, inventory, tasks, volunteers.
  - `seed_local.py` fixed to serialize floats as `Decimal`.
  - Seed tasks now include `shelterId` so delivery records can be created.
- Frontend local integration:
  - `frontend/.env.local` points at the local API and disables mock mode.
  - `frontend/src/services/apiClient.ts` sends `x-dev-user-*` headers in local dev mode.
  - Dev identity is chosen from the current route so all portals can call the local backend.
- Manual end-to-end checks passed for donor, shelter, admin, and volunteer flows.

## 3. Features still incomplete

- Request rejection workflow: no reject endpoint; only approve and receive exist.
- Donation approval does not automatically increase inventory; donations and inventory remain separate.
- No cancellation endpoints for tasks or deliveries.
- No persistent audit/activity history table; audit data exists only in request logs.
- AI allocation provider is a local stub; Bedrock integration is postponed to December 17.
- Notification provider is local-only and writes to stdout; no email or SNS.
- Volunteer delivery proof upload uses the same local storage path, but no dedicated proof metadata workflow exists.
- Dev auth is local-only and not suitable for production.

## 4. Database changes

- No DynamoDB schema changes were made.
- Local database is DynamoDB Local with the same eight tables and global secondary indexes as the SAM template.
- Added helper script `backend/scripts/create_local_tables.py`.
- Updated seed script `backend/scripts/seed_local.py`:
  - Float values are converted to `Decimal`.
  - Task seed rows include `shelterId`.
- Data is persisted under `.local/dynamodb`.

## 5. API changes

- No AWS API Gateway or Lambda changes.
- Local dev server now handles:
  - `PUT /v1/files/{key}`
  - `GET /v1/files/{key}`
- Existing dev auth headers remain the local identity mechanism:
  - `x-dev-user-id`
  - `x-dev-user-role`
  - `x-dev-user-name`
  - `x-dev-shelter-id`
- Frontend local dev mode now sends those headers based on the active portal route.

## 6. Test results

- Backend: `pytest` — 106 passed.
- Frontend: Vitest — 69 passed.
- TypeScript typecheck — passed.
- Next.js production build — passed (19 routes).
- Manual local workflow checks:
  - Donor donation creation and local photo upload/confirm — passed.
  - Shelter request create/approve/receive — passed.
  - Volunteer task claim, pickup, delivery, delivery record — passed.
  - Admin dashboard summary — passed.

## 7. Known issues

- DynamoDB Local uses port 8001 because port 8000 is occupied by Docker Desktop on this machine.
- Docker Desktop must be running for the local database.
- Local dev auth headers are insecure and must never be enabled in production.
- `.env.local` files are machine-specific and should not be committed.
- Dev auth identity is route-based, so a single browser session cannot switch users dynamically.
- Inventory is not automatically increased when a donation is approved.
- No request rejection or task cancellation workflow exists yet.
- AI allocation returns no recommendations until Bedrock is connected.
- No persistent audit history beyond application logs.
