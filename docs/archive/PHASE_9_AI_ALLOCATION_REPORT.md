# Phase 9: Intelligent Donation Allocation Engine

## Summary

Phase 9 adds a deterministic, explainable allocation engine for Blanket Run. The engine ranks pending shelter requests against available inventory, recommends safe partial allocations, and stores recommendations without changing stock. Inventory is reserved only when an administrator approves a recommendation, using a transactional update. A local explanation provider produces human-readable reasons without calling an external LLM or Bedrock.

## Architecture

- `backend/src/services/allocations.py`
  - `AllocationEngine`: pure scoring and constraint logic.
  - `AllocationService`: admin workflow, persistence, approval, and rejection.
- `backend/src/services/ai_allocation.py`
  - `ExplanationProvider` protocol.
  - `LocalExplanationProvider`: deterministic explanations.
  - `LocalAllocationProvider`: compatibility adapter from Phase 8.
- `backend/src/repositories/recommendations.py`
  - `RecommendationRepository`: DynamoDB persistence and transactional approval.
- `backend/src/handlers/allocations.py`
  - HTTP routes for generation, listing, inspection, approval, and rejection.
- `backend/src/models/schemas.py`
  - Validated allocation recommendation and scoring models.
- Frontend
  - `frontend/src/services/aiAllocation.ts`: live API integration with mock fallback.
  - `frontend/src/app/ai-allocation/page.tsx`: generation, ranking, approval, rejection, and scoring display.
  - `frontend/src/components/dashboard/AIRecommendationCard.tsx`: explanation, warnings, and missing-data display.

## Algorithm and Scoring Formula

The engine evaluates only pending requests. Hard constraints exclude unavailable stock, incompatible item types, cancelled or rejected requests, and quantities above the remaining request quantity. Existing reservations reduce the available stock used for planning.

Initial weights:

- Urgency: 35%
- Supply shortage: 25%
- Waiting time: 15%
- Beneficiary impact: 15%
- Geographic feasibility: 10%

Raw factors:

- Urgency: critical 1.0, high 0.75, medium 0.5, low 0.25.
- Supply shortage: requested units divided by available units for the same item type, capped at 1.0.
- Waiting time: normalized age of the request across the current batch.
- Beneficiary impact: shelter occupants divided by the maximum occupants in the batch.
- Geographic feasibility: derived from shelter and collection-center coordinates when both are valid.

When a factor cannot be calculated, it is omitted and the remaining weights are renormalized. Missing data is reported in `missingInformation`. The final score is 0 to 100.

Priority categories:

- 85 and above: critical
- 70 to 84: high
- 40 to 69: medium
- Below 40: low

Partial fulfilment is supported. If stock is insufficient, the recommendation quantity is reduced and `unfulfilledQuantity` is reported.

## Database Changes

A new DynamoDB table stores recommendations:

- Table name: `blanket-run-allocations` by default.
- Partition key: `recommendationId`.
- Fields include request, shelter, item, quantity, score, breakdown, explanation, warnings, missing data, status, timestamps, and approval details.

The requests table now tracks `allocatedQuantity` for partial or full reservation totals. Local table creation was updated in `backend/scripts/create_local_tables.py`.

## API Endpoints

All endpoints require the admin role.

- `POST /allocations/generate`
  - Generates pending recommendations without changing inventory.
- `GET /allocations`
  - Lists recommendations, with optional `status` and `shelterId` filters.
- `GET /allocations/{recommendationId}`
  - Returns one recommendation.
- `POST /allocations/{recommendationId}/approve`
  - Optional `quantity` for an adjusted approval. Reserves inventory transactionally.
- `POST /allocations/{recommendationId}/reject`
  - Requires a `reason`.

## Admin UI Changes

The AI allocation page now supports:

- Generating recommendations from live data.
- Pending, approved, and rejected recommendation lists.
- Priority score and category indicators.
- Scoring breakdown and omitted factors.
- Explanation, warnings, and missing-data notes.
- Adjustable approval quantity.
- Rejection with a reason.
- Loading, empty, and error states through the existing query hook.

## Demo Data

The local seed now includes:

- 5 shelters.
- 4 collection centers.
- 12 inventory rows.
- 8 pending shelter requests with mixed urgency and item types.
- Limited inventory to demonstrate prioritization and partial allocation.

All data is simulated.

## Testing

Backend tests added in `backend/tests/test_allocations.py` cover:

- Urgent requests ranking above less urgent requests.
- Insufficient inventory and partial fulfilment.
- Multiple shelters competing for limited stock.
- Different item types.
- Missing coordinates.
- Missing beneficiary information.
- Cancelled requests.
- Duplicate recommendation prevention.
- Concurrent approval attempts.
- Inventory reservation correctness.
- Approval, rejection, and adjusted quantity.
- Admin-only permissions.
- Explanation accuracy.
- Deterministic output for identical input.

Full regression results:

- Backend pytest: 122 passed.
- Frontend Vitest: 69 passed.
- TypeScript typecheck: passed.
- Frontend production build: passed.

## Known Limitations

- Geographic distance is only used when valid coordinates exist for both the shelter and a collection center.
- Beneficiary impact uses shelter occupants when available.
- Waiting time uses request creation dates.
- Concurrency safety depends on DynamoDB conditional and transactional writes.
- The local explanation provider is deterministic and does not call an external model.

## Future Bedrock Integration Plan

On December 17, implement a Bedrock-backed `ExplanationProvider` that receives the already computed recommendation and context. The scoring engine and hard constraints remain independent and continue to produce the deterministic score, quantity, and constraints. Bedrock should only improve the wording of explanations and must not invent IDs, quantities, or inventory figures.
PY