# StayCo — Property Staff Delegation & Access Management Implementation

## 1. Overview & Architecture

StayCo's **Property Staff Delegation** feature allows Property Owners / Hosts to delegate day-to-day on-ground operations to a **Property Supervisor** without compromising financial security, sensitive account settings, or pricing integrity.

### Core Architecture Principles:
1. **Property-Scoped RBAC**:
   - Supervisor access is strictly property-scoped via Firestore collection `propertyStaff/{propertyId}_{userId}`.
   - It does **not** overwrite the user's primary account identity claim (`guest` / `owner`), allowing a user to be an Owner of one property and a Supervisor of another without account conflicts.
2. **Mandatory Owner Approval for All Booking Mutations**:
   - Supervisors **cannot** directly write to `bookings` or modify inventory allocations.
   - All booking creation, modification, confirmation, and cancellation requests submitted by supervisors enter `bookingApprovalRequests` in state `PENDING`.
   - Only the property owner (or platform admin) can approve the request via server-side Cloud Function `reviewBookingApprovalRequest`.
   - The approval workflow revalidates availability, hold rules, pricing, and payment verification at execution time.
3. **Zero Financial Leakage**:
   - Supervisors have access to a dedicated **Property Operations** portal (`/supervisor/operations`).
   - The portal strictly excludes revenue metrics, gross booking income, sales summaries, bank account settings, Razorpay settlements, and subscription billing.

---

## 2. Implemented Modules & File Structure

| File | Purpose |
|---|---|
| `src/types/propertyStaff.ts` | Frontend TypeScript types and interfaces for property staff, invitations, approval requests, and audit logs |
| `functions/src/types/propertyStaff.ts` | Backend TypeScript types compatible with Firebase Admin SDK |
| `functions/src/propertyStaffApi.ts` | Cloud Functions for staff invitations, acceptance, approvals, check-in, check-out, and supervisor queries |
| `functions/src/index.ts` | Exports all property staff callable Cloud Functions (`invitePropertyStaff`, `reviewBookingApprovalRequest`, etc.) |
| `firestore.rules` | Security rules enforcing property-scoped staff read access and denying direct client-side writes to bookings and approvals |
| `src/services/propertyStaffService.ts` | Frontend client service for interacting with staff APIs and approval workflows |
| `src/components/AddStaffModal.tsx` | Owner modal for inviting supervisors with contact validation and predefined permissions |
| `src/pages/PropertyStaffPage.tsx` | Host page (`/host/properties/:id/staff`) for managing active staff, suspending/reactivating/revoking access, and viewing pending invitations |
| `src/pages/OwnerApprovalCenterPage.tsx` | Host Approval Center (`/host/approvals`) for reviewing pending supervisor requests with before/after parameter diffs |
| `src/pages/SupervisorOperationsPage.tsx` | Dedicated Supervisor Operations Portal (`/supervisor/operations`) with operational counters, arrival queues, and check-in/out |
| `src/pages/StaffInvitationAcceptPage.tsx` | Invitation acceptance page (`/invitation/accept`) verifying single-use token hashes |
| `src/router.tsx` | Application routing with route guards |
| `src/layouts/OwnerShell.tsx` | Host portal navigation updated with direct link to Staff Approvals |
| `src/services/propertyStaff.test.ts` | Frontend and service unit tests (14 tests) |
| `functions/tests/propertyStaff.test.ts` | Server-side security and lifecycle transition tests (5 tests) |

---

## 3. Data Model Schema

### `propertyStaff/{assignmentId}`
Document ID: `${propertyId}_${userId}` (deterministic O(1) direct lookup)
- `id`: string
- `propertyId`: string
- `propertyName`: string
- `userId`: string
- `staffName`: string
- `staffPhone`: string
- `staffEmail`: string
- `role`: `"PROPERTY_SUPERVISOR"`
- `permissions`: `PropertyPermission[]`
- `status`: `"active" | "suspended" | "revoked"`
- `invitedBy`: string (owner UID)
- `invitedAt`: Timestamp
- `acceptedAt`: Timestamp
- `createdAt`: Timestamp
- `updatedAt`: Timestamp

### `staffInvitations/{invitationId}`
- `id`: string
- `propertyId`: string
- `propertyName`: string
- `invitedBy`: string
- `inviteeName`: string
- `inviteePhone`: string
- `inviteeEmail`: string
- `role`: `"PROPERTY_SUPERVISOR"`
- `permissions`: `PropertyPermission[]`
- `tokenHash`: string (SHA-256 hash of single-use token; raw token never stored in database)
- `status`: `"pending" | "accepted" | "revoked" | "expired"`
- `expiresAt`: string (7-day expiration)
- `acceptedAt`: Timestamp | null
- `createdAt`: Timestamp
- `updatedAt`: Timestamp

### `bookingApprovalRequests/{requestId}`
- `id`: string
- `propertyId`: string
- `propertyName`: string
- `bookingId`: string | null
- `bookingReference`: string | null
- `requestedBy`: string (supervisor UID)
- `requestedByName`: string
- `action`: `"CREATE_BOOKING" | "MODIFY_BOOKING" | "CONFIRM_BOOKING" | "CANCEL_BOOKING"`
- `proposedChanges`: object (checkIn, checkOut, guestDetails, totalAmount, unitSelections)
- `bookingVersion`: number | null
- `reason`: string
- `status`: `"PENDING" | "APPROVED" | "EXECUTING" | "EXECUTED" | "REJECTED" | "EXPIRED" | "FAILED"`
- `reviewedBy`: string | null
- `reviewedByName`: string | null
- `reviewedAt`: Timestamp | null
- `reviewReason`: string | null
- `executionResult`: object
- `createdAt`: Timestamp
- `updatedAt`: Timestamp

### `staffAuditLogs/{logId}`
- `id`: string
- `propertyId`: string
- `actorUid`: string
- `actorRole`: `"OWNER" | "PROPERTY_SUPERVISOR"`
- `action`: string
- `targetType`: `"STAFF" | "INVITATION" | "APPROVAL_REQUEST" | "BOOKING" | "GUEST"`
- `targetId`: string
- `before`: object | null
- `after`: object | null
- `metadata`: object
- `timestamp`: Timestamp
