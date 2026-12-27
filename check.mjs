// `npm run check`: says what is working. Everything marked optional can stay off.
import { existsSync, readFileSync } from 'node:fs';
const env = existsSync('.env') ? Object.fromEntries(readFileSync('.env', 'utf8').split('\n').map(l => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]])) : {};
const say = (ok, name, msg) => console.log(`${ok === true ? 'WORKS   ' : ok === false ? 'FAILED  ' : 'OFF     '} ${name}: ${msg}`);
const hit = async (u, h) => { try { return (await fetch(u, { headers: h, signal: AbortSignal.timeout(12000) })).status; } catch (e) { return e.cause?.code || e.message; } };
say(existsSync('public/vendor/eng.js'), 'Ticket photo reader', 'runs on this computer, free, no key');
const w = await hit('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q42&props=labels&languages=en&format=json', { 'User-Agent': 'StubCollection/0.1 (local personal ticket collection)' });
say(w === 200, 'Film details (Wikidata)', w === 200 ? 'free, no key' : `answered ${w}`);
if (!env.TMDB_KEY) say(null, 'Real posters (TMDB, optional)', 'add TMDB_KEY to the .env file; until then every ticket gets its own artwork');
else { const k = env.TMDB_KEY, r = await hit('https://api.themoviedb.org/3/configuration' + (k.length > 60 ? '' : '?api_key=' + encodeURIComponent(k)), k.length > 60 ? { Authorization: 'Bearer ' + k } : {}); say(r === 200, 'Real posters (TMDB)', r === 200 ? 'your key is good' : r === 401 ? 'TMDB refused this key' : `answered ${r}`); }
if (!env.SARVAM_API_KEY) say(null, 'AI (Sarvam)', 'add SARVAM_API_KEY to the .env file; until then Stub uses its own rules');
else { const r = await hit('https://api.sarvam.ai/v2/models', { 'api-subscription-key': env.SARVAM_API_KEY }); say(r === 200, 'AI (Sarvam)', r === 200 ? 'your key is good' : `answered ${r}`); }
if (env.DATABASE_URL) try { const pg = (await import('pg')).default, c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 15000 }); await c.connect(); await c.query('SELECT 1'); await c.end(); say(true, 'Database', 'connected'); } catch (e) { say(false, 'Database', e.message); }
