# Kelly KVD Command Security Specification

## 1. Data Invariants
1. Every `RideProfile`, `TelemetrySession`, and `DashboardPreference` belongs exclusively to the authenticated, email-verified user whose UID matches `{userId}` and `data.ownerId`.
2. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
3. Document IDs (`userId`, `profileId`, `sessionId`, `prefId`) must strictly match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars.
4. No shadow/unlisted fields are allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly()` on update).
5. All arrays (`samples`, `visibleWidgets`, `throttleCurve`) are strictly size-bounded and element-checked.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/uid1/profiles/p1`.
2. Authenticated user `uid2` attempting to read or list `/users/uid1/profiles`.
3. Creating a `RideProfile` with `ownerId: "uid2"` inside `/users/uid1/profiles/p1` (Identity Spoofing).
4. Creating a `RideProfile` with an unverified email (`email_verified: false`).
5. Creating a `RideProfile` with a shadow field `{ isAdmin: true }` (Shadow Field Injection).
6. Creating a `RideProfile` with client-forged `createdAt` timestamp instead of `request.time`.
7. Updating a `RideProfile` to mutate `ownerId` or `createdAt` (Immortal Field Tampering).
8. Creating a `RideProfile` with a 10KB `name` string (Resource Poisoning).
9. Creating a `TelemetrySession` with `samples` array exceeding 120 entries (Denial of Wallet).
10. Creating a `DashboardPreference` with invalid hex color `"javascript:alert(1)"` in `accentColor`.
11. Creating a document with path variable `profileId` containing illegal characters or length > 128.
12. Querying `/users/uid1/sessions` without being `uid1` (Cross-tenant List Scraping).
