# Phase 13: Hackathon Demo Readiness

## Summary

Prepared Blanket Run for a local three-minute hackathon demo. Added deterministic seed data, a safe local reset script, and demo presentation documents.

## Demo dataset

- 5 shelters.
- 5 donors represented in donation records.
- 5 volunteers.
- 10 donation records.
- 8 shelter requests.
- Multiple inventory categories.
- Mixed urgency levels.
- Fulfilled and pending requests.
- Delivery records with timestamps.

## Demo controls

- `backend/scripts/reset_demo.py` clears local demo tables and reseeds deterministic data.
- Reset only runs against local endpoints (127.0.0.1 or localhost).

## New files

- backend/scripts/reset_demo.py
- DEMO_SCRIPT.md
- DEMO_SCENARIO.md
- PHASE_13_DEMO_READINESS_REPORT.md

## Modified files

- backend/scripts/seed_local.py

## Verification

- Backend tests: 175 passed.
- Frontend tests: 69 passed.
- TypeScript typecheck: passed.
- Frontend production build: passed.

## Remaining limitations

- Demo data is simulated and clearly labeled.
- No AWS, Bedrock, deployment, or external service integration was added.