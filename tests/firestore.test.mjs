import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,collection,getDocs,serverTimestamp,Timestamp,writeBatch} from 'firebase/firestore';
let env;const ownerEmail='valdenor.tavares@gmail.com';
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const version='a'.repeat(64);
const pack={version,subject:'Português',index:0,count:1,questionsJSON:'[{"id":1}]'};
const buyer=()=>env.authenticatedContext('buyer',claims('aluno@gmail.com')).firestore();
const owner=()=>env.authenticatedContext('owner',claims(ownerEmail)).firestore();
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-inssaprovaweb',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}})});
after(async()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,'config','store'),{enabled:true,amount:2000,days:0});await setDoc(doc(db,'config','billing'),{pixKey:'teste@example.com',recipient:'TESTE',city:'RECIFE'});await setDoc(doc(db,'questionPacks','pack'),pack);});});
function order(){return {userId:'buyer',email:'aluno@gmail.com',name:'Aluno',amount:2000,days:0,status:'pending',reference:'',createdAt:serverTimestamp()};}
test('Public plan is readable, private Pix data and bank are protected',async()=>{const db=env.unauthenticatedContext().firestore();await assertSucceeds(getDoc(doc(db,'config','store')));await assertFails(getDoc(doc(db,'config','billing')));await assertFails(getDocs(collection(db,'questionPacks')));});
test('Unpaid Google user cannot read protected question packs',async()=>{await assertFails(getDoc(doc(buyer(),'questionPacks','pack')));});
test('Verified owner can manage the bank; another account cannot',async()=>{await assertSucceeds(setDoc(doc(owner(),'questionPacks','new-pack'),pack));await assertFails(setDoc(doc(buyer(),'questionPacks','hijacked-pack'),pack));});
test('Owner email without verification or Google sign-in grants no administration',async()=>{const unverified=env.authenticatedContext('bad',{...claims(ownerEmail),email_verified:false}).firestore();const password=env.authenticatedContext('bad2',{...claims(ownerEmail),firebase:{sign_in_provider:'password'}}).firestore();await assertFails(setDoc(doc(unverified,'questionPacks','fake'),pack));await assertFails(setDoc(doc(password,'questionPacks','fake'),pack));});
test('Buyer may create own R$20 lifetime request and submit a reference',async()=>{const db=buyer();await assertSucceeds(setDoc(doc(db,'orders','buyer'),order()));await assertSucceeds(updateDoc(doc(db,'orders','buyer'),{reference:'João da Silva',submittedAt:serverTimestamp()}));await assertFails(getDoc(doc(db,'questionPacks','pack')));});
test('Buyer cannot change amount, impersonate another UID or fake approval',async()=>{const db=buyer();await assertFails(setDoc(doc(db,'orders','buyer'),{...order(),amount:1}));await assertFails(setDoc(doc(db,'orders','other'),order()));await setDoc(doc(db,'orders','buyer'),order());await assertFails(updateDoc(doc(db,'orders','buyer'),{status:'approved'}));await assertFails(setDoc(doc(db,'entitlements','buyer'),{active:true,expiresAt:null,paymentId:'buyer',grantedAt:serverTimestamp()}));});
test('Orders and accounts remain private to their buyer and the owner',async()=>{const db=buyer();await setDoc(doc(db,'orders','buyer'),order());const stranger=env.authenticatedContext('stranger',claims('outro@gmail.com')).firestore();await assertFails(getDoc(doc(stranger,'orders','buyer')));await assertFails(getDocs(collection(db,'orders')));await assertSucceeds(getDocs(collection(owner(),'orders')));});
test('Owner approval grants non-expiring access bound to the buyer',async()=>{await setDoc(doc(buyer(),'orders','buyer'),order());const db=owner();const batch=writeBatch(db);batch.update(doc(db,'orders','buyer'),{status:'approved',reviewedAt:serverTimestamp()});batch.set(doc(db,'entitlements','buyer'),{active:true,expiresAt:null,paymentId:'buyer',grantedAt:serverTimestamp()});await assertSucceeds(batch.commit());await assertSucceeds(getDoc(doc(buyer(),'questionPacks','pack')));await assertFails(getDoc(doc(env.authenticatedContext('stranger',claims('outro@gmail.com')).firestore(),'questionPacks','pack')));});
test('Revoked or expired entitlement never grants bank access',async()=>{await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'entitlements','buyer'),{active:true,expiresAt:Timestamp.fromMillis(1),paymentId:'buyer'});});await assertFails(getDoc(doc(buyer(),'questionPacks','pack')));await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'entitlements','buyer'),{active:false,expiresAt:null});});await assertFails(getDoc(doc(buyer(),'questionPacks','pack')));});
test('Closed sales reject new purchase requests',async()=>{await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'config','store'),{enabled:false});});await assertFails(setDoc(doc(buyer(),'orders','buyer'),order()));});
test('Commercial contract stays R$20 paid once without expiration',async()=>{await assertFails(setDoc(doc(owner(),'config','store'),{enabled:true,amount:100,days:0}));await assertFails(setDoc(doc(owner(),'config','store'),{enabled:true,amount:2000,days:30}));await assertSucceeds(setDoc(doc(owner(),'config','store'),{enabled:true,amount:2000,days:0}));});
test('Buyer cannot inject authorization fields into own order',async()=>{await assertFails(setDoc(doc(buyer(),'orders','buyer'),{...order(),active:true}));});

