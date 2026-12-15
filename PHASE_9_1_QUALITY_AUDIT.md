# Phase 9.1 Quality Audit

## Scope

Read-only architecture and integration audit of the Phase 9 allocation engine. The audit covered backend scoring, constraints, repository transactions, API handlers, frontend allocation review, and local AI explanations. Critical issues found during the audit were fixed with regression checks.

## Architecture Review

- The scoring engine is deterministic and independent of the explanation provider.
- Hard constraints exclude non-pending requests, cancelled requests, incompatible item types, and insufficient stock.
- Recommendations do not change inventory during generation.
- Inventory is reserved only through a transactional approval.
- The API is admin-only.
- The local explanation provider only explains computed output.
- DynamoDB Local and local file storage remain the only storage used.

## Critical Scenario Results

A. Two shelters compete for 100 blankets: passed. The engine ranks requests and allocates stock in priority order.

B. Shelter A requests 80 blankets and Shelter B requests 60 blankets: passed. Total allocation does not exceed available stock.

C. Admin approves Shelter A, then Shelter B uses a stale recommendation: passed. The transaction fails with `INSUFFICIENT_INVENTORY`.

D. Two admins approve the same recommendation at the same time: passed. The second request fails with `RECOMMENDATION_NOT_PENDING`.

E. Inventory changes after generation and before approval: passed. Approval fails when stock is no longer sufficient.

F. A shelter user tries to read another shelter's recommendation: passed. Non-admin users receive `FORBIDDEN`.

G. A non-admin tries to approve an allocation: passed. The request is rejected with `FORBIDDEN`.

H. Admin adjusts the recommended quantity before approval: passed. The adjusted quantity is reserved and reported.

## Frontend Behavior

Verified with the local backend:

- Generate recommendations: works.
- Ranking and score display: works after the card fix.
- Recommendation details: explanation, reasons, warnings, and missing data display correctly.
- Quantity adjustment: works.
- Approve and reject: works.
- Persistent status after refresh: works after reload changes.
- Error handling: approval and rejection failures now show a message.

## Data Integrity

- Inventory changes only after successful approval.
- Approval and stock reservation are atomic through `transact_write_items`.
- Repeated approval is not idempotent by design; it returns `RECOMMENDATION_NOT_PENDING`.
- Rejected recommendations never reserve stock.
- Recommendation history persists in DynamoDB Local.

## Fixes Made During Audit

1. `frontend/src/components/dashboard/AIRecommendationCard.tsx`
   - Use `priorityScore` for the match ring.
   - Use `approvedQuantity`, then `recommendedQuantity`, then `quantity` for the displayed quantity.

2. `frontend/src/app/admin/page.tsx`
   - Use the same quantity and score fallbacks.

3. `frontend/src/types/index.ts`
   - Make `quantity` and `matchScore` optional.
   - Add optional `approvedQuantity`.

4. `backend/src/models/schemas.py`
   - Add `approved_quantity` to `AllocationRecommendationOut`.

5. `backend/src/services/allocations.py`
   - Read and return `approvedQuantity` in both output converters.

6. `frontend/src/app/ai-allocation/page.tsx`
   - Reload data after generate, approve, and reject.
   - Clear local override state after reload.
   - Show an error message when an action fails.

## Test Results

- Backend pytest: 122 passed.
- Frontend Vitest: 69 passed.
- TypeScript typecheck: passed.
- Frontend production build: passed.

## Remaining Limitations

- The allocation engine selects the center with the most remaining stock, not always the closest center.
- Request status becomes approved even when only part of the requested quantity is allocated.
- Duplicate recommendations can be created if two administrators generate recommendations at the same time.
- The SAM template still does not define the allocations table or routes; no AWS deployment or template change was made in this audit.
- The local explanation provider is deterministic and does not call an external model.

## Git Diff Summary

Tracked changes: 14 files changed, 487 insertions and 141 deletions. New untracked files: `PHASE_9_AI_ALLOCATION_REPORT.md`, `PHASE_9_1_QUALITY_AUDIT.md`, `backend/src/handlers/allocations.py`, `backend/src/repositories/recommendations.py`, `backend/src/services/allocations.py`, and `backend/tests/test_allocations.py`.

No Git commit was created. No deployment, AWS, Bedrock, or Cognito action was performed.
PY