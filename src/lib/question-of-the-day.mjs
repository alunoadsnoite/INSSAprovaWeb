const studyDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function studyDay(date = new Date()) {
  const parts = Object.fromEntries(studyDateFormat.formatToParts(date).map(({type, value}) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function questionOfTheDay(questions, date) {
  const active = questions.filter(q => q.active !== false && q.canonicalId == null);
  const preferred = active.filter(q => q.subject === 'Direito Previdenciário');
  const pool = (preferred.length ? preferred : active).sort((a, b) => a.id - b.id);
  if (!pool.length) return null;
  const epochDay = Date.parse(date + 'T00:00:00Z') / 86400000;
  return pool[((epochDay % pool.length) + pool.length) % pool.length];
}