test('Buyer can submit payer name without a receipt',async()=>{
 const db=buyer();
 const ref=doc(db,'orders','buyer');
 await assertSucceeds(setDoc(ref,order()));
 await assertFails(updateDoc(ref,{
  reference:'AB',submittedAt:serverTimestamp()
 }));
 await assertSucceeds(updateDoc(ref,{
  reference:'Ana',submittedAt:serverTimestamp()
 }));
 await assertFails(getDoc(doc(db,'questionPacks','pack')));
});

const syncId = '12345678-abcd-4321-abcd-123456789abc';

const attempt = {
 syncId,
 questionId: 1,
 selectedIndex: 0,
 correct: true,
 createdAt: 1796200000000,
 durationMillis: 15000,
 confidence: 1
};

const attemptRef = db =>
 doc(db,'users','buyer','attempts',syncId);

test('Sync: user can save and read own progress',async()=>{
 const db=buyer();
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 const snap=await assertSucceeds(getDoc(attemptRef(db)));
 assert.deepEqual(snap.data(),attempt);
});

test('Sync: repeated upload does not duplicate attempts',async()=>{
 const db=buyer();
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 const snap=await getDocs(collection(db,'users','buyer','attempts'));
 assert.equal(snap.size,1);
});

test('Sync: existing attempt cannot be modified',async()=>{
 const db=buyer();
 await setDoc(attemptRef(db),attempt);
 await assertFails(updateDoc(attemptRef(db),{correct:false}));
});

test('Sync: another user cannot access progress',async()=>{
 await setDoc(attemptRef(buyer()),attempt);
 const db=env.authenticatedContext(
  'stranger',claims('outro@gmail.com')
 ).firestore();
 await assertFails(getDoc(attemptRef(db)));
 await assertFails(getDocs(collection(db,'users','buyer','attempts')));
 await assertFails(setDoc(attemptRef(db),attempt));
});

test('Sync: administrator cannot access private progress',async()=>{
 await setDoc(attemptRef(buyer()),attempt);
 await assertFails(getDoc(attemptRef(owner())));
 await assertFails(getDocs(collection(owner(),'users','buyer','attempts')));
});

test('Sync: anonymous access is blocked',async()=>{
 await setDoc(attemptRef(buyer()),attempt);
 const db=env.unauthenticatedContext().firestore();
 await assertFails(getDoc(attemptRef(db)));
 await assertFails(setDoc(attemptRef(db),attempt));
});

test('Sync: malformed attempts are rejected',async()=>{
 const db=buyer();
 await assertFails(setDoc(attemptRef(db),{...attempt,questionId:-1}));
 await assertFails(setDoc(attemptRef(db),{...attempt,confidence:9}));
 await assertFails(setDoc(attemptRef(db),{...attempt,selectedIndex:-1}));
 await assertFails(setDoc(attemptRef(db),{...attempt,correct:'true'}));
 await assertFails(setDoc(attemptRef(db),{...attempt,admin:true}));
});

test('Sync: progress does not unlock paid question bank',async()=>{
 const db=buyer();
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 await assertFails(getDoc(doc(db,'questionPacks','pack')));
});


test('Sync: invalid identifier is rejected', async()=>{
 const db=buyer();
 const invalidId='--------------------------------';
 await assertFails(setDoc(
  doc(db,'users','buyer','attempts',invalidId),
  {...attempt,syncId:invalidId}
 ));
});

test('Sync: numeric limits are enforced', async()=>{
 const db=buyer();
 for(const patch of [
  {questionId:2147483648},
  {createdAt:8640000000000001},
  {durationMillis:9007199254740992},
  {confidence:1.5}
 ]){
  await assertFails(setDoc(
   attemptRef(db),{...attempt,...patch}
  ));
 }
});

test('Sync: question content cannot be uploaded', async()=>{
 const db=buyer();
 await assertFails(setDoc(
  attemptRef(db),
  {...attempt,prompt:'Texto da questão'}
 ));
});

test('Sync: legacy Android identifiers are accepted', async()=>{
 const db=buyer();
 const legacyId='1234567890abcdef1234567890abcdef';
 await assertSucceeds(setDoc(
  doc(db,'users','buyer','attempts',legacyId),
  {...attempt,syncId:legacyId}
 ));
});

// --- Testes de regras do manifesto e pacotes (Etapa 3, Fase D) ---

