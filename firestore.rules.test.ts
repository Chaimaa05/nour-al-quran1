/**
 * Phase 0 Security Test Specification Runner
 * Verifies all Dirty Dozen adversarial payloads against firestore.rules
 * when run against the Firebase Emulator Suite.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Cross-user session read', path: '/users/userA/recitationSessions/sess1', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user session write', path: '/users/userA/recitationSessions/sess1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'UID spoofing in payload', path: '/users/userA/recitationSessions/sess1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection (isAdmin)', path: '/users/userA/recitationSessions/sess1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email write', path: '/users/userA/recitationSessions/sess1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Client-forged createdAt timestamp', path: '/users/userA/recitationSessions/sess1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Document ID poisoning (>128 chars)', path: '/users/userA/recitationSessions/long_id', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Orphaned segment without parent session', path: '/users/userA/recitationSessions/missing/segments/seg1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable field tampering on update', path: '/users/userA/recitationSessions/sess1/segments/seg1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'PII cross-user read on private/info', path: '/users/userA/private/info', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Oversized recognizedText (>4000 chars)', path: '/users/userA/recitationSessions/sess1/segments/seg1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Cross-user verseMastery list', path: '/users/userA/verseMastery', op: 'list', expected: 'PERMISSION_DENIED' }
] as const;
