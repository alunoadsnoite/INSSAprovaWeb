'use client';
import {useEffect,useRef,useState} from 'react';
import {Home,BookOpen,ListChecks,BarChart3,CalendarDays,CreditCard,Download,Flame,Check,X,Search,Menu,LogOut,Shield,LockKeyhole,Settings,Copy,Play,CheckCircle2,Bookmark,Timer,RefreshCw,LoaderCircle,FileDown,Globe,Trophy,Zap,Sparkles,Scale,Monitor,Brain,Info,Upload,Target,ChevronDown,GraduationCap} from 'lucide-react';
import type {Question,Attempt,StudyState,Identity,Billing} from '@/lib/types';
import catalog from '@/data/catalog.json';
import encouragement from '@/data/encouragement.json';
import {synchronizeProgress} from '@/lib/progress-cloud';
import { toSyncedAttempt, validSyncedAttempt } from '@/lib/progress-sync';
import {hydrateSyncedAttempts,mergeAttempts} from '@/lib/progress-merge';
import {syncQuestionBankWeb,getSyncStateWeb,loadLocalQuestionsWeb,type SyncState} from '@/lib/question-sync-web';
import {getFirebase} from '@/lib/firebase-client';
import {api,cachedStudyQuestions,importQuestionBank,watchAccess} from '@/lib/firebase-api';
import {questionOfTheDay,studyDay} from '@/lib/question-of-the-day.mjs';
import demo from '@/data/demo.json';
import LegislationLibrary from '@/components/LegislationLibrary';
const NAV=[{id:'home',label:'Visão geral',icon:Home},{id:'practice',label:'Praticar questões',icon:BookOpen},{id:'errors',label:'Caderno de erros',icon:ListChecks},{id:'results',label:'Meu desempenho',icon:BarChart3},{id:'plan',label:'Plano de estudos',icon:CalendarDays},{id:'legislation',label:'Legislação',icon:Scale},{id:'access',label:'Meu acesso',icon:CreditCard}];
const SUBJECTS=['Direito Previdenciário','Português','Direito Administrativo','Direito Constitucional','Ética','Raciocínio Lógico','Informática'];
const SHORT:Record<string,string>={'Direito Previdenciário':'Previdenciário','Direito Administrativo':'Administrativo','Direito Constitucional':'Constitucional'};
const ICONS=[Shield,BookOpen,Scale,GraduationCap,CheckCircle2,Brain,Monitor];
const COLORS=['teal','blue','amber','purple','rose','cyan','slate'];
const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const day=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const empty=():StudyState=>({attempts:[],favorites:[],goal:30,examDate:day(new Date(Date.now()+210*86400000)),startDate:day(),progressive:false});
function percent(a:number,b:number){return b?Math.round(a/b*100):0}
function finiteDate(value:string){return new Date(value+'T12:00:00')}
function Banner({children}:{children:React.ReactNode}){return <div className="notice"><Info size={17}/><span>{children}</span></div>}
const motivationOffset = {
 home:0, before:7, after:14, goal:21
} as const;

type ExamDraft = {
  ids: number[];
  position: number;
  selected: number | null;
  answers: Record<number, number>;
  deadline: number;
  penalty: boolean;
};

function readExamDraft(key: string): ExamDraft | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null') as ExamDraft | null;
    if (!value || !Array.isArray(value.ids) || value.ids.length < 1 || value.ids.length > 120 ||
        !value.ids.every(id => Number.isSafeInteger(id) && id > 0) ||
        new Set(value.ids).size !== value.ids.length || !Number.isSafeInteger(value.deadline) ||
        !Number.isInteger(value.position) || value.position < 0 || value.position >= value.ids.length ||
        !value.answers || typeof value.answers !== 'object' ||
        typeof value.penalty !== 'boolean') return null;
    return value;
  } catch { return null; }
}

type Place = keyof typeof motivationOffset;
type Category = keyof typeof encouragement;

const categories: Category[] = [
 'bible', 'motivational', 'reformed'
];

const categoryLabels = {
 bible:'Mensagens bíblicas',
 motivational:'Mensagens motivacionais',
 reformed:'Reflexões cristãs reformadas'
};

const placeLabels = {
 home:'Tela inicial',
 before:'Antes das sessões',
 after:'Após as sessões',
 goal:'Ao atingir a meta diária'
};

function selectedCategories(state:StudyState):Category[]{
 return categories.filter(c =>
  state.encouragementTypes
   ? state.encouragementTypes.includes(c)
   : state.motivationalMessages!==false && c!=='reformed'
 );
}

function Motivation({place,state}:{
 place:Place;
 state:StudyState;
}){
 const [now,setNow]=useState(()=>new Date());

 useEffect(()=>{
  const timer=setInterval(()=>setNow(new Date()),30000);
  return ()=>clearInterval(timer);
 },[]);

 const selected=selectedCategories(state);

 if(!selected.length ||
    state.encouragementPlaces?.[place]===false) return null;

 const epochDay=Math.floor(
  Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 );

 const day=epochDay+motivationOffset[place];
 const mod=(n:number,m:number)=>((n%m)+m)%m;
 const type=selected[mod(day,selected.length)];
 const index=Math.floor(day/selected.length);

 let message='';
 let reference='';
 let source='';

 if(type==='bible'){
  const item=encouragement.bible[
   mod(index,encouragement.bible.length)
  ];
  message=item.message;
  reference=item.reference+' · Paráfrase';
 }else if(type==='reformed'){
  const item=encouragement.reformed[
   mod(index,encouragement.reformed.length)
  ];
  message=item.message;
  reference=item.author+' · Paráfrase';
  source=item.source;
 }else{
  message=encouragement.motivational[
   mod(index,encouragement.motivational.length)
  ];
 }

 return <div className="notice study-motivation">
  <Sparkles size={20} aria-hidden="true"/>
  <div className="encouragement-content">
   <strong>{place==='goal'
    ? 'Meta diária conquistada!'
    : type==='bible'
     ? 'Palavra de incentivo'
     : type==='reformed'
      ? 'Reflexão cristã reformada'
      : 'Mensagem de incentivo'}</strong>
   <p>{message}</p>
   {reference&&<small>{reference}</small>}
   {source&&<a href={source} target="_blank"
    rel="noopener noreferrer">Consultar fonte</a>}
  </div>
 </div>;
}

