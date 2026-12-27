// Stub. On your computer: `npm start`, then open http://localhost:4173. Accounts and tickets are kept in data/.
// Online: set DATABASE_URL to a Postgres database and everything is kept there instead.
import './env.mjs';
import http from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { importTickets } from './mail.mjs';
import * as ai from './ai.mjs';
import { lookup, person } from './movies.mjs';
import { fileStore, dbStore, Limit } from './store.mjs';
import * as auth from './auth.mjs';
import { missing } from './public/parse.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PUB = path.join(ROOT, 'public');
const PORT = +(process.env.PORT || 4173), ONLINE = !!process.env.DATABASE_URL, MAX_USERS = +(process.env.MAX_USERS || 100);
if (process.env.RENDER && !ONLINE) { console.error('DATABASE_URL is missing. Without it everything would be lost at each restart, so Stub will not start online.'); process.exit(1); }
const db = ONLINE ? await dbStore(process.env.DATABASE_URL) : await fileStore(process.env.DATA_DIR || path.join(ROOT, 'data'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };
const MAIL_KEY = await db.key(), AI_DAILY = +(process.env.AI_DAILY || 800); // AI calls a day for everyone together
class Say extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }

const same = (a, b) => a.bookingId && a.bookingId === b.bookingId || a.title.toLowerCase() === b.title.toLowerCase() && a.date === b.date && a.time === b.time;
const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', list = (v, n, len) => Array.isArray(v) ? v.slice(0, n).map(x => text(x, len)).filter(Boolean) : [];
const num = (v, max) => Math.min(max, Math.max(0, Math.round(+v) || 0)), img = v => /^img\/[0-9a-f-]{36}\.jpg$/.test(v || '') ? v : undefined;
function tidy(t) { // keep only the fields a ticket has, at sensible sizes
  if (!t || typeof t !== 'object') throw new Say('That is not a ticket.');
  return {
    id: /^[\w-]{1,60}$/.test(t.id || '') ? t.id : randomUUID(), title: text(t.title, 120), genres: list(t.genres, 4, 30), cast: list(t.cast, 8, 80), lang: text(t.lang, 30), format: text(t.format, 20),
    date: /^\d{4}-\d\d-\d\d$/.test(t.date) ? t.date : '', time: /^\d\d:\d\d$/.test(t.time) ? t.time : '', theatre: text(t.theatre, 100), city: text(t.city, 80), screen: text(t.screen, 20), seats: list(t.seats, 20, 8), price: num(t.price, 1e6), bookingId: text(t.bookingId, 40), source: text(t.source, 30),
    rating: num(t.rating, 5), withWho: text(t.withWho, 100), note: text(t.note, 2000), director: text(t.director, 160), runtime: num(t.runtime, 900), released: /^\d{4}-\d\d-\d\d$/.test(t.released) ? t.released : '', fdfs: t.fdfs === true, via: text(t.via, 10) || undefined, photo: img(t.photo), poster: img(t.poster),
  };
}
async function enrich(u, t) {
  if (!t.title || t.genres?.length && t.cast?.length && (t.poster || !process.env.TMDB_KEY)) return t;
  const m = await lookup(t.title, +(t.date || '').slice(0, 4) || new Date().getFullYear()).catch(() => null);
  if (!m) return t;
  for (const k of ['genres', 'director', 'runtime', 'released', 'cast']) if (!t[k] || !t[k].length) t[k] = m[k];
  if (m.posterPath && !t.poster) try { const r = await fetch('https://image.tmdb.org/t/p/w780' + m.posterPath, { signal: AbortSignal.timeout(15000) }); if (r.ok) t.poster = await db.putImage(u, Buffer.from(await r.arrayBuffer())); } catch {}
  return t;
}
const mailError = e => new Say(e.authenticationFailed ? 'That password was refused. Use the 16-letter app password, not your normal one.' : `Couldn't reach your mailbox (${e.code || e.message}). Check the connection and try again.`);
async function runImport(c, login) {
  let r; try { r = await importTickets(login); } catch (e) { throw mailError(e); }
  const u = c.uid, have = await db.tickets(u) || [], fresh = []; let help = 8, unread = 0;
  for (const { raw, ...found } of r.found) {
    let t = found; if (raw && ![...have, ...fresh].some(x => same(x, t)) && help-- > 0 && await mayAsk(c, 'read', 60)) { const a = await ai.read({ text: raw, now: ai.clock(c.now) || serverClock() }); if (a?.ticket) for (const [k, v] of Object.entries(a.t)) if (!t[k]?.length && !(t[k] > 0)) t[k] = v; }
    if (!t.title || !t.date) { unread++; continue; } if (![...have, ...fresh].some(x => same(x, t))) fresh.push(await enrich(u, tidy({ ...t, id: randomUUID() })));
  }
  await db.upsert(u, fresh); return { checked: r.checked, found: r.found.length, unread, tickets: fresh };
}
const serverClock = () => ai.clock(new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 16)); // India
const mayAsk = async (c, kind, max) => { if (!ai.aiOn()) return false; const n = await db.count(c.uid, kind, new Date().toISOString().slice(0, 10)); return n.mine <= max && n.all <= AI_DAILY; };
const briefs = new Map(); // today's greeting and suggestions, so the AI is not asked twice for the same thing
const mailLogin = b => { const l = { email: text(b.email, 200).trim(), password: text(b.password, 100) }; if (!l.email.includes('@') || !l.password) throw new Say('Enter your email and the app password.'); return l; };

