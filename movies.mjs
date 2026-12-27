// Film details. Free and keyless from Wikipedia + Wikidata; TMDB (with posters) if you add a free key.
const UA = { 'User-Agent': 'StubCollection/0.1 (local personal ticket collection)' };
const GENRES = [['Sci-fi', /science fiction|sci-?fi|cyberpunk|space/i], ['Horror', /horror|ghost/i], ['Thriller', /thriller|suspense|mystery|spy/i], ['Crime', /crime|gangster|heist|noir/i], ['Fantasy', /fantas|mytholog|superhero|supernatural/i], ['Animation', /animat|anime/i], ['Action', /action|martial|war|adventure/i], ['Comedy', /comed|satire|parody/i], ['Romance', /roman/i], ['Drama', /drama|biograph|histor|sport|family|music/i]];
export const toGenres = names => GENRES.filter(g => names.some(n => g[1].test(n))).map(g => g[0]).slice(0, 3);
const cache = new Map();
const get = async (url, headers = UA) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    if (r.ok) return r.json();
    if (r.status !== 429 || i > 1) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
    await new Promise(k => setTimeout(k, 1500 * (i + 1)));
  }
};
const claims = (e, p) => (e.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(c => c.mainsnak.datavalue?.value).filter(Boolean);
const clean = s => s.toLowerCase().replace(/\(.*?\)|[^\p{L}\p{N}]/gu, '');

async function wiki(title, year) {
  const q = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `${title} ${year || ''} film`, gsrlimit: 6, prop: 'pageprops|extracts', ppprop: 'wikibase_item', exintro: 1, explaintext: 1, exsentences: 1, exlimit: 'max', format: 'json' });
  const pages = Object.values((await get('https://en.wikipedia.org/w/api.php?' + q)).query?.pages || {}).filter(p => p.pageprops).sort((a, b) => a.index - b.index);
  const same = pages.filter(p => clean(p.title) === clean(title));
  if (!same.length) return null; // a wrong film is worse than no film
  const ents = Object.values((await get('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', ids: same.map(p => p.pageprops.wikibase_item).join('|'), props: 'claims', format: 'json' }))).entities);
  const film = ents.filter(e => claims(e, 'P577').length && (claims(e, 'P57').length || claims(e, 'P2047').length))
    .map(e => ({ e, intro: same.find(p => p.pageprops.wikibase_item === e.id)?.extract || '', dates: claims(e, 'P577').map(d => d.time.slice(1, 11)).sort() }))
    .sort((a, b) => Math.abs(a.dates[0].slice(0, 4) - (year || 2100)) - Math.abs(b.dates[0].slice(0, 4) - (year || 2100)))[0];
  if (!film) return null;
  const g = claims(film.e, 'P136').map(v => v.id), d = claims(film.e, 'P57').map(v => v.id).slice(0, 2);
  const cast = claims(film.e, 'P161').map(v => v.id).slice(0, 5), ids = [...g, ...d, ...cast], labels = {};
  if (ids.length) for (const [k, v] of Object.entries((await get('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', ids: ids.slice(0, 50).join('|'), props: 'labels', languages: 'en', format: 'json' }))).entities)) labels[k] = v.labels?.en?.value || '';
  const exact = film.dates.find(x => !x.includes('-00'));
  const named = toGenres(g.map(i => labels[i]));
  return { genres: named.length ? named : toGenres([film.intro]), director: d.map(i => labels[i]).filter(Boolean).join(', '), runtime: Math.round(+(claims(film.e, 'P2047')[0]?.amount || 0)), released: exact || '', cast: cast.map(i => labels[i]).filter(Boolean), from: 'Wikidata' };
}

async function tmdb(title, year, key) {
  const v4 = key.length > 60, h = v4 ? { Authorization: 'Bearer ' + key } : {}, k = v4 ? '' : '&api_key=' + encodeURIComponent(key), base = 'https://api.themoviedb.org/3';
  const s = await get(`${base}/search/movie?region=IN&query=${encodeURIComponent(title)}${k}`, h);
  const near = m => Math.abs((m.release_date || '1900').slice(0, 4) - (year || 2100));
  const hit = s.results.filter(m => clean(m.title) === clean(title) || clean(m.original_title) === clean(title)).sort((a, b) => near(a) - near(b))[0];
  if (!hit) return null;
  const m = await get(`${base}/movie/${hit.id}?append_to_response=credits${k}`, h);
  return { genres: toGenres(m.genres.map(g => g.name)), director: m.credits.crew.filter(c => c.job === 'Director').map(c => c.name).slice(0, 2).join(', '), runtime: m.runtime || 0, released: m.release_date || '', cast: m.credits.cast.slice(0, 5).map(c => c.name), posterPath: m.poster_path || '', from: 'TMDB' };
}

export async function lookup(title, year, key = process.env.TMDB_KEY) {
  const id = clean(title) + year;
  if (cache.has(id)) return cache.get(id);
  let r = null;
  if (key) r = await tmdb(title, year, key).catch(() => null);
  r ||= await wiki(title, year);
  cache.set(id, r);
  return r;
}

// A short introduction to an actor or director, from Wikipedia.
export async function person(name) {
  const j = await get('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', prop: 'extracts|description|info', exintro: 1, explaintext: 1, exsentences: 3, redirects: 1, inprop: 'url', titles: name, format: 'json' }));
  const p = Object.values(j.query?.pages || {})[0];
  if (!p?.extract || !/act(or|ress)|film|director|cinema|singer|comedian/i.test(p.extract + p.description)) return null;
  return { bio: p.extract.replace(/\s*\([^)]*\)/g, '').trim(), about: p.description || '', url: p.fullurl };
}
