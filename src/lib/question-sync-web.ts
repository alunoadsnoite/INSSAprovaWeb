import {
  doc,
  getDoc,
  getDocs,
  query,
  collection,
  where,
  limit,
} from 'firebase/firestore';

import { getFirebase } from './firebase-client';

async function sha256Hex(data: string): Promise<string> {
  const buffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(data),
  );
  const hashArray = Array.from(new Uint8Array(buffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Estado de sincronização do banco de questões no Web.
 * Armazenado em IndexedDB para persistência entre sessões.
 */
const DB_NAME = 'inssaprovaweb-sync';
const DB_VERSION = 1;
const STORE_NAME = 'sync-state';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function syncGet(key: string): Promise<any | null> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result?.value ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function syncSet(key: string, value: any): Promise<void> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ key, value, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Estado persistente de sincronização.
 */
export interface SyncState {
  lastManifestVersion: string | null;
  lastContentVersion: string | null;
  lastCheckAt: number;
  lastSuccessAt: number;
  lastStatus: 'IDLE' | 'CHECKING' | 'DOWNLOADING' | 'APPLYING' | 'SUCCESS' | 'UP_TO_DATE' | 'DEFERRED' | 'FAILED';
  lastError: string | null;
  totalQuestions: number;
  newQuestions: number;
  revisedQuestions: number;
  removedQuestions: number;
  progressDone: number;
  progressTotal: number;
  legacy: boolean;
}

const DEFAULT_SYNC_STATE: SyncState = {
  lastManifestVersion: null,
  lastContentVersion: null,
  lastCheckAt: 0,
  lastSuccessAt: 0,
  lastStatus: 'IDLE',
  lastError: null,
  totalQuestions: 0,
  newQuestions: 0,
  revisedQuestions: 0,
  removedQuestions: 0,
  progressDone: 0,
  progressTotal: 0,
  legacy: true,
};

async function loadSyncState(): Promise<SyncState> {
  const stored = await syncGet('sync-state');
  if (stored) return { ...DEFAULT_SYNC_STATE, ...stored };
  return { ...DEFAULT_SYNC_STATE };
}

async function saveSyncState(state: Partial<SyncState>): Promise<void> {
  const current = await loadSyncState();
  await syncSet('sync-state', { ...current, ...state });
}

/**
 * Resultado da sincronização incremental.
 */
export interface IncrementalSyncResult {
  uploaded: number;
  downloaded: number;
  pending: number;
  newQuestions: number;
  revisedQuestions: number;
  removedQuestions: number;
  totalQuestions: number;
  manifestVersion: string | null;
  contentVersion: string | null;
  legacy: boolean;
  status: SyncState['lastStatus'];
  error: string | null;
  progressDone?: number;
  progressTotal?: number;
}

function makeResult(
  currentState: SyncState,
  overrides: Partial<IncrementalSyncResult>,
): IncrementalSyncResult {
  return {
    uploaded: 0,
    downloaded: 0,
    pending: 0,
    newQuestions: 0,
    revisedQuestions: 0,
    removedQuestions: 0,
    totalQuestions: currentState.totalQuestions,
    manifestVersion: currentState.lastManifestVersion,
    contentVersion: currentState.lastContentVersion,
    legacy: currentState.legacy,
    status: currentState.lastStatus,
    error: currentState.lastError,
    ...overrides,
  };
}

const MIN_INTERVAL_MILLIS = 6 * 60 * 60 * 1000; // 6 horas

export async function syncQuestionBankWeb(): Promise<IncrementalSyncResult> {
  const ctx = await getFirebase();
  if (!ctx) {
    throw new Error('Firebase indisponível.');
  }

  const { auth, db } = ctx;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Conta não autorizada.');
  }

  const currentState = await loadSyncState();
  const now = Date.now();

  // Verificar intervalo mínimo de 6 horas (sincronização automática)
  if (
    currentState.lastStatus === 'IDLE' &&
    currentState.lastCheckAt > 0 &&
    now - currentState.lastCheckAt < MIN_INTERVAL_MILLIS
  ) {
    return makeResult(currentState, {
      downloaded: 0,
      status: 'UP_TO_DATE',
      error: null,
    });
  }

  // Atualizar estado para CHECKING
  await saveSyncState({
    lastStatus: 'CHECKING',
    lastCheckAt: now,
    lastError: null,
    progressDone: 0,
    progressTotal: 0,
  });

  try {
    // Tentar ler o manifesto
    let manifest: any = null;

    try {
      const manifestDoc = await getDoc(doc(db, 'config', 'questionBankManifest'));
      if (manifestDoc.exists()) {
        manifest = manifestDoc.data();
      }
    } catch {
      // Se o manifesto não existir ou houver erro de permissão, usar legado
      manifest = null;
    }

    if (manifest) {
      return await applyManifestSync(ctx, manifest, currentState, now);
    }
    return await applyLegacySync(ctx, currentState, now);
  } catch (e: any) {
    const errorMsg = e?.message ?? 'Falha na sincronização do banco de questões.';
    await saveSyncState({
      lastStatus: 'FAILED',
      lastError: errorMsg,
    });
    return makeResult(currentState, {
      status: 'FAILED',
      error: errorMsg,
    });
  }
}

async function applyManifestSync(
  ctx: any,
  manifest: any,
  currentState: SyncState,
  now: number,
): Promise<IncrementalSyncResult> {
  const { db, auth } = ctx;

  // Validar manifesto básico
  if (
    !manifest.manifestVersion ||
    !manifest.version ||
    !manifest.packs ||
    !Array.isArray(manifest.packs)
  ) {
    const errorMsg = 'Manifesto inválido.';
    await saveSyncState({
      lastStatus: 'FAILED',
      lastError: errorMsg,
    });
    return makeResult(currentState, {
      status: 'FAILED',
      error: errorMsg,
    });
  }

  // Verificar se já estamos nesta versão
  if (
    currentState.lastManifestVersion === manifest.manifestVersion &&
    currentState.lastStatus !== 'DOWNLOADING'
  ) {
    await saveSyncState({
      lastStatus: 'UP_TO_DATE',
      lastSuccessAt: now,
    });
    return makeResult(currentState, {
      status: 'UP_TO_DATE',
      error: null,
      progressDone: currentState.progressTotal,
      progressTotal: currentState.progressTotal,
      manifestVersion: manifest.manifestVersion,
      contentVersion: manifest.contentVersion || manifest.version,
      totalQuestions: manifest.total,
    });
  }

  // Determinar pacotes alterados
  const localPackStates: any = (await syncGet('pack-states')) || {};
  const currentPacks = manifest.packs;
  const changedPacks = currentPacks.filter(
    (p: any) =>
      !localPackStates[p.id] || localPackStates[p.id].hash !== p.hash,
  );
  const removedPacks = Object.keys(localPackStates).filter(
    (id) => !currentPacks.some((p: any) => p.id === id),
  );

  if (
    changedPacks.length === 0 &&
    removedPacks.length === 0 &&
    Object.keys(localPackStates).length > 0
  ) {
    await saveSyncState({
      lastManifestVersion: manifest.manifestVersion,
      lastContentVersion: manifest.contentVersion || manifest.version,
      lastStatus: 'UP_TO_DATE',
      lastSuccessAt: now,
      totalQuestions: manifest.total,
      progressDone: 0,
      progressTotal: 0,
    });
    return makeResult(currentState, {
      status: 'UP_TO_DATE',
      error: null,
      manifestVersion: manifest.manifestVersion,
      contentVersion: manifest.contentVersion || manifest.version,
      totalQuestions: manifest.total,
      newQuestions: 0,
      revisedQuestions: 0,
      removedQuestions: 0,
      progressDone: 0,
      progressTotal: 0,
      legacy: false,
    });
  }

  // Baixar pacotes alterados
  await saveSyncState({
    lastManifestVersion: manifest.manifestVersion,
    lastContentVersion: manifest.contentVersion || manifest.version,
    lastStatus: 'DOWNLOADING',
    totalQuestions: manifest.total,
    newQuestions: 0,
    revisedQuestions: 0,
    removedQuestions: 0,
    progressDone: 0,
    progressTotal: changedPacks.length,
    legacy: false,
  });

  const questionPacksRef = collection(db, 'questionPacks');
  let downloaded = 0;
  const allPackQuestions: Map<number, any> = new Map();
  let hashQueryResult: any = null;

  for (const pack of currentPacks.sort((a: any, b: any) => a.index - b.index)) {
    const isChanged = changedPacks.some((cp: any) => cp.id === pack.id);
    if (!isChanged && localPackStates[pack.id]) continue;

    try {
      const packDocId = `${pack.id}_${pack.hash}`;
      const packDoc = await getDoc(doc(questionPacksRef, packDocId));

      let packData: any = null;
      if (packDoc.exists()) {
        packData = packDoc.data();
      } else {
        // Tentar buscar por hash (compatibilidade com documento automático)
        hashQueryResult = await getDocs(
          query(
            questionPacksRef,
            where('hash', '==', pack.hash),
            limit(1),
          ),
        );
        if (hashQueryResult.empty) {
          throw new Error(`Pacote não encontrado: ${pack.id}`);
        }
        packData = hashQueryResult.docs[0].data();
      }

      if (
        packData.hash !== pack.hash ||
        packData.count !== pack.count ||
        packData.index !== pack.index
      ) {
        throw new Error(`Pacote inconsistente: ${pack.id}`);
      }

      const questionsJSON = packData.questionsJSON;
      const packQuestions = JSON.parse(questionsJSON);

      for (const q of packQuestions) {
        allPackQuestions.set(q.id, q);
      }

      // Salvar no staging local (IndexedDB)
      await syncSet(`pack-${pack.id}`, {
        packId: pack.id,
        hash: pack.hash,
        questions: packQuestions,
        downloadedAt: now,
      });

      downloaded++;
      await saveSyncState({ progressDone: downloaded });
    } catch (e: any) {
      const errorMsg = `Falha ao baixar pacote ${pack.id}: ${e?.message ?? 'erro desconhecido'}`;
      await saveSyncState({
        lastStatus: 'FAILED',
        lastError: errorMsg,
        progressDone: downloaded,
      });
      return makeResult(currentState, {
        status: 'FAILED',
        error: errorMsg,
        downloaded,
        legacy: false,
        manifestVersion: manifest.manifestVersion,
        contentVersion: manifest.contentVersion || manifest.version,
      });
    }
  }

  // Aplicar atomicamente no IndexedDB local
  const allQuestions = Array.from(allPackQuestions.values());
  const existingLocalQuestions: any = (await syncGet('local-questions')) || {};

  let newCount = 0;
  let revisedCount = 0;
  let archivedCount = 0;

  const newLocalQuestions: any = { ...existingLocalQuestions };
  const incomingIds = new Set(allQuestions.map(q => q.id));

  for (const q of allQuestions) {
    const existing = existingLocalQuestions[q.id];
    if (!existing) {
      newCount++;
    } else if (JSON.stringify(existing) !== JSON.stringify(q)) {
      revisedCount++;
    }
    newLocalQuestions[q.id] = q;
  }

  for (const id of Object.keys(existingLocalQuestions)) {
    if (!incomingIds.has(Number(id))) {
      archivedCount++;
      if (newLocalQuestions[id]) {
        newLocalQuestions[id] = { ...newLocalQuestions[id], active: false };
      }
    }
  }

  await syncSet('local-questions', newLocalQuestions);

  // Salvar estados dos pacotes
  const newPackStates: any = { ...localPackStates };
  for (const pack of currentPacks) {
    newPackStates[pack.id] = {
      manifestVersion: manifest.manifestVersion,
      hash: pack.hash,
      count: pack.count,
      index: pack.index,
      firstId: pack.firstId,
      lastId: pack.lastId,
      appliedAt: now,
    };
  }
  for (const id of removedPacks) {
    delete newPackStates[id];
  }
  await syncSet('pack-states', newPackStates);

  await saveSyncState({
    lastManifestVersion: manifest.manifestVersion,
    lastContentVersion: manifest.contentVersion || manifest.version,
    lastCheckAt: now,
    lastSuccessAt: now,
    lastStatus: 'SUCCESS',
    lastError: null,
    totalQuestions: manifest.total,
    newQuestions: newCount,
    revisedQuestions: revisedCount,
    removedQuestions: archivedCount,
    progressDone: changedPacks.length,
    progressTotal: changedPacks.length,
    legacy: false,
  });

  return makeResult(currentState, {
    uploaded: 0,
    downloaded,
    pending: 0,
    newQuestions: newCount,
    revisedQuestions: revisedCount,
    removedQuestions: archivedCount,
    totalQuestions: manifest.total,
    manifestVersion: manifest.manifestVersion,
    contentVersion: manifest.contentVersion || manifest.version,
    legacy: false,
    status: 'SUCCESS',
    error: null,
    progressDone: changedPacks.length,
    progressTotal: changedPacks.length,
  });
}

async function applyLegacySync(
  ctx: any,
  currentState: SyncState,
  now: number,
): Promise<IncrementalSyncResult> {
  const { db } = ctx;

  const catalog = (globalThis as any).catalog;
  const version = catalog?.bankVersion;
  if (!version) {
    const errorMsg = 'Versão do banco não encontrada no catálogo.';
    await saveSyncState({
      lastStatus: 'FAILED',
      lastError: errorMsg,
    });
    return makeResult(currentState, {
      status: 'FAILED',
      error: errorMsg,
    });
  }

  if (currentState.lastContentVersion === version && currentState.legacy) {
    await saveSyncState({
      lastStatus: 'UP_TO_DATE',
      lastSuccessAt: now,
    });
    return makeResult(currentState, {
      status: 'UP_TO_DATE',
      error: null,
      legacy: true,
    });
  }

  const questionPacksRef = collection(db, 'questionPacks');
  const snapshot = await getDocs(
    query(questionPacksRef, where('version', '==', version)),
  );

  if (snapshot.empty) {
    const errorMsg = 'Banco de questões indisponível.';
    await saveSyncState({
      lastStatus: 'FAILED',
      lastError: errorMsg,
    });
    return makeResult(currentState, {
      status: 'FAILED',
      error: errorMsg,
    });
  }

  const packs: any[] = [];
  snapshot.docs.forEach((doc: any) => {
    packs.push(doc.data());
  });

  if (packs.length === 0) {
    const errorMsg = 'Nenhum pacote encontrado.';
    await saveSyncState({
      lastStatus: 'FAILED',
      lastError: errorMsg,
    });
    return makeResult(currentState, {
      status: 'FAILED',
      error: errorMsg,
    });
  }

  const allQuestions: any[] = [];
  for (const pack of packs.sort((a: any, b: any) => a.index - b.index)) {
    const questionsJSON = pack.questionsJSON;
    const packQuestions = JSON.parse(questionsJSON);
    allQuestions.push(...packQuestions);
  }

  const existingLocalQuestions: any = (await syncGet('local-questions')) || {};
  const newLocalQuestions: any = { ...existingLocalQuestions };
  const incomingIds = new Set(allQuestions.map(q => q.id));

  let newCount = 0;
  let revisedCount = 0;
  let archivedCount = 0;

  for (const q of allQuestions) {
    const existing = existingLocalQuestions[q.id];
    if (!existing) {
      newCount++;
    } else if (JSON.stringify(existing) !== JSON.stringify(q)) {
      revisedCount++;
    }
    newLocalQuestions[q.id] = q;
  }

  for (const id of Object.keys(existingLocalQuestions)) {
    if (!incomingIds.has(Number(id))) {
      archivedCount++;
      if (newLocalQuestions[id]) {
        newLocalQuestions[id] = { ...newLocalQuestions[id], active: false };
      }
    }
  }

  await syncSet('local-questions', newLocalQuestions);

  const packStates: any = {};
  for (const pack of packs) {
    packStates[pack.id || pack.subject + '_' + pack.index] = {
      manifestVersion: version,
      hash: pack.hash || '',
      count: pack.count,
      index: pack.index,
      firstId: pack.firstId || 0,
      lastId: pack.lastId || 0,
      appliedAt: now,
    };
  }
  await syncSet('pack-states', packStates);

  await saveSyncState({
    lastContentVersion: version,
    lastCheckAt: now,
    lastSuccessAt: now,
    lastStatus: 'SUCCESS',
    lastError: null,
    totalQuestions: allQuestions.length,
    newQuestions: newCount,
    revisedQuestions: revisedCount,
    removedQuestions: archivedCount,
    progressDone: packs.length,
    progressTotal: packs.length,
    legacy: true,
  });

  return makeResult(currentState, {
    uploaded: 0,
    downloaded: packs.length,
    pending: 0,
    newQuestions: newCount,
    revisedQuestions: revisedCount,
    removedQuestions: archivedCount,
    totalQuestions: allQuestions.length,
    manifestVersion: null,
    contentVersion: version,
    legacy: true,
    status: 'SUCCESS',
    error: null,
  });
}

/**
 * Carrega questões locais sincronizadas do IndexedDB.
 */
export async function loadLocalQuestionsWeb(): Promise<any[]> {
  const stored = await syncGet('local-questions');
  if (!stored) return [];
  return Object.values(stored);
}

/**
 * Obtém o estado atual de sincronização.
 */
export async function getSyncStateWeb(): Promise<SyncState> {
  return loadSyncState();
}
