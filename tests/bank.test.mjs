import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makePacks,validateBank} from '../src/lib/bank-packs.mjs';
const catalog=JSON.parse(readFileSync('src/data/catalog.json','utf8'));
const rows=JSON.parse(readFileSync('seed/questions.json','utf8'));const version=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
test('Bank IDs and answer indexes are valid',()=>{assert.equal(validateBank(rows).length,catalog.total);assert.equal(new Set(rows.map(q=>q.id)).size,catalog.total)});
test('Packs fit Firestore limits and preserve every original question',()=>{const packs=makePacks(rows,version);assert.equal(packs.length,catalog.packCount);assert.equal(version,catalog.bankVersion);assert(packs.every(p=>Buffer.byteLength(JSON.stringify(p.data))<1000000));const restored=packs.flatMap(p=>JSON.parse(p.data.questionsJSON));assert.equal(restored.length,rows.length);assert.deepEqual(new Set(restored.map(q=>q.id)),new Set(rows.map(q=>q.id)));});
test('Catalog discipline counts match the seed', () => {
  for (const subject of catalog.subjects) {
    assert.equal(subject.count, rows.filter(row => row.subject === subject.name).length, subject.name);
  }
  assert.equal(catalog.subjects.reduce((sum, subject) => sum + subject.count, 0), rows.length);
});
test('An invalid answer index is rejected before importing',()=>{const broken={...rows[0],correctIndex:999};assert.throws(()=>validateBank([broken]));});
test('Billing-free deployment contains no Functions or App Hosting targets',()=>{const cfg=JSON.parse(readFileSync('firebase.json'));assert(!cfg.functions);assert(!cfg.apphosting);assert.equal(cfg.hosting.public,'dist');});
test('All free demo disciplines include easy, medium and hard items',()=>{const demo=JSON.parse(readFileSync('src/data/demo.json','utf8'));assert.equal(demo.length,21);assert.equal(new Set(demo.map(q=>q.subject)).size,7);assert.equal(new Set(demo.map(q=>q.difficulty)).size,3);});
