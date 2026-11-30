import {initializeApp,getApps,type FirebaseApp} from 'firebase/app';
import {getAuth,browserLocalPersistence,setPersistence,getRedirectResult,type Auth} from 'firebase/auth';
import {getFirestore,type Firestore} from 'firebase/firestore';
export type FirebaseContext={app:FirebaseApp;auth:Auth;db:Firestore};
let contextPromise:Promise<FirebaseContext|null>|null=null;
export function getFirebase():Promise<FirebaseContext|null>{
 if(contextPromise)return contextPromise;
 contextPromise=(async()=>{
  let config:any=null;
  for(const url of ['/__/firebase/init.json','/firebase-config.json']){
   try{const r=await fetch(url,{cache:'no-store'});if(!r.ok)continue;const data=await r.json();if(typeof data.apiKey==='string'&&data.apiKey&&typeof data.projectId==='string'&&data.projectId&&typeof data.authDomain==='string'&&data.authDomain){config=data;break;}}catch{/* Local preview has no reserved Firebase configuration. */}
  }
  if(!config)return null;
  const app=getApps()[0]||initializeApp(config);const auth=getAuth(app);
  await setPersistence(auth,browserLocalPersistence).catch(()=>{});
  await getRedirectResult(auth).catch(()=>{});
  await auth.authStateReady();
  return {app,auth,db:getFirestore(app)};
 })();return contextPromise;
}