export default function StudyApp(){
 const [tab,setTab]=useState('home');const [mobile,setMobile]=useState(false);const [state,setState]=useState<StudyState>(empty);const [ready,setReady]=useState(false);const [loadedKey,setLoadedKey]=useState('');const [me,setMe]=useState<Identity|null>(null);const [toast,setToast]=useState('');const [busy,setBusy]=useState(false);const [modal,setModal]=useState<string|null>(null);const [exitTab,setExitTab]=useState<string|null>(null);const [installEvent,setInstallEvent]=useState<any>(null);const [offline,setOffline]=useState(false);
 const [subject,setSubject]=useState('');const [topic,setTopic]=useState('');const [level,setLevel]=useState('');const [search,setSearch]=useState('');const [size,setSize]=useState(10);const [poolCount,setPoolCount]=useState<number|null>(null);
 const [session,setSession]=useState<Question[]|null>(null);const [position,setPosition]=useState(0);const [selected,setSelected]=useState<number|null>(null);const [revealed,setRevealed]=useState(false);const [confidence,setConfidence]=useState('Dúvida');const [mode,setMode]=useState('practice');const [examAnswers,setExamAnswers]=useState<Record<number,number>>({});const [seconds,setSeconds]=useState(1800);const [summary,setSummary]=useState<{correct:number;total:number;exam:boolean;answers?:Attempt[];blank?:number;net?:number}|null>(null);const [sessionAttempts,setSessionAttempts]=useState<Attempt[]>([]);
 
 const [bankProgress,setBankProgress]=useState<{
  sent:number;
  total:number;
  questions:number;
  phase:string;
 }|null>(null);
 const [bankError,setBankError]=useState('');
 const [examSize,setExamSize]=useState(20);
 const [examDeadline,setExamDeadline]=useState(0);
 const [examOwner,setExamOwner]=useState('');
 const [examDraft,setExamDraft]=useState<ExamDraft|null>(null);
 const [examMinutes,setExamMinutes]=useState(30);
 const [examPenalty,setExamPenalty]=useState(true);
 const [cebraspePenalty,setCebraspePenalty]=useState(false);
 const [bankSyncStatus,setBankSyncStatus]=useState<{
  lastSyncAt:number;
  lastSyncedAt:number;
  pendingCount:number;
  lastStatus:string;
  lastError:string|null;
 }|null>(null);
 const [bankSyncBusy,setBankSyncBusy]=useState(false);
 const [goalInput,setGoalInput]=useState('30');const [payment,setPayment]=useState<any>(null);const [paymentReference,setPaymentReference]=useState('');const [adminData,setAdminData]=useState<any>(null);const [billingForm,setBillingForm]=useState<Billing|null>(null);const [amountInput,setAmountInput]=useState('');const [approval,setApproval]=useState<any>(null);const [storageWarning,setStorageWarning]=useState(false);const [favoritesOnly,setFavoritesOnly]=useState(false);const bankFileRef=useRef<HTMLInputElement>(null);
 const finalizedRef=useRef(false);const fileRef=useRef<HTMLInputElement>(null);const stateRef=useRef(state);stateRef.current=state;
 const notify=(message:string)=>{setToast(message);};
 const [syncBusy,setSyncBusy]=useState(false);
 const syncLock=useRef(false);
 const accountKeyRef=useRef('');
 accountKeyRef.current='inssaprovaweb-v1-'+(me?.user?.id||'visitante');

 async function syncProgress(){
   const uid=me?.user?.id;
   const key='inssaprovaweb-v1-'+uid;

   if(!uid||!ready||loadedKey!==key||syncLock.current||offline)return;

   syncLock.current=true;
   setSyncBusy(true);

   try{
     const local=stateRef.current.attempts.map(toSyncedAttempt);
     const result=await synchronizeProgress(uid,local);
     const hydrated=await hydrateSyncedAttempts(uid,result.downloaded);
     const ctx=await getFirebase();

     if(ctx?.auth.currentUser?.uid!==uid||accountKeyRef.current!==key){
       throw new Error('A conta foi alterada.');
     }

     setState(current=>({
       ...current,
       attempts:mergeAttempts(current.attempts,hydrated.attempts)
     }));

     notify(
       `Sincronização concluída. Enviadas: ${result.uploaded}. `+
       `Recebidas: ${hydrated.attempts.length}. `+
       `Pendentes: ${hydrated.pending}.`
     );
   }catch(e){
     notify('Sincronização não concluída: '+(e as Error).message);
   }finally{
     syncLock.current=false;
     setSyncBusy(false);
   }
 }

  async function syncQuestionBank(){
    const uid=me?.user?.id;
    if(!uid||!ready||bankSyncBusy||offline)return;
    setBankSyncBusy(true);
    try{
      const result=await syncQuestionBankWeb();
      const status=await getSyncStateWeb();
      setBankSyncStatus({
        lastSyncAt:status.lastCheckAt,
        lastSyncedAt:status.lastSuccessAt,
        pendingCount:0,
        lastStatus:status.lastStatus,
        lastError:status.lastError,
      });
      if(result.status==='SUCCESS'||result.status==='UP_TO_DATE'){
        notify(
          `Banco de questões ${result.status==='SUCCESS'?'atualizado':'já está atualizado'.toLowerCase()}. `+
          `Total: ${result.totalQuestions.toLocaleString('pt-BR')} questões. `+
          `Novas: ${result.newQuestions}, Revisadas: ${result.revisedQuestions}, Removidas: ${result.removedQuestions}.`
        );
      }else if(result.status==='FAILED'){
        notify('Falha ao sincronizar banco: '+(result.error||'erro desconhecido'));
      }
    }catch(e){
      notify('Falha ao sincronizar banco: '+(e as Error).message);
    }finally{
      setBankSyncBusy(false);
    }
  }

  const navigate=(id:string)=>{if(session&&mode==='exam'&&!summary){setExitTab(id);setModal('exit');return;}setSession(null);setTab(id);setMobile(false);setSummary(null);};
 async function loadMe(){try{const m=await api('me');setMe(m);return m;}catch(e){notify((e as Error).message);return null;}}
 useEffect(()=>{loadMe();const fn=(e:any)=>{e.preventDefault();setInstallEvent(e)};window.addEventListener('beforeinstallprompt',fn);const connection=()=>setOffline(!navigator.onLine);connection();window.addEventListener('online',connection);window.addEventListener('offline',connection);if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});return()=>{window.removeEventListener('beforeinstallprompt',fn);window.removeEventListener('online',connection);window.removeEventListener('offline',connection)};},[]);
 useEffect(()=>{
  const uid=me?.user?.id;
  if(!uid||me?.admin)return;
  return watchAccess(uid,()=>{void loadMe();});
 },[me?.user?.id,me?.admin]);

