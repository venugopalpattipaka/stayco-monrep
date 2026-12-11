# Backend Infrastructure, Cloud Tasks & Monitoring Architecture

---

## 1. Environment-Driven Feature Gates

- **Unit Inventory Activation & Setup (`functions/src/environmentSafety.ts`):**
  - `isUnitInventoryEnabled()` replaces hardcoded `"stayo-staging"` checks in `unitBookingControl.ts` and `unitInventorySetup.ts`.
  - Enabled by default on `stayo-staging` and `demo-*` / emulator projects.
  - Set `ENABLE_UNIT_INVENTORY=true` in production Cloud Functions configuration only after Phase 5 staging smoke/load verification passes.

---

## 2. Cloud Tasks Background Processing

- **Notification Task Worker (`deliverNotificationTask` in `functions/src/notifications/index.ts`):**
  - Uses Firebase Cloud Functions Gen 2 `onTaskDispatched` (`asia-south1`, `maxAttempts: 5`, `minBackoffSeconds: 15`, `maxBackoffSeconds: 300`, `maxConcurrentDispatches: 10`, `maxDispatchesPerSecond: 20`).
  - `dispatchOutboxItemsViaTaskOrInline()` in `functions/src/notifications/notificationService.ts` enqueues outbox record IDs cleanly when running in Cloud Run/Functions, and automatically falls back to inline execution in local emulators or unit tests (and on transient enqueue errors) so booking confirmation is never blocked.
  - `deliverNotificationOutboxJob` remains scheduled every 5 minutes as a dead-letter/retry reconciliation sweep.
- **Required External GCP IAM (Apply Per Project Prior to Production Cutover):**
  - Grant the default Cloud Functions runtime service account `roles/cloudtasks.enqueuer` so `getFunctions().taskQueue("locations/asia-south1/functions/deliverNotificationTask").enqueue(...)` succeeds without falling back inline.

---

## 3. Query & Index Optimizations

- **Eliminated Full Auth User Scans on Document Triggers & Support Ticket Views:**
  - `functions/src/auth/staffDirectory.ts` (`listActiveStaffUsers`) queries indexed `users` (`accountCategory == "staff"` + `role in [...]`) with `limit(200)` instead of calling `getAuth().listUsers(1000)` across every guest account in `workflowEmails.ts` (`queueAdminAlert`, `notifyPendingPropertyChanges`) and `adminWorkspace.ts` (`ticket` assignees).
- **Cursor Pagination on Payout Ledger (`adminWorkspace.ts`):**
  - `adminWorkspace` (`action: "payouts"`) supports cursor pagination (`after`, `pageSize`, `orderBy("createdAt", "desc")`) returning `next` cursor while preserving backward compatibility for single-page callers.
- **Composite Indexes (`firestore.indexes.json`):**
  - Added composite indexes for `notificationOutbox` (`status ASC`, `nextAttemptMs ASC`), `unitRefunds` (`status ASC`, `createdAt DESC`), and `users` (`accountCategory ASC`, `role ASC`).
  - Deploy indexes to staging/production with: `firebase deploy --project <staging|production> --only firestore:indexes`.

---

## 4. Observability & Alerting Signals

Structured JSON log signals emitted for GCP Cloud Monitoring log-based alerts:
1. `alertType: "notification_outbox_failures"` — emitted by `deliverNotificationOutboxJob` whenever `summary.failed > 0`.
2. `alertType: "hold_expiry_high_backlog"` — emitted by `expireBookingHolds` when expired holds in a single 5-minute sweep reach `>= 80`.
3. `alertType: "unit_refunds_high_backlog"` — emitted by `processIndividualRefunds` when pending/submitted refunds reach `>= 40`.
4. **Live Health Probes:** `healthz` HTTP probe (`asia-south1`) and `adminWorkspace({ action: "health" })` return `systemJobHealth` heartbeats alongside `emailOutbox`, `notificationOutbox`, and `unitRefundsPending` queue depths.

> **Capacity & Concurrency Note:** Phase 1 capacity (~100–200 properties) load characteristics (cold starts, concurrent hold transactions, and webhook bursts) are pending staging load validation in **Phase 5**.
