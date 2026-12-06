# Security Specification — Hazmat Fittings Decoder

## 1. Data Invariants
1. **Fitting Catalogue Integrity**: Every document in `/fittings/{fittingId}` must contain at least one non-empty identifying code (`jachrisCode`, `regularCode`, `gatesCode`, or `supplierItemCode`) within bounded string lengths (`<= 120` chars), valid `createdBy == request.auth.uid` on creation, `createdAt == request.time` on creation (immutable thereafter), `updatedAt == request.time` on update, and only administrators may create, update, or delete fittings.
2. **Hazmat Stock & Gates Reference Integrity**: `/hazmatStock/{stockId}` and `/gatesReferences/{refId}` are readable by verified signed-in users and writable strictly by verified administrators with bounded string lengths and server timestamps.
3. **RBAC & Privilege Escalation Prevention**: Users creating their own `/users/{userId}` document are strictly constrained to `role == 'user'` and `status == 'active'`. Only verified administrators (either the bootstrapped admin email `DavidMwelwa91@gmail.com` with `email_verified == true` or an existing `/users/{uid}` document with `role == 'admin'` and `status == 'active'`) may assign `role == 'admin'` or disable accounts.
4. **PII Isolation**: `/users/{userId}` documents contain user email addresses. Only the document owner (`request.auth.uid == userId`) or an active administrator may `get` or `list` `/users/{userId}`.
5. **History Ownership**: `/searchHistory/{entryId}` and `/aiDecodingHistory/{entryId}` records require `userId == request.auth.uid` on creation and restrict `get`, `list`, and `delete` to the owning user or an active administrator.
6. **System Settings & Thread Guide Governance**: Only administrators may write `/threadGuides/{guideId}` and `/appSettings/{settingId}`.
7. **Main-Admin-Only Flagged Items Log Bank**: Verified signed-in users may append `OPEN` flagged item reports with empty resolution fields (`reportedBy == request.auth.uid`, server timestamps). Only the Main Admin (`isMainAdmin()`) may `get`, `list`, investigate/resolve (`update`), or `delete` `/flaggedItems/{logId}` documents; standard users and regular `admin` users are strictly denied read, list, update, and delete access.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Privilege Escalation on Signup**: Non-admin user tries to create `/users/{uid}` with `role: "admin"`.
2. **Self-Promotion Update**: Standard user tries to update `/users/{uid}` changing `role` from `"user"` to `"admin"`.
3. **PII Blanket Read**: Standard user A tries to `get` `/users/{userB}` or `list` `/users`.
4. **Unverified Email Spoofing**: Request with admin email claim where `email_verified: false` attempts to write `/fittings/{id}`.
5. **Standard User Fitting Write**: Standard user (`role: "user"`) attempts to `create`, `update`, or `delete` `/fittings/{id}` or `/hazmatStock/{id}`.
6. **Shadow Field Injection on Fitting**: Admin tries to create `/fittings/{id}` with extra undeclared field `shadowFlag: true`.
7. **Timestamp Forgery on Fitting**: Admin tries to create `/fittings/{id}` with backdated client `createdAt` instead of `request.time`.
8. **Immutable Field Tampering**: Admin tries to update `/fittings/{id}` modifying `createdAt` or `createdBy`.
9. **ID Poisoning**: Admin tries to write `/fittings/{badId}` where `badId` is > 128 chars or contains `$` / spaces.
10. **Search History Impersonation**: User A tries to create `/searchHistory/{id}` with `userId: userB`.
11. **AI History Unbounded Array**: User A tries to create `/aiDecodingHistory/{id}` with `results` array exceeding 100 items or missing `createdAt == request.time`.
12. **Settings Tampering**: Standard user tries to write `/appSettings/global`.
13. **Flagged Items Read/Update by Regular Admin or User**: Non-Main-Admin tries to `get`, `list`, `update`, or `delete` `/flaggedItems/{logId}`.
14. **Flagged Item Pre-Resolution / Spoofing on Create**: User tries to create `/flaggedItems/{logId}` with `status: "RESOLVED"` or `reportedBy: otherUid`.

