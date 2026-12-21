# Firestore Security Rules Verification (`BUG-G-01`)

**Rule Modified:** [firestore.rules#L213-L229](file:///c:/Users/lgane/stayco-monrep/firestore.rules#L213-L229) (`match /reviews/{id}`)  
**Test Suite:** [src/services/firestore.rules.test.ts#L345-L490](file:///c:/Users/lgane/stayco-monrep/src/services/firestore.rules.test.ts#L345-L490)  
**Emulator Environment:** Local Firebase Firestore Emulator (`--project=demo-stayco-local --only firestore`)

---

## 1. Security Rule Condition Verified

```firestore
&& exists(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId))
&& get(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId)).data.guestId == request.auth.uid
&& get(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId)).data.propertyId == request.resource.data.propertyId
&& get(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId)).data.status in ['confirmed', 'completed']
&& (
  !('paymentStatus' in get(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId)).data)
  || get(/databases/$(database)/documents/bookings/$(request.resource.data.bookingId)).data.paymentStatus == 'paid'
);
```

- Preserves `allow update, delete: if false;` on `/reviews/{id}` (immutable reviews once submitted).
- Preserves schema allowlist (`hasOnly(['authorId', 'propertyId', 'bookingId', 'status', 'body', 'createdAt'])`), pending moderation lock (`status == 'pending'`), and length bounds (`1..2000` chars).
- Matches frontend eligibility in [BookingDetailsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx) and [MobileBookingPass.tsx](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileBookingPass.tsx).
- Does **not** relax any rules on `/bookings/{id}`, `/properties/{id}`, `/inventoryHolds/{id}`, or `/users/{uid}`.

---

## 2. Review Scenario Matrix Executed on Emulator (`17 / 17` Total Suite Specs Pass)

| Review Authorization Scenario | Expected Rule Result | Actual Result | Status |
|---|---|---|---|
| Guest creates review (`status: 'pending'`) for **confirmed paid** own booking | `assertSucceeds` | Allowed (`rev_confirmed-booking_review-guest`) | **PASS** |
| Guest creates review (`status: 'pending'`) for **completed paid** own booking | `assertSucceeds` | Allowed (`rev_completed-booking_review-guest`) | **PASS** |
| Same Guest attempts **duplicate overwrite** on `rev_completed-booking_review-guest` | `assertFails` | Rejected (`PERMISSION_DENIED` — update disallowed) | **PASS** |
| Guest creates review for **cancelled** booking (`status: 'cancelled'`) | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| Guest creates review for **unpaid (`payment_pending`)** booking | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| Guest creates review for **`confirmed` + `paymentStatus: 'pending'`** unpaid booking | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| Guest attempts **pre-approved** review (`status: 'approved'`) | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| Guest submits review with **mismatched `propertyId`** | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| **Unauthenticated user** attempts review creation | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| **Another Guest** (`review-outsider`) submits review referencing `review-guest`'s booking | `assertFails` | Rejected (`PERMISSION_DENIED`) | **PASS** |
| Pending review privacy (outsider `get` denied; author/host/admin/support read allowed) | Preserved | Passed in existing suite (`17/17` full suite pass) | **PASS** |

---

## 3. UI & Rules Agreement Check (`BookingDetailsPage.test.ts`)
- Confirmed paid stay (`status: "confirmed"`, `paymentStatus: "paid"`) → `"Write a Review"` CTA visible (**PASS**).
- Completed paid stay (`status: "completed"`, `paymentStatus: "paid"`) → `"Write a Review"` CTA visible (**PASS**).
- Unpaid confirmed stay (`status: "confirmed"`, `paymentStatus: "pending"`) → `"Write a Review"` CTA hidden (**PASS**).
- Cancelled / Refund pending / Refunded stays → `"Write a Review"` CTA hidden (**PASS**).
