import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, documentId, getDocsFromServer,
  getFirestore, limit, orderBy, query, setDoc, startAfter, where, writeBatch,
} from 'firebase/firestore';

const projectId = 'demo-inssaprovaweb';
let env;
let app;
let db;
let attempts;
const id = n => n.toString(16).padStart(32, '0');
const attempt = (n, createdAt) => ({
  syncId: id(n), questionId: 1, selectedIndex: 0, correct: true,
  durationMillis: null, confidence: null, createdAt,
});

before(async () => {
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST);
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
  env = await initializeTestEnvironment({projectId, firestore: {rules: readFileSync('firestore.rules','utf8')}});
  app = initializeApp({projectId, apiKey: 'demo-inssaprovaweb'}, 'progress-integration');
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST, {disableWarnings: true});
  const token = JSON.stringify({sub: 'aluno-integracao', email: 'aluno-integracao@example.test', email_verified: true});
  const {user} = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  attempts = collection(db, 'users', user.uid, 'attempts');
  await env.withSecurityRulesDisabled(async context => {
    const adminDb = context.firestore();
    const { createdAt, ...missing } = attempt(1, 0);
    const batch = writeBatch(adminDb);
    batch.set(doc(adminDb, attempts.path, id(1)), missing);
    batch.set(doc(adminDb, attempts.path, id(2)), attempt(2, null));
    for (let n = 3; n <= 7; n++) batch.set(doc(adminDb, attempts.path, id(n)), attempt(n, 1700000000000));
    await batch.commit();
  });
});
after(async () => {
  if (app) await deleteApp(app);
  if (env) await env.cleanup();
});
test('Auth local autentica a gravação e isola o histórico por UID', async () => {
  await setDoc(doc(attempts, id(9)), attempt(9, 1700000000000));
  await assert.rejects(getDocsFromServer(collection(db, 'users', 'outro-uid', 'attempts')), {code:'permission-denied'});
});
test('Igualdade a null não recupera campo ausente; ordenação por ID recupera ambos', async () => {
  const nulls = await getDocsFromServer(query(attempts, where('createdAt','==',null)));
  assert.deepEqual(nulls.docs.map(row => row.id), [id(2)]);
  const rows = await getDocsFromServer(query(attempts, orderBy(documentId()), limit(2)));
  assert.deepEqual(rows.docs.map(row => row.id), [id(1), id(2)]);
});
test('Cursor persistido por data e ID avança com timestamps iguais', async () => {
  const timestamp = 1700000000000;
  const ordered = [where('createdAt','>=',timestamp), orderBy('createdAt'), orderBy(documentId()), limit(2)];
  const first = await getDocsFromServer(query(attempts, ...ordered));
  const last = first.docs.at(-1);
  const resumed = await getDocsFromServer(query(attempts, ...ordered, startAfter(last.get('createdAt'), last.id)));
  assert.deepEqual(first.docs.map(row => row.id), [id(3), id(4)]);
  assert.deepEqual(resumed.docs.map(row => row.id), [id(5), id(6)]);
});

test('Varredura por ID retoma o legado e redescobre uma chegada anterior ao cursor', async () => {
  const cursor = id(4);
  const next = await getDocsFromServer(query(attempts, orderBy(documentId()), startAfter(cursor), limit(2)));
  assert.deepEqual(next.docs.map(row => row.id), [id(5), id(6)]);
  await setDoc(doc(attempts, id(0)), attempt(0, 1));
  const restarted = await getDocsFromServer(query(attempts, orderBy(documentId()), limit(3)));
  assert.deepEqual(restarted.docs.map(row => row.id), [id(0), id(1), id(2)]);
  assert.equal(restarted.docs[1].get('createdAt'), undefined);
  assert.equal(restarted.docs[2].get('createdAt'), null);
});