const COOKIE = 'stub', cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${ONLINE && !process.env.INSECURE_COOKIE ? '; Secure' : ''}`;
const enter = async (ctx, id) => { const t = auth.token(); await db.addSession(auth.digest(t), id); ctx.cookie = cookie(t, 60 * 86400); };
const callMe = v => text(v, 40).replace(/[\s<>]+/g, ' ').trim();
const strong = p => { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Say('Use a password with at least 8 characters.'); return p; };

const open = { // works before logging in
  'GET /api/status': async (_, c) => {
    const box = c.user && await db.getMail(c.user.id), l = box && auth.unlock(box.box, MAIL_KEY);
    return { ok: true, user: c.user?.email || '', name: c.user?.name || '', mail: l?.email || '', lastImport: l ? box.last : '', keeps: !!MAIL_KEY, ai: ai.aiOn(), posters: !!process.env.TMDB_KEY };
  },
    'POST /api/signup': async (b, c) => {
      const email = auth.cleanEmail(b.email), name = callMe(b.name); if (!name) throw new Say('Tell us your name.'); if (!auth.goodEmail(email)) throw new Say('Enter a valid email address.'); strong(b.password);
      if (auth.tooMany('new ' + c.ip, 10, 60)) throw new Say('Too many new accounts from here. Try again in an hour.', 429);
      if (await db.countUsers() >= MAX_USERS) throw new Say('Stub is full for now. Please try again later.', 403);
      const id = await db.addUser(email, await auth.hash(b.password), name); if (!id) throw new Say('That email already has an account. Log in instead.', 409);
      await enter(c, id); return { user: email };
    },
    'POST /api/login': async (b, c) => {
      const email = auth.cleanEmail(b.email), k = 'in ' + email; if (auth.tooMany(k, 8) || auth.tooMany('ip ' + c.ip, 40)) throw new Say('Too many tries. Wait 15 minutes, then try again.', 429);
      const u = await db.findUser(email); if (!await auth.check(text(b.password, 200), u?.pass)) throw new Say('That email and password don’t match.', 401);
      auth.forgive(k); await enter(c, u.id); return { user: email };
    },
};
const api = { // needs a login
  'GET /api/tickets': async (_, c) => ({ tickets: await db.tickets(c.uid) }),
  'POST /api/tickets': async (b, c) => {
    if (!Array.isArray(b.tickets) || b.tickets.length > 200) throw new Say('Send up to 200 tickets at a time.'); const out = [];
    for (const raw of b.tickets) { const t = tidy(raw), m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(raw.photo || ''); if (m) { const buf = Buffer.from(m[1], 'base64'); if (buf.length > 1.5e6 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Say('That photo can’t be used.'); t.photo = await db.putImage(c.uid, buf); } out.push(await enrich(c.uid, t)); }
    await db.upsert(c.uid, out); return { tickets: out };
  },
  'POST /api/delete': async (b, c) => { await db.remove(c.uid, list(b.ids, 3000, 60)); return { ok: true }; },
  'POST /api/person': async b => (await person(text(b.name, 80)).catch(() => null)) || {},
  // mailbox: with keep, the app password is saved locked, so this is done once
  'POST /api/import': async (b, c) => {
    if (auth.tooMany('mail ' + c.uid, 8)) throw new Say('Too many tries. Wait 15 minutes, then try again.', 429); c.now = b.now;
    const box = b.password ? null : await db.getMail(c.uid), l = b.password ? mailLogin(b) : box && auth.unlock(box.box, MAIL_KEY); if (!l) throw new Say('Connect your mailbox first.');
    const r = await runImport(c, l); if (box || b.keep && MAIL_KEY) await db.setMail(c.uid, auth.lock(l, MAIL_KEY), new Date().toISOString()); return r;
  },
  'POST /api/mail/off': async (_, c) => { await db.setMail(c.uid, null, null); return { ok: true }; },
  'POST /api/name': async (b, c) => { const n = callMe(b.name); if (!n) throw new Say('Enter a name.'); await db.setName(c.uid, n); return { name: n }; },
  // the AI. Each answers { off: true } when it can't help, and the page carries on without it
  'POST /api/ai/brief': async (b, c) => {
    const now = ai.clock(b.now) || serverClock(), all = await db.tickets(c.uid) || [], key = `${now.day} ${now.part} ${all.length} ${c.user.name}`, old = briefs.get(c.uid); if (old?.key === key) return old.v;
    if (all.length < 3 || !await mayAsk(c, 'brief', 15)) return { off: true }; const v = await ai.brief({ tickets: all, now, name: c.user.name, films: list(b.films, 40, 120) }); if (!v) return { off: true };
    if (briefs.size > 500) briefs.clear(); briefs.set(c.uid, { key, v }); return v;
  },
  'POST /api/ai/ask': async (b, c) => {
    if (!await mayAsk(c, 'ask', 60)) return { off: true };
    return await ai.answer({ tickets: await db.tickets(c.uid) || [], now: ai.clock(b.now) || serverClock(), name: c.user.name, films: list(b.films, 40, 120), talk: b.talk, page: text(b.page, 20), looking: text(b.looking, 60) }) || { off: true };
  },
  'POST /api/ai/read': async (b, c) => {
    const photo = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.photo || '') ? b.photo : '', words = text(b.text, 6000).trim(); if (!photo && !words) throw new Say('There is nothing to read.');
    if (!await mayAsk(c, 'read', 60)) return { off: true }; return await ai.read({ photo, text: words, now: ai.clock(b.now) || serverClock() }) || { off: true };
  },
  'POST /api/logout': async (_, c) => { await db.endSession(c.session); c.cookie = cookie('', 0); return { ok: true }; },
  'POST /api/password': async (b, c) => { if (auth.tooMany('pw ' + c.uid, 8)) throw new Say('Too many tries. Wait 15 minutes, then try again.', 429); strong(b.next); if (!await auth.check(text(b.now, 200), await db.passOf(c.uid))) throw new Say('Your current password is not right.', 403); await db.setPass(c.uid, await auth.hash(b.next), c.session); return { ok: true }; },
  'POST /api/account/delete': async (b, c) => { if (auth.tooMany('pw ' + c.uid, 8)) throw new Say('Too many tries. Wait 15 minutes, then try again.', 429); if (!await auth.check(text(b.password, 200), await db.passOf(c.uid))) throw new Say('That password is not right.', 403); await db.dropUser(c.uid); briefs.delete(c.uid); c.cookie = cookie('', 0); return { ok: true }; },
};

const LOCAL = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'", ...(ONLINE ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };
async function file(req, res, p) {
  const f = path.join(PUB, p === '/' ? 'index.html' : p), ext = path.extname(f); if (!f.startsWith(PUB + path.sep) || !TYPES[ext]) throw new Say('Not found.', 404);
  let s; try { s = await stat(f); } catch { throw new Say('Not found.', 404); }
  const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, big = /^\/(stills|cards|vendor|type|film)\//.test(p), h = { ...HEAD, 'Content-Type': TYPES[ext], ETag: tag, 'Cache-Control': big && ONLINE ? 'public, max-age=604800' : 'no-cache', Vary: 'Accept-Encoding' };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
  const part = ext === '.mp4' && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // phones ask for video in pieces
  if (ext === '.mp4') h['Accept-Ranges'] = 'bytes';
  if (part && (part[1] || part[2])) {
    const from = part[1] ? +part[1] : Math.max(0, s.size - part[2]), to = part[1] && part[2] ? Math.min(+part[2], s.size - 1) : s.size - 1;
    if (from > to || from >= s.size) { res.writeHead(416, { ...h, 'Content-Range': `bytes */${s.size}` }); return res.end(); }
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${from}-${to}/${s.size}`, 'Content-Length': to - from + 1 }); return req.method === 'HEAD' ? res.end() : pipeline(createReadStream(f, { start: from, end: to }), res, () => {});
  }
  const zip = /\.(js|css|html|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, zip ? { ...h, 'Content-Encoding': 'gzip' } : { ...h, 'Content-Length': s.size }); if (req.method === 'HEAD') return res.end();
  pipeline(createReadStream(f), ...(zip ? [createGzip({ level: 5 })] : []), res, () => {});
}
const server = http.createServer(async (req, res) => {
  const c = { uid: '', user: null, ip: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim() };
  const send = (code, v) => { if (res.headersSent) return res.end(); res.writeHead(code, { ...HEAD, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(c.cookie ? { 'Set-Cookie': c.cookie } : {}) }); res.end(JSON.stringify(v)); };
  try {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname), key = `${req.method} ${p}`; if (p === '/healthz') return send(200, { ok: true });
    if (!ONLINE && !LOCAL.has(req.headers.host)) throw new Say('Only available on this computer.', 403);
    if (req.method === 'POST' || req.headers.origin) { let h = ''; try { h = new URL(req.headers.origin).host; } catch {} if (h !== req.headers.host && (req.method !== 'POST' || req.headers.origin || ONLINE)) throw new Say('This request came from another site.', 403); }
    const priv = p.startsWith('/img/'); if (!priv && !open[key] && !api[key]) { if (p.startsWith('/api/') || !['GET', 'HEAD'].includes(req.method)) throw new Say('Not found.', 404); return await file(req, res, p); }
    { const t = /(?:^|;\s*)stub=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1]; if (t) { c.session = auth.digest(t); c.user = await db.session(c.session); } c.uid = c.user?.id; if (!open[key] && !c.uid) throw new Say('Please log in.', 401); }
    if (priv) { const id = /^\/img\/([0-9a-f-]{36})\.jpg$/.exec(p)?.[1], buf = id && await db.getImage(c.uid, id); if (!buf) throw new Say('Not found.', 404); res.writeHead(200, { ...HEAD, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800' }); return res.end(buf); }
    let body = {};
    if (req.method === 'POST') {
      if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Say('JSON only.', 415); const parts = []; let n = 0, max = open[key] ? 1e4 : 4e6;
      for await (const x of req) { if ((n += x.length) > max) throw new Say('That is too large.', 413); parts.push(x); } try { body = JSON.parse(Buffer.concat(parts).toString() || '{}') || {}; } catch { throw new Say('That could not be read.'); }
    }
    send(200, await (open[key] || api[key])(body, c));
  } catch (e) {
    if (e instanceof Say) return send(e.code, { error: e.message }); if (e instanceof Limit) return send(400, { error: e.message }); if (e instanceof URIError) return send(400, { error: 'Bad address.' });
    console.error(req.method, req.url.split('?')[0], e); send(500, { error: 'Something went wrong on our side. Try again in a moment.' });
  }
}).listen(PORT, ONLINE ? '0.0.0.0' : '127.0.0.1', () => console.log(ONLINE ? `Stub is online on port ${PORT}` : `Stub is open at http://localhost:${PORT}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
