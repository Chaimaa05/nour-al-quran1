# Security Specification (Phase 0)

## 1. Data Invariants
1. All recitation records (`recitationSessions`, `segments`, `errors`, `verseMastery`, `statistics`) live strictly beneath `/users/{userId}` and require `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. PII (`email`) is isolated in `/users/{userId}/private/info`, never readable or writable by any other user.
3. Every `RecitationSegment` and `RecitationError` requires its parent `RecitationSession` to exist and belong to `request.auth.uid` (Master Gate + Global Consistency).
4. `userId`, `sessionId`, `surahId`, `verseNumber`, and `createdAt` are immutable once created.
5. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
6. Once a `RecitationSession` transitions to `completed` or `abandoned`, status cannot revert to `active`, and only user-correction flags (`userCorrected`, `accuracy`, `versesCorrect`, `versesWithErrors`, `missedWordsCount`, `updatedAt`) may be updated when a user manually reviews/corrects their evaluation.
7. Every string field has strict `.size()` bounds; every ID matches `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Payloads (Must All Fail with PERMISSION_DENIED)
1. **Cross-user session read**: User B attempts `get` on `/users/userA/recitationSessions/sess1`.
2. **Cross-user session write**: User B attempts `create` on `/users/userA/recitationSessions/sess1` with `userId: "userB"`.
3. **UID spoofing inside payload**: User A creates `/users/userA/recitationSessions/sess1` with `userId: "userB"`.
4. **Shadow field injection**: User A creates session with extra field `isAdmin: true`.
5. **Unverified email write**: User A with `email_verified: false` attempts to create a session.
6. **Client-forged timestamp**: User A creates session with `createdAt: Timestamp(2020-01-01)`.
7. **ID poisoning**: User A creates `/users/userA/recitationSessions/${"a".repeat(200)}`.
8. **Orphaned segment**: User A creates `/users/userA/recitationSessions/nonexistent/segments/seg1`.
9. **Immutable field tampering**: User A updates `sessionId` or `createdAt` on an existing segment.
10. **PII cross-read**: User B attempts `get` on `/users/userA/private/info`.
11. **Oversized recognizedText**: User A creates segment with `recognizedText` of length 10,000.
12. **Blanket collection list**: User B attempts `list` on `/users/userA/verseMastery`.
