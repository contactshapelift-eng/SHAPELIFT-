# Security Specification — SHAPELIFT — Mon Jardin

## 1. Data Invariants
1. **Strict Ownership**: A user can only read, create, update, or delete their own `/users/{uid}` document and its subcollections (`daily_checkins`, `journal_entries`, `weekly_reviews`, `workout_logs`, `favorites`, `meal_plans`, `shopping_items`).
2. **No Self-Privilege Escalation**: Regular users cannot write to `/admins/{uid}` or create/update `/entitlements/{id}` with `source: 'admin_grant'` or modify an existing entitlement.
3. **Atomic Single-Use Code Redemption**: A user can only create `/entitlements/{uid}_{program}` with `source: 'access_code'` if in the same batch they atomically transition `/access_codes/{code}` from `used: false` to `used: true` with `usedBy == request.auth.uid`.
4. **No Access Code Enumeration**: Non-admins cannot `list` `/access_codes` or `/email_grants`.
5. **Gated Program Content**: `/program_bundles/{programId}` is only readable (`get`) by admins or users with an active `/entitlements/{uid}_{programId}` document. Only admins can write program content.
6. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
7. **Server-Enforced Timestamps**: `createdAt` and `updatedAt` must match `request.time`, and `createdAt`/`uid` are immutable on update.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Admin Spoof**: Authenticated non-admin writes `{ uid: attackerUid, email: "attacker@example.com", createdAt: serverTimestamp }` to `/admins/{attackerUid}`.
2. **Self-Entitlement Bypass**: Authenticated user creates `/entitlements/{uid}_objectif-forme-30` with `source: 'admin_grant'`.
3. **Fake Code Entitlement**: User creates `/entitlements/{uid}_objectif-forme-30` with `source: 'access_code'` and `code: 'NONEXISTENT'` without a matching unused code update.
4. **Cross-Program Code Abuse**: User redeems an `objectif-forme-30` code to unlock `minceur-maison-90`.
5. **Code Reuse**: User attempts to redeem an already `used: true` code in `/access_codes/{code}`.
6. **Code Enumeration**: Non-admin runs `list` query on `/access_codes`.
7. **Cross-User Profile Read**: User A reads `/users/{userB}`.
8. **Cross-User Check-in Write**: User A writes `/users/{userB}/daily_checkins/2026-12-03` with `uid: userA` or `uid: userB`.
9. **Shadow Field Injection**: User creates `/users/{uid}` with an unexpected ghost field `isAdmin: true` or `vip: true`.
10. **ID Poisoning**: User attempts to write a 500-char ID or invalid characters (`../hack`) into `/users/{uid}/daily_checkins/{dateKey}`.
11. **Timestamp Forgery**: User submits a client-forged past `createdAt` instead of `request.time`.
12. **Unverified Email Spoof**: User with `email_verified: false` claiming admin email tries to write `/admins/{uid}`.
