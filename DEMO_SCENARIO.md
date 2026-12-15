# Blanket Run Demo Scenario

Simulated local demo data only. No AWS, Bedrock, or production data is used.

Actors:
- Donor: Donor 1 submits blankets.
- Admin: verifies donations, runs allocation, approves stock.
- Shelter: Cedar House requests blankets and confirms receipt.
- Volunteer: Sam Ortiz claims and completes delivery.

Workflow:
1. Donor submits 10 blankets.
2. Admin verifies receipt. Available inventory increases.
3. Shelter submits an urgent request for 30 blankets.
4. AI allocation ranks competing shelter requests against limited stock.
5. Admin approves the allocation. Stock becomes reserved.
6. Volunteer claims the delivery task.
7. Volunteer records pickup and delivery.
8. Shelter confirms receipt. Request becomes fulfilled. Stock becomes distributed.
9. Notifications, activity, and analytics update.