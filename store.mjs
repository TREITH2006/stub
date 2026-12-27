// Where everything is kept. Two versions with the same functions:
//   files on this computer, or a Postgres database. Everyone has their own login and collection in both.
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, randomBytes } from 'node:crypto';

export async function fileStore(dir) { // the same functions as the database below, kept in files on this computer
  const F = { users: path.join(dir, 'users.json'), sessions: path.join(dir, 'sessions.json') }, home = u => path.join(dir, 'people', u), T = u => path.join(home(u), 'tickets.json');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const load = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
  const save = async (f, v) => { const t = f + '.' + randomUUID(); await writeFile(t, JSON.stringify(v, null, 1), { mode: 0o600 }); await rename(t, f); };
  let queue = Promise.resolve(); const used = new Map();
  const change = (f, d, fn) => { const p = queue.then(async () => { const v = await load(f, d), r = fn(v); await save(f, v); return r; }); queue = p.catch(() => {}); return p; };
  const users = fn => change(F.users, [], fn), sessions = fn => change(F.sessions, {}, fn), me = async u => (await load(F.users, [])).find(x => x.id === u), edit = (u, v) => users(l => { const x = l.find(x => x.id === u); if (x) Object.assign(x, v); });
  return {
    tickets: u => load(T(u), null),
    async upsert(u, list) { await mkdir(path.join(home(u), 'img'), { recursive: true, mode: 0o700 }); await change(T(u), [], all => { for (const t of list) { const i = all.findIndex(x => x.id === t.id); i < 0 ? all.push(t) : all[i] = t; } }); },
    remove: (u, ids) => change(T(u), [], all => { all.splice(0, all.length, ...all.filter(t => !ids.includes(t.id))); }),
    async putImage(u, buf) { await mkdir(path.join(home(u), 'img'), { recursive: true, mode: 0o700 }); const f = randomUUID() + '.jpg'; await writeFile(path.join(home(u), 'img', f), buf, { mode: 0o600 }); return 'img/' + f; },
    async getImage(u, id) { try { return await readFile(path.join(home(u), 'img', id + '.jpg')); } catch { return null; } },
    addUser: (email, pass, name) => users(l => { if (l.some(x => x.email === email)) return; const id = randomUUID(); l.push({ id, email, pass, name }); return id; }),
    countUsers: async () => (await load(F.users, [])).length,
    findUser: async email => (await load(F.users, [])).find(x => x.email === email),
    passOf: async u => (await me(u))?.pass,
    async setPass(u, pass, keep) { await edit(u, { pass }); await sessions(m => { for (const [k, v] of Object.entries(m)) if (v.u === u && k !== keep) delete m[k]; }); },
    setName: (u, name) => edit(u, { name }), getMail: async u => { const x = await me(u); return x?.mail ? { box: x.mail, last: x.mailLast || '' } : null; }, setMail: (u, mail, mailLast) => edit(u, { mail, mailLast }),
    async dropUser(u) { await users(l => { l.splice(0, l.length, ...l.filter(x => x.id !== u)); }); await sessions(m => { for (const [k, v] of Object.entries(m)) if (v.u === u) delete m[k]; }); await rm(home(u), { recursive: true, force: true }); },
    addSession: (token, u) => sessions(m => { for (const [k, v] of Object.entries(m)) if (v.until < Date.now()) delete m[k]; m[token] = { u, until: Date.now() + 60 * 864e5 }; }),
    async session(token) { const x = (await load(F.sessions, {}))[token]; if (!x || x.until < Date.now()) return null; const u = await me(x.u); return u ? { id: u.id, email: u.email, name: u.name || '' } : null; },
    endSession: token => sessions(m => { delete m[token]; }),
    async count(u, kind, day) { const up = k => { used.set(k, (used.get(k) || 0) + 1); return used.get(k); }; if (used.size > 5000) used.clear(); return { mine: up(`${day} ${u} ${kind}`), all: up(day) }; },
    async key() { const f = path.join(dir, 'mail.key'); try { return await readFile(f, 'utf8'); } catch { const k = randomBytes(32).toString('hex'); await writeFile(f, k, { mode: 0o600 }); return k; } },
  };
}

const MAX_TICKETS = 3000, MAX_PHOTOS = 25e6; // per person, so one account can't fill the free database
export class Limit extends Error {}

