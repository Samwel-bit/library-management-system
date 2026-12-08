# B9 Notifications

- `docs/openapi/notifications.yaml` - the module deliverable
- `server/` - Express starter (mock sender and stand-ins for B2, B3, B4; in-memory data)
- `web/` - Next.js proxy and test history page

## Run
    cd server && npm install && npm test
    cp .env.example .env   # edit the secret; never commit .env
    node --env-file=.env src/index.js

    cd web && npm install && npm run dev   # open http://localhost:3000/notifications

## Submit (only the YAML goes in this PR)
    git checkout -b feature/openapi-notifications
    git add docs/openapi/notifications.yaml
    git commit -m "docs: add notifications OpenAPI draft"
    git push -u origin feature/openapi-notifications

## Pull Request description
**Module:** B9 Notifications

**Endpoints**
- GET, POST /notifications
- POST /notifications/loan-reminders
- POST /notifications/overdue-alerts
- POST /notifications/reservation-updates
- GET /notifications/{notification_id}
- POST /notifications/{notification_id}/retry (proposed)

**Assumptions:** proposed Error schema and pagination; UUID identifiers; proposed service role; B2/B3/B4 own contacts, loans and reservations; processing is asynchronous.

**Open questions:** email/SMS providers; who triggers reminders; reminder lead time; preferences/opt-out; delivery receipts.

**Validation:** YAML parses; run Swagger Editor before approval.
