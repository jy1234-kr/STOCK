# Security Specification — 코스모스 주식게임 리더보드

## 1. Data Invariants
1. `/leaderboard/{userId}` document ID must strictly equal `request.auth.uid` for all writes (`create`, `update`, `delete`).
2. Strictly no PII (`email`, `phone`, `address`) may be stored in leaderboard documents.
3. All numeric fields are bounded to prevent poisoning (`initialCapital` in `[10000000, 1000000000]`, `totalEquity >= 0`, `returnPct` in `[-100, 1000000]`, `winRate` in `[0, 100]`, `tradesCount >= 0`, `tradingDays >= 0`).
4. `isPublic` must be `true` on every published entry; `list` queries are enforced by `resource.data.isPublic == true`.
5. `createdAt` is immutable and strictly equals `request.time` on creation; `updatedAt` strictly equals `request.time` on create and update.
6. Only verified Google-authenticated users (`request.auth.token.email_verified == true`) may write their own record.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Create**: Create `/leaderboard/uid_a` with no auth -> DENIED.
2. **Unverified Email Create**: Create with `email_verified: false` -> DENIED.
3. **Identity Spoofing**: Auth as `uid_a`, create `/leaderboard/uid_b` or set `userId: "uid_b"` -> DENIED.
4. **Shadow Field Injection**: Include extra field `isAdmin: true` or `email: "a@b.com"` -> DENIED (`hasOnly`).
5. **ID Poisoning**: Document ID with 200 chars or spaces -> DENIED (`isValidId`).
6. **Nickname Overflow**: `nickname` with 1 char or 50 chars -> DENIED.
7. **Invalid Difficulty Enum**: `difficulty: "무한"` -> DENIED.
8. **Fake Return Overflow**: `returnPct: 999999999` or string `"100%"` -> DENIED.
9. **Client Timestamp Forgery**: `updatedAt` different from `request.time` -> DENIED.
10. **Immutable Field Tampering**: Update `userId` or `createdAt` -> DENIED.
11. **Value Poisoning on Update**: Update `winRate: 250` or `tradesCount: -5` -> DENIED.
12. **Private List Scraping**: Query documents where `isPublic == false` -> DENIED (`allow list`).
