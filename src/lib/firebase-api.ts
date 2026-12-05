import {GoogleAuthProvider,signInWithPopup,signInWithRedirect,signOut,type User} from 'firebase/auth';
import {doc,getDoc,getDocs,onSnapshot,collection,query,where,orderBy,limit,runTransaction,writeBatch,serverTimestamp,Timestamp,updateDoc,type Firestore} from 'firebase/firestore';
import {getFirebase,type FirebaseContext} from './firebase-client';
import {pixPayload} from './pix';
import {makePacks,validateBank} from './bank-packs.mjs';
import type {Billing,Question} from './types';
import catalog from '@/data/catalog.json';
import demo from '@/data/demo.json';
import quarantinedQuestionIds from '@/data/quarantined-question-ids.json';
const quarantine = new Set(quarantinedQuestionIds);
export async function cachedStudyQuestions(uid: string): Promise<Question[]> {
  if (memoryBank?.uid === uid) return memoryBank.rows;
  const rows = await cacheRead(uid + ':' + catalog.bankVersion);
  return rows?.length === catalog.total ? rows : [];
}
const OWNER='valdenor.tavares@gmail.com';
const DEFAULT:Billing={enabled:false,amount:2000,days:0,pixKey:'',recipient:'Valdenor Tavares',city:'RECIFE',googleClientId:'',firebaseReady:false};
const adminUser=(u:User|null)=>Boolean(u?.emailVerified&&u.email?.toLowerCase()===OWNER&&u.providerData.some(p=>p.providerId==='google.com'));
function needUser(ctx:FirebaseContext){const u=ctx.auth.currentUser;if(!u||!u.emailVerified)throw new Error('Entre com sua conta Google para continuar.');return u;}
function needAdmin(ctx:FirebaseContext){const u=needUser(ctx);if(!adminUser(u))throw new Error('Área exclusiva do administrador.');return u;}
const millis=(value:any)=>value instanceof Timestamp?value.toMillis():null;
async function config(db:Firestore,user:User|null){const store=await getDoc(doc(db,'config','store'));let cfg={...DEFAULT,...(store.exists()?store.data():{}),firebaseReady:true};if(user){const privateCfg=await getDoc(doc(db,'config','billing'));if(privateCfg.exists())cfg={...cfg,...privateCfg.data()};}return cfg;}
async function current(ctx:FirebaseContext){
 const u=ctx.auth.currentUser;const admin=adminUser(u);const cfg=await config(ctx.db,u);
 const grant=u?await getDoc(doc(ctx.db,'entitlements',u.uid)):null;
 const entitlement=grant?.exists()?grant.data():null;
 const expiresAt=entitlement?(entitlement.expiresAt===null?0:millis(entitlement.expiresAt)):null;
 const access=Boolean(admin||(entitlement?.active===true&&(expiresAt===0||expiresAt!==null&&expiresAt>Date.now())));
 const order=u?await getDoc(doc(ctx.db,'orders',u.uid)):null;
 const pending=order?.exists()&&order.data().status==='pending'?{id:order.id,...order.data(),created_at:millis(order.data().createdAt)}:null;
 return {user:u?{id:u.uid,email:u.email!,name:u.displayName||u.email!}:null,admin,access,expiresAt,pending,billing:{...cfg,pixKey:admin?cfg.pixKey:''}};
}
let memoryBank:{uid:string;rows:Question[]}|null=null;
async function cacheRead(key:string):Promise<Question[]|null>{try{return await new Promise((resolve,reject)=>{const open=indexedDB.open('inssaprovaweb-firebase-bank',1);open.onupgradeneeded=()=>open.result.createObjectStore('banks');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;const req=db.transaction('banks').objectStore('banks').get(key);req.onsuccess=()=>{db.close();resolve(req.result||null)};req.onerror=()=>{db.close();reject(req.error)}}})}catch{return null}}
async function cacheWrite(key:string,rows:Question[]){try{await new Promise<void>((resolve,reject)=>{const open=indexedDB.open('inssaprovaweb-firebase-bank',1);open.onupgradeneeded=()=>open.result.createObjectStore('banks');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;const tx=db.transaction('banks','readwrite');tx.objectStore('banks').put(rows,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}}})}catch{/* Studying remains available when the device denies optional cache storage. */}}
async function paidBank(ctx:FirebaseContext){const u=needUser(ctx);if(memoryBank?.uid===u.uid)return memoryBank.rows;const version=(catalog as any).bankVersion;const cached=await cacheRead(u.uid+':'+version);if(cached&&cached.length===catalog.total){memoryBank={uid:u.uid,rows:cached};return cached;}
 const result=await getDocs(query(collection(ctx.db,'questionPacks'),where('version','==',version)));if(result.empty)throw new Error('O banco completo ainda precisa ser importado pelo administrador.');const rows=result.docs.flatMap(d=>JSON.parse(d.data().questionsJSON)) as Question[];validateBank(rows);if(rows.length!==catalog.total)throw new Error('A importação do banco ainda não foi concluída. Tente novamente depois.');memoryBank={uid:u.uid,rows};await cacheWrite(u.uid+':'+version,rows);return rows;}
