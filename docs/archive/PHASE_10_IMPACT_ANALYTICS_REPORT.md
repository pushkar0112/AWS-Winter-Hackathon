# Phase 10: Impact Analytics and Operational Intelligence

## Summary

Phase 10 adds a role-scoped impact analytics system to the local-first Blanket Run
application. The backend aggregates metrics from existing donation, request,
inventory, delivery, shelter and task records. The frontend analytics dashboard
now consumes the live `/analytics` endpoint with date-range controls, charts and
empty or loading states. Geographic analytics are shown only when valid
coordinates exist.

No AWS, Bedrock, IAM, Cognito, S3 or deployment changes were made.

## Architecture

- `backend/src/services/analytics.py` - `AnalyticsService` builds role-scoped reports.
- `backend/src/handlers/analytics.py` - `GET /analytics` route, all roles.
- `backend/src/models/schemas.py` - analytics response models.
- `frontend/src/services/analytics.ts` - live API integration with mock fallback.
- `frontend/src/app/admin/analytics/page.tsx` - analytics dashboard UI.
- `backend/tests/test_analytics.py` - analytics tests.

Data sources:
- Donations repository.
- Requests repository.
- Inventory repository.
- Deliveries repository.
- Shelters repository.
- Tasks repository.

## Metric definitions

- Total donations: count of non-cancelled donation records in the selected range.
- Total donated quantity: sum of quantities of non-cancelled donations in range.
- Donated by item type: quantity sum grouped by category, excluding cancelled donations.
- Total distributed quantity: sum of `distributed` across inventory rows.
- Available inventory: sum of `available` across inventory rows.
- Reserved inventory: sum of `reserved` across inventory rows.
- Total shelter requests: count of request records in range.
- Pending, approved, rejected, fulfilled requests: counts by status in range.
- Unique shelters supported: distinct shelter ids with fulfilled requests or delivered deliveries in range.
- Completed deliveries: count of deliveries with status `delivered` in range.
- Delivery success rate: delivered deliveries divided by all deliveries in range, as a percentage.
- Average donation-to-delivery days: average days between a delivered donation's creation date and the earliest matching delivered delivery to the same shelter in range.
- Verified beneficiaries reached: sum of occupants for distinct shelters that received supplies in range.

Time ranges:
- `today`, `7d`, `30d`, `90d`, or `custom` with `start` and `end` ISO dates.

Role scoping:
- Admin: organization-wide metrics.
- Donor: only the caller's donations.
- Shelter: only the caller's shelter requests and deliveries.
- Volunteer: only deliveries assigned to the caller.

## API

`GET /analytics?range=<preset>&start=<date>&end=<date>`

- Roles: admin, donor, shelter, volunteer.
- Response: `AnalyticsReportOut`.

## UI

- Range selector: today, 7, 30, 90 days, custom range.
- Metric cards for donations, distributed items, delivery success, requests, shelters and beneficiaries.
- Bar charts for donations over time, donations by category, request statuses, urgency, shelter rankings and delivery performance.
- Inventory breakdown table.
- Geographic section lists shelter points when coordinates exist, otherwise shows an unavailable-data state.
- Loading and empty states are included.

## Tests

- `backend/tests/test_analytics.py`: 16 tests covering cancelled exclusion, date filtering, invalid ranges, distinct shelter counts, delivery performance, inventory totals, donor and shelter scoping, volunteer scoping, missing coordinates, geo availability, urgency distribution, custom range and role-specific output.
- Backend suite: 138 passed.
- Frontend suite: 69 passed.
- TypeScript typecheck passed.
- Frontend production build passed.

## Known limitations

- Geographic analytics use stored shelter coordinates only; no map tile provider is used.
- Inventory is a point-in-time snapshot and is not filtered by the selected date range.
- Average donation-to-delivery time is estimated by matching delivered donations to deliveries by shelter name.
- Delivery item quantities are parsed from the delivery `items` text when task quantities are unavailable.
- Beneficiary counts use shelter occupancy values, which are manually maintained.

## Modified files

- `backend/src/models/schemas.py`
- `backend/src/services/analytics.py`
- `backend/src/handlers/analytics.py`
- `backend/scripts/dev_server.py`
- `frontend/src/types/index.ts`
- `frontend/src/services/analytics.ts`
- `frontend/src/app/admin/analytics/page.tsx`

## New files

- `backend/tests/test_analytics.py`
- `PHASE_10_IMPACT_ANALYTICS_REPORT.md`
