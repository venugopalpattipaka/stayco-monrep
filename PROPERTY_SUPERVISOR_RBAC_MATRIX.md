# StayCo — Property Supervisor RBAC Permission Matrix

This document defines the Role-Based Access Control (RBAC) boundaries between Property Owners (Hosts) and delegated Property Supervisors.

## 1. Feature Permission Matrix

| Operational / Administrative Domain | Property Owner | Property Supervisor | Enforcement Layer |
|---|---|---|---|
| **View assigned property bookings** | Full Access | Allowed | `firestore.rules` & `getSupervisorBookings` API |
| **Create new booking** | Full Access | **Approval Required** | Cloud Function (`submitBookingApprovalRequest`) |
| **Modify booking dates / guests** | Full Access | **Approval Required** | Cloud Function (`submitBookingApprovalRequest`) |
| **Confirm booking** | Policy Enforced | **Approval Required** | Cloud Function (`submitBookingApprovalRequest`) |
| **Cancel booking** | Policy Enforced | **Approval Required** | Cloud Function (`submitBookingApprovalRequest`) |
| **Guest contact information** | Full Access | Limited Allowed | Filtered in `getSupervisorBookings` API |
| **Record guest check-in** | Full Access | Allowed within policy | Cloud Function (`recordSupervisorCheckIn`) |
| **Record guest check-out** | Full Access | Allowed | Cloud Function (`recordSupervisorCheckOut`) |
| **View booking payment status** | Full Access | Allowed (booking-level) | Filtered in `getSupervisorBookings` API |
| **Collect authorized dues (at stay)**| Full Access | Permitted with audit | Cloud Function with `payments.collect_authorized` |
| **Refund request initiation** | Full Access | Request Only | Cloud Function (`submitBookingApprovalRequest`) |
| **Refund approval & issuance** | Authorized Owner | **DENIED** | `firestore.rules` & backend policy |
| **Owner Dashboard & Key Metrics** | Full Access | **DENIED** | Route guard (`OwnerRoute`) & UI isolation |
| **Revenue & Earnings Analytics** | Full Access | **DENIED** | Direct URL guard & `firestore.rules` |
| **Reports & CSV Data Exports** | Full Access | **DENIED** | Direct URL guard & backend APIs |
| **Bank Account & Settlement Config** | Full Access | **DENIED** | Excluded from supervisor models & APIs |
| **Nightly Pricing & Discount Setup** | Full Access | **DENIED** | `firestore.rules` (write denied) |
| **Property Profile & Content Edit** | Full Access | **DENIED** | `firestore.rules` (`resource.data.ownerId == request.auth.uid`) |
| **Subscription & Trial Management** | Full Access | **DENIED** | `firestore.rules` (`hostSubscriptions` collection) |
| **Staff & Supervisor Administration**| Full Access | **DENIED** | Cloud Function (`invitePropertyStaff` owner check) |

---

## 2. Server-Enforced Property Permissions

Every supervisor's assignment contains an explicit list of granted permissions:

```ts
type PropertyPermission =
  | "bookings.read"              // Read reservations for assigned property
  | "bookings.request_create"     // Request new booking creation
  | "bookings.request_modify"     // Request modification of existing booking
  | "bookings.request_confirm"    // Request confirmation of offline booking
  | "bookings.request_cancel"     // Request cancellation and refund evaluation
  | "guests.read"                 // View guest names and contacts for operations
  | "guests.manage"               // Add operational notes
  | "guests.checkin"              // Record guest arrival on check-in date
  | "guests.checkout"             // Record guest departure
  | "payments.read_booking_status"// View individual booking payment state
  | "payments.collect_authorized" // Record authorized cash collection with audit
  | "refunds.request";            // Request refund for owner approval
```

---

## 3. Strict Denial of Direct Writes

At no point does a supervisor possess direct write authority in `firestore.rules` for:
- `/bookings/{id}`: `allow write: if false;`
- `/availabilityDays/{id}`: `allow create, update, delete: if ownsProperty(...)` (Supervisor denied)
- `/propertyStaff/{id}`: `allow write: if false;`
- `/bookingApprovalRequests/{id}`: `allow write: if false;`
- `/staffAuditLogs/{id}`: `allow write: if false;`

All mutations initiated by supervisors MUST go through the Cloud Functions, validating assignment status and logging complete audit trails.
