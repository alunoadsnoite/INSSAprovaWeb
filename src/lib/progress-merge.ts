import type { Attempt } from './types';

import {
  type SyncedAttempt,
  decodeConfidence
} from './progress-sync';

import { resolveSyncedQuestions } from './firebase-api';

export async function hydrateSyncedAttempts(
  uid: string,
  remote: SyncedAttempt[]
) {
  if (!remote.length) {
    return { attempts: [] as Attempt[], pending: 0 };
  }

  const questions = await resolveSyncedQuestions(
    uid,
    [...new Set(remote.map(a => a.questionId))]
  );

  const attempts: Attempt[] = [];
  let pending = 0;

  for (const row of remote) {
    const question = questions.get(row.questionId);

    if (
      !question ||
      row.selectedIndex >= question.options.length
    ) {
      pending++;
      continue;
    }

    attempts.push({
      id: row.syncId,
      question,
      selected: row.selectedIndex,
      correct: row.correct,
      confidence: decodeConfidence(row.confidence),
      date: new Date(row.createdAt).toISOString(),
      durationMillis: row.durationMillis
    });
  }

  return { attempts, pending };
}

export function mergeAttempts(
  local: Attempt[],
  remote: Attempt[]
): Attempt[] {
  const merged = new Map(
    local.map(a => [a.id, a])
  );

  for (const row of remote) {
    if (!merged.has(row.id)) {
      merged.set(row.id, row);
    }
  }

  return [...merged.values()].sort(
    (a, b) =>
      Date.parse(a.date) - Date.parse(b.date) ||
      a.id.localeCompare(b.id)
  );
}
