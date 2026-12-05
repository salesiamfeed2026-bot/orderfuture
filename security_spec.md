# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Workspace Master Gate:** Every subcollection (`/members`, `/reservations`, `/pendingOrders`, `/surplusLots`, `/surplusBids`, `/approvals`, `/auditLogs`) belongs to a parent `/workspaces/{workspaceId}` document. Only the workspace `ownerId`, verified members in `/workspaces/{workspaceId}/members/{uid}`, or the bootstrapped verified admin (`salesiamfeed2026@gmail.com`) may access or mutate child records.
2. **Path & Field ID Integrity:** All document path variables (`workspaceId`, `memberUid`, `reservationId`, `orderId`, `lotId`, `bidId`, `approvalId`, `logId`) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
3. **Strict Shape & Size Bounds:** Every string, list, and numeric value has explicit runtime bounds. Unknown ghost fields are rejected via `hasAll` / `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.
4. **Temporal & Ownership Immutability:** `createdAt` must equal `request.time` on creation and never change on update; `updatedAt` must equal `request.time` on update; `ownerId` / `workspaceOwnerId` are immutable after creation.
5. **Terminal State & Append-Only Protection:** Audit logs are append-only (no client update/delete). Cancelled reservations (`ยกเลิก`), finalized approvals (`อนุมัติแล้ว` / `ไม่อนุมัติ`), and finalized pending orders (`scheduled` / `cancelled`) lock against non-admin state reversal.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated read/write to `/workspaces/main`.
2. Unverified email (`email_verified == false`) attempting to create or update a workspace even if email matches admin.
3. Identity spoofing: user `uidA` creating `/workspaces/uidA` with `ownerId: "uidB"`.
4. Shadow/Ghost field injection on `Reservation` or `PendingOrder` create (`{ ..., isVerifiedAdmin: true }`).
5. Privilege escalation: non-owner creating `/workspaces/main/members/uidA` with `role: "owner"`.
6. Malformed document ID injection exceeding 128 chars or containing slashes/spaces (`../admin`).
7. Oversized payload DoS: creating a `Reservation` with `customer` string > 120 chars, `PendingOrder` with > 30 `items`, or `SurplusBid` with > 20 `items`.
8. Invalid timestamp spoofing: creating a document with client-provided `createdAt` instead of `request.time`.
9. Immutable field tampering: updating `ownerId` or `createdAt` on an existing `Workspace`, `Reservation`, or `PendingOrder`.
10. Cross-workspace scraping: `allow list` query against `/workspaces/main/pendingOrders` by non-owner/non-admin user.
11. Audit log tampering: updating or deleting an existing `/workspaces/{workspaceId}/auditLogs/{logId}` entry.
12. Invalid status enum/type poisoning: updating `Reservation.status` or `PendingOrder.status` to arbitrary string `"free"` or reversing a `scheduled` `PendingOrder` back to `pending` as non-admin.
