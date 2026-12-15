# Phase 11: Notification and Activity Management System

## Architecture

Phase 11 adds an event-driven notification center and persistent activity timeline
on top of the existing local-first architecture. Services emit events when domain
actions occur. The `NotificationService` stores notifications and activity records
through repository interfaces and calls the existing `LocalNotificationProvider`.

New backend pieces:
- `backend/src/services/notification_service.py`
- `backend/src/repositories/notifications.py`
- `backend/src/handlers/notifications.py`

New frontend pieces:
- `frontend/src/services/notifications.ts`
- `frontend/src/app/admin/notifications/page.tsx`

## Events and recipients

Notifications are generated for:
- Donation submitted -> admins.
- Donation status changed -> donor and admins.
- Shelter request submitted -> admins.
- Shelter request approved -> shelter and admins.
- Receipt confirmed -> shelter and admins.
- Allocation approved or rejected -> shelter and admins.
- Delivery claimed, picked up, completed -> volunteer, admins and receiving shelter.

Each notification is scoped by recipient id. Admins share the `admin` recipient.

## API endpoints

- `GET /notifications`
- `GET /notifications/unread-count`
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`
- `GET /notifications/preferences`
- `PUT /notifications/preferences`
- `GET /activity`

## UI changes

- Added a notification center page at `/admin/notifications`.
- Added navigation entry for notifications.
- Supports unread count, read/unread status, mark as read, mark all as read and
  empty/loading/error states.

## Data model changes

- `blanket-run-notifications`: notificationId, recipientId, category, title,
  message, severity, read, createdAt, relatedType, relatedId, idempotencyKey,
  critical.
- `blanket-run-activity`: activityId, createdAt, actorId, actorName, actorRole,
  action, entityType, entityId, summary, donorId, shelterId, volunteerId,
  fromStatus, toStatus, idempotencyKey.
- `blanket-run-notification-preferences`: userId, categories, updatedAt.

## Idempotency and preferences

- Repeated event processing uses idempotency keys and does not create duplicates.
- Users can configure enabled categories.
- Critical security and operational audit notifications cannot be disabled.

## Tests

- `backend/tests/test_notifications.py`: 14 tests.
- Backend suite: 151 passed.
- Frontend suite: 69 passed.
- TypeScript typecheck: passed.
- Frontend production build: passed.

## Known limitations

- Email, SMS and SNS are not integrated.
- Notification preferences are stored per local user id.
- Activity timelines are filtered in application code after scanning records.
- No real-time push or websocket delivery is implemented.

## Modified files

- `backend/src/common/config.py`
- `backend/src/repositories/notifications.py`
- `backend/src/services/notification_service.py`
- `backend/src/handlers/notifications.py`
- `backend/src/handlers/donations.py`
- `backend/src/handlers/requests.py`
- `backend/src/handlers/tasks.py`
- `backend/src/handlers/allocations.py`
- `backend/src/services/donations.py`
- `backend/src/services/requests.py`
- `backend/src/services/tasks.py`
- `backend/src/services/allocations.py`
- `backend/scripts/create_local_tables.py`
- `backend/tests/fakes.py`
- `frontend/src/services/notifications.ts`
- `frontend/src/app/admin/notifications/page.tsx`
- `frontend/src/components/layout/Sidebar.tsx`
- `frontend/src/lib/navigation.ts`
- `frontend/src/services/apiClient.ts`

## New files

- `backend/tests/test_notifications.py`
- `PHASE_11_NOTIFICATION_REPORT.md`