export async function dbStore(url) {
  const { default: pg } = await import('pg');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new pg.Pool({ connectionString: url.replace(/[?&](sslmode|channel_binding)=[^&]*/g, m => m[0] === '?' ? '?' : ''), ssl: local ? false : { rejectUnauthorized: true }, max: 5, idleTimeoutMillis: 20000, connectionTimeoutMillis: 20000 });
  pool.on('error', e => console.error('database connection dropped:', e.message)); // it sleeps when idle; the next request reconnects
  const q = async (text, values) => (await pool.query(text, values)).rows;
  await q(`
    CREATE TABLE IF NOT EXISTS users (id uuid PRIMARY KEY, email text UNIQUE NOT NULL, pass text NOT NULL, started boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires timestamptz NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
    CREATE TABLE IF NOT EXISTS tickets (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, id text NOT NULL, data jsonb NOT NULL, PRIMARY KEY (user_id, id));
    CREATE TABLE IF NOT EXISTS images (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, data bytea NOT NULL, created timestamptz NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS images_user ON images (user_id);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS mail text, ADD COLUMN IF NOT EXISTS mail_last text;
    CREATE TABLE IF NOT EXISTS used (day date NOT NULL, who text NOT NULL, n int NOT NULL, PRIMARY KEY (day, who));`);
  return {
    async tickets(u) { const [me] = await q('SELECT started FROM users WHERE id=$1', [u]); if (!me?.started) return null; return (await q('SELECT data FROM tickets WHERE user_id=$1', [u])).map(r => r.data); },
    async upsert(u, list) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN'); await c.query('UPDATE users SET started=true WHERE id=$1', [u]); // locks this person's row, so counts stay right
        for (const t of list) await c.query('INSERT INTO tickets VALUES ($1,$2,$3) ON CONFLICT (user_id,id) DO UPDATE SET data=EXCLUDED.data', [u, t.id, JSON.stringify(t)]);
        if (+(await c.query('SELECT count(*) n FROM tickets WHERE user_id=$1', [u])).rows[0].n > MAX_TICKETS) throw new Limit(`One account can hold ${MAX_TICKETS} tickets.`);
        await c.query('COMMIT');
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    },
    async remove(u, ids) { await q('DELETE FROM tickets WHERE user_id=$1 AND id=ANY($2)', [u, ids]); },
    async putImage(u, buf) {
      // photos whose ticket was deleted over a day ago make room first (a day, so Undo still works)
      await q(`DELETE FROM images i WHERE user_id=$1 AND created < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.user_id=$1 AND (t.data->>'photo' = 'img/'||i.id||'.jpg' OR t.data->>'poster' = 'img/'||i.id||'.jpg'))`, [u]);
      const [{ n }] = await q('SELECT coalesce(sum(length(data)),0) n FROM images WHERE user_id=$1', [u]); if (+n + buf.length > MAX_PHOTOS) throw new Limit('Your photo space is full. Delete a few tickets that have photos.');
      const id = randomUUID(); await q('INSERT INTO images (id,user_id,data) VALUES ($1,$2,$3)', [id, u, buf]); return `img/${id}.jpg`;
    },
    async getImage(u, id) { return (await q('SELECT data FROM images WHERE id=$1 AND user_id=$2', [id, u]))[0]?.data || null; },
    // accounts
    async addUser(email, pass, name) { const [r] = await q('INSERT INTO users (id,email,pass,name) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id', [randomUUID(), email, pass, name]); return r?.id; },
    async setName(u, name) { await q('UPDATE users SET name=$2 WHERE id=$1', [u, name]); },
    async getMail(u) { const [r] = await q('SELECT mail, mail_last FROM users WHERE id=$1', [u]); return r?.mail ? { box: r.mail, last: r.mail_last || '' } : null; },
    async setMail(u, box, last) { await q('UPDATE users SET mail=$2, mail_last=$3 WHERE id=$1', [u, box, last]); },
    async count(u, kind, day) { const up = async who => (await q('INSERT INTO used VALUES ($1,$2,1) ON CONFLICT (day,who) DO UPDATE SET n=used.n+1 RETURNING n', [day, who]))[0].n; await q(`DELETE FROM used WHERE day < $1::date - 7`, [day]); return { mine: await up(`${u} ${kind}`), all: await up('all') }; },
    key: async () => process.env.MAIL_KEY || '',
    async countUsers() { return +(await q('SELECT count(*) n FROM users'))[0].n; },
    async findUser(email) { return (await q('SELECT id,pass FROM users WHERE email=$1', [email]))[0]; },
    async passOf(u) { return (await q('SELECT pass FROM users WHERE id=$1', [u]))[0]?.pass; },
    async setPass(u, pass, keep) { await q('UPDATE users SET pass=$2 WHERE id=$1', [u, pass]); await q('DELETE FROM sessions WHERE user_id=$1 AND token<>$2', [u, keep]); },
    async dropUser(u) { await q('DELETE FROM users WHERE id=$1', [u]); },
    async addSession(token, u) { await q('DELETE FROM sessions WHERE expires < now()'); await q(`INSERT INTO sessions VALUES ($1,$2,now() + interval '60 days')`, [token, u]); },
    async session(token) { return (await q('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires > now()', [token]))[0] || null; },
    async endSession(token) { await q('DELETE FROM sessions WHERE token=$1', [token]); },
    close: () => pool.end(),
  };
}