export async function importQuestionBank(
 file:File,
 onProgress?:(progress:{
  sent:number;
  total:number;
  questions:number;
  phase:string;
 })=>void
){const ctx=await getFirebase();if(!ctx)throw new Error('Configure o projeto Firebase antes de importar.');needAdmin(ctx);if(file.size>30000000)throw new Error('O arquivo deve ter até 30 MB.');const rows=validateBank(JSON.parse(await file.text()));if(rows.some((row: Question & {canonicalId?: number}) => quarantine.has(row.id) || (row.canonicalId != null && quarantine.has(row.canonicalId))))throw new Error('O arquivo contém questões em quarentena editorial. A importação foi bloqueada.');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows))))).map(b=>b.toString(16).padStart(2,'0')).join('');if(hash!==(catalog as any).bankVersion)throw new Error('Selecione o arquivo seed/questions.json que acompanha esta versão do site.');const packs=makePacks(rows,hash);
let imported=0;
onProgress?.({
 sent:0,total:packs.length,questions:0,
 phase:'Enviando pacotes'
});
for(let i=0;i<packs.length;i+=10){const batch=writeBatch(ctx.db);packs.slice(i,i+10).forEach(p=>batch.set(doc(ctx.db,'questionPacks',p.id),p.data));await batch.commit();
 imported+=packs.slice(i,i+10)
  .reduce((sum,p)=>sum+p.data.count,0);
 onProgress?.({
  sent:Math.min(i+10,packs.length),
  total:packs.length,
  questions:imported,
  phase:'Enviando pacotes'
 });
}
onProgress?.({
 sent:packs.length,total:packs.length,
 questions:imported,
 phase:'Registrando versão do banco'
});
const metadataBatch=writeBatch(ctx.db);
metadataBatch.set(doc(ctx.db,'config','questionBank'),{
 version:hash,
 total:rows.length,
 packCount:packs.length
});
await metadataBatch.commit();
onProgress?.({
 sent:packs.length,total:packs.length,
 questions:rows.length,
 phase:'Importação concluída'
});
memoryBank=null;return {count:rows.length,packs:packs.length};}
export async function api(path:string,body?:any):Promise<any>{
 try{
  const route=path.split('?')[0];const ctx=await getFirebase();
  if(route==='catalog')return catalog;
  if(route==='me')return ctx?await current(ctx):{user:null,admin:false,access:false,expiresAt:null,pending:null,billing:DEFAULT};
  if(route==='questions'){
   const args=new URLSearchParams(path.split('?')[1]||'');const me=ctx?await current(ctx):null;const useDemo=args.get('demo')==='1'||!me?.access;let rows:Question[]=useDemo?demo:await paidBank(ctx!);
   const subject=args.get('subject'),topic=args.get('topic'),level=args.get('level'),text=args.get('q')?.toLocaleLowerCase('pt-BR');rows=rows.filter(q=>(!subject||q.subject===subject)&&(!topic||q.topic===topic)&&(!level||q.difficulty===level)&&(!text||(q.prompt+' '+q.topic).toLocaleLowerCase('pt-BR').includes(text)));if(args.get('format')==='cebraspe')rows=rows.filter(q=>q.options.length===2&&q.options[0]==='Certo'&&q.options[1]==='Errado');const ids=args.get('ids');if(ids!==null){const allowed=new Set(ids.split(',').slice(0,500).map(Number));rows=rows.filter(q=>allowed.has(q.id));}const total=rows.length;const count=Math.max(1,Math.min(120,Number(args.get('limit'))||20));if(args.get('shuffle')==='1'){rows=[...rows];for(let i=rows.length-1;i>0;i--){const random=new Uint32Array(1);crypto.getRandomValues(random);const j=random[0]%(i+1);[rows[i],rows[j]]=[rows[j],rows[i]];}}const offset=Math.max(0,Number(args.get('offset'))||0);return {questions:rows.slice(offset,offset+count),total,demo:useDemo};
  }
  if(!ctx)throw new Error('O projeto Firebase ainda não foi conectado. A demonstração continua disponível.');
  if(route==='auth/google'){
   const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
   try{await signInWithPopup(ctx.auth,provider)}catch(e:any){if(e.code==='auth/popup-blocked'){await signInWithRedirect(ctx.auth,provider);return {ok:true,redirect:true}}throw e;}memoryBank=null;return {ok:true};
  }
  if(route==='auth/logout'){await signOut(ctx.auth);memoryBank=null;return {ok:true}}
  const u=needUser(ctx);const cfg=await config(ctx.db,u);const orderRef=doc(ctx.db,'orders',u.uid);
  if(route==='payment/create'){
   if(!cfg.enabled||cfg.amount<=0||!cfg.pixKey)throw new Error('As vendas ainda não foram abertas.');
   await runTransaction(ctx.db,async tx=>{const existing=await tx.get(orderRef);if(existing.exists()&&existing.data().status!=='rejected')return;tx.set(orderRef,{userId:u.uid,email:u.email,name:(u.displayName||u.email!).slice(0,120),amount:cfg.amount,days:cfg.days,status:'pending',reference:'',createdAt:serverTimestamp()})});return {id:u.uid};
  }
  if(route==='payment'){
   const order=await getDoc(orderRef);if(!order.exists()||order.data().status!=='pending')throw new Error('Nenhum pagamento pendente.');const data=order.data();return {id:order.id,...data,pixKey:cfg.pixKey,recipient:cfg.recipient,code:pixPayload(cfg.pixKey,cfg.recipient,cfg.city,data.amount,order.id)};
  }
  if(route==='payment/submit'){
   if(body?.id!==u.uid)throw new Error('O pedido não pertence à sua conta.');const reference=String(body.reference||'').trim();if(reference.length<3||reference.length>150)throw new Error('Informe o nome do titular da conta pagadora.');await updateDoc(orderRef,{reference,submittedAt:serverTimestamp()});return {ok:true};
  }
  needAdmin(ctx);
  if(route==='admin'){
   const result=await getDocs(query(collection(ctx.db,'orders'),orderBy('createdAt','desc'),limit(100)));return {billing:cfg,payments:result.docs.map(d=>({id:d.id,...d.data(),created_at:millis(d.data().createdAt)}))};
  }
  if(route==='admin/settings'){
   const value={enabled:body.enabled===true,amount:Number(body.amount),days:Number(body.days),pixKey:String(body.pixKey||'').trim(),recipient:String(body.recipient||'').trim(),city:String(body.city||'').trim()};if(!Number.isInteger(value.amount)||value.amount!==2000||!Number.isInteger(value.days)||value.days!==0||value.pixKey.length>77||!value.recipient||value.recipient.length>80||!value.city||value.city.length>50)throw new Error('Confira preço, duração, chave Pix e recebedor.');if(value.enabled&&(!value.amount||!value.pixKey))throw new Error('Preencha o valor e a chave Pix antes de abrir as vendas.');const batch=writeBatch(ctx.db);batch.set(doc(ctx.db,'config','store'),{enabled:value.enabled,amount:value.amount,days:value.days});batch.set(doc(ctx.db,'config','billing'),{pixKey:value.pixKey,recipient:value.recipient,city:value.city});await batch.commit();return {ok:true};
  }
  if(route==='admin/review'){
   if(!['approve','reject'].includes(body?.action))throw new Error('Ação inválida.');const ref=doc(ctx.db,'orders',String(body.id));const grant=doc(ctx.db,'entitlements',String(body.id));await runTransaction(ctx.db,async tx=>{const row=await tx.get(ref);const old=await tx.get(grant);if(!row.exists())throw new Error('Solicitação não encontrada.');if(row.data().status!=='pending')return;
    if(body.action==='approve'&&(!row.data().reference||row.data().reference.length<3))throw new Error('O comprador ainda não informou o pagamento.');
    if(body.action==='reject'){tx.update(ref,{status:'rejected',reviewedAt:serverTimestamp()});return;}
    const previous=old.exists()?old.data():null;const lifetime=row.data().days===0||(previous?.active&&previous.expiresAt===null);const expiry=lifetime?null:Timestamp.fromMillis(Math.max(Date.now(),millis(previous?.expiresAt)||0)+row.data().days*86400000);tx.update(ref,{status:'approved',reviewedAt:serverTimestamp()});tx.set(grant,{active:true,expiresAt:expiry,paymentId:ref.id,grantedAt:serverTimestamp()});
   });return {ok:true};
  }
  throw new Error('Operação não disponível.');
 }catch(error:any){const code=error?.code;if(code==='auth/popup-closed-by-user')throw new Error('Login cancelado. Você pode tentar novamente quando quiser.');if(code==='auth/operation-not-allowed')throw new Error('Ative o provedor Google em Firebase Authentication.');if(code==='auth/unauthorized-domain')throw new Error('Autorize este endereço nos domínios do Firebase Authentication.');if(code==='permission-denied')throw new Error('Sua conta não tem permissão para essa operação. Confira o login e a liberação do acesso.');if(code==='resource-exhausted')throw new Error('A cota gratuita está temporariamente esgotada. Tente novamente após a renovação.');throw error;}
}

