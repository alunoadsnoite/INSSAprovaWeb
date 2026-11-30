export const SUBJECTS=['Direito Previdenciário','Português','Direito Administrativo','Direito Constitucional','Ética','Raciocínio Lógico','Informática'];
export function validateBank(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>100000)throw new Error('Banco de questões inválido.');
 const ids=new Set();for(const q of rows){if(!Number.isSafeInteger(q.id)||q.id<=0||ids.has(q.id)||!SUBJECTS.includes(q.subject)||typeof q.prompt!=='string'||!q.prompt.trim()||typeof q.topic!=='string'||!Array.isArray(q.options)||q.options.length<2||q.options.length>10||q.options.some(o=>typeof o!=='string'||!o.trim())||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>=q.options.length||typeof q.explanation!=='string'||typeof q.source!=='string')throw new Error('Questão inválida ou ID repetido: '+q.id);ids.add(q.id);}
 return rows;
}
export function makePacks(rows,version){
 validateBank(rows);if(!/^[a-f0-9]{64}$/.test(version))throw new Error('Versão do banco inválida.');
 const packs=[];for(const subject of SUBJECTS){let part=[];let byteCount=2;const flush=()=>{if(!part.length)return;const data={version,subject,index:packs.length,count:part.length,questionsJSON:JSON.stringify(part)};packs.push({id:version.slice(0,16)+'_'+String(packs.length).padStart(4,'0'),data});part=[];byteCount=2;};
  for(const q of rows.filter(r=>r.subject===subject)){const bytes=new TextEncoder().encode(JSON.stringify(q)).length+1;if(bytes>700000)throw new Error('Questão excede o tamanho de um documento.');if(part.length>=150||byteCount+bytes>700000)flush();part.push(q);byteCount+=bytes;}flush();}
 return packs;
}
