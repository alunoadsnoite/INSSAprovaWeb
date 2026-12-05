import {useEffect, useState} from 'react';
import manifest from '@/data/legislation-manifest.json';

type Article = {id: string; number: string; text: string; chapter?: string | null};
type Law = {articles: Article[]};
const sources = import.meta.glob<{default: Law}>('../data/legislation/*.json');
const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');

export default function LegislationLibrary() {
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const [loaded, setLoaded] = useState<{id: string; law: Law} | null>(null);
  const [failure, setFailure] = useState('');
  const entry = manifest.find(doc => doc.id === selected);
  const law = loaded?.id === selected ? loaded.law : null;

  useEffect(() => {
    if (!entry?.articleCount) return;
    let current = true;
    const load = sources[`../data/legislation/${entry.id}.json`];
    if (!load) {
      setFailure(entry.id);
      return;
    }
    setFailure('');
    load().then(({default: content}) => {
      if (current) setLoaded({id: entry.id, law: content});
    }).catch(() => {
      if (current) setFailure(entry.id);
    });
    return () => { current = false; };
  }, [entry]);

  const needle = normalized(search.trim());
  const articles = law?.articles.filter(article =>
    normalized(`${article.number} ${article.chapter ?? ''} ${article.text}`).includes(needle)
  ) ?? [];

  return <>
    <div className="page-heading"><div><h1>Legislação</h1><p>Encontre artigos no acervo de estudo e consulte a redação na fonte oficial.</p></div></div>
    <section className="card practice-filters">
      <label>Norma
        <select value={selected} onChange={event => { setSelected(event.target.value); setSearch(''); }}>
          <option value="">Selecione uma norma</option>
          {manifest.filter(doc => doc.articleCount > 0).map(doc => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
        </select>
      </label>
      {entry && <>
        <p>{entry.description}</p>
        <p>Data registrada no catálogo: {entry.updatedAt.replace(/^Consulta em /, '')}</p>
        <a href={entry.sourceUrl} target="_blank" rel="noreferrer">Abrir na fonte oficial</a>
        {law ? <>
          <label>Buscar por artigo ou palavra <input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
          <p role="status">{articles.length} artigos encontrados</p>
          {articles.map(article => <details key={article.id}>
            <summary>{article.number}{article.chapter ? ` · ${article.chapter}` : ''}</summary>
            <p style={{whiteSpace: 'pre-wrap'}}>{article.text}</p>
          </details>)}
        </> : <p role="status">{failure === selected ? 'O texto não pôde ser carregado. Consulte a fonte oficial.' : 'Carregando artigos…'}</p>}
      </>}
      <details>
        <summary>Normas disponíveis apenas na fonte oficial</summary>
        <ul>{manifest.filter(doc => doc.articleCount === 0).map(doc =>
          <li key={doc.id}><a href={doc.sourceUrl} target="_blank" rel="noreferrer">{doc.title}</a></li>
        )}</ul>
      </details>
    </section>
  </>;
}