export function watchAccess(uid:string,onChange:()=>void){
 let stopped=false;
 let unsubscribe:(()=>void)|undefined;
 void getFirebase().then(ctx=>{
  if(stopped||!ctx||ctx.auth.currentUser?.uid!==uid)return;
  unsubscribe=onSnapshot(
   doc(ctx.db,'entitlements',uid),
   ()=>{if(!stopped&&ctx.auth.currentUser?.uid===uid)onChange();},
   error=>console.warn('Monitoramento de acesso:',error.code)
  );
 }).catch(console.warn);
 return ()=>{stopped=true;unsubscribe?.();};
}

export async function resolveSyncedQuestions(
  uid: string,
  ids: number[]
): Promise<Map<number, Question>> {
  const ctx = await getFirebase();

  if (!ctx) {
    throw new Error('Firebase indisponível.');
  }

  const user = needUser(ctx);

  if (user.uid !== uid) {
    throw new Error('Conta não autorizada.');
  }

  const identity = await current(ctx);

  if (ctx.auth.currentUser?.uid !== uid) {
    throw new Error('A conta foi alterada.');
  }

  const rows: Question[] = identity.access
    ? await paidBank(ctx)
    : demo;

  if (ctx.auth.currentUser?.uid !== uid) {
    throw new Error('A conta foi alterada.');
  }

  const requested = new Set(ids);

  return new Map(
    rows
      .filter(q => requested.has(q.id))
      .map(q => [q.id, q])
  );
}
