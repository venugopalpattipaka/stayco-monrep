# StayCo — Booking Owner Approval Workflow Specification

## 1. Objective & Non-Negotiable Rules

Supervisor booking actions must **never directly alter booking records or inventory allocations**. Every booking mutation initiated by a supervisor MUST follow the verified **Owner Approval Workflow**.

### Non-Negotiable Integrity Rules:
1. **Zero Direct Client Updates**: Supervisors have no direct Firestore write access to `bookings`.
2. **Mandatory Owner Approval**: Approval is required regardless of whether a booking has a zero balance or is an offline walk-in.
3. **No Self-Approval**: A supervisor cannot approve their own request (`requesterUid !== reviewerUid`).
4. **Owner Verification**: Only the authenticated owner of the property (`ownsProperty`) can approve or reject.
5. **Revalidation at Execution**: Availability and pricing are revalidated at the exact moment of execution.
6. **No Payment Bypass**: Owner approval alone does not mark an unverified online booking as paid. It creates a verified hold / payment pending record.
7. **Idempotency & Double Execution Prevention**: A request in state `EXECUTED` or `REJECTED` can never be executed again.
8. **Stale Modification Protection**: Booking version increment is verified to prevent overwriting concurrent updates.
9. **Full Audit Trail**: Every request, approval, rejection, and execution is recorded in `staffAuditLogs`.

---

## 2. Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Supervisor
    participant Client as Supervisor Portal
    participant API as Cloud Functions
    participant DB as Cloud Firestore
    actor Owner
    participant OwnerPortal as Host Approval Center

    Supervisor->>Client: Select Booking Action (Create / Modify / Cancel)
    Client->>API: submitBookingApprovalRequest(propertyId, action, proposedChanges, reason)
    API->>DB: Verify active assignment & permission
    API->>DB: Write bookingApprovalRequests (status: PENDING)
    API->>DB: Write staffAuditLogs
    API->>DB: Create Owner Notification (BOOKING_APPROVAL_REQUESTED)
    API-->>Client: Return requestId & status PENDING

    Note over Owner,OwnerPortal: Owner logs in and navigates to Host Approval Center
    Owner->>OwnerPortal: View pending request diff & reason
    alt Owner Rejects
        Owner->>API: reviewBookingApprovalRequest(requestId, REJECT, reason)
        API->>DB: Update status to REJECTED
        API->>DB: Write staffAuditLogs
        API->>DB: Create Supervisor Notification (BOOKING_REJECTED)
        API-->>OwnerPortal: Return status REJECTED
    else Owner Approves
        Owner->>API: reviewBookingApprovalRequest(requestId, APPROVE)
        API->>DB: Verify status is PENDING & requesterUid != callerUid
        API->>DB: Update status to EXECUTING
        API->>DB: Revalidate live inventory & stay rules
        API->>DB: Execute booking action (create / modify / cancel)
        API->>DB: Update status to EXECUTED & save executionResult
        API->>DB: Write staffAuditLogs
        API->>DB: Create Supervisor Notification (BOOKING_APPROVED)
        API-->>OwnerPortal: Return status EXECUTED & bookingId
    end
```

---

## 3. Approval Lifecycle States

```
[PENDING]
   │
   ├──> Owner Clicks REJECT ────> [REJECTED] (Terminal)
   │
   ├──> Expiration (7 days) ────> [EXPIRED] (Terminal)
   │
   └──> Owner Clicks APPROVE ───> [EXECUTING]
                                     │
                                     ├──> Success ──> [EXECUTED] (Terminal)
                                     │
                                     └──> Error ────> [FAILED] (Terminal)
```

Terminal states prevent double execution and replay attacks.
