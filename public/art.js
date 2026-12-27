// Every ticket gets a film still that suits its genre. The stills are original, rendered for Stub.
import { FILMS } from './films.js';
import { HAVE } from './pictures.js';
const LIGHT = {"planet0": "#acb5bf", "planet1": "#c1b19f", "planet2": "#bdb6b6", "dunes0": "#d5bc9e", "dunes1": "#a5bfc8", "dunes2": "#c6beb9", "ring0": "#dad6d0", "ring1": "#becad1", "ring2": "#d0d2d3", "forest0": "#a7b0ac", "forest1": "#b8ac9a", "window0": "#8e856f", "window1": "#a47e56", "corridor0": "#5a4f41", "corridor1": "#3d4c4c", "hill0": "#707e87", "hill1": "#8c6f5f", "shore0": "#d7c2aa", "shore1": "#d6c4b8", "boat0": "#c5c9c8", "boat1": "#cec8c0", "lanterns0": "#565253", "lanterns1": "#534e4f", "glass0": "#867a6e", "glass1": "#986b5a", "stage0": "#8b4e44", "stage1": "#65645f", "ember0": "#c9a475", "ember1": "#bba58a", "road0": "#d5bc97", "road1": "#c8c2b9", "mist0": "#c3c5c2", "mist1": "#c8b8a9", "peaks0": "#909fa7", "peaks1": "#b29884", "spire0": "#d5c1a9", "spire1": "#babfc5", "alley0": "#a89472", "alley1": "#80999e"}; // the colour each still throws into the hall
const BY = {
  'Sci-fi': ['ring1', 'dunes0', 'planet0', 'dunes1', 'ring0', 'planet1', 'dunes2', 'ring2', 'planet2'],
  'Thriller': ['forest0', 'window0', 'road1', 'forest1', 'alley1'], 'Horror': ['corridor1', 'hill0', 'corridor0', 'hill1'],
  'Crime': ['alley0', 'glass0', 'window1', 'alley1'], 'Action': ['ember0', 'road0', 'ember1', 'alley0'], 'Drama': ['boat0', 'mist0', 'boat1', 'mist1'],
  'Fantasy': ['spire0', 'peaks0', 'spire1', 'peaks1'], 'Romance': ['shore0', 'glass1', 'shore1'], 'Comedy': ['stage0', 'glass0', 'stage1', 'road0'], 'Animation': ['lanterns0', 'peaks1', 'lanterns1'],
};
// the lettering on the card: [font, capitals, letter spacing, width of an average letter]
const TYPE = { 'Sci-fi': ['Marcellus', 1, .1, .78], 'Fantasy': ['Marcellus', 1, .04, .73], 'Thriller': ['League Gothic', 1, .03, .4], 'Action': ['League Gothic', 1, .02, .39], 'Crime': ['League Gothic', 1, .05, .42], 'Horror': ['Cormorant', 0, 0, .5], 'Romance': ['Cormorant', 0, 0, .5], 'Drama': ['Cormorant', 0, 0, .5], 'Comedy': ['Bodoni Moda', 0, 0, .55], 'Animation': ['Bodoni Moda', 0, 0, .55] };
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ h >>> 13) >>> 0; };
const genre = t => (t.genres || []).find(g => BY[g]) || 'Drama';
let taken = new Map(); // keeps neighbours in a collection from sharing a still
export function assign(list) { taken = new Map(); const n = {}; for (const t of [...list].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) { const k = (t.title || '').toLowerCase(); if (taken.has(k)) continue; const g = genre(t); n[g] = n[g] ?? 0; taken.set(k, BY[g][n[g]++ % BY[g].length]); } }
export const still = t => { const g = genre(t); return taken.get((t.title || '').toLowerCase()) || BY[g][hash(t.title || g) % BY[g].length]; };
// film pictures live in cards/, named after a number made from its title
const id = s => (hash0(s) >>> 0).toString(36), hash0 = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h; };
const POOL = {}; for (const f of FILMS) { const k = id(f.title.toLowerCase()); if (HAVE.has(k)) (POOL[genre(f)] ||= []).push(k); }
const card = t => { const k = id((t.title || '').toLowerCase()), p = POOL[genre(t)] || POOL.Drama; return HAVE.has(k) ? k : p[hash(t.title || 'x') % p.length]; }; // an unknown film borrows one from its genre
export const src = t => /^img\/[\w-]+\.jpg$/.test(t.poster || '') ? t.poster : `cards/${card(t)}.webp`;
export const wide = t => `stills/${still(t)}.webp`; // for the big screen and the full-page rewind
export const art = (t, large) => `<img src="${src(t)}" alt="" decoding="async" ${large ? '' : 'loading="lazy"'}>`;
export const light = t => LIGHT[still(t)];
export const lettering = t => TYPE[genre(t)];
export const GENRES = Object.keys(BY);