// Sincronização automática do banco de questões (intervalo mínimo de 6h)
// respeitado internamente por syncQuestionBankWeb.
useEffect(()=>{
  const uid=me?.user?.id;
  if(!uid||me?.admin||!ready)return;
  let timer:any;
  const run=()=>{void syncQuestionBank();};
  run();
  timer=setInterval(run,6*60*60*1000);
  return()=>{clearTimeout(timer);};
},[me?.user?.id,me?.admin,ready,syncQuestionBank]);
 const storageKey='inssaprovaweb-v1-'+(me?.user?.id||'visitante');
 const examKey = storageKey + '-exam-draft';
 useEffect(() => {
   setExamDraft(readExamDraft(examKey));
 }, [examKey]);
 useEffect(() => {
   if (!session || mode !== 'exam' || summary || examOwner !== examKey) return;
   const draft: ExamDraft = {
     ids: session.map(q => q.id), position, selected, answers: examAnswers,
     deadline: examDeadline, penalty: cebraspePenalty,
   };
   try { sessionStorage.setItem(examKey, JSON.stringify(draft)); }
   catch { setStorageWarning(true); }
   setExamDraft(draft);
 }, [session, mode, summary, examOwner, examKey, position, selected, examAnswers, examDeadline, cebraspePenalty]);
 useEffect(() => {
   if (examOwner && examOwner !== examKey) {
     setSession(null);
     setSummary(null);
     setExamOwner('');
   }
 }, [examOwner, examKey]);

 const showMotivation=ready&&loadedKey===storageKey&&selectedCategories(state).length>0;
 useEffect(()=>{setReady(false);try{const raw=localStorage.getItem(storageKey);const loaded=raw?JSON.parse(raw):empty();if(!Array.isArray(loaded.attempts)||!Array.isArray(loaded.favorites))throw new Error();setState({...empty(),...loaded});setGoalInput(String(loaded.goal||30));}catch{setState(empty());setStorageWarning(true)}setLoadedKey(storageKey);setReady(true);},[storageKey]);
 useEffect(()=>{if(ready&&loadedKey===storageKey){try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{setStorageWarning(true)}}},[state,ready,storageKey,loadedKey]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),6000);return()=>clearTimeout(t)},[toast]);
 useEffect(() => {
   if (!session || mode !== 'exam' || summary || examOwner !== examKey) return;
   const tick = () => setSeconds(Math.max(0, Math.ceil((examDeadline - Date.now()) / 1000)));
   tick();
   const timer = setInterval(tick, 1000);
   return () => clearInterval(timer);
 }, [session, mode, summary, examDeadline, examOwner, examKey]);
 useEffect(() => {
   if (session && mode === 'exam' && !summary && examOwner === examKey && seconds === 0) finishExam();
 }, [seconds, session]);
 useEffect(()=>{if(tab!=='practice')return;let alive=true;const t=setTimeout(()=>api('questions?'+new URLSearchParams({subject,topic,level,q:search,limit:'1'})).then(d=>{if(alive)setPoolCount(d.total)}).catch(()=>{if(alive)setPoolCount(null)}),250);return()=>{alive=false;clearTimeout(t)}},[tab,subject,topic,level,search,me?.access]);
 const today=day();const todayAttempts=state.attempts.filter(a=>day(new Date(a.date))===today);const done=new Set(todayAttempts.map(a=>a.question.id)).size;
 const daysLeft=Math.max(0,Math.ceil((finiteDate(state.examDate).getTime()-finiteDate(today).getTime())/86400000));const elapsed=Math.max(0,Math.floor((finiteDate(today).getTime()-finiteDate(state.startDate).getTime())/86400000));const goal=state.progressive?(daysLeft===0?state.goal:daysLeft<=60?60:elapsed<30?30:50):state.goal;
 const correctTotal=state.attempts.filter(a=>a.correct).length;const accuracy=percent(correctTotal,state.attempts.length);
 const latest=new Map<number,Attempt>();for(const a of state.attempts)latest.set(a.question.id,a);const errors=Array.from(latest.values()).filter(a=>!a.correct);
 let streak=0;const days=new Set(state.attempts.map(a=>day(new Date(a.date))));const cursor=new Date();if(!days.has(day(cursor)))cursor.setDate(cursor.getDate()-1);while(days.has(day(cursor))){streak++;cursor.setDate(cursor.getDate()-1)}
 const hours=Math.floor(state.attempts.length*2/60);const selectedCatalog=catalog.subjects.find(s=>s.name===subject);const question=session?.[position];
 function favorite(id:number){setState(s=>({...s,favorites:s.favorites.includes(id)?s.favorites.filter(i=>i!==id):[...s.favorites,id]}))}
 function openSession(questions: Question[], exam: boolean, minutes=30, penalty=false) {
   setCebraspePenalty(penalty);
   setExamOwner(exam ? examKey : '');
   setExamDeadline(exam ? Date.now() + minutes * 60000 : 0);
   finalizedRef.current=false;setSession(questions);setPosition(0);setSelected(null);setRevealed(false);setSummary(null);setConfidence('Dúvida');setMode(exam?'exam':'practice');setSeconds(minutes*60);setExamAnswers({});setSessionAttempts([]);setMobile(false);window.scrollTo({top:0,behavior:'smooth'});
 }
 function clearExamDraft() {
   try { sessionStorage.removeItem(examKey); }
   catch { setStorageWarning(true); }
   setExamDraft(null);
 }
 async function resumeExam() {
   const draft = readExamDraft(examKey);
   if (!draft) return;
   const owner = accountKeyRef.current;
   setBusy(true);
   try {
     const params = new URLSearchParams({ids: draft.ids.join(','), limit: String(draft.ids.length)});
     const result = await api('questions?' + params);
     if (owner !== accountKeyRef.current) return;
     const questions = new Map<number, Question>(result.questions.map((q: Question) => [q.id, q]));
     const ordered = draft.ids.map(id => questions.get(id));
     if (!ordered.every((q): q is Question => q !== undefined)) {
       notify('Algumas questões do simulado estão indisponíveis neste catálogo.');
       return;
     }
     const answers = Object.fromEntries(ordered.flatMap(q => {
       const option = draft.answers[q.id];
       return Number.isInteger(option) && option >= 0 && option < q.options.length ? [[q.id, option]] : [];
     }));
     const selectedOption = draft.selected;
     const validOption = selectedOption !== null && Number.isInteger(selectedOption) &&
       selectedOption >= 0 && selectedOption < ordered[draft.position].options.length;
     openSession(ordered, true, 30, draft.penalty);
     setExamDeadline(draft.deadline);
     setSeconds(Math.max(0, Math.ceil((draft.deadline - Date.now()) / 1000)));
     setExamAnswers(answers);
     setPosition(draft.position);
     setSelected(validOption ? selectedOption : null);
   } catch (error) { notify((error as Error).message); }
   finally { setBusy(false); }
 }
 async function startDailyQuestion(){
   const owner = accountKeyRef.current;
   const uid = me?.user?.id;
   const paid = Boolean(uid && me?.access && (me.expiresAt === 0 || me.admin || (me.expiresAt ?? 0) > Date.now()));
   setBusy(true);
   try {
     const pool = paid && uid ? await cachedStudyQuestions(uid) : demo;
     if (owner !== accountKeyRef.current) return;
     const date = studyDay();
     const daily: Question | null = questionOfTheDay(pool, date);
     if (!daily) {
       notify('Abra uma sessão de prática para carregar o banco neste navegador.');
       return;
     }
     if (stateRef.current.attempts.some(a => a.question.id === daily.id && studyDay(new Date(a.date)) === date)) {
       notify('Você já respondeu à questão de hoje.');
       return;
     }
     openSession([daily], false);
   } catch(e) { notify((e as Error).message); }
   finally { setBusy(false); }
 }
 async function startSession(override?:string,exam=false,reviewQuestions?:Question[],count=size,cebraspe=false){
  if (exam && readExamDraft(examKey)) {
    notify('Há um simulado salvo. Retome-o ou descarte-o em Praticar questões.');
    return;
  }
  setBusy(true);try{let questions:Question[];
   if(reviewQuestions){
const ids=reviewQuestions.slice(0,size).map(q=>q.id);
const data=await api('questions?'+new URLSearchParams({ids:ids.join(','),limit:String(Math.min(size,100))}));
questions=data.questions.filter((q:Question)=>ids.includes(q.id));
}else{const broad=override!==undefined;const params=new URLSearchParams({subject:override??subject,topic:broad?'':topic,level:broad?'':level,q:broad?'':search,limit:String(cebraspe?examSize:exam?20:count),format:cebraspe?'cebraspe':'',shuffle:'1'});if(favoritesOnly&&!broad)params.set('ids',state.favorites.join(','));const data=await api('questions?'+params);questions=data.questions;if(favoritesOnly&&!broad)questions=questions.filter((q:Question)=>state.favorites.includes(q.id));}
   if(!questions.length){notify('Nenhuma questão com esses filtros. Experimente outra matéria ou dificuldade.');return;}
   if (cebraspe && questions.length < examSize) {
     notify(`Há ${questions.length} itens de Certo ou Errado com esses filtros. Reduza a quantidade ou amplie os filtros.`);
     return;
   }
   openSession(questions, exam, cebraspe ? examMinutes : 30, cebraspe && examPenalty);
  }catch(e){notify((e as Error).message)}finally{setBusy(false)}
 }
 function answer(){if(!question||selected===null)return;if(mode==='exam'){setExamAnswers(a=>({...a,[question.id]:selected}));if(position<(session?.length||0)-1){setPosition(p=>p+1);setSelected(examAnswers[session![position+1].id]??null);}else notify('Respostas marcadas. Entregue o simulado para ver o resultado.');return;}
  const attempt:Attempt={id:crypto.randomUUID(),question,selected,correct:selected===question.correctIndex,confidence,date:new Date().toISOString()};setState(s=>({...s,attempts:[...s.attempts,attempt]}));setSessionAttempts(a=>[...a,attempt]);setRevealed(true);
 }
 function next(){if(!session)return;if(position===session.length-1){const rows=sessionAttempts;setSummary({correct:rows.filter(a=>a.correct).length,total:rows.length,exam:false});return;}setPosition(p=>p+1);setSelected(null);setRevealed(false);setConfidence('Dúvida');}
 function leaveBlank() {
   if (!question || !session) return;
   setExamAnswers(current => {
     const updated = {...current};
     delete updated[question.id];
     return updated;
   });
   if (position < session.length - 1) {
     setPosition(position + 1);
     setSelected(examAnswers[session[position + 1].id] ?? null);
   } else setSelected(null);
 }
 function finishExam(){if(!session||finalizedRef.current)return;finalizedRef.current=true;setModal(null);clearExamDraft();const answers={...examAnswers};if(question&&selected!==null)answers[question.id]=selected;const rows:Attempt[]=session.filter(q=>answers[q.id]!==undefined).map(q=>({id:crypto.randomUUID(),question:q,selected:answers[q.id],correct:answers[q.id]===q.correctIndex,confidence:'Não informada',date:new Date().toISOString()}));setState(s=>({...s,attempts:[...s.attempts,...rows]}));const correct = rows.filter(a=>a.correct).length;
  const wrong = rows.length - correct;
  setSummary({correct,total:session.length,exam:true,answers:rows,blank:session.length-rows.length,net:cebraspePenalty?correct-wrong:undefined});}
 async function install(){if(installEvent){await installEvent.prompt();const choice=await installEvent.userChoice;if(choice.outcome==='accepted')setInstallEvent(null);}else setModal('install');}
 function exportBackup(){const blob=new Blob([JSON.stringify({format:'InssAprovaWeb',version:1,exportedAt:new Date().toISOString(),data:state},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=`InssAprovaWeb-backup-${today}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);notify('Backup exportado. Guarde o arquivo em um lugar seguro.');}
 async function importBackup(file?:File){
if(!file)return;
const uid=me?.user?.id;
const key=storageKey;
try{
if(!uid||!ready||loadedKey!==key||syncLock.current)
throw new Error('Conecte sua conta antes de importar o backup.');
if(file.size>15000000)throw new Error('O backup deve ter até 15 MB.');const parsed=JSON.parse(await file.text());if(parsed.format!=='InssAprovaWeb'||parsed.version!==1||!Array.isArray(parsed.data?.attempts)||!Array.isArray(parsed.data?.favorites))throw new Error('Esse arquivo não é um backup do InssAprovaWeb.');const data=parsed.data as StudyState;if(data.attempts.length>50000||data.attempts.some(a=>typeof a.id!=='string'||!a.question||!Number.isInteger(a.question.id)||typeof a.question.prompt!=='string'||!Array.isArray(a.question.options)||a.question.options.length<2||!Number.isInteger(a.selected)||a.selected<0||a.selected>=a.question.options.length||!Number.isInteger(a.question.correctIndex)||a.question.correctIndex<0||a.question.correctIndex>=a.question.options.length||!Number.isFinite(Date.parse(a.date))))throw new Error('O backup contém registros inválidos.');const imported=data.attempts.map(a=>({...a,correct:a.correct}));
if(imported.some(a=>typeof a.correct!=='boolean'||!validSyncedAttempt(toSyncedAttempt(a))))throw new Error('O backup contém respostas incompatíveis com a sincronização.');
const hydrated=await hydrateSyncedAttempts(uid,imported.map(toSyncedAttempt));
const ctx=await getFirebase();
if(ctx?.auth.currentUser?.uid!==uid||accountKeyRef.current!==key)
throw new Error('A conta foi alterada.');
if(hydrated.pending>0)
throw new Error('O backup contém questões indisponíveis para esta conta.');
setState(s=>accountKeyRef.current!==key?s:({...s,attempts:mergeAttempts(s.attempts,hydrated.attempts),favorites:Array.from(new Set([...s.favorites,...data.favorites.filter(Number.isInteger)]))}));notify('Backup importado e combinado com seu histórico.');}catch(e){notify((e as Error).message)}finally{if(fileRef.current)fileRef.current.value=''}}
 async function loadAdmin(){setBusy(true);try{const data=await api('admin');setAdminData(data);setBillingForm(data.billing);setAmountInput((data.billing.amount/100).toFixed(2).replace('.',','));navigate('admin');}catch(e){notify((e as Error).message)}finally{setBusy(false)}}
 async function purchase(){if(!me?.user){setModal('login');return;}setBusy(true);try{await api('payment/create',{});setPaymentReference('');setPayment(await api('payment'));setModal('payment');await loadMe();}catch(e){notify((e as Error).message)}finally{setBusy(false)}}
 async function copy(text:string){try{await navigator.clipboard.writeText(text);notify('Copiado!');}catch{notify('Selecione o texto para copiar manualmente.')}}
 const pageTitle=tab==='admin'?'Administração':NAV.find(n=>n.id===tab)?.label||'Visão geral';
 return <div className="app-shell">
 <a className="skip-link" href="#main">Pular para conteúdo</a>
 {mobile&&<button className="sidebar-overlay" aria-label="Fechar menu" onClick={()=>setMobile(false)}/>}
 <aside className={'sidebar '+(mobile?'open':'')}>
  <button className="brand" onClick={()=>navigate('home')} aria-label="InssAprovaWeb início"><span className="brand-icon"><BookOpen size={23}/><span className="brand-check"><Check size={10} strokeWidth={4}/></span></span><span>INSS<span className="brand-aprova">Aprova</span><small>WEB · SEU ESPAÇO DE ESTUDOS</small></span></button>
  <div className="nav-label">SUA PREPARAÇÃO</div>
  <nav>{NAV.map(n=><button key={n.id} className={'nav-item '+(tab===n.id?'active':'')} onClick={()=>navigate(n.id)}><n.icon size={20}/><span>{n.label}</span>{n.id==='errors'&&errors.length>0&&<b>{errors.length}</b>}</button>)}</nav>
  <div className="sidebar-fill"/>
  <div className="sidebar-note"><span className="little-icon"><Sparkles size={18}/></span><strong>Um passo de cada vez.</strong><p>A constância de hoje constrói a sua próxima conquista.</p></div>
  <button className="install-sidebar" onClick={install}><Download size={18}/><span>Instalar aplicativo</span></button>
  <button className="profile" onClick={()=>me?.admin?loadAdmin():navigate('access')}><span className="avatar">{me?.user?.name?.slice(0,1).toUpperCase()||'E'}</span><span><strong>{me?.user?.name?.split(' ')[0]||'Estudante'}</strong><small>{me?.admin?'Administrador':me?.access?'Acesso completo':'Modo demonstração'}</small></span><Settings size={16}/></button>
 </aside>
 <div className="workspace">
 <header className="topbar"><div><button className="mobile-menu icon-button" aria-label="Abrir menu" onClick={()=>setMobile(true)}><Menu size={22}/></button><span className="breadcrumb">Minha preparação <span>/</span> <strong>{pageTitle}</strong></span></div><div className="top-actions"><span className="connection"><span className={offline?'dot offline':'dot'}/>{offline?'Sem conexão':'Tudo em dia'}</span><button className="top-install" onClick={install}><Download size={16}/>Instalar app</button><button className="avatar small" aria-label="Minha conta" onClick={()=>navigate('access')}>{me?.user?.name?.slice(0,1).toUpperCase()||'E'}</button></div></header>
 <main id="main">
 {storageWarning&&<Banner>O navegador não conseguiu salvar todos os dados. Exporte um backup antes de fechar.</Banner>}
 {offline&&<Banner>Você está sem conexão. O histórico já salvo continua disponível nesta tela. Reconecte-se para carregar novas questões.</Banner>}
 {session? <>
  <div className="page-heading compact"><div><span className="eyebrow">{mode==='exam'?'SIMULADO RÁPIDO':'HORA DE PRATICAR'}</span><h1>{summary?'Sessão concluída':SHORT[question?.subject||'']||question?.subject}</h1></div><button className="button ghost" onClick={()=>{if(!summary&&mode==='exam'){setExitTab(null);setModal('exit');return;}setSession(null);setSummary(null);}}>Voltar aos estudos</button></div>
  {summary?<div className="session-result card"><span className="result-icon"><Trophy size={38}/></span><span className="eyebrow">MAIS UM PASSO NA SUA PREPARAÇÃO</span><h2>Resultado da sessão</h2>{showMotivation&&<Motivation place="after" state={state}/>}<p>Você acertou <strong>{summary.correct} de {summary.total}</strong> questões nesta sessão.</p><div className="result-stats"><div><b>{percent(summary.correct,summary.total)}%</b><span>Aproveitamento</span></div><div><b>{summary.net??(summary.exam?summary.correct:summary.total-summary.correct)}</b><span>{summary.net!==undefined?'Pontos líquidos':summary.exam?'Pontos':'Oportunidades de revisão'}</span></div>{summary.exam&&<div><b>{summary.blank}</b><span>Em branco</span></div>}</div><button className="button primary" onClick={()=>{setSession(null);navigate('errors')}}><ListChecks size={18}/>Revisar meus erros</button><button className="button secondary" onClick={()=>{setSession(null);navigate('practice')}}>Praticar mais</button>{summary.exam&&summary.answers?.map(a=><div className={'exam-correction '+(a.correct?'right':'wrong')} key={a.id}><strong>{a.correct?'Certa':'Errada'} · {a.question.prompt}</strong><p>Gabarito: {a.question.options[a.question.correctIndex]}</p><p>{a.question.explanation}</p></div>)}</div>:question&&<div className="quiz-layout"><section className="quiz card"><div className="quiz-meta"><span className="tag teal">{question.difficulty}</span><span>Questão {position+1} de {session.length}</span><button className={'icon-button '+(state.favorites.includes(question.id)?'favorited':'')} onClick={()=>favorite(question.id)} aria-label={state.favorites.includes(question.id)?'Remover dos favoritos':'Favoritar questão'}><Bookmark size={21} fill={state.favorites.includes(question.id)?'currentColor':'none'}/></button></div><div className="thin-progress"><i style={{width:percent(position,session.length)+'%'}}/></div><p className="topic-label">{question.topic}</p><h2 className="question-prompt">{question.prompt}</h2><div className={'answers '+(question.options.length===2?'binary':'')}>{question.options.map((option,i)=><button key={i} disabled={revealed} className={'answer '+(selected===i?'selected ':'')+(revealed&&(i===question.correctIndex?'correct':selected===i?'incorrect':'')||'')} onClick={()=>setSelected(i)}><span className="answer-letter">{question.options.length===2?(i===0?'C':'E'):String.fromCharCode(65+i)}</span><span>{option}</span>{revealed&&i===question.correctIndex&&<Check size={20}/>}</button>)}</div>{mode!=='exam'&&!revealed&&<div className="confidence"><span>Como você se sente sobre a resposta?</span><div>{['Certeza','Dúvida','Chute'].map(c=><button key={c} className={confidence===c?'selected':''} onClick={()=>setConfidence(c)}>{c}</button>)}</div></div>}{revealed?<div className={'feedback '+(selected===question.correctIndex?'right':'wrong')}><strong>{selected===question.correctIndex?<CheckCircle2 size={20}/>:<Info size={20}/>} {selected===question.correctIndex?'Muito bem! Resposta correta.':'Essa vai para o caderno de erros.'}</strong><p>{question.explanation}</p>{question.legalReference&&<small>{question.legalReference}</small>}<small>Fonte: {question.source}</small></div>:null}<div className="quiz-footer">{mode==='exam'?<><button className="button secondary" disabled={position===0} onClick={()=>{setExamAnswers(a=>selected===null?a:{...a,[question.id]:selected});setPosition(p=>p-1);setSelected(examAnswers[session[position-1].id]??null)}}>Anterior</button><button className="button primary" disabled={selected===null} onClick={answer}>Marcar resposta</button><button className="button secondary" onClick={leaveBlank}>Deixar em branco</button></>:<button className="button primary" disabled={selected===null&&!revealed} onClick={revealed?next:answer}>{revealed?(position===session.length-1?'Concluir sessão':'Próxima questão'):'Conferir resposta'}{revealed?<Check size={18}/>:null}</button>}</div><p className="question-source">{question.source} · ID {question.id}</p></section><aside className="quiz-aside card"><span className="little-icon"><Timer size={20}/></span><h3>{mode==='exam'?'Seu simulado':'Seu ritmo, sua conquista'}</h3>{mode==='exam'?<><strong className="timer">{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</strong><p>{cebraspePenalty?'Um acerto soma 1 ponto e um erro desconta 1 ponto.':'Um acerto soma 1 ponto.'} Em branco vale zero. O comentário aparece ao entregar.</p><button className="button primary" onClick={()=>setModal('deliver')}>Entregar simulado</button></>:<>{position===0&&showMotivation&&<Motivation place="before" state={state}/>}<div className="aside-metric"><b>{done}/{goal}</b><span>da sua meta de hoje</span></div><p className="muted">As respostas são salvas a cada questão.</p></>}</aside></div>}
 </>:tab==='home'?<>
  <div className="page-heading"><div><span className="eyebrow">SUA JORNADA CONTINUA</span><h1>Olá{me?.user?.name?', '+me.user.name.split(' ')[0]:', estudante'}<span className="greeting-dot">.</span> Vamos avançar?</h1><p>Cada questão é um passo mais perto da sua aprovação.</p></div><span className="date-label"><CalendarDays size={17}/>{new Date().toLocaleDateString('pt-BR',{day:'numeric',month:'long'})}</span></div>
  {showMotivation&&<Motivation place="home" state={state}/>}
  <button className="button secondary" disabled={busy || !ready} onClick={startDailyQuestion}><CalendarDays size={17}/>Questão do dia</button>
  <div className="hero-grid"><section className="hero"><span className="tag hero-tag"><Sparkles size={14}/>FOCO NO QUE IMPORTA</span><h2>Um pouco hoje.<br/><span>Mais perto da aprovação.</span></h2><p>Transforme sua preparação em pequenos passos.<br className="desktop-break"/> Seu próximo começa com uma questão.</p><button className="button primary" disabled={busy} onClick={()=>{setSubject('');setTopic('');startSession('')}}><Play size={17} fill="currentColor"/>{busy?'Preparando…':'Começar a estudar'}</button><div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><div className="hero-book"><BookOpen size={65} strokeWidth={1.6}/><span><Check size={24} strokeWidth={3}/></span></div><span className="art-spark s1">✦</span><span className="art-spark s2">✦</span></div></section><section className="goal-card card"><div className="section-title"><h3>Meta de hoje</h3><Target size={19}/></div><div className="goal-content"><div className="donut" style={{'--progress':Math.min(100,percent(done,goal))+'%'} as React.CSSProperties}><div><b>{done}<small>/{goal}</small></b><span>questões</span></div></div><p>{done>=goal?'Meta concluída. Muito bem!':<>Faltam <strong>{goal-done} questões</strong><br/>para fechar o dia.</>}</p></div>{done>=goal&&showMotivation&&<Motivation place="goal" state={state}/>}<button className="text-button" onClick={()=>navigate('plan')}>Ajustar minha meta</button></section></div>
  <div className="stat-grid"><div className="stat-card"><span className="stat-icon teal"><CheckCircle2 size={21}/></span><div><b>{state.attempts.length.toLocaleString('pt-BR')}</b><span>Questões respondidas</span></div></div><div className="stat-card"><span className="stat-icon blue"><BarChart3 size={21}/></span><div><b>{state.attempts.length?accuracy+'%':'—'}</b><span>Seu aproveitamento</span></div></div><div className="stat-card"><span className="stat-icon amber"><Flame size={22}/></span><div><b>{streak} <small>{streak===1?'dia':'dias'}</small></b><span>Sequência de estudos</span></div></div><div className="stat-card"><span className="stat-icon purple"><BookOpen size={21}/></span><div><b>{catalog.total.toLocaleString('pt-BR')}</b><span>Questões no banco completo</span></div></div></div>
  <div className="dashboard-columns"><div><section className="card disciplines-card"><div className="section-heading"><div><h2>O que vamos estudar?</h2><p>Escolha uma disciplina e mantenha o ritmo.</p></div><button className="text-button" onClick={()=>{setSubject('');navigate('practice')}}>Ver todas</button></div><div className="discipline-list">{SUBJECTS.map((s,i)=>{const Icon=ICONS[i];const count=catalog.subjects.find(x=>x.name===s)?.count||0;const attempted=new Set(state.attempts.filter(a=>a.question.subject===s).map(a=>a.question.id)).size;return <button className="discipline-row" key={s} onClick={()=>{setSubject(s);setTopic('');navigate('practice')}}><span className={'discipline-icon '+COLORS[i]}><Icon size={22}/></span><span className="discipline-description"><strong>{SHORT[s]||s}{i===0&&<span className="priority-label">PRIORIDADE</span>}</strong><small>{count.toLocaleString('pt-BR')} questões disponíveis</small></span><span className="discipline-progress"><span>{percent(attempted,count)}%</span><span className="progress-line"><i style={{width:percent(attempted,count)+'%'}}/></span></span><span className="row-action"><Play size={15}/></span></button>})}</div></section><div className="quick-actions"><button onClick={()=>navigate('errors')}><span className="stat-icon rose"><RefreshCw size={22}/></span><span><strong>Aprenda com seus erros</strong><small>{errors.length?`${errors.length} ${errors.length===1?'questão':'questões'} para revisar`:'Seu caderno se forma a cada tentativa'}</small></span></button><button onClick={()=>startSession('',true)} disabled={busy}><span className="stat-icon blue"><Timer size={22}/></span><span><strong>Teste seus conhecimentos</strong><small>Simulado rápido · 20 questões</small></span></button></div></div><div className="right-column"><section className="card activity-card"><div className="section-title"><h3>Sua constância</h3><span className="tag neutral">7 dias</span></div><div className="activity-head"><b>{state.attempts.filter(a=>new Date(a.date).getTime()>Date.now()-7*86400000).length}</b><span>{state.attempts.filter(a=>new Date(a.date).getTime()>Date.now()-7*86400000).length===1?'questão nesta semana':'questões nesta semana'}</span></div><div className="week-chart">{Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const count=state.attempts.filter(a=>day(new Date(a.date))===day(d)).length;const max=Math.max(goal,...Array.from({length:7},(_,j)=>{const x=new Date();x.setDate(x.getDate()-6+j);return state.attempts.filter(a=>day(new Date(a.date))===day(x)).length}));return <div className={i===6?'current':''} key={i}><div className="bar-track"><i title={`${count} questões`} style={{height:Math.max(4,count/max*90)+'px'}}/></div><span>{['D','S','T','Q','Q','S','S'][d.getDay()]}</span></div>})}</div><div className="activity-footer"><span className="dot"/><span>{state.attempts.length?'Continue construindo seu hábito.':'Hoje é um ótimo dia para começar.'}</span></div></section><section className="exam-card"><span className="stat-icon teal"><CalendarDays size={22}/></span><span className="eyebrow">SEU HORIZONTE</span><h3>{daysLeft} <span>dias para se preparar</span></h3><p>Uma meta clara. Um plano possível. Um dia de cada vez.</p><span className="estimate-label">Data estimada · {finiteDate(state.examDate).toLocaleDateString('pt-BR')}</span><button className="button secondary" onClick={()=>navigate('plan')}>Ver meu plano</button></section><div className="small-note"><Shield size={18}/><p>Seu progresso fica neste aparelho.<br/><button className="text-button" onClick={exportBackup}>Exportar um backup</button></p></div></div></div>
 </>:tab==='practice'?<>
  <div className="page-heading"><div><span className="eyebrow">CONHECIMENTO SE CONSTRÓI NA PRÁTICA</span><h1>Sua próxima questão começa aqui.</h1><p>Escolha seu foco. Estude com calma. Entenda cada resposta.</p></div><span className="tag teal">{me?.access?'Banco completo':`${catalog.demoCount} questões de demonstração`}</span></div>
  <section className="card practice-filters"><div className="search-field"><Search size={20}/><input aria-label="Buscar questões" placeholder="Buscar uma palavra ou assunto…" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="filter-grid"><label>Disciplina<div className="select-wrap"><select value={subject} onChange={e=>{setSubject(e.target.value);setTopic('')}}><option value="">Todas as disciplinas</option>{SUBJECTS.map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={16}/></div></label><label>Assunto<div className="select-wrap"><select value={topic} onChange={e=>setTopic(e.target.value)}><option value="">Todos os assuntos</option>{selectedCatalog?.topics.map(t=><option key={t}>{t}</option>)}</select><ChevronDown size={16}/></div></label></div><div className="filter-bottom"><div><label>Dificuldade</label><div className="segmented">{['Todas','Fácil','Médio','Difícil'].map(l=><button key={l} className={level===(l==='Todas'?'':l)?'active':''} onClick={()=>setLevel(l==='Todas'?'':l)}>{l}</button>)}</div></div><div><label>Questões por sessão</label><div className="segmented">{[5,10,20].map(n=><button key={n} className={size===n?'active':''} onClick={()=>setSize(n)}>{n}</button>)}</div></div></div><label className="checkbox"><input type="checkbox" checked={favoritesOnly} onChange={e=>setFavoritesOnly(e.target.checked)}/><Bookmark size={16}/>Somente favoritas salvas neste aparelho</label><div className="filter-launch"><span>{poolCount===null?'Carregando disponibilidade…':`${poolCount.toLocaleString('pt-BR')} questões disponíveis com estes filtros`}</span><button className="button primary" disabled={busy||poolCount===0} onClick={()=>startSession()}>{busy?<LoaderCircle className="spin" size={18}/>:<Play size={17}/>}Iniciar prática</button><button className="button secondary" disabled={busy||poolCount===0} onClick={()=>startSession(undefined,false,undefined,1)}>Sortear uma questão</button></div></section>
  <section className="card practice-filters">
   <h2>Simulado Cebraspe</h2>
   {examDraft && <div className="filter-launch">
    <button className="button primary" disabled={busy || !ready} onClick={resumeExam}>Retomar simulado</button>
    <button className="button secondary" disabled={busy} onClick={()=>{
     if (window.confirm('Descartar as respostas do simulado salvo?')) clearExamDraft();
    }}>Descartar simulado salvo</button>
   </div>}
   <div className="filter-grid">
    <label>Quantidade<select value={examSize} onChange={e=>setExamSize(Number(e.target.value))}>{[10,20,40,60,120].map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Tempo em minutos<select value={examMinutes} onChange={e=>setExamMinutes(Number(e.target.value))}>{[15,30,60,120,210].map(n=><option key={n}>{n}</option>)}</select></label>
   </div>
   <label className="checkbox"><input type="checkbox" checked={examPenalty} onChange={e=>setExamPenalty(e.target.checked)}/>Um erro anula um acerto</label>
   <button className="button secondary" disabled={busy} onClick={()=>startSession(undefined,true,undefined,size,true)}>Iniciar simulado com os filtros selecionados</button>
  </section>
  {!me?.access&&<Banner>Você está na demonstração gratuita. O banco completo é liberado após a confirmação do pagamento Pix. <button className="text-button" onClick={()=>navigate('access')}>Conhecer o acesso</button></Banner>}
  <div className="section-heading standalone"><div><h2>Explore por disciplina</h2><p>Previdenciário é a prioridade. As outras matérias completam sua preparação.</p></div></div><div className="subject-grid">{SUBJECTS.map((s,i)=>{const Icon=ICONS[i];const meta=catalog.subjects.find(x=>x.name===s);return <button className={'card subject-card '+(subject===s?'selected':'')} key={s} onClick={()=>{setSubject(s);setTopic('');window.scrollTo({top:0,behavior:'smooth'})}}><span className={'stat-icon '+COLORS[i]}><Icon size={25}/></span><h3>{SHORT[s]||s}</h3><p>{meta?.count.toLocaleString('pt-BR')} questões · {meta?.topics.length} assuntos</p><span className="text-button">Escolher disciplina</span></button>})}</div>
 </>:tab==='legislation'?<LegislationLibrary/>:tab==='errors'?<>
  <div className="page-heading"><div><span className="eyebrow">ERRAR TAMBÉM É APRENDER</span><h1>Transforme seus erros em progresso.</h1><p>Reveja o que precisa de atenção e fortaleça sua base.</p></div>{errors.length>0&&<button className="button primary" onClick={()=>startSession('',false,errors.map(a=>a.question))}><RefreshCw size={17}/>Revisar questões</button>}</div>
  <div className="filter-pills"><button className={!subject?'active':''} onClick={()=>setSubject('')}>Todas as matérias</button>{SUBJECTS.filter(s=>errors.some(a=>a.question.subject===s)).map(s=><button className={subject===s?'active':''} key={s} onClick={()=>setSubject(s)}>{SHORT[s]||s}</button>)}</div>
  {errors.filter(a=>!subject||a.question.subject===subject).length?errors.filter(a=>!subject||a.question.subject===subject).map(a=><article className="card error-card" key={a.question.id}><div className="quiz-meta"><span className="tag rose">Revisar</span><span>{SHORT[a.question.subject]||a.question.subject}</span><button className="icon-button" aria-label="Favoritar questão" onClick={()=>favorite(a.question.id)}><Bookmark size={18} fill={state.favorites.includes(a.question.id)?'currentColor':'none'}/></button></div><h3>{a.question.prompt}</h3><p>{a.question.topic}</p><button className="text-button" onClick={()=>startSession('',false,[a.question])}>Tentar novamente</button><details><summary>Ver comentário</summary><p><strong>Gabarito: {a.question.options[a.question.correctIndex]}</strong></p><p>{a.question.explanation}</p><small>{a.question.source}</small></details></article>):<div className="card empty-state"><span className="empty-icon"><CheckCircle2 size={38}/></span><h2>Um novo começo, sem pendências.</h2><p>As questões que você errar aparecerão aqui, organizadas por matéria. Quando acertá-las na revisão, elas saem da lista ativa.</p><button className="button primary" onClick={()=>{setSubject('');navigate('practice')}}>Praticar questões</button></div>}
 </>:tab==='results'?<>
  <div className="page-heading"><div><span className="eyebrow">EVOLUÇÃO QUE VOCÊ CONSEGUE VER</span><h1>Seu esforço deixa marcas.</h1><p>Acompanhe seu desempenho e descubra onde concentrar a revisão.</p></div><button className="button secondary" onClick={exportBackup}><FileDown size={17}/>Exportar histórico</button></div>
  <div className="stat-grid"><div className="stat-card"><span className="stat-icon teal"><BookOpen size={22}/></span><div><b>{state.attempts.length}</b><span>Resoluções</span></div></div><div className="stat-card"><span className="stat-icon blue"><BarChart3 size={22}/></span><div><b>{state.attempts.length?accuracy+'%':'—'}</b><span>Acertos gerais</span></div></div><div className="stat-card"><span className="stat-icon purple"><Sparkles size={22}/></span><div><b>{latest.size}</b><span>Questões distintas</span></div></div><div className="stat-card"><span className="stat-icon rose"><RefreshCw size={22}/></span><div><b>{errors.length}</b><span>Erros para revisar</span></div></div></div>
  <section className="card"><div className="section-heading"><div><h2>Desempenho por disciplina</h2><p>Aproveitamento nas primeiras tentativas, para acompanhar seu domínio sem repetir gabaritos.</p></div></div><div className="performance-list">{SUBJECTS.map((s,i)=>{const first=new Map<number,Attempt>();state.attempts.filter(a=>a.question.subject===s).forEach(a=>{if(!first.has(a.question.id))first.set(a.question.id,a)});const rows=Array.from(first.values());const rate=percent(rows.filter(a=>a.correct).length,rows.length);return <div className="performance-row" key={s}><strong>{SHORT[s]||s}</strong><div className="progress-line"><i style={{width:rate+'%'}}/></div><span>{rows.length?rate+'%':'—'}</span><small>{rows.length} inéditas respondidas</small></div>})}</div></section>
  <section className="card recent-card"><div className="section-heading"><div><h2>Últimas respostas</h2><p>Seu histórico mais recente neste aparelho.</p></div></div>{state.attempts.length?state.attempts.slice(-12).reverse().map(a=><div className="history-row" key={a.id}><span className={'stat-icon '+(a.correct?'teal':'rose')}>{a.correct?<Check size={18}/>:<X size={18}/>}</span><div><strong>{a.question.prompt}</strong><small>{SHORT[a.question.subject]||a.question.subject} · {new Date(a.date).toLocaleDateString('pt-BR')}</small></div><span className="tag neutral">{a.confidence}</span></div>):<div className="inline-empty">Sua primeira resposta será o começo deste histórico.</div>}</section>
 </>:tab==='plan'?<>
  <div className="page-heading"><div><span className="eyebrow">UM PLANO QUE CABE NA SUA VIDA</span><h1>Consistência vale mais que pressa.</h1><p>Organize sua meta e avance com um objetivo claro.</p></div><span className="tag teal">{daysLeft} dias de preparação</span></div>
  <div className="plan-layout"><section className="card settings-card"><span className="stat-icon teal"><Target size={24}/></span><h2>Sua meta diária</h2><p>Uma quantidade possível. Todos os dias.</p><label>Questões por dia<input type="number" min="1" max="500" value={goalInput} onChange={e=>setGoalInput(e.target.value)}/></label><button className="button primary" onClick={()=>{const n=Number(goalInput);if(!Number.isInteger(n)||n<1||n>500){notify('Escolha entre 1 e 500 questões por dia.');return;}setState(s=>({...s,goal:n,progressive:false}));notify('Meta atualizada. A progressão automática foi desativada.')}}>Salvar minha meta</button><div className="settings-divider"/><label>Data estimada da prova<input type="date" value={state.examDate} min={today} onChange={e=>{if(e.target.value)setState(s=>({...s,examDate:e.target.value}))}}/></label><p className="help-text">Uma estimativa para organizar seus estudos. Não é uma data oficial do concurso.</p></section><section className="card progressive-card"><span className="tag teal"><Sparkles size={14}/>PLANO PROGRESSIVO</span><h2>210 dias.<br/>Um passo de cada vez.</h2><p>Comece com uma carga leve e aumente o ritmo conforme a prova se aproxima.</p><div className="phases"><div><span className="phase-marker"/><div><strong>Construir a base</strong><small>Primeiros 30 dias</small></div><b>30<small>questões/dia</small></b></div><div><span className="phase-marker"/><div><strong>Ganhar consistência</strong><small>Próximos 120 dias</small></div><b>50<small>questões/dia</small></b></div><div><span className="phase-marker"/><div><strong>Consolidar e revisar</strong><small>Últimos 60 dias</small></div><b>60<small>questões/dia</small></b></div></div><div className="plan-total"><strong>10.500</strong><span>resoluções de referência, incluindo revisões.<br/>O volume não garante classificação.</span></div><button className="button primary" onClick={()=>{setState(s=>({...s,progressive:true,startDate:today,examDate:day(new Date(Date.now()+210*86400000))}));notify('Plano de 210 dias ativado. Sua meta de hoje é 30 questões.')}}>{state.progressive?'Reiniciar plano de 210 dias':'Ativar plano de 210 dias'}</button>{state.progressive&&<span className="active-message"><CheckCircle2 size={16}/>Plano ativo · meta de hoje: {goal} questões</span>}</section></div>
  <section className="card encouragement-settings">
 <h2>Mensagens de incentivo</h2>
 <p>Personalize as mensagens da sua preparação.</p>
 {categories.map(c=>
  <label className="checkbox" key={c}>
   <input type="checkbox"
    checked={selectedCategories(state).includes(c)}
    onChange={e=>{
     const checked=e.target.checked;
     setState(s=>({
      ...s,
      encouragementTypes:checked
       ? [...selectedCategories(s),c]
       : selectedCategories(s).filter(x=>x!==c)
     }));
    }}/>
   {categoryLabels[c]}
  </label>
 )}
 <div className="settings-divider"/>
 <h3>Onde exibir</h3>
 {(Object.keys(placeLabels) as Place[]).map(p=>
  <label className="checkbox" key={p}>
   <input type="checkbox"
    checked={state.encouragementPlaces?.[p]!==false}
    disabled={!selectedCategories(state).length}
    onChange={e=>{
     const checked=e.target.checked;
     setState(s=>({
      ...s,
      encouragementPlaces:{
       ...s.encouragementPlaces,[p]:checked
      }
     }));
    }}/>
   {placeLabels[p]}
  </label>
 )}
 <small>94 mensagens disponíveis offline.</small>
</section>
  <Banner>Dedique aproximadamente 60% da prática a Previdenciário. Inclua erros e acertos com dúvida nas revisões. Um dia perdido não acumula automaticamente toda a carga no seguinte.</Banner>
 </>:tab==='admin'&&me?.admin?<>
  <div className="page-heading"><div><span className="eyebrow">PAINEL DO ADMINISTRADOR</span><h1>Seu conteúdo. Seu negócio.</h1><p>Configure a cobrança e libere os acessos após conferir os pagamentos na sua conta.</p></div><button className="button secondary" onClick={loadAdmin}><RefreshCw size={17}/>Atualizar</button></div>
  {billingForm&&<section className="card admin-settings"><div className="section-heading"><div><h2>Configuração de acesso</h2><p>O Pix é direto para sua conta. A confirmação é feita por você.</p></div><span className={'tag '+(billingForm.enabled?'teal':'amber')}>{billingForm.enabled?'Vendas abertas':'Vendas ainda fechadas'}</span></div><div className="filter-grid"><label>Preço (R$)<input value="20,00" readOnly/></label><label>Duração em dias (0 = sem prazo)<input value="Sem vencimento" readOnly/></label><label>Chave Pix<input value={billingForm.pixKey} placeholder="E-mail, celular, CPF ou chave aleatória" onChange={e=>setBillingForm({...billingForm,pixKey:e.target.value})}/></label><label>Nome do recebedor<input value={billingForm.recipient} onChange={e=>setBillingForm({...billingForm,recipient:e.target.value})}/></label><label>Cidade do recebedor<input value={billingForm.city} onChange={e=>setBillingForm({...billingForm,city:e.target.value})}/></label></div><Banner>O login utiliza Firebase Authentication. Habilite o provedor Google no projeto e mantenha este endereço entre os domínios autorizados.</Banner><label className="checkbox"><input type="checkbox" checked={billingForm.enabled} onChange={e=>setBillingForm({...billingForm,enabled:e.target.checked})}/>Abrir vendas depois de preencher e testar os dados</label><button className="button primary" disabled={busy} onClick={async()=>{setBusy(true);try{const amount=Math.round(Number(amountInput.replace(',','.'))*100);if(!Number.isFinite(amount))throw new Error('Informe um preço válido.');await api('admin/settings',{...billingForm,amount});await loadMe();notify('Configuração salva.');}catch(e){notify((e as Error).message)}finally{setBusy(false)}}}>Salvar configuração</button></section>}
  <section className="card admin-settings"><div className="section-heading"><div><h2>Banco protegido de questões</h2><p>Importe o arquivo seed/questions.json que acompanha esta versão. O arquivo completo fica no Firestore, protegido pelas regras de acesso.</p></div></div><button className="button secondary" disabled={busy} onClick={()=>bankFileRef.current?.click()}><Upload size={17}/>
{busy&&bankProgress?'Importando...':'Importar banco completo'}
</button>

{bankProgress&&<div
 role="status"
 aria-live="polite"
 style={{marginTop:20,padding:16,borderRadius:12,
 background:'rgba(22,163,74,0.08)'}}>
 <strong>{bankError?'Importação interrompida':bankProgress.phase}</strong>
 <progress
  max={100}
  value={bankProgress.phase==='Importação concluída'
   ?100
   :bankProgress.total
    ?Math.floor(bankProgress.sent/bankProgress.total*99)
    :0}
  style={{width:'100%',height:18,
   accentColor:'#16a34a',marginTop:12}}
 />
 <p>{bankProgress.sent} de {bankProgress.total} pacotes enviados</p>
 <p>{bankProgress.questions.toLocaleString('pt-BR')} questões importadas</p>
 {busy&&<small>Não feche nem atualize esta página.</small>}
 {bankProgress.phase==='Importação concluída'&&
  <strong style={{color:'#16a34a'}}>
   Banco publicado com sucesso!
  </strong>}
 {bankSyncStatus&&<div style={{marginTop:16,padding:12,borderRadius:8,background:'#f8fafc'}}>
  <strong style={{display:'block',marginBottom:8}}>Sincronização incremental do banco</strong>
  <div style={{display:'flex',gap:16,fontSize:'0.85rem',color:'#64748b'}}>
   <span><strong>Última verificação:</strong> {bankSyncStatus.lastSyncAt>0?new Date(bankSyncStatus.lastSyncAt).toLocaleString('pt-BR'):'—'}</span>
   <span><strong>Última sincronização:</strong> {bankSyncStatus.lastSyncedAt>0?new Date(bankSyncStatus.lastSyncedAt).toLocaleString('pt-BR'):'—'}</span>
   <span><strong>Estado:</strong> {bankSyncStatus.lastStatus}</span>
  </div>
  {bankSyncStatus.pendingCount>0&&<div style={{marginTop:8,fontSize:'0.85rem',color:'#64748b'}}>Registros pendentes: {bankSyncStatus.pendingCount}</div>}
  {bankSyncStatus.lastError&&<div style={{marginTop:8,fontSize:'0.85rem',color:'#dc2626'}}>{bankSyncStatus.lastError}</div>}
  <button className="button secondary" disabled={bankSyncBusy} onClick={syncQuestionBank} style={{marginTop:12,fontSize:'0.85rem',padding:'6px 12px'}}>
   {bankSyncBusy?'Sincronizando...':'Sincronizar banco agora'}
  </button>
 </div>}</div>}

{bankError&&<p role="alert" style={{color:'#dc2626'}}>
 Falha na importação: {bankError}
</p>}
<input className="hidden" ref={bankFileRef} type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);try{setBankError('');
setBankProgress({
 sent:0,total:0,questions:0,
 phase:'Validando arquivo'
});
const result=await importQuestionBank(
 file,setBankProgress
);notify(`${result.count.toLocaleString('pt-BR')} questões importadas com proteção de acesso.`);}catch(error){
 setBankError((error as Error).message);
 notify((error as Error).message);
}finally{setBusy(false);if(bankFileRef.current)bankFileRef.current.value=''}}}/></section>
  <section className="card recent-card"><div className="section-heading"><div><h2>Pagamentos e liberações</h2><p>Confira o valor e o nome do pagador no seu banco antes de aprovar.</p></div></div>{adminData?.payments?.length?adminData.payments.map((p:any)=><div className="payment-admin-row" key={p.id}><div><strong>{p.name}</strong><small>{p.email}</small><small>{p.reference?`Dados informados pelo pagador: ${p.reference}`:'Transferência ainda não informada'}</small></div><div><strong>{money(p.amount)}</strong><small>{p.days===0?'Sem prazo':`${p.days} dias`}</small><span className="tag neutral">{p.status==='approved'?'Aprovado':p.status==='rejected'?'Não confirmado':'Aguardando conferência'}</span></div>{p.status==='pending'&&<div className="payment-admin-actions"><button className="button primary" onClick={()=>setApproval(p)}>Conferir e aprovar</button><button className="text-button" onClick={async()=>{try{await api('admin/review',{id:p.id,action:'reject'});await loadAdmin();notify('Solicitação marcada como não confirmada.');}catch(e){notify((e as Error).message)}}}>Não confirmar</button></div>}</div>):<div className="inline-empty"><CreditCard size={28}/><p>As solicitações de acesso aparecerão aqui.</p></div>}</section>
 </>:<>
  <div className="page-heading"><div><span className="eyebrow">SUA PREPARAÇÃO, SEM COMPLICAÇÃO</span><h1>Mais foco para a sua conquista.</h1><p>Acesse o conteúdo completo com sua conta Google e pague por Pix.</p></div>{me?.admin&&<button className="button secondary" onClick={loadAdmin}><Settings size={17}/>Administrar acessos</button>}</div>
  <div className="access-layout"><section className="card access-card"><span className="tag teal">INSS APROVA COMPLETO</span><h2>Sua preparação<br/>em um só lugar.</h2><p>Questões comentadas, revisão dos erros e uma rotina que faz sentido.</p><ul>{[`${catalog.total.toLocaleString('pt-BR')} questões no banco completo`,'7 disciplinas, com prioridade em Previdenciário','Questões fáceis, médias e difíceis','Caderno de erros e favoritos','Plano de 210 dias e metas ajustáveis','Site instalável no celular e computador'].map(item=><li key={item}><CheckCircle2 size={18}/>{item}</li>)}</ul><div className="price">{me?.access?<><strong>Acesso liberado</strong><span>{me.admin?'Conta do administrador':me.expiresAt===0?'Sem prazo de expiração':me.expiresAt?`Válido até ${new Date(me.expiresAt).toLocaleDateString('pt-BR')}`:''}</span></>:(me?.billing.amount??0)>0?<><strong>{money(me!.billing.amount)}</strong><span>{me!.billing.days===0?'Pagamento único · acesso sem prazo':`Pagamento Pix · ${me!.billing.days} dias de acesso`}</span></>:<><strong>Acesso em preparação</strong><span>Preço e condições serão definidos pelo administrador.</span></>}</div>{me?.access?<button className="button primary full" onClick={()=>navigate('practice')}><BookOpen size={18}/>Ir para minhas questões</button>:<button className="button primary full" disabled={!me?.billing.enabled||busy} onClick={purchase}><CreditCard size={18}/>{me?.pending?'Ver pagamento pendente':'Solicitar acesso por Pix'}</button>}<p className="help-text">O acesso é liberado após a conferência do Pix pelo administrador. A transferência não gera liberação automática.</p></section><div className="right-column"><section className="card account-card"><span className="stat-icon blue"><Globe size={24}/></span><h3>Sua conta</h3>{me?.user?<><strong>{me.user.name}</strong><p>{me.user.email}</p><span className="tag teal">{me.admin?'Administrador':me.access?'Acesso completo':'Demonstração'}</span>{!me.admin&&<button className="text-button" disabled={syncBusy} onClick={async()=>{await api('auth/logout',{});await loadMe();notify('Você saiu da conta.')}}><LogOut size={16}/>Sair da conta</button>}</>:<><p>Entre com sua conta Google para vincular a compra e acompanhar sua liberação.</p><button className="button secondary" onClick={()=>setModal('login')}>Entrar com Google</button></>}{!me?.billing.firebaseReady&&<p className="help-text">O login Google será habilitado após conectar este site ao projeto Firebase.</p>}</section><section className="card backup-card"><span className="stat-icon purple"><Download size={23}/></span><h3>Seu histórico é importante.</h3>
{me?.user&&<>
<p>Sincronize suas respostas com o aplicativo Android utilizando a mesma conta Google.</p>
<button className="button primary full"
 disabled={syncBusy||offline||!ready||loadedKey!==storageKey||busy}
 onClick={syncProgress}>
 <RefreshCw size={18}/>
 {syncBusy?'Sincronizando...':'Sincronizar agora'}
</button>
</>}<p>Seu progresso é salvo neste navegador. Você também pode sincronizar ou exportar um backup.</p><button className="button secondary full" onClick={exportBackup}><FileDown size={17}/>Exportar backup</button><button className="text-button" onClick={()=>fileRef.current?.click()}><Upload size={16}/>Importar backup do site</button></section><div className="small-note"><LockKeyhole size={18}/><p>A demonstração tem {catalog.demoCount} questões gratuitas. Seu acesso completo é verificado na sua conta.</p></div></div></div>
 </>}
 <footer className="footer"><span><BookOpen size={15}/>InssAprovaWeb</span><p>Estudos independentes. Sem vínculo com o INSS ou com o Governo Federal.</p><button onClick={()=>setModal('about')}>Sobre e privacidade</button></footer>
 </main></div>
 <input className="hidden" ref={fileRef} type="file" accept="application/json,.json" onChange={e=>importBackup(e.target.files?.[0])}/>
 {toast&&<div className="toast" role="status"><Info size={18}/>{toast}<button aria-label="Fechar aviso" onClick={()=>setToast('')}><X size={17}/></button></div>}
 {(modal||approval)&&<div className="modal-backdrop" onClick={()=>{setModal(null);setApproval(null)}}><section className="modal card" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" aria-label="Fechar" onClick={()=>{setModal(null);setApproval(null)}}><X size={22}/></button>
 {approval?<><span className="stat-icon amber"><Shield size={24}/></span><h2 id="modal-title">Confirmar pagamento recebido</h2><p>Confira no seu banco o Pix de <strong>{money(approval.amount)}</strong> enviado por <strong>{approval.name}</strong>.</p><p>{approval.reference?`Dados do pagador: ${approval.reference}`:'Pagamento ainda não informado.'}</p><Banner>A aprovação libera {approval.days===0?'acesso sem prazo':`${approval.days} dias de acesso`} à conta {approval.email}.</Banner><button className="button primary full" disabled={busy} onClick={async()=>{setBusy(true);try{await api('admin/review',{id:approval.id,action:'approve'});setApproval(null);await loadAdmin();notify('Pagamento aprovado e acesso liberado.');}catch(e){notify((e as Error).message)}finally{setBusy(false)}}}>Recebi o Pix. Liberar acesso.</button></>:modal==='install'?<><span className="stat-icon teal"><Download size={26}/></span><h2 id="modal-title">Leve seus estudos com você.</h2><p>Instale o InssAprovaWeb na tela inicial.</p><div className="install-step"><strong>No iPhone ou iPad</strong><p>Abra no Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”.</p></div><div className="install-step"><strong>No Android</strong><p>Abra o menu do Chrome e selecione “Instalar aplicativo” ou “Adicionar à tela inicial”.</p></div><p className="help-text">É necessário estar conectado para carregar novas questões e validar o acesso. O histórico já salvo permanece no aparelho.</p></>:modal==='login'?<><span className="stat-icon blue"><Globe size={26}/></span><h2 id="modal-title">Sua conta, sua preparação.</h2><p>Use a conta Google que você deseja vincular ao pagamento e ao acesso.</p>{me?.billing.firebaseReady?<button className="button primary full" disabled={busy} onClick={async()=>{setBusy(true);try{await api('auth/google',{});await loadMe();setModal(null);notify('Conta Google conectada.');}catch(e){notify((e as Error).message)}finally{setBusy(false)}}}>Entrar com Google</button>:<Banner>O projeto Firebase ainda não foi conectado. Você pode conhecer a demonstração enquanto a configuração é concluída.</Banner>}<button className="text-button" onClick={()=>{setModal(null);navigate('practice')}}>Continuar na demonstração gratuita</button></>:modal==='payment'&&payment?<><span className="stat-icon teal"><CreditCard size={25}/></span><h2 id="modal-title">Seu acesso está quase pronto.</h2><p>Transfira <strong>{money(payment.amount)}</strong> por Pix para <strong>{payment.recipient}</strong>. Confira o nome no aplicativo do seu banco.</p><label>Chave Pix<div className="copy-field"><input readOnly value={payment.pixKey}/><button aria-label="Copiar chave Pix" onClick={()=>copy(payment.pixKey)}><Copy size={18}/></button></div></label><button className="button secondary full" onClick={()=>copy(payment.code)}><Copy size={17}/>Copiar Pix Copia e Cola</button><label>Nome do titular da conta pagadora<input value={paymentReference} placeholder="Nome completo de quem realizou o Pix" onChange={e=>setPaymentReference(e.target.value)}/></label><button className="button primary full" disabled={busy||paymentReference.trim().length<3} onClick={async()=>{setBusy(true);try{await api('payment/submit',{id:payment.id,reference:paymentReference});setModal(null);await loadMe();notify('Pagamento informado. Aguarde a conferência do administrador.');}catch(e){notify((e as Error).message)}finally{setBusy(false)}}}>Já realizei o pagamento</button><p className="help-text">Informar a transferência não libera o acesso. A liberação acontece após o administrador confirmar o recebimento.</p></>:modal==='deliver'?<><h2 id="modal-title">Entregar simulado?</h2><p>Suas respostas serão registradas e os comentários ficarão disponíveis.</p><button className="button primary full" onClick={()=>{finishExam();setModal(null)}}>Entregar e ver resultado</button></>:modal==='exit'?<><h2 id="modal-title">Sair deste simulado?</h2><p>Você pode salvar para retomar neste navegador ou descartar o simulado. O cronômetro continua contando se você salvar.</p><button className="button primary full" onClick={()=>{clearExamDraft();setSession(null);setSummary(null);if(exitTab)setTab(exitTab);setExitTab(null);setModal(null)}}>Sair do simulado</button><button className="button secondary full" onClick={()=>{
  setSession(null);setSummary(null);setTab(exitTab ?? 'practice');setExitTab(null);setModal(null);
}}>Salvar e sair</button><button className="button secondary full" onClick={()=>setModal(null)}>Continuar respondendo</button></>:<><span className="stat-icon teal"><Info size={25}/></span><h2 id="modal-title">Feito para estudar com propósito.</h2><p>InssAprovaWeb é um projeto independente de Valdenor Tavares, sem vínculo com o INSS ou com o Governo Federal.</p><p>O banco foi aproveitado do APK 3.0.0 e recebeu o lote de 300 questões autorais. Créditos e fontes são exibidos nas correções. Consulte a legislação oficial atualizada.</p><p>O histórico de respostas e os favoritos ficam no seu navegador. Ao utilizar a sincronização manual, os registros das respostas são armazenados no Firebase Firestore, vinculados à sua conta Google. O histórico sincronizado pode ser compartilhado entre o INSSAprova Android e o InssAprovaWeb. Favoritos e metas permanecem locais nesta versão. O login é gerenciado pelo Firebase Authentication. Pedidos Pix e autorizações ficam no Firestore para controlar o acesso.</p><p>Para apagar o histórico local, remova os dados deste site no navegador; exporte um backup antes. Essa operação não exclui os registros sincronizados na nuvem. Para solicitar a exclusão dos dados sincronizados ou tratar questões sobre sua conta, procure o administrador.</p><button className="button secondary full" onClick={exportBackup}><FileDown size={17}/>Exportar meus dados de estudo</button></>}
 </section></div>}
 </div>
}