const manifest = {
 schemaVersion: 1,
 manifestVersion: 'b'.repeat(64),
 version: 'c'.repeat(64),
 total: 100,
 packCount: 2,
 generatedAt: Timestamp.fromMillis(Date.now()),
 minAppVersionCode: 0,
 packs: [
  {id:'p1',hash:'d'.repeat(64),count:50,index:0,firstId:1,lastId:50,bytes:1000},
  {id:'p2',hash:'e'.repeat(64),count:50,index:1,firstId:51,lastId:100,bytes:1000},
 ],
};

const newPack = {
 version: version,
 subject: 'Direito Previdenciário',
 index: 0,
 count: 1,
 questionsJSON: '[{"id":1}]',
 packId: 'p1',
 hash: 'd'.repeat(64),
 manifestVersion: version,
 firstId: 1,
 lastId: 1,
 bytes: 100,
};

test('Manifest: unpaid user cannot read',async()=>{
 const db=buyer();
 await assertFails(getDoc(doc(db,'config','questionBankManifest')));
});

test('Manifest: paid user can read',async()=>{
 await setDoc(doc(buyer(),'orders','buyer'),order());
 const db=owner();
 const batch=writeBatch(db);
 batch.update(doc(db,'orders','buyer'),{status:'approved',reviewedAt:serverTimestamp()});
 batch.set(doc(db,'entitlements','buyer'),{active:true,expiresAt:null,paymentId:'buyer',grantedAt:serverTimestamp()});
 await assertSucceeds(batch.commit());
 await assertSucceeds(getDoc(doc(buyer(),'config','questionBankManifest')));
});

test('Manifest: admin can create valid manifest',async()=>{
 await assertSucceeds(setDoc(doc(owner(),'config','questionBankManifest'),manifest));
});

test('Manifest: non-admin cannot create manifest',async()=>{
 await assertFails(setDoc(doc(buyer(),'config','questionBankManifest'),manifest));
});

test('Manifest: invalid schemaVersion is rejected',async()=>{
 await assertFails(setDoc(doc(owner(),'config','questionBankManifest'),{...manifest,schemaVersion:2}));
});

test('Manifest: invalid manifestVersion is rejected',async()=>{
 await assertFails(setDoc(doc(owner(),'config','questionBankManifest'),{...manifest,manifestVersion:'invalid'}));
});

test('Manifest: packCount mismatch with packs array is rejected',async()=>{
 await assertFails(setDoc(doc(owner(),'config','questionBankManifest'),{...manifest,packCount:5}));
});

test('Pack: unpaid user cannot read',async()=>{
 const db=buyer();
 await assertFails(getDoc(doc(db,'questionPacks','any-pack')));
});

test('Pack: paid user can read',async()=>{
 await setDoc(doc(buyer(),'orders','buyer'),order());
 const db=owner();
 const batch=writeBatch(db);
 batch.update(doc(db,'orders','buyer'),{status:'approved',reviewedAt:serverTimestamp()});
 batch.set(doc(db,'entitlements','buyer'),{active:true,expiresAt:null,paymentId:'buyer',grantedAt:serverTimestamp()});
 await assertSucceeds(batch.commit());
 await assertSucceeds(getDoc(doc(buyer(),'questionPacks','any-pack')));
});

test('Pack: admin can create valid pack with new fields',async()=>{
 await assertSucceeds(setDoc(doc(owner(),'questionPacks','test-pack'),newPack));
});

test('Pack: non-admin cannot create pack',async()=>{
 await assertFails(setDoc(doc(buyer(),'questionPacks','test-pack'),newPack));
});

test('Pack: invalid count is rejected',async()=>{
 await assertFails(setDoc(doc(owner(),'questionPacks','test-pack'),{...newPack,count:0}));
});

test('Pack: invalid version is rejected',async()=>{
 await assertFails(setDoc(doc(owner(),'questionPacks','test-pack'),{...newPack,version:'invalid'}));
});

test('Pack: questionsJSON too large is rejected',async()=>{
 const bigPack = {...newPack, questionsJSON: 'x'.repeat(850001)};
 await assertFails(setDoc(doc(owner(),'questionPacks','test-pack'),bigPack));
});

test('Pack: packCount > total is rejected in manifest',async()=>{
 await assertFails(setDoc(doc(owner(),'config','questionBankManifest'),{...manifest,packCount:200,total:100}));
});

// Tentativas: imutabilidade (update proibido)
test('Sync: update of existing attempt is rejected (immutability)',async()=>{
 const db=buyer();
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 await assertFails(updateDoc(attemptRef(db),{correct:false}));
});

// Tentativas: isolamento por UID - outro usuário não pode ler
test('Sync: another user cannot read attempts',async()=>{
 const db=buyer();
 await assertSucceeds(setDoc(attemptRef(db),attempt));
 const stranger=env.authenticatedContext('stranger',claims('outro@gmail.com')).firestore();
 await assertFails(getDoc(doc(stranger,'users','buyer','attempts',syncId)));
});

test('Sync: another user cannot create attempts for other UID',async()=>{
 const stranger=env.authenticatedContext('stranger',claims('outro@gmail.com')).firestore();
 await assertFails(setDoc(doc(stranger,'users','buyer','attempts',syncId),attempt));
});

