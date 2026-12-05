import {test} from 'node:test';
import assert from 'node:assert/strict';
import {questionOfTheDay, studyDay} from '../src/lib/question-of-the-day.mjs';

test('Questão do dia prioriza Previdenciário e independe da ordem do catálogo', () => {
  const rows = [
    {id: 30, subject: 'Direito Previdenciário'},
    {id: 2, subject: 'Português'},
    {id: 10, subject: 'Direito Previdenciário'},
    {id: 1, subject: 'Direito Previdenciário', canonicalId: 10},
    {id: 4, subject: 'Direito Previdenciário', active: false},
  ];
  assert.equal(questionOfTheDay(rows, '1970-01-01').id, 10);
  assert.equal(questionOfTheDay([...rows].reverse(), '1969-12-31').id, 30);
  assert.equal(questionOfTheDay(rows.slice(1, 2), '1970-01-01').id, 2);
  assert.equal(questionOfTheDay([], '1970-01-01'), null);
});

test('Dia de estudo muda à meia-noite de Fortaleza', () => {
  assert.equal(studyDay(new Date('2026-12-05T02:59:59Z')), '2026-12-04');
  assert.equal(studyDay(new Date('2026-12-05T03:00:00Z')), '2026-12-05');
});
