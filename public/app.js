import { art, src, wide, light, lettering, assign, GENRES } from './art.js';
import { parseTicket, missing, LANGS } from './parse.js';
import { FILMS } from './films.js';
import { OSCARS, INDIA } from './oscars.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}|\(.*?\)|[^\p{L}\p{N}]/gu, '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (n, w, m = w + 's') => `${n} ${n === 1 ? w : m}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = d => new Date(d + 'T12:00'), dstr = d => d ? `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : 'No date';
const clock = t => { if (!t) return ''; const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nowKey = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${today()}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const DAYNAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const greeting = () => { const h = new Date().getHours(); return `Good ${h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening'}`; };
const rightNow = () => { const d = new Date(); return `${DAYNAME[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]}, ${clock(nowKey().slice(11))}`; };
const IND = { Kannada: 'Sandalwood', Hindi: 'Bollywood', Tamil: 'Kollywood', Telugu: 'Tollywood', Malayalam: 'Mollywood', English: 'Hollywood' };
const SHOWS = ['Early morning', 'Morning', 'Matinee', 'Evening', 'Night'];
const show = t => { const h = +(t.time || '18').slice(0, 2); return SHOWS[h < 9 ? 0 : h < 12 ? 1 : h < 16 ? 2 : h < 20 ? 3 : 4]; };

// ---------- storage: the local server when it is running, otherwise this browser
let tickets = [], server = null, hall = null, skipped = new Set();
const KEY = 'stub.tickets.v1';
const post = async (path, body = {}) => { let r, j; try { r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); } catch { throw new Error('Couldn’t reach Stub. Check your connection and try again.'); } if (r.status === 401 && server?.user) location.reload(); if (!r.ok || j.error) throw new Error(j.error || 'The server did not answer.'); return j; };
const keepHere = () => { try { localStorage.setItem(KEY, JSON.stringify(tickets)); } catch { toast('This browser is full, so the last photo was not kept.'); } };
let me = null, brief = null, briefKey = ''; // me: the name kept in this browser when there is no server
async function loadAll() {
  try { const r = await fetch('api/status'); if (r.ok && /json/.test(r.headers.get('content-type') || '')) server = await r.json(); } catch {}
  if (server && !server.user) return;
  if (server) { tickets = (await (await fetch('api/tickets')).json()).tickets; if (!tickets) { tickets = []; server.fresh = true; } }
  else { try { me = localStorage.getItem('stub.me'); tickets = JSON.parse(localStorage.getItem(KEY)); } catch {} tickets = (Array.isArray(tickets) ? tickets : []).filter(t => !t.demo); }
  try { skipped = new Set(JSON.parse(localStorage.getItem('stub.skip') || '[]')); } catch {}
  sort();
}
const myName = () => server ? server.name : me || '', inside = () => server ? !!server.user : !!me;
const shortlist = n => suggest(n, 12).map(x => x.f.title);
async function think() { // ask the AI for a greeting, a taste reading and picks; the page works without them
  const k = `${today()} ${greeting()} ${tickets.length}`; if (!server?.ai || tickets.length < 3 || k === briefKey) return; briefKey = k;
  try { const b = await post('api/ai/brief', { now: nowKey(), films: shortlist(36) }); if (b.off) return; brief = b; } catch { return; }
  const h = $('#hello'), t = $('#reading'); if (h && brief.hello) reveal(h, brief.hello); if (t && brief.taste) reveal(t, brief.taste); if ($('#picks')) $('#picks').innerHTML = picks();
}
const reveal = (el, words) => { el.textContent = words; if (!calm) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900 }); };
const sort = () => { tickets.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)); assign(tickets); };
async function save(list) {
  if (server) list = (await post('api/tickets', { tickets: list })).tickets;
  for (const t of list) { const i = tickets.findIndex(x => x.id === t.id); i < 0 ? tickets.push(t) : tickets[i] = t; }
  sort(); if (!server) keepHere(); return list;
}
async function drop(ids) { if (server) await post('api/delete', { ids }); tickets = tickets.filter(t => !ids.includes(t.id)); if (!server) keepHere(); }
let toastT; function toast(msg, act, fn) { const el = $('#toast'); el.textContent = msg; if (act) { const b = document.createElement('button'); b.type = 'button'; b.textContent = act; b.onclick = () => { el.classList.remove('on'); fn(); }; el.append(b); } el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), act ? 7000 : 3800); const d = $$('dialog[open]').at(-1); (d || document.body).append(el); }

