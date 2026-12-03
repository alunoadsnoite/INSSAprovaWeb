import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makePacks,validateBank} from '../src/lib/bank-packs.mjs';
const rows=validateBank(JSON.parse(readFileSync('seed/questions.json','utf8')));const version=createHash('sha256').update(JSON.stringify(rows)).digest('hex');const packs=makePacks(rows,version);const catalog=JSON.parse(readFileSync('src/data/catalog.json','utf8'));catalog.total=rows.length;
const counts = new Map();
for (const row of rows) counts.set(row.subject, (counts.get(row.subject) ?? 0) + 1);
for (const subject of catalog.subjects) subject.count = counts.get(subject.name) ?? 0;
catalog.bankVersion=version;catalog.packCount=packs.length;writeFileSync('src/data/catalog.json',JSON.stringify(catalog));
console.log(`${rows.length} questões em ${packs.length} documentos protegidos. O banco completo não é copiado para dist.`);
