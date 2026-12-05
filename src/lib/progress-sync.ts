import type { Attempt } from './types';

export type SyncedAttempt = {
  syncId: string;
  questionId: number;
  selectedIndex: number;
  correct: boolean;
  createdAt: number;
  durationMillis: number | null;
  confidence: number | null;
};

export function encodeConfidence(value: string): number | null {
  switch (value) {
    case 'Certeza': return 3;
    case 'Dúvida': return 2;
    case 'Chute': return 1;
    default: return null;
  }
}

export function decodeConfidence(value: number | null): string {
  switch (value) {
    case 3: return 'Certeza';
    case 2: return 'Dúvida';
    case 1: return 'Chute';
    default: return 'Não informada';
  }
}

export function toSyncedAttempt(attempt: Attempt): SyncedAttempt {
  return {
    syncId: attempt.id,
    questionId: attempt.question.id,
    selectedIndex: attempt.selected,
    correct: attempt.correct,
    createdAt: Date.parse(attempt.date),
    durationMillis: attempt.durationMillis ?? null,
    confidence: encodeConfidence(attempt.confidence)
  };
}

export function validSyncedAttempt(a: SyncedAttempt): boolean {
  return (
    /^([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(a.syncId) &&
    Number.isSafeInteger(a.questionId) &&
    a.questionId > 0 &&
    Number.isInteger(a.selectedIndex) &&
    a.selectedIndex >= 0 &&
    a.selectedIndex <= 9 &&
    typeof a.correct === 'boolean' &&
    Number.isSafeInteger(a.createdAt) &&
    a.createdAt >= 0 &&
    (a.durationMillis === null ||
      (Number.isSafeInteger(a.durationMillis) && a.durationMillis >= 0)) &&
    (a.confidence === null || [1, 2, 3].includes(a.confidence))
  );
}
