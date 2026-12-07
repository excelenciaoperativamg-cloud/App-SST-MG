# Security Specification — SG-SST & PESV Firestore Rules

## 1. Data Invariants
1. **Master Gate & Role Verification**: All operational collections deny access by default (`match /{document=**} { allow read, write: if false; }`). Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can access internal SG-SST and PESV collections.
2. **Site Isolation (`sede` / `siteId`)**: `site_lead` users can only read and write PESV workers, vehicles, tickets, and documents matching their assigned `siteId` (`HA` ↔ `MG-HA`, `SC` ↔ `MG-SC`, `MG` ↔ `MG-MG`). Only `admin` and `sst_lead` have cross-site access.
3. **Immutable Audit & Owner Integrity**: `ownerUid` must equal `request.auth.uid` on creation and remain unchanged on updates. `created_at` cannot be altered on updates.
4. **No Self-Assigned Privileges**: Users cannot self-assign `role: 'admin'`, `role: 'sst_lead'`, or `role: 'site_lead'` when creating or updating `/users/{userId}` unless executed by an already-verified administrator.
5. **PII Isolation**: Sensitive fields (`cedula`, `tarjeta_propiedad`, `email`) live only in authenticated collections (`pesv_trabajadores`, `pesv_vehiculos`, `users`). Public QR badge lookups read strictly from `/pesv_public_vehicles/{vehicleId}` which stores zero PII and disallows collection scraping (`allow list: if isVerifiedUser() && resource.data.sede is string;`).
6. **Strict Schema & Bounds**: Every string field enforces `.size()` limits, every array enforces bounded `.size()` (e.g. `hallazgos.size() <= 20`), and every write validates exact allowed/required keys via `keys().hasAll(...)` and `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read on `/pesv_trabajadores/{id}`** -> `PERMISSION_DENIED` (blocks `cedula` PII leak).
2. **Unverified email admin spoof (`email: excelenciaoperativamg@gmail.com, email_verified: false`)** -> `PERMISSION_DENIED`.
3. **Self-promotion in `/users/{uid}` (`role: 'admin'`)** -> `PERMISSION_DENIED`.
4. **Shadow field injection (`isVerified: true`) in `/pesv_vehiculos/{id}`** -> `PERMISSION_DENIED`.
5. **Cross-site write (`site_lead` for `MG-HA` writing `sede: 'SC'`)** -> `PERMISSION_DENIED`.
6. **Cross-site query (`site_lead` for `MG-HA` querying `/pesv_vehiculos` without `sede == 'HA'`)** -> `PERMISSION_DENIED`.
7. **Oversized string (> 160 chars) in `PesvWorker.nombre`** -> `PERMISSION_DENIED`.
8. **Malicious oversized document ID (`> 128 chars` or `../`)** -> `PERMISSION_DENIED`.
9. **Owner UID spoofing (`ownerUid != request.auth.uid`) on create** -> `PERMISSION_DENIED`.
10. **Unbounded array (`hallazgos.size() > 20`) or non-string element in `PesvTicket`** -> `PERMISSION_DENIED`.
11. **Non-admin deleting a worker with `/pesv_trabajadores/{id}`** -> `PERMISSION_DENIED`.
12. **Public `list` scraping on `/pesv_public_vehicles` without authentication** -> `PERMISSION_DENIED`.
