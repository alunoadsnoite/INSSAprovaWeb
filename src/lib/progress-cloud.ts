import {
  collection,
  doc,
  getDocsFromServer,
  writeBatch
} from 'firebase/firestore';

import { getFirebase } from './firebase-client';

import {
  type SyncedAttempt,
  validSyncedAttempt
} from './progress-sync';

let syncing = false;

export async function synchronizeProgress(
  uid: string,
  local: SyncedAttempt[]
) {
  if (syncing) {
    throw new Error('Já existe uma sincronização em andamento.');
  }

  syncing = true;

  try {
    const ctx = await getFirebase();

    if (!ctx) {
      throw new Error('Firebase indisponível.');
    }

    function verifyAccount() {
      const user = ctx!.auth.currentUser;

      if (!user || user.uid !== uid || !user.emailVerified) {
        throw new Error('Conta não autorizada.');
      }
    }

    verifyAccount();

    if (local.some(a => !validSyncedAttempt(a))) {
      throw new Error('Histórico local contém registros inválidos.');
    }

    const ref = collection(
      ctx.db, 'users', uid, 'attempts'
    );

    const snapshot = await getDocsFromServer(ref);

    verifyAccount();

    const remote = snapshot.docs.map(d => {
      const data = d.data();
      const row = {...data, createdAt: data.createdAt ?? 0} as SyncedAttempt;

      if (
        row.syncId !== d.id ||
        !validSyncedAttempt(row)
      ) {
        throw new Error('Registro remoto inválido.');
      }

      return row;
    });

    const remoteMap = new Map(
      remote.map(a => [a.syncId, a])
    );

    const localMap = new Map(
      local.map(a => [a.syncId, a])
    );

    const fields = [
      'syncId',
      'questionId',
      'selectedIndex',
      'correct',
      'createdAt',
      'durationMillis',
      'confidence'
    ] as const;

    for (const row of local) {
      const existing = remoteMap.get(row.syncId);

      if (
        existing &&
        fields.some(key => row[key] !== existing[key] && !(key === "createdAt" && existing.createdAt === 0))
      ) {
        throw new Error('Conflito no histórico.');
      }
    }

    const pending = [...localMap.values()].filter(
      a => !remoteMap.has(a.syncId)
    );

    let uploaded = 0;

    for (let i = 0; i < pending.length; i += 400) {
      verifyAccount();

      const batch = writeBatch(ctx.db);
      const chunk = pending.slice(i, i + 400);

      for (const row of chunk) {
        batch.set(doc(ref, row.syncId), row);
      }

      await batch.commit();
      uploaded += chunk.length;
    }

    verifyAccount();

    return {
      uploaded,
      downloaded: remote.filter(
        a => !localMap.has(a.syncId)
      )
    };

  } finally {
    syncing = false;
  }
}