// ---------- what makes a ticket special
function edition(t) {
  const first = tickets.filter(x => norm(x.title) === norm(t.title)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  if (t.fdfs || t.released && t.date === t.released && t.time && t.time < '10:00') return ['First day first show', 'gold'];
  if (/IMAX|4DX|ScreenX|ICE/i.test(t.format)) return [t.format, 'holo'];
  if (first && first.id !== t.id && tickets.some(x => x.id === t.id)) return ['Watched again', 'twice'];
  if (t.time >= '21:30') return ['Night show', 'night'];
  if (/3D/.test(t.format)) return ['3D', 'holo'];
  return ['', 'plain'];
}
const FINISH = { gold: ['#c3a068', '#1b130a'], holo: ['#1b191a', '#ebe3d6'], night: ['#1f2a35', '#dfe5e8'], twice: ['#4a141d', '#f0e2d6'], plain: ['#e6ddcd', '#1a1414'] };
const picture = t => art(t);
const titleSize = t => { const [, , , w] = lettering(t), words = t.title.split(/[\s-]+/), long = Math.max(4, ...words.map(x => x.length)), n = t.title.length; return Math.min(86 / long / w, Math.sqrt(1050 / Math.max(6, n) / w), w < .45 ? 25 : 14.5); };
const seatText = t => t.seats?.[0] || '';
function card(t, { tag = 'button', back = false, large = false } = {}) {
  const [ed, foil] = edition(t), [font, caps, space] = lettering(t);
  return `<${tag} ${tag === 'button' ? 'type="button"' : ''} class="tk ${foil} ${back ? 'back' : ''}" data-id="${esc(t.id)}" aria-label="${esc(`${t.title}, ${dstr(t.date)}, ${t.theatre || 'theatre not set'}${ed ? ', ' + ed : ''}`)}"><span class="turn"><span class="face"><span class="pic">${art(t, large)}</span><span class="tt" style="font-family:'${font}',serif;font-size:${titleSize(t).toFixed(1)}cqw;letter-spacing:${space}em;${caps ? 'text-transform:uppercase' : ''}">${esc(t.title || 'Film name')}</span><span class="st"><span class="th">${esc(t.theatre || 'Theatre')}<span class="ar">${esc([t.city, t.screen && 'Screen ' + t.screen].filter(Boolean).join(', ') || '\u00a0')}</span></span><span class="dt">${esc(dstr(t.date))}<span>${esc([clock(t.time), t.lang].filter(Boolean).join(', '))}</span></span><span class="se"><small>${t.seats?.length > 1 ? plural(t.seats.length, 'seat') : 'Seat'}</small>${esc(seatText(t) || '?')}</span>${ed ? `<span class="ed">${esc(ed)}</span>` : ''}</span><span class="foil"></span></span>${tag === 'div' ? rear(t, ed) : ''}</span></${tag}>`;
}
const rear = (t, ed) => `<span class="face bk"><h3>${esc(t.title)}</h3><dl>${[['Seats', t.seats?.join(', ')], ['With', t.withWho], ['Industry', IND[t.lang] || t.lang], ['Director', t.director], t.photo ? 0 : ['Cast', t.cast?.slice(0, 3).join(', ')], ['Paid', t.price ? '₹' + t.price.toLocaleString('en-IN') : ''], ['From', t.source === 'Other' ? '' : t.source], t.photo ? 0 : ['Booking', t.bookingId]].filter(r => r && r[1]).map(r => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl>${/^(img\/[\w-]+\.jpg|data:image\/jpeg;base64,[\w+/=]+)$/.test(t.photo || '') ? `<img class="shot" src="${t.photo}" alt="Photo of the original ticket">` : `<span class="stamp">${esc(ed || show(t) + ' show')}</span>`}</span>`;

// tilt and foil follow the pointer
addEventListener('pointermove', e => {
  const k = e.target.closest?.('.tk'); $$('.tk.live').forEach(x => x !== k && still(x)); if (!k || calm || e.pointerType === 'touch') return;
  const r = k.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; k.classList.add('live');
  k.style.setProperty('--ry', ((x - .5) * 11).toFixed(1) + 'deg'); k.style.setProperty('--rx', ((.5 - y) * 8).toFixed(1) + 'deg'); k.style.setProperty('--fx', (100 - x * 100).toFixed(0) + '%'); k.style.setProperty('--fy', (100 - y * 100).toFixed(0) + '%');
}, { passive: true });
const still = k => { k.classList.remove('live'); for (const p of ['--rx', '--ry', '--fx', '--fy']) k.style.removeProperty(p); };

// ---------- sums
const tally = (list, fn) => { const m = new Map(); for (const t of list) for (const k of [fn(t)].flat()) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const hours = l => Math.round(l.reduce((s, t) => s + (t.runtime || 140), 0) / 60);
const seatCount = l => Object.fromEntries(tally(l, t => t.seats?.[0]));
const main = t => t.genres?.[0];
const mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0;
const genreRating = g => mean(tickets.filter(t => t.rating && main(t) === g).map(t => t.rating));

function suggest(n = 6, each = 2) { // scores every film we know against what you watched and how you rated it
  const w = {}, l = {}, seen = new Set(tickets.map(t => norm(t.title))), loved = new Map();
  for (const t of tickets) { const v = t.rating ? t.rating - 2.4 : 1; t.genres?.forEach((g, i) => w[g] = (w[g] || 0) + v / (i + 1)); if (t.lang) l[t.lang] = (l[t.lang] || 0) + v; if ((t.rating || 0) >= 4) for (const p of [...(t.director || '').split(', '), ...(t.cast || [])]) if (p && !loved.has(p)) loved.set(p, t.title); }
  const wm = Math.max(1, ...Object.values(w)), lm = Math.max(1, ...Object.values(l)), y = new Date().getFullYear(), now = today();
  const all = FILMS.filter(f => !seen.has(norm(f.title)) && !skipped.has(f.title) && f.cast.length).map(f => {
    const fit = f.genres.reduce((s, g, i) => s + (w[g] || 0) / wm / (i + 1), 0) / 1.5, who = [...f.director.split(', '), ...f.cast].filter(p => loved.has(p)), soon = f.released > now;
    return { f, soon, who, s: fit * 3 + (l[f.lang] || 0) / lm * 1.1 + Math.min(2, who.length) * 1.1 + (f.year >= y - 1 ? 1.3 : f.year >= y - 4 ? .6 : 0) + (f.bp ? .5 : 0) };
  }).sort((a, b) => b.s - a.s);
  const out = [], langs = {}; for (const x of all) { if ((langs[x.f.lang] || 0) >= each) continue; langs[x.f.lang] = (langs[x.f.lang] || 0) + 1; out.push(x); if (out.length === n) break; }
  return out.map(x => { const g = [...x.f.genres].sort((a, b) => (w[b] || 0) - (w[a] || 0))[0], r = genreRating(g), p = x.who[0];
    return { ...x, why: p ? `${p}, who you loved in ${loved.get(p)}.` : r ? `You rate ${low(g)} ${r.toFixed(1)} out of 5.` : `You watch a lot of ${low(g)}.` }; });
}
function picks() { // the AI's choices first, topped up with our own
  const mine = suggest(40, 40), seen = new Set(tickets.map(t => norm(t.title))), ai = (brief?.picks || []).filter(p => !skipped.has(p.title) && !seen.has(norm(p.title))).map(p => ({ f: FILMS.find(f => f.title === p.title), why: p.why })).filter(p => p.f), has = new Set(ai.map(p => p.f.title));
  return [...ai, ...(ai.length ? mine : suggest()).filter(x => !has.has(x.f.title))].slice(0, 6).map(({ f, why }) => pick(f, why)).join('');
}
const pick = (f, why) => `<article class="pick"><div class="sc">${art(f, true)}</div><div class="in"><h3>${esc(f.title)}</h3><p class="meta">${esc([IND[f.lang] || f.lang, f.released > today() ? `releases ${dstr(f.released)}` : f.year, f.genres.slice(0, 2).join(' and ').toLowerCase()].join(', '))}</p><p>${esc(why)}</p><p class="meta">With ${f.cast.slice(0, 2).map(p => `<button type="button" class="link" data-who="${esc(p)}">${esc(p)}</button>`).join(' and ')}</p><div class="row"><button class="btn" type="button" data-seen="${esc(f.title)}">I've seen it</button><button class="btn line" type="button" data-skip="${esc(f.title)}">Not for me</button></div></div></article>`;
const low = g => ({ Thriller: 'thrillers', Comedy: 'comedies', Drama: 'dramas', Romance: 'romances', Crime: 'crime films' })[g] || g.toLowerCase();

// ---------- pages
let onScreen = 0, timer = 0;
const play = i => {
  const l = tickets.slice(0, 8); if (!l.length) return hall?.show('stills/ring1.webp', '#cfcac2');
  onScreen = (i + l.length) % l.length; const t = l[onScreen], box = $('.now'); hall?.show(wide(t), light(t)); if (!box) return;
  const old = $('.tk', box), d = document.createElement('div'); d.innerHTML = card(t, { large: true }); const k = d.firstChild; if (old && !calm) { old.style.cssText += ';position:absolute;inset:0'; old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in-out' }).onfinish = () => old.remove(); k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, easing: 'ease-in-out' }); } else old?.remove(); box.append(k);
};
const cycle = () => { clearInterval(timer); if (!calm) timer = setInterval(() => { if (!document.hidden && scrollY < innerHeight * .5 && !$('dialog[open]') && location.hash.slice(1) in { tickets: 1, '': 1 } && !$('.now .tk.live')) play(onScreen + 1); }, 11000); };

const lately = () => { const t = tickets.find(t => t.date && t.date <= today()), next = tickets.filter(t => t.date > today()).at(-1), n = tickets.filter(t => t.date === today())[0]; return n ? `Tonight’s ticket is ${n.title}, ${n.theatre || 'theatre not set'}${n.time ? ' at ' + clock(n.time) : ''}.`.replace('Tonight’s', n.time >= '17:00' ? 'Tonight’s' : 'Today’s') : next ? `Next up is ${next.title} on ${dstr(next.date)}.` : t ? `Last time it was ${t.title}, ${dstr(t.date)}.` : ''; };
setInterval(() => { const c = $('#clock'); if (c && c.textContent !== rightNow()) { c.textContent = rightNow(); const g = $('#greet'); if (g) g.textContent = `${greeting()}, ${myName()}.`; } }, 5000);

const filt = { q: '', lang: '', genre: '', ed: '', by: 'new' };
const PAGES = {
  tickets() {
    const n = tickets.length;
    return `<section class="hero"><div class="say"><p class="clock" id="clock">${rightNow()}</p><h1 id="greet">${greeting()}, ${esc(myName())}.</h1><p>${n ? `${plural(n, 'show')}, ${hours(tickets)} hours in the dark.` : 'Your wall is empty for now. Take a photo of a ticket and it becomes your first card.'}</p>${n ? `<p id="hello">${esc(brief?.hello || lately())}</p>` : ''}<div class="acts"><button class="btn main" type="button" data-do="add">${n ? 'Add a ticket' : 'Add your first ticket'}</button>${n ? '<button class="btn" type="button" data-do="rewind">Play my rewind</button>' : ''}</div></div><div class="now"></div></section>
    <section class="band"><div class="wrap"><div class="head"><h2>Your tickets</h2></div><div class="tools"><input id="fq" type="search" placeholder="Search film, theatre, actor or friend" aria-label="Search tickets" value="${esc(filt.q)}">${sel('lang', 'All industries', tally(tickets, t => t.lang).map(([k]) => [k, IND[k] || k]))}${sel('genre', 'All genres', tally(tickets, main).map(([k]) => [k, k]))}${sel('by', '', [['new', 'Newest first'], ['old', 'Oldest first'], ['best', 'Best rated'], ['name', 'Film name']])}</div><div id="wall"></div></div></section>`;
  },
  taste() {
    if (tickets.length < 3) return `<section class="hero short"><div class="say"><h1>Three tickets and we can read your taste.</h1><p>You have ${tickets.length} so far.</p><div class="acts"><button class="btn main" type="button" data-do="add">Add a ticket</button></div></div></section>`;
    const g = tally(tickets, main).slice(0, 7), sh = tally(tickets, show), seats = tally(tickets, t => t.seats?.[0]), row = tally(tickets, t => t.seats?.[0]?.[0])[0], hallT = tally(tickets, t => t.theatre)[0];
    const yr = tickets[0].date.slice(0, 4), months = MON.map((m, i) => [m, tickets.filter(t => t.date.startsWith(`${yr}-${String(i + 1).padStart(2, '0')}`)).length]), mx = Math.max(...months.map(m => m[1])), peak = months.find(m => m[1] === mx);
    const best = g.map(([k]) => [k, genreRating(k)]).filter(x => tickets.filter(t => main(t) === x[0] && t.rating).length > 1).sort((a, b) => b[1] - a[1])[0], solo = tickets.filter(t => t.rating && !t.withWho), crowd = tickets.filter(t => t.rating && t.withWho), friend = tally(tickets, t => t.withWho)[0], spent = tickets.reduce((s, t) => s + (t.price || 0), 0);
    const names = tally(tickets, t => [...new Set([...(t.director || '').split(', '), ...(t.cast || [])])]).filter(x => x[1] > 0).slice(0, 16), when = { 'Early morning': 'before sunrise', Morning: 'in the morning', Matinee: 'in the afternoon', Evening: 'in the evening', Night: 'late at night' }[sh[0][0]];
    return `<section class="hero short"><div class="say"><h1>You like ${low(g[0][0])}, ${when}${row ? `, from row ${esc(row[0])}` : ''}.</h1><p>${seats[0] ? `The glowing seats are the ones you've sat in. ${esc(seats[0][0])} is yours: ${plural(seats[0][1], 'time')}.` : 'Add seat numbers to light up the hall.'}</p><p id="reading">${esc(brief?.taste || '')}</p></div></section>
    <section class="band paper"><div class="wrap two"><div><h2>${esc(g[0][0])} leads your taste</h2><p style="margin:10px 0 24px">Shows by main genre, with your average rating. Tap one to see its tickets.</p><div class="bars" style="--c:#b7a48c;--top:#6d1a26">${g.map(([k, n]) => `<button type="button" class="bar" data-genre="${esc(k)}"><span>${esc(k)}</span><i style="--v:${n / g[0][1]}"><small><b>${plural(n, 'show')}</b>${genreRating(k) ? `, ${genreRating(k).toFixed(1)}/5` : ''}</small></i></button>`).join('')}</div></div>
      <div><h2>What your tickets say</h2><ul class="facts">${[best && best[0] !== g[0][0] ? `You watch ${low(g[0][0])} the most, but you rate ${low(best[0])} highest, at ${best[1].toFixed(1)}.` : best && `You watch ${low(best[0])} the most and rate it highest too, at ${best[1].toFixed(1)}.`, solo.length > 1 && crowd.length > 1 && `Alone you rate films ${mean(solo.map(t => t.rating)).toFixed(1)}. With company, ${mean(crowd.map(t => t.rating)).toFixed(1)}.`, friend && friend[1] > 1 && `${esc(friend[0])} is your most regular company, with ${plural(friend[1], 'show')}.`, hallT && `${esc(hallT[0])} is home: ${hallT[1]} of ${tickets.length} shows.`, spent && `₹${spent.toLocaleString('en-IN')} on tickets, about ₹${Math.round(spent / Math.max(1, hours(tickets))).toLocaleString('en-IN')} for each hour of film.`].filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul></div></div></section>
    <section class="band"><div class="wrap"><div class="head"><div><h2>Picked for you</h2><p>${FILMS.length} films weighed against your genres, ratings, industries and favourite people.</p></div></div><div class="picks" id="picks">${picks()}</div></div></section>
    <section class="band v"><div class="wrap two"><div><h2>${MONTH[MON.indexOf(peak[0])]} was your busiest month of ${yr}</h2><div class="cols" style="--c:#55423d;margin-top:26px" role="img" aria-label="${months.map(m => `${m[0]} ${m[1]}`).join(', ')}">${months.map(([m, n]) => `<div class="${n === mx ? 'hi' : ''}"><span style="--v:${n / mx}"><b>${n || ''}</b></span>${m}</div>`).join('')}</div></div>
      <div><h2>${sh[0][0]} shows are your thing</h2><div class="cols" style="--c:#55423d;margin-top:26px" role="img" aria-label="${SHOWS.map(s => `${s} ${sh.find(x => x[0] === s)?.[1] || 0}`).join(', ')}">${SHOWS.map(s => { const n = sh.find(x => x[0] === s)?.[1] || 0; return `<div class="${s === sh[0][0] ? 'hi' : ''}"><span style="--v:${n / sh[0][1]}"><b>${n || ''}</b></span>${s === 'Early morning' ? 'Early' : s}</div>`; }).join('')}</div></div></div></section>
    <section class="band"><div class="wrap"><div class="head"><div><h2>The people you keep paying to see</h2><p>Tap a name for details.</p></div></div><div class="people">${names.map(([p, n]) => `<button type="button" class="who" data-who="${esc(p)}">${esc(p)} <b>${n}</b></button>`).join('')}</div></div></section>`;
  },
  collections() {
    const by = Object.fromEntries(tally(tickets, t => t.lang)), won = winners(), bp = FILMS.filter(f => f.bp).sort((a, b) => b.bp - a.bp), mine = new Set(tickets.map(t => norm(t.title))), bs = bp.filter(f => mine.has(norm(f.title))).length, eds = tally(tickets, t => { const e = edition(t); return e[1] === 'holo' ? 'Big screen' : e[0]; });
    const lit = Object.keys(IND).filter(k => by[k]).length;
    return `<section class="hero short"><div class="say"><h1>${lit} of ${Object.keys(IND).length} film industries. ${plural(won.size, 'Oscar winner')}.</h1><p>Every ticket you add fills these sets by itself.</p></div></section>
    <section class="band"><div class="wrap"><div class="head"><h2>Film industries</h2></div><div class="ind">${Object.entries(IND).map(([l, name]) => { const last = tickets.find(t => t.lang === l); return `<button type="button" data-lang="${l}" class="${by[l] ? '' : 'none'}">${`<span class="art">${art(last || { title: name, genres: ['Drama'] }, true)}</span>`}<h3>${name}<span>${l}</span></h3><span class="n">${by[l] || 0}</span></button>`; }).join('')}</div></div></section>
    <section class="band v" id="oscars"><div class="wrap"><div class="head"><div><h2>Oscar winners, all time</h2><p>Every acting and directing winner from 1929 to 2026. A name turns brass once you hold a ticket to any of their films.</p></div><div class="big">${won.size}</div></div><div class="tools"><input id="oq" type="search" placeholder="Search a person or film" aria-label="Search Oscar winners"><div class="seg" role="group" aria-label="Show">${[['all', 'Everyone'], ['seen', 'Yours'], ['Actor', 'Actors'], ['Actress', 'Actresses'], ['Director', 'Directors'], ['india', 'India']].map(([k, n], i) => `<button type="button" data-osc="${k}" aria-pressed="${!i}">${n}</button>`).join('')}</div></div><div class="years" id="years" tabindex="0" aria-label="Oscar winners by year"></div></div></section>
    <section class="band"><div class="wrap"><div class="head"><div><h2>Best Picture shelf</h2><p>${bs} of ${bp.length} seen in a theatre. Re-releases count.</p></div></div><div class="bps" tabindex="0" aria-label="Best Picture winners">${bp.map(f => `<button type="button" class="bp ${mine.has(norm(f.title)) ? 'seen' : ''}" data-film="${esc(f.title)}|${f.bp}">${art(f)}<div><small>${f.bp}</small>${esc(f.title)}</div></button>`).join('')}</div></div></section>
    <section class="band paper"><div class="wrap two"><div><h2>Special editions</h2><p style="margin-top:10px;max-width:44ch">How you watched decides the finish on the card. Brushed brass for a first day first show, graphite for the big formats, midnight blue for a night show, oxblood for a second viewing.</p></div><div class="bars" style="--c:#b7a48c;--top:#6d1a26">${eds.length ? '' : '<p>Your first special show will appear here.</p>'}${eds.map(([k, n]) => `<div class="bar" style="grid-template-columns:170px minmax(0,1fr)"><span>${esc(k)}</span><i style="--v:${n / eds[0][1]}"><small><b>${n}</b></small></i></div>`).join('')}</div></div></section>`;
  },
  history() {
    const m = new Map(); tickets.forEach(t => { const k = t.date.slice(0, 7); (m.get(k) || m.set(k, []).get(k)).push(t); });
    return `<section class="hero short"><div class="say"><h1>${tickets.length ? `From ${esc(tickets.at(-1).title)} to ${esc(tickets[0].title)}.` : 'No shows yet.'}</h1><p>${tickets.length ? `Every show in order, since ${MONTH[+tickets.at(-1).date.slice(5, 7) - 1]} ${tickets.at(-1).date.slice(0, 4)}.` : 'Your first ticket starts the list.'}</p><div class="acts">${tickets.length ? '<button class="btn" type="button" data-do="rewind">Play my rewind</button>' : '<button class="btn main" type="button" data-do="add">Add a ticket</button>'}</div></div></section>
    <section class="band"><div class="wrap log">${[...m].map(([k, l]) => `<div class="mon"><h3>${MONTH[+k.slice(5) - 1] || 'No date'} ${k.slice(0, 4)}<span>${plural(l.length, 'show')}</span></h3><div class="rows">${l.map(t => `<button type="button" class="lr" data-id="${esc(t.id)}"><span class="th">${picture(t)}</span><span class="d">${+t.date.slice(8) || ''}<small>${t.date ? day(t.date).toLocaleDateString('en-IN', { weekday: 'short' }) : ''}</small></span><b>${esc(t.title)}</b><span class="t2">${esc(t.theatre)}<br>${esc(clock(t.time))}</span><span class="s">${esc(seatText(t))}</span><span class="r">${t.rating ? t.rating + '/5' : ''}</span></button>`).join('')}</div></div>`).join('')}</div></section>`;
  },
};
const sel = (k, all, opts) => `<select id="f-${k}" data-f="${k}" aria-label="${{ lang: 'Industry', genre: 'Genre', by: 'Sort' }[k]}">${all ? `<option value="">${all}</option>` : ''}${opts.map(([v, n]) => `<option value="${esc(v)}" ${filt[k] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
function wall() {
  const box = $('#wall'); if (!box) return; const q = filt.q.trim().toLowerCase();
  const l = tickets.filter(t => (!filt.lang || t.lang === filt.lang) && (!filt.genre || main(t) === filt.genre) && (!q || [t.title, t.theatre, t.city, t.withWho, t.director, t.lang, IND[t.lang], ...(t.cast || []), ...(t.seats || []), edition(t)[0]].join(' ').toLowerCase().includes(q)));
  if (filt.by === 'old') l.reverse(); if (filt.by === 'best') l.sort((a, b) => (b.rating || 0) - (a.rating || 0)); if (filt.by === 'name') l.sort((a, b) => a.title.localeCompare(b.title));
  box.innerHTML = l.length ? `<div class="wall">${l.map(t => card(t)).join('')}</div>` : tickets.length ? `<div class="empty"><h3>No ticket matches that.</h3><button class="btn" type="button" data-do="reset">Show all tickets</button></div>` : `<div class="empty"><h3>Your wall is empty.</h3><p>Find that old ticket in your wallet and take a photo of it.</p><button class="btn main" type="button" data-do="add">Add a ticket</button></div>`;
}
const people = t => [...(t.director || '').split(', '), ...(t.cast || [])].map(norm).filter(Boolean);
const winners = () => { const w = new Set(OSCARS.concat(INDIA).map(o => norm(o[2]))); return new Set(tickets.flatMap(people).filter(p => w.has(p))); };
let osc = { q: '', k: 'all' };
function years() {
  const box = $('#years'); if (!box) return; const won = winners(), q = norm(osc.q), src = osc.k === 'india' ? [...INDIA].reverse() : OSCARS, m = new Map();
  for (const o of src) if ((osc.k in { all: 1, india: 1 } || (osc.k === 'seen' ? won.has(norm(o[2])) : osc.k === 'Actress' ? /Actress/.test(o[1]) : osc.k === 'Actor' ? /Actor/.test(o[1]) : o[1] === osc.k)) && (!q || norm(o[2]).includes(q) || norm(o[3]).includes(q))) (m.get(o[0]) || m.set(o[0], []).get(o[0])).push(o);
  box.innerHTML = [...m].map(([y, l]) => `<div class="yr"><b>${y}</b><div>${l.map(o => `<button type="button" data-who="${esc(o[2])}" class="${won.has(norm(o[2])) ? 'seen' : ''}">${esc(o[2])}<span>${esc([o[1], o[3]].filter(Boolean).join(', '))}</span></button>`).join('')}</div></div>`).join('') || `<div class="empty"><h3>${osc.k === 'seen' ? 'No Oscar winners in your tickets yet.' : 'Nobody matches that.'}</h3></div>`; box.scrollTop = 0;
}

let joining = true;
function gate(msg = '') { // the door: make an account or log in
  document.body.classList.add('out'); const local = !server;
  $('#main').innerHTML = `<section class="hero door"><div class="say"><p class="clock" id="clock">${rightNow()}</p><h1>${greeting()}. Every film you saw in the dark, kept as a ticket.</h1><p>Take a photo of a cinema ticket. It becomes a card worth keeping, with your seat, your show and who came along.</p></div><form class="gate" id="gate"><h2>${local ? 'Open your collection' : joining ? 'Create your account' : 'Welcome back'}</h2>${joining || local ? '<label class="f">Your name<input id="gName" autocomplete="given-name" maxlength="40" required></label>' : ''}${local ? '<p class="quiet">This is the preview. Your tickets stay in this browser, so it doesn’t ask for a password. The full version has a login with your email.</p>' : `<label class="f">Email<input id="gEmail" type="email" autocomplete="username" required></label><label class="f">Password<input id="gPass" type="password" autocomplete="${joining ? 'new-password' : 'current-password'}" minlength="${joining ? 8 : 1}" required ${joining ? 'aria-describedby="gHint"' : ''}></label>${joining ? '<p class="quiet" id="gHint">At least 8 characters. Choose one just for Stub, and keep it safe: there is no reset by email yet.</p>' : ''}`}<p class="warn" id="gMsg" role="alert" ${msg ? '' : 'hidden'}>${esc(msg)}</p><button class="btn main" type="submit">${local ? 'Come in' : joining ? 'Create account' : 'Log in'}</button>${local ? '' : `<button class="link" type="button" data-do="swap">${joining ? 'I already have an account' : 'I’m new here'}</button>`}</form></section>`;
}
function welcome() { // once, right after signing up
  tab = 'email'; addView(`<div><h3>One last thing, ${esc(myName())}</h3><p style="margin-top:8px">Connect your mailbox once and your BookMyShow and District bookings turn into cards by themselves.</p></div>${TABS.email()}<button class="link" type="button" data-do="later">Skip for now</button>`); open($('#addDlg'));
}
function route(keep) {
  if (document.body.classList.contains('out')) return;
  const v = location.hash.slice(1) in PAGES ? location.hash.slice(1) : 'tickets';
  $('#main').innerHTML = PAGES[v](); $$('.top nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  hall?.view(v === 'collections' ? 'shelves' : v); hall?.seats(v === 'taste' ? seatCount(tickets) : {});
  if (v === 'tickets') { wall(); play(keep ? onScreen : 0); cycle(); } if (v === 'collections') years(); think();
  if (!keep) scrollTo(0, 0); onScroll();
}
const onScroll = () => { $('.top').classList.toggle('solid', scrollY > innerHeight * .55); hall?.run(scrollY < innerHeight * 1.05 && !$('dialog[open]')); };
addEventListener('scroll', onScroll, { passive: true }); addEventListener('hashchange', () => route());
$$('dialog').forEach(d => { d.addEventListener('close', () => { onScroll(); if (d.id === 'addDlg') stopCam(); document.body.append($('#toast')); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); });
const open = d => { if (!d.open) { d.tabIndex = -1; d.showModal(); d.focus({ preventScroll: true }); } d.scrollTop = 0; onScroll(); };
const X = '<button type="button" class="x" data-do="close">Close</button>';

// ---------- one ticket
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.2 1.2-6.6L2.5 9.6l6.6-.9z" stroke-linejoin="round"/></svg>';
function openTicket(id, fresh) {
  const t = tickets.find(x => x.id === id); if (!t) return; const d = $('#ticketDlg'), [ed] = edition(t);
  d.innerHTML = `${X}<div class="pad duo"><div class="tkbox">${card(t, { tag: 'div', large: true })}</div><div class="side"><div><h2>${esc(t.title)}</h2><p class="quiet" style="margin-top:8px">${esc([IND[t.lang] || t.lang, t.genres?.join(', '), t.runtime && `${t.runtime} min`].filter(Boolean).join('. '))}</p></div>${missing(t).length ? `<p class="warn">Couldn't find the ${esc(missing(t).join(', '))}. Edit the ticket to add it.</p>` : ''}
    <div class="stars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" aria-label="${plural(n, 'star')}" aria-pressed="${t.rating === n}" class="${n <= (t.rating || 0) ? 'on' : ''}">${STAR}</button>`).join('')}</div>
    ${t.cast?.length || t.director ? `<div><h3 style="margin-bottom:10px">Cast and director</h3><div class="people">${[...new Set([...(t.cast || []), ...(t.director || '').split(', ')])].filter(Boolean).map(p => `<button type="button" class="who ${OSCARS.some(o => norm(o[2]) === norm(p)) ? 'lit' : ''}" data-who="${esc(p)}">${esc(p)}</button>`).join('')}</div></div>` : ''}
    <label class="f">With<input id="twith" value="${esc(t.withWho)}" placeholder="Who came along?"></label><label class="f">Remember this<textarea id="tnote" placeholder="The whistle, the interval samosa, the seat that squeaked">${esc(t.note)}</textarea></label>
    <div class="acts" style="margin-top:0"><button class="btn main" type="button" data-do="flip">Flip card</button><button class="btn" type="button" data-do="share">Save as picture</button><button class="btn line" type="button" data-do="edit">Edit</button><button class="btn line" type="button" data-do="delete">Delete</button></div></div></div>`;
  d.dataset.id = id; open(d);
  const k = $('.tk', d); if (fresh && !calm) { k.animate([{ opacity: 0, transform: 'perspective(1600px) translateY(26px) rotateY(-38deg)' }, { opacity: 1, transform: 'none' }], { duration: 1700, easing: 'cubic-bezier(.16,.84,.3,1)' }); $('.foil', k)?.animate([{ backgroundPosition: '120% 50%', opacity: 1 }, { backgroundPosition: '-20% 50%', opacity: 1 }], { duration: 2300, easing: 'ease-in-out', delay: 350 }); }
  const keep = (key, el) => el.addEventListener('change', async () => { t[key] = el.value.trim(); await save([t]); });
  keep('withWho', $('#twith')); keep('note', $('#tnote'));
}

// ---------- one person
async function openPerson(name) {
  const k = norm(name), mine = tickets.filter(t => people(t).includes(k)), films = FILMS.filter(f => people(f).includes(k)).sort((a, b) => b.year - a.year), wins = OSCARS.concat(INDIA).filter(o => norm(o[2]) === k), seen = new Set(mine.map(t => norm(t.title))), d = $('#personDlg');
  const roles = [films.some(f => f.cast.some(c => norm(c) === k)) && 'Actor', films.some(f => f.director.split(', ').some(c => norm(c) === k)) && 'Director'].filter(Boolean), inds = tally(films, f => IND[f.lang]).map(x => x[0]);
  d.innerHTML = `${X}<div class="pad stack"><div style="padding-right:44px"><h2>${esc(name)}</h2><p class="quiet" style="margin-top:8px">${esc([roles.join(' and '), inds.slice(0, 3).join(', ')].filter(Boolean).join('. '))}</p></div><div id="bio" style="display:none"></div>${wins.length ? `<div class="warn">${wins.map(o => `Won ${esc(o[1])} at the ${o[0]} Oscars${o[3] ? `, for ${esc(o[3])}` : ''}.`).join('<br>')}</div>` : ''}
    <div><h3>In your tickets</h3><p style="margin-top:6px">${mine.length ? mine.map(t => `<button type="button" class="link" data-id="${esc(t.id)}">${esc(t.title)}</button>`).join(', ') : 'None yet.'}</p></div>${films.some(f => !seen.has(norm(f.title))) ? `<div><h3>More of their films</h3><p style="margin-top:6px">${films.filter(f => !seen.has(norm(f.title))).slice(0, 10).map(f => `${esc(f.title)} (${f.year})`).join(', ')}</p></div>` : ''}</div>`;
  d.dataset.who = name; open(d);
  if (server) try { const r = await post('api/person', { name }); if (r.bio && d.dataset.who === name && $('#bio')) { const b = $('#bio'); b.style.display = ''; const p = document.createElement('p'), s = document.createElement('p'), a = document.createElement('a'); p.textContent = r.bio; s.className = 'quiet'; s.style.marginTop = '6px'; a.textContent = 'From Wikipedia'; a.target = '_blank'; a.rel = 'noopener'; if (/^https:\/\/en\.wikipedia\.org\//.test(r.url)) a.href = r.url; s.append(a); b.append(p, s); } } catch {}
}

// ---------- adding a ticket
let draft = null, tab = 'photo', stream = null, worker = null;
const known = t => { const y = +(t.date || '').slice(0, 4) || new Date().getFullYear(), f = FILMS.filter(x => norm(x.title) === norm(t.title)).sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y))[0]; if (f) for (const k of ['genres', 'runtime', 'released', 'director', 'cast']) if (!t[k]?.length) t[k] = f[k]; if (f && !t.lang) t.lang = f.lang; if (f) t.title = f.title; return t; };
const apart = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const c = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = c; } } return r[b.length]; };
function spot(t, text) { // smudged print: find the line that nearly spells a film we know
  if (FILMS.some(f => norm(f.title) === norm(t.title))) return t; const y = +(t.date || '').slice(0, 4); let best = null;
  for (const line of text.split('\n')) { const n = norm(line.replace(/[([{|]?\s*U\s*\/?\s*A.{0,6}$/i, '')); if (n.length < 4 || n.length > 45) continue;
    for (const f of FILMS) { const k = norm(f.title); if (Math.abs(k.length - n.length) > 3 || k.length < 4) continue; const d = apart(n, k) / k.length + (y && Math.abs(f.year - y) > 1 ? .08 : 0); if (d < .24 && (!best || d < best.d)) best = { d, f }; } }
  if (best) t.title = best.f.title; return t;
}
const blank = o => known({ id: crypto.randomUUID?.() || 't' + Date.now(), title: '', genres: [], cast: [], lang: '', format: '2D', date: '', time: '', theatre: '', city: '', screen: '', seats: [], price: 0, source: 'Counter', rating: 0, withWho: '', note: '', ...o });
function openAdd(t = 'photo') { tab = t; draft = null; addView(); open($('#addDlg')); }
function addView(html) {
  const d = $('#addDlg');
  d.innerHTML = `${X}<div class="pad stack"><h2>Add a ticket</h2><div class="seg" role="group" aria-label="How">${[['photo', 'Photo'], ['email', 'Email'], ['text', 'Paste or type']].map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>${html || TABS[tab]()}</div>`;
  const z = $('.drop', d); if (z) { for (const e of ['dragover', 'dragleave', 'drop']) z.addEventListener(e, ev => { ev.preventDefault(); z.classList.toggle('over', e === 'dragover'); if (e === 'drop' && ev.dataTransfer.files[0]) readPhoto(ev.dataTransfer.files[0]); }); $('#file').addEventListener('change', e => e.target.files[0] && readPhoto(e.target.files[0])); }
}
const TABS = {
  photo: () => `<div class="drop"><h3>Take a photo of your ticket</h3><p class="quiet" style="max-width:46ch">Paper ticket or a screenshot of the booking. The film, seat, show and theatre fill in by themselves. ${server?.ai ? 'Stub’s reader, Sarvam AI, looks at the photo.' : 'The photo is read on this device.'}</p><div class="acts" style="margin:0;justify-content:center"><button class="btn main" type="button" data-do="camera">Take a picture</button><button class="btn" type="button" data-do="pick">Choose a photo</button></div><input id="file" type="file" accept="image/*" hidden></div>`,
  text: () => `<label class="f" style="width:100%">Paste the booking SMS or email<textarea id="paste" placeholder="Paste the whole message here"></textarea></label><div class="acts" style="margin:0"><button class="btn main" type="button" data-do="readText">Make the card</button><button class="btn line" type="button" data-do="blank">Type it myself</button></div>`,
  email: () => !server ? `<h3>Email import runs in the full version</h3><p>This preview can’t open a mailbox. In the full version you connect it once, and every BookMyShow and District booking becomes a card.</p>`
    : server.mail ? `<h3>Connected as ${esc(server.mail)}</h3><p class="quiet">${server.lastImport ? 'Last checked ' + new Date(server.lastImport).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : 'Not checked yet.'} Stub checks again by itself when you open it. It only reads cinema bookings and never changes your mailbox.</p><div class="acts" style="margin:0"><button class="btn main" type="button" data-do="import">Find my tickets</button><button class="btn line" type="button" data-do="mailOff">Disconnect</button></div>`
    : `<ol class="how"><li>Open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">Google app passwords</a>. It needs 2-Step Verification turned on.</li><li>Name it Stub and copy the 16 letters Google shows you.</li><li>Enter your email and those 16 letters here. Your normal Gmail password won’t work.</li></ol><form class="form" id="mailForm"><label class="f">Email<input id="mEmail" type="email" autocomplete="off" required value="${esc(server.user)}"></label><label class="f">App password<input id="mPass" type="password" autocomplete="off" required placeholder="16 letters"></label>${server.keeps ? '<label class="chk w"><input id="mKeep" type="checkbox" checked>Stay connected, so new bookings arrive by themselves</label>' : ''}<div class="w"><button class="btn main" type="submit">Connect and find my tickets</button></div></form><p class="quiet">${server.keeps ? 'If you stay connected, the app password is saved in locked form. You can disconnect here, or cancel it in your Google account, at any time.' : 'The app password is used once and not saved.'}${server.ai ? ' A booking that is hard to read is passed to Sarvam AI.' : ''}</p>`,
};
function review(t, msg) {
  draft = t; const gaps = missing(t), F = (k, label, v, a = '') => `<label class="f">${label}<input id="d-${k}" data-k="${k}" value="${esc(v)}" ${a}></label>`, S = (k, label, v, o) => `<label class="f">${label}<select id="d-${k}" data-k="${k}">${o.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  $('#addDlg').innerHTML = `${X}<div class="pad duo"><div class="tkbox" id="prev">${card(t, { tag: 'div' })}</div><div class="side"><h2>${tickets.some(x => x.id === t.id) ? 'Edit ticket' : 'Here is your card'}</h2>${msg ? `<p class="warn">${esc(msg)}</p>` : gaps.length ? `<p class="warn">Please fill in the ${esc(gaps.join(', '))}.</p>` : '<p>Check the details, then keep it.</p>'}
    <div class="form"><div class="w">${F('title', 'Film', t.title, 'list="films" autocomplete="off"')}</div><datalist id="films">${FILMS.map(f => `<option value="${esc(f.title)}">`).join('')}</datalist>${F('date', 'Date', t.date, 'type="date"')}${F('time', 'Show time', t.time, 'type="time"')}${F('theatre', 'Theatre', t.theatre)}${F('city', 'Area', t.city)}${F('seats', 'Seats', t.seats.join(', '), 'placeholder="H12, H13"')}${F('screen', 'Screen', t.screen)}${F('price', 'Paid (₹)', t.price || '', 'inputmode="numeric"')}${S('format', 'Format', t.format, ['2D', '3D', 'IMAX', 'IMAX 3D', '4DX', 'ScreenX', 'ICE'])}${S('lang', 'Language', t.lang, ['', ...LANGS])}${S('genre', 'Genre', t.genres[0] || '', ['', ...GENRES])}${S('source', 'Bought from', t.source, ['Counter', 'BookMyShow', 'District', 'Other'])}<label class="chk"><input id="d-fdfs" data-k="fdfs" type="checkbox" ${t.fdfs ? 'checked' : ''}>First day first show</label></div>
    <div class="acts" style="margin-top:4px"><button class="btn main" type="button" data-do="keep">Keep this card</button></div></div></div>`;
}
function syncDraft(el) {
  const k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value.trim();
  if (k === 'seats') draft.seats = v.toUpperCase().split(/[\s,]+/).filter(Boolean); else if (k === 'price') draft.price = Math.round(+v.replace(/[^\d.]/g, '')) || 0; else if (k === 'genre') draft.genres = v ? [v, ...draft.genres.filter(g => g !== v)].slice(0, 3) : []; else draft[k] = v;
  if (k === 'title') { const f = FILMS.find(x => norm(x.title) === norm(v)); if (f) { Object.assign(draft, { genres: f.genres, cast: f.cast, director: f.director, runtime: f.runtime, released: f.released, lang: f.lang }); $('#d-lang').value = f.lang; $('#d-genre').value = f.genres[0]; } }
  $('#prev').innerHTML = card(draft, { tag: 'div' });
}
const shrink = async (file, max, q) => { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return q ? c.toDataURL('image/jpeg', q) : c; };
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
async function reader() { // Tesseract, running inside the browser
  if (worker) return worker; const at = p => new URL('vendor/' + p, document.baseURI).href;
  if (!self.Tesseract) await script(at('tesseract.min.js')); if (!self.ENG_DATA) await script(at('eng.js'));
  const bytes = Uint8Array.from(atob(self.ENG_DATA), c => c.charCodeAt(0));
  const started = self.Tesseract.createWorker([{ code: 'eng', data: bytes }], 1, { workerPath: at('worker.min.js'), corePath: at('core.js'), cacheMethod: 'none', errorHandler: e => console.warn(e) });
  worker = await Promise.race([started, new Promise((_, no) => setTimeout(() => no(new Error('The reader took too long to start.')), 45000))]);
  await worker.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' }); return worker;
}
function forReading(c) { // enlarge small photos and lift the contrast so thin ticket print is readable
  const k = Math.max(1, Math.min(3, 1500 / c.width)), o = document.createElement('canvas'); o.width = c.width * k; o.height = c.height * k; const g = o.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); const d = g.getImageData(0, 0, o.width, o.height), a = d.data, h = new Uint32Array(256);
  for (let i = 0; i < a.length; i += 4) { const v = (a[i] * 54 + a[i + 1] * 183 + a[i + 2] * 19) >> 8; a[i] = v; h[v]++; } const n = a.length / 4; let lo = 0, hi = 255, s = 0; while ((s += h[lo]) < n * .02) lo++; s = 0; while ((s += h[hi]) < n * .3) hi--; const dark = (lo + hi) / 2 < 100 && h.slice(0, 100).reduce((x, y) => x + y, 0) > n * .6; if (dark) { hi = 255; s = 0; while ((s += h[hi]) < n * .02) hi--; }
  for (let i = 0; i < a.length; i += 4) { let v = Math.max(0, Math.min(255, (a[i] - lo) * 255 / Math.max(20, hi - lo))); if (dark) v = 255 - v; a[i] = a[i + 1] = a[i + 2] = v; } g.putImageData(d, 0, 0); return o;
}
async function readPhoto(file) {
  stopCam(); let photo; try { photo = await shrink(file, 1100, .82); } catch { return toast('That file isn’t a photo this browser can open.'); }
  addView(`<div class="scan"><img src="${photo}" alt="Your ticket"></div><p role="status">Reading your ticket. The first one takes a few seconds.</p>`);
  if (server?.ai) try { const a = await post('api/ai/read', { photo: await shrink(file, 1400, .85), now: nowKey() }); if (!$('#addDlg').open) return; if (a.ticket === false) return review(blank({ photo }), 'This doesn’t look like a cinema ticket. Try another photo, or type the details.'); if (a.ticket) return review(blank({ ...spot(a.t, a.t.title), photo }), ''); } catch (e) { console.warn(e.message); }
  let t; try { const w = await reader(), ready = forReading(await shrink(file, 2200)), { data } = await w.recognize(ready, { rotateAuto: true }); t = spot(parseTicket(data.text), data.text); window.lastRead = data.text;
    if (missing(t).length) { // a second look, reading the ticket as one block of lines
      await w.setParameters({ tessedit_pageseg_mode: '6' }); const again = await w.recognize(ready, { rotateAuto: true }), u = spot(parseTicket(again.data.text), again.data.text); await w.setParameters({ tessedit_pageseg_mode: '4' });
      for (const k of Object.keys(u)) if (!t[k]?.length && !(t[k] > 0)) t[k] = u[k]; window.lastRead += '\n--\n' + again.data.text;
    } } catch (e) { console.warn(e); return review(blank({ photo }), 'The photo reader couldn’t start in this browser. Type the details and the photo stays on the card.'); }
  if (!$('#addDlg').open) return; const all = missing(t).length > 3; review(blank({ ...t, photo }), all ? 'The print was hard to read. Fill in what’s missing, or try a brighter, straighter photo.' : '');
}
async function camera() {
  if (matchMedia('(pointer: coarse)').matches || !server || !navigator.mediaDevices?.getUserMedia) { const f = $('#file'); f.setAttribute('capture', 'environment'); return f.click(); }
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch { return toast('No camera available. Choose a photo instead.'); }
  $('.drop').innerHTML = '<video autoplay playsinline muted></video><button class="btn main" type="button" data-do="snap">Take the picture</button>'; $('.drop video').srcObject = stream;
}
const stopCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
const snap = () => { const v = $('.drop video'), c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); c.toBlob(b => readPhoto(b), 'image/jpeg', .95); };
async function importMail(btn, login) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = 'Looking through your bookings'; let r; try { r = await post('api/import', { ...login, now: nowKey() }); } catch (e) { btn.disabled = false; btn.textContent = was; return toast(e.message); }
  server = await (await fetch('api/status')).json(); tickets.push(...r.tickets); sort(); route(true); const odd = r.unread ? ` ${plural(r.unread, 'booking')} couldn’t be read; add ${r.unread === 1 ? 'it' : 'them'} by photo.` : '';
  if (!r.tickets.length) { tab = 'email'; addView(); return toast((r.found ? 'No new bookings to add.' : 'Connected. No cinema bookings in this mailbox yet.') + odd); }
  $('#addDlg').close(); toast(`${plural(r.tickets.length, 'new card')} from your email.${odd}`); location.hash = '#tickets'; openTicket(r.tickets[0].id, true);
}
async function freshMail() { // connected once: look again quietly when the last look is over 6 hours old
  if (!server?.mail || Date.now() - new Date(server.lastImport || 0) < 6 * 3600e3) return;
  try { const r = await post('api/import', { now: nowKey() }); server.lastImport = new Date().toISOString(); if (r.tickets.length) { tickets.push(...r.tickets); sort(); if (!$('dialog[open]')) route(true); toast(`${plural(r.tickets.length, 'new card')} from your email.`); } } catch (e) { toast(e.message); }
}

// ---------- ask Stub
let talk = [], busy = false;
const HINTS = () => tickets.length ? ['What should I watch next?', 'How much did I spend this year?', 'Which seat do I sit in most?'] : ['Suggest a Kannada thriller', 'Which film won Best Picture in 2020?'];
function openAsk() { const d = $('#askDlg'); d.dataset.from = $('#ticketDlg').open ? $('#ticketDlg').dataset.id : ''; askView(); open(d); $('#askQ')?.focus(); }
function askView() {
  const d = $('#askDlg');
  d.innerHTML = `${X}<div class="pad stack"><div style="padding-right:44px"><h2>Ask Stub</h2><p class="quiet" style="margin-top:8px">${server?.ai ? 'It knows your tickets, the day and the time. Ask in any language.' : server ? 'The AI is resting right now. Everything else works, so try again later.' : 'The AI runs in the full version, where its key stays private on the server. This preview can’t reach it.'}</p></div>
    ${talk.length ? `<div class="talk" role="log" aria-live="polite">${talk.map(m => m.me ? `<p class="me">${esc(m.text)}</p>` : `<div class="it"><p>${esc(m.text)}</p>${m.tickets?.length || m.films?.length ? `<div class="people">${(m.tickets || []).map(id => tickets.find(t => t.id === id)).filter(Boolean).map(t => `<button type="button" class="who" data-id="${esc(t.id)}">${esc(t.title)} <b>${esc(dstr(t.date))}</b></button>`).join('')}${(m.films || []).map(f => `<button type="button" class="who lit" data-peek="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}</div>`).join('')}${busy ? '<p class="quiet" role="status">Thinking.</p>' : ''}</div>` : server?.ai ? `<div class="people">${HINTS().map(h => `<button type="button" class="who" data-ask="${esc(h)}">${esc(h)}</button>`).join('')}</div>` : ''}
    ${server?.ai ? `<form id="askForm" class="askrow"><input id="askQ" maxlength="400" autocomplete="off" placeholder="Ask about your films" aria-label="Your question"><button class="btn main" type="submit" ${busy ? 'disabled' : ''}>Ask</button></form>` : ''}</div>`; d.scrollTop = d.scrollHeight;
}
async function askStub(q) {
  q = q.trim(); if (!q || busy) return; talk.push({ me: 1, text: q }); busy = true; askView(); let a; try { a = await post('api/ai/ask', { talk: talk.slice(-7).map(m => ({ me: m.me, text: m.text })), films: shortlist(30), now: nowKey(), page: location.hash.slice(1) || 'tickets', looking: $('#askDlg').dataset.from }); } catch (e) { a = { say: e.message }; }
  talk.push(a.off ? { text: 'I can’t answer just now. Try again in a little while.' } : { text: a.say, tickets: a.tickets, films: a.films }); busy = false; if ($('#askDlg').open) { askView(); $('#askQ')?.focus(); }
}
function peek(title) { const f = FILMS.find(x => x.title === title), d = $('#personDlg'); if (!f) return; d.dataset.who = ''; d.innerHTML = `${X}<div class="pad">${pick(f, `Directed by ${f.director}.${f.runtime ? ` ${f.runtime} min.` : ''}`)}</div>`; open(d); }

// ---------- pictures to keep
const blobOf = c => new Promise(r => c.toBlob(r, 'image/png'));
async function give(blob, filename) {
  if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) return toast('Saving pictures works in the full version.'); try { await d.save({ filename, data: blob }); } catch { toast('The picture wasn’t saved.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast('Picture saved to your downloads.');
}
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function paint(g, t, x, y, W) { // the card front, drawn at any size
  const H = W * 1.64, u = W / 100, ph = H * .68, [ed, foil] = edition(t), [paper, ink] = FINISH[foil], [font, caps, space] = lettering(t), im = await load(src(t));
  await Promise.all([document.fonts.load(`20px "${font}"`), document.fonts.load('600 20px Hanken'), document.fonts.load('20px "League Gothic"')]);
  g.save(); g.translate(x, y); const p = new Path2D(); p.roundRect(0, 0, W, H, 1.6 * u); g.clip(p); if (foil === 'gold') { const b = g.createLinearGradient(0, ph, W, H); ['#8f7040', '#d9bd86', '#b0905a', '#e0c892', '#97784a'].forEach((c, i) => b.addColorStop(i / 4, c)); g.fillStyle = b; } else g.fillStyle = paper; g.fillRect(0, 0, W, H);
  const k = Math.max(W / im.width, ph / im.height); g.save(); g.beginPath(); g.rect(0, 0, W, ph); g.clip(); g.drawImage(im, (W - im.width * k) / 2, (ph - im.height * k) / 2, im.width * k, im.height * k); const s = g.createLinearGradient(0, ph * .36, 0, ph); s.addColorStop(0, '#0b080800'); s.addColorStop(1, '#0b0808e0'); g.fillStyle = s; g.fillRect(0, 0, W, ph); g.restore();
  const z = titleSize(t), lines = []; g.font = `${font === 'Cormorant' ? 600 : font === 'Bodoni Moda' ? 500 : 400} ${z * u}px "${font}"`; g.letterSpacing = `${space * z * u}px`; for (const w of (caps ? t.title.toUpperCase() : t.title).split(' ')) { const last = lines.at(-1); if (last && g.measureText(last + ' ' + w).width < 86 * u) lines[lines.length - 1] = last + ' ' + w; else lines.push(w); }
  g.fillStyle = '#f2eadd'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; lines.forEach((l, i) => g.fillText(l, W / 2 + space * z * u / 2, ph - (8 + (lines.length - 1 - i) * z * 1.02) * u)); g.letterSpacing = '0px';
  const T = (s, x, y, size, w = 600, al = 'left', mw = 87, fam = 'Hanken') => { g.font = `${w} ${size * u}px "${fam}"`; g.textAlign = al; g.fillText(s, x * u, y * u, mw * u); }; g.fillStyle = ink;
  T(t.theatre, 6.6, 120.4, 6.4, 650); T([t.city, t.screen && 'Screen ' + t.screen].filter(Boolean).join(', '), 6.6, 127, 5, 450); if (ed) T(ed, 6.6, 139.5, 5, 650, 'left', 62); T(dstr(t.date), 6.6, 151.4, 5.8, 650); T([clock(t.time), t.lang].filter(Boolean).join(', '), 6.6, 157.6, 5, 450); T(seatText(t), 93.4, 157.8, 20, 400, 'right', 40, 'League Gothic'); T(t.seats.length > 1 ? plural(t.seats.length, 'seat') : 'Seat', 93.4, 139.5, 5, 450, 'right');
  g.globalCompositeOperation = 'destination-out'; for (const cx of [0, W]) { g.beginPath(); g.arc(cx, ph, 3.4 * u, 0, 7); g.fill(); } g.restore();
}
async function shareTicket(t) { const c = document.createElement('canvas'); c.width = 1500; c.height = 2460; await paint(c.getContext('2d'), t, 0, 0, 1500); give(await blobOf(c), `Stub ${t.title.replace(/[^\p{L}\p{N} ._-]/gu, '')}.png`); }
async function shareYear(y, l) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d'); g.fillStyle = '#120e0e'; g.fillRect(0, 0, 1080, 1920); const best = [...l].sort((a, b) => (b.rating || 0) - (a.rating || 0)).filter((t, i, a) => a.findIndex(x => x.title === t.title) === i).slice(0, 3);
  for (const [i, t] of [best[2], best[1], best[0]].entries()) if (t) { const o = document.createElement('canvas'); o.width = 520; o.height = 853; await paint(o.getContext('2d'), t, 0, 0, 520); g.save(); g.translate([262, 818, 540][i], [600, 600, 640][i]); g.rotate([-.05, .05, 0][i]); g.drawImage(o, -260, -426); g.restore(); }
  await document.fonts.load('40px Marcellus'); g.fillStyle = '#ebe3d6'; g.textAlign = 'left'; g.font = '176px Marcellus'; g.fillText(`${l.length} shows`, 70, 1330); g.font = '450 50px Hanken'; [`${hours(l)} hours in the dark`, `Mostly ${low(tally(l, main)[0]?.[0] || 'films')}`, `Home hall: ${tally(l, t => t.theatre)[0]?.[0] || ''}`].forEach((s, i) => g.fillText(s, 74, 1430 + i * 76, 930)); g.fillStyle = '#c2a36b'; g.font = '72px Marcellus'; g.fillText('Stub', 70, 1810); g.textAlign = 'right'; g.fillText(y, 1010, 1810); give(await blobOf(c), `Stub rewind ${y}.png`);
}

// ---------- the year rewind
function rewind(y) {
  const ys = [...new Set(tickets.map(t => t.date.slice(0, 4)).filter(Boolean))]; if (!ys.length) return toast('Add a ticket first.'); y ||= ys[0]; const l = tickets.filter(t => t.date.startsWith(y)), g = tally(l, main)[0], th = tally(l, t => t.theatre)[0], se = tally(l, t => t.seats?.[0])[0], bm = tally(l, t => MONTH[+t.date.slice(5, 7) - 1])[0], inds = tally(l, t => IND[t.lang] || t.lang), best = [...l].sort((a, b) => (b.rating || 0) - (a.rating || 0)), top = l.find(t => t.genres?.[0] === g?.[0]) || l[0], uniq = best.filter((t, i, a) => a.findIndex(x => x.title === t.title) === i);
  const early = [...l].filter(t => t.time).sort((a, b) => a.time.localeCompare(b.time)), d = $('#rewindDlg');
  const S = (t, inner, cls = '') => `<section class="fr ${cls}"><div class="bg"><img src="${wide(t)}" alt=""></div>${inner}</section>`, at = i => l[i % l.length];
  const home = l.find(t => t.theatre === th?.[0]) || l[0];
  const frames = [S(uniq[0], `<p>Your ${y} at the movies</p><div class="huge">${l.length}</div><h2>${l.length === 1 ? 'show' : 'shows'}, ${hours(l)} hours in the dark.</h2>`),
    S(top, `<h2>${g ? `${low(g[0])[0].toUpperCase() + low(g[0]).slice(1)}, ${plural(g[1], 'time')}.` : 'You watched a bit of everything.'}</h2><p>${esc(top.title)} was one of them.</p>`),
    S(uniq[1] && uniq[1] !== top ? uniq[1] : home, `<p>${th ? `${esc(th[0])}, ${plural(th[1], 'visit')}` : ''}</p><div class="huge">${esc(se?.[0] || '')}</div><h2>${se ? `is practically your seat. ${plural(se[1], 'time')} this year.` : 'Add seat numbers to find your seat.'}</h2>`),
    S(at(l.length - 1), `<h2>${inds.length > 1 ? `${plural(inds.length, 'industry', 'industries')}, one audience.` : `All ${esc(inds[0]?.[0] || 'in')}.`}</h2><p>${inds.map(([k, n]) => `${esc(k)} ${n}`).join(', ')}.</p><p>${bm ? `${bm[0]} was the big one, with ${plural(bm[1], 'show')}.` : ''} ${early.length > 1 ? `Your earliest show was ${clock(early[0].time)}, your latest ${clock(early.at(-1).time)}.` : ''}</p>`),
    `<section class="fr last"><h2>The ones you'll keep.</h2><div class="fan">${uniq.slice(0, 5).map(t => card(t, { tag: 'span', large: true })).join('')}</div><div class="acts"><button class="btn main" type="button" data-do="shareYear" data-y="${y}">Save as picture</button>${ys.filter(x => x !== y).slice(0, 4).map(x => `<button class="btn line" type="button" data-year="${x}">Play ${x}</button>`).join('')}</div></section>`];
  d.innerHTML = `${X}<div class="reel" tabindex="0" aria-label="Rewind, use the arrow keys">${frames.join('')}</div><div class="ctl"><button class="btn" type="button" data-step="-1">Back</button><div class="dots" aria-hidden="true">${frames.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><button class="btn" type="button" data-step="1">Next</button></div>`;
  open(d); const r = $('.reel', d); r.scrollLeft = 0; r.focus(); r.addEventListener('scroll', () => { const i = Math.round(r.scrollLeft / r.clientWidth); $$('.dots i', d).forEach((x, k) => x.classList.toggle('on', k === i)); }, { passive: true });
  r.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); slide(s); } });
}
const slide = s => { const r = $('.reel'), i = Math.round(r.scrollLeft / r.clientWidth) + s; if (i >= r.children.length) return $('#rewindDlg').close(); r.scrollTo({ left: i * r.clientWidth, behavior: calm ? 'auto' : 'smooth' }); };

// ---------- every click
const DO = {
  swap() { const e = $('#gEmail').value; joining = !joining; gate(); $('#gEmail').value = e; $(e ? '#gPass' : '#gEmail').focus(); }, account: openAccount, ask: openAsk, developer: openDeveloper, async later() { $('#addDlg').close(); }, async leave() { try { localStorage.removeItem('stub.me'); } catch {} location.reload(); }, async logout() { await post('api/logout'); location.reload(); }, add: () => openAdd(), rewind: () => rewind(), close: e => e.closest('dialog').close(), camera, snap, pick: () => { $('#file').removeAttribute('capture'); $('#file').click(); }, blank: () => review(blank({ date: today() }), ' '),
  reset() { Object.assign(filt, { q: '', lang: '', genre: '' }); route(true); },
  async readText(b) { const v = $('#paste').value.trim(); if (!v) return toast('Paste the message first.'); const t = parseTicket(v); if (server?.ai && missing(t).length) { b.disabled = true; b.textContent = 'Reading'; try { const a = await post('api/ai/read', { text: v, now: nowKey() }); if (a.ticket) for (const [k, x] of Object.entries(a.t)) if (!t[k]?.length && !(t[k] > 0)) t[k] = x; } catch {} if (!$('#addDlg').open) return; } review(blank(t)); },
  async keep(b) { if (!draft.title) return $('#d-title').focus(), toast('Give the film a name first.'); if (!draft.date) return $('#d-date').focus(), toast('Pick the date of the show.'); b.disabled = true; let t; try { [t] = await save([draft]); } catch (e) { b.disabled = false; return toast(e.message); } $('#addDlg').close(); if (location.hash.slice(1) in { '': 1, tickets: 1 }) route(true); else location.hash = '#tickets'; openTicket(t.id, true); },
  flip: e => $('.tk', e.closest('dialog')).classList.toggle('back'),
  share: e => { toast('Drawing your card.'); shareTicket(tickets.find(t => t.id === e.closest('dialog').dataset.id)); }, shareYear: e => { toast('Drawing your year.'); shareYear(e.dataset.y, tickets.filter(t => t.date.startsWith(e.dataset.y))); },
  edit: e => { const t = tickets.find(x => x.id === e.closest('dialog').dataset.id); $('#ticketDlg').close(); review(structuredClone(t), ' '); open($('#addDlg')); },
  async delete(e) { const t = tickets.find(x => x.id === e.closest('dialog').dataset.id); await drop([t.id]); $('#ticketDlg').close(); route(true); toast(`${t.title} deleted.`, 'Undo', async () => { await save([t]); route(true); }); },
  import: b => importMail(b), async mailOff() { await post('api/mail/off'); server.mail = ''; addView(); toast('Email disconnected.'); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-id]'); if (!b) return; const s = b.dataset;
  if (s.do) return DO[s.do]?.(b); if (b.id === 'addBtn') return openAdd(); if (s.step) return slide(+s.step); if (s.year) return rewind(s.year); if (s.tab) { stopCam(); if (s.open) { $('#personDlg').close(); return openAdd(s.tab); } tab = s.tab; return addView(); }
  if (s.ask) return askStub(s.ask); if (s.peek) return peek(s.peek); if (s.who) return openPerson(s.who); if (s.genre) { Object.assign(filt, { q: '', lang: '', genre: s.genre }); return toWall(); } if (s.lang) { Object.assign(filt, { q: '', genre: '', lang: s.lang }); return toWall(); }
  if (s.osc) { osc.k = s.osc; $$('[data-osc]').forEach(x => x.setAttribute('aria-pressed', x === b)); return years(); }
  if (s.film) { const [ti, y] = s.film.split('|'), f = FILMS.find(x => x.title === ti && x.bp === +y), t = tickets.find(x => norm(x.title) === norm(ti)); return t ? openTicket(t.id) : (openAdd('text'), review(blank({ title: f.title, genres: f.genres, cast: f.cast, director: f.director, runtime: f.runtime, lang: f.lang }), 'Saw it in a theatre? Add the show details.')); }
  if (s.seen) { const f = FILMS.find(x => x.title === s.seen); openAdd('text'); return review(blank({ ...f, bp: undefined, year: undefined }), 'Nice. Add when and where you saw it.'); }
  if (s.skip) { skipped.add(s.skip); try { localStorage.setItem('stub.skip', JSON.stringify([...skipped])); } catch {} const y = scrollY; route(true); scrollTo(0, y); return toast('Swapped for another film.', 'Undo', () => { skipped.delete(s.skip); const z = scrollY; route(true); scrollTo(0, z); }); }
  if (s.star) { const t = tickets.find(x => x.id === $('#ticketDlg').dataset.id), n = +s.star; t.rating = t.rating === n ? 0 : n; $$('.stars button').forEach((x, i) => { x.classList.toggle('on', i < t.rating); x.setAttribute('aria-pressed', i + 1 === t.rating); }); return save([t]); }
  if (s.id && b.tagName === 'BUTTON') { for (const x of ['#personDlg', '#askDlg']) if ($(x).open) $(x).close(); return openTicket(s.id); }
  if (b.matches('.tk')) b.classList.toggle('back');
});
const toWall = () => { location.hash.slice(1) in { '': 1, tickets: 1 } ? route(true) : location.hash = '#tickets'; setTimeout(() => $('#wall')?.closest('.band').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }), 60); };
document.addEventListener('input', e => { const el = e.target; if (el.id === 'fq') { filt.q = el.value; wall(); } if (el.dataset.f) { filt[el.dataset.f] = el.value; wall(); } if (el.id === 'oq') { osc.q = el.value; years(); } if (el.dataset.k && draft) syncDraft(el); });
function openAccount() {
  const d = $('#personDlg'); d.dataset.who = '';
  d.innerHTML = `${X}<div class="pad stack"><div style="padding-right:44px"><h2>Your account</h2><p class="quiet" style="margin-top:8px">${esc(server ? server.user : 'Kept in this browser')}</p></div>
    <form id="nameForm" class="askrow"><label class="f" style="flex:1">Your name<input id="nName" maxlength="40" required value="${esc(myName())}"></label><button class="btn" type="submit">Save</button></form>
    ${server ? `<div><h3>Mailbox</h3><p class="quiet" style="margin-top:6px">${server.mail ? `Connected as ${esc(server.mail)}.` : 'Not connected.'}</p></div><button class="btn line" type="button" data-tab="email" data-open="1">${server.mail ? 'Manage mailbox' : 'Connect mailbox'}</button>` : ''}
    <div class="acts" style="margin:0"><button class="btn line" type="button" data-do="developer">Developer</button><button class="btn" type="button" data-do="${server ? 'logout' : 'leave'}">Log out</button></div>
    ${server ? `<form id="pwForm" class="stack" style="width:100%"><h3>Change password</h3><div class="form"><label class="f">Current password<input id="pwNow" type="password" autocomplete="current-password" required></label><label class="f">New password<input id="pwNext" type="password" autocomplete="new-password" minlength="8" required></label></div><button class="btn line" type="submit">Change password</button></form>
    <form id="byeForm" class="stack" style="width:100%"><h3>Delete account</h3><p class="quiet">This removes your tickets, photos and login for good. It can’t be undone.</p><label class="f" style="width:100%">Your password<input id="byePass" type="password" autocomplete="current-password" required></label><button class="btn line" type="submit">Delete my account</button></form>` : ''}</div>`; open(d);
}
function openDeveloper() { const d = $('#personDlg'); d.dataset.who = ''; d.innerHTML = `${X}<div class="pad stack"><div style="padding-right:44px"><h2>Developer</h2></div><div><h3 style="font:400 34px/1.1 Marcellus,serif">Aditya</h3><p style="margin-top:8px">20 years old, curious about AI, and a sci-fi film lover.</p></div><div><h3>Favourites</h3><p style="margin-top:6px">John Wick. Jon Snow in Game of Thrones. Billy Butcher in The Boys. And From.</p></div><p class="quiet">Film, cast and Oscar facts come from Wikidata and Wikipedia. The film on the big screen is cut from <a href="https://commons.wikimedia.org/wiki/File:JAPAN_Milk_Way_4K_-_Beautiful_Star_and_Sky_at_Night_Time_Lapse.webm" target="_blank" rel="noopener">JAPAN Milk Way 4K</a> by S3 Channel, <a href="https://creativecommons.org/licenses/by/3.0" target="_blank" rel="noopener">CC BY 3.0</a>, trimmed and toned.${server ? ' The AI is by Sarvam AI.' : ''}</p></div>`; open(d); }
const FORMS = {
  gate: async () => { if (!server) { const n = $('#gName').value.trim(); if (!n) return; try { localStorage.setItem('stub.me', n); } catch {} me = n; document.body.classList.remove('out'); return route(); } await post(joining ? 'api/signup' : 'api/login', { name: $('#gName')?.value, email: $('#gEmail').value, password: $('#gPass').value }); location.reload(); },
  nameForm: async () => { const n = $('#nName').value.trim(); if (server) server.name = (await post('api/name', { name: n })).name; else { me = n; try { localStorage.setItem('stub.me', n); } catch {} } $('#personDlg').close(); route(true); toast('Name saved.'); },
  askForm: async () => askStub($('#askQ').value),
  mailForm: async b => importMail(b, { email: $('#mEmail').value, password: $('#mPass').value, keep: !!$('#mKeep')?.checked }),
  pwForm: async () => { await post('api/password', { now: $('#pwNow').value, next: $('#pwNext').value }); $('#personDlg').close(); toast('Password changed. Other devices are logged out.'); },
  byeForm: async () => { await post('api/account/delete', { password: $('#byePass').value }); location.reload(); },
};
document.addEventListener('submit', async e => {
  const f = FORMS[e.target.id]; if (!f) return; e.preventDefault(); const b = $('button[type=submit]', e.target); b.disabled = true;
  try { await f(b); } catch (x) { const m = $('#gMsg'); if (m) { m.textContent = x.message; m.hidden = false; } else toast(x.message); } b.disabled = false;
});

// ---------- start
await loadAll(); if (!inside()) gate(); else { route(); if (server?.fresh) { post('api/tickets', { tickets: [] }); welcome(); } else freshMail(); }
try { const { makeHall } = await import('./hall.js'); hall = makeHall($('#hall'), { still: calm }); window.hall = hall; const v = location.hash.slice(1); if (document.body.classList.contains('out')) { hall.view('history'); hall.show('stills/ring1.webp', '#cfcac2'); throw null; } hall.view(v === 'collections' ? 'shelves' : v); hall.seats(v === 'taste' ? seatCount(tickets) : {}); play(onScreen); onScroll(); } catch (e) { if (e) console.warn('The 3D hall is off on this device.', e); }
