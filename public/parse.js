// Turns the text of a ticket (photo, email or pasted SMS) into ticket fields.
// Used by both the browser and the server. No network, no keys.

export const LANGS = ['Kannada', 'Hindi', 'Tamil', 'Telugu', 'Malayalam', 'English', 'Marathi', 'Bengali', 'Punjabi', 'Tulu', 'Korean', 'Japanese'];
const FORMATS = [['IMAX 3D', /imax\s*3d/i], ['IMAX', /imax/i], ['4DX', /4dx/i], ['ScreenX', /screen\s?x\b/i], ['ICE', /\bice\b(?!\s*cream)/i], ['3D', /\b3d\b/i], ['2D', /\b2d\b/i]];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const HALL = /\b(pvr|inox|cin[eé]polis|cinemas?|theat(?:re|er)s?|talkies|multiplex|miraj|carnival|mythri|asian|movietime|picture house|chitra ?mandira|digital 4k)\b/i;
const CERT = /\s*[([]\s*(?:U\/?A(?:\s*\d+\+?)?|U|A|S)\s*[)\]]\s*/;
const pad = n => String(n).padStart(2, '0');

function findDate(s, now) {
  const mon = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
  let d, m, y, r;
  if ((r = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.,]*${mon}[\\s\\-/.,']*(\\d{4}|\\d{2}(?![\\d:.]))?`, 'i')))) [d, m, y] = [+r[1], MONTHS.indexOf(r[2].toLowerCase()) + 1, r[3]];
  else if ((r = s.match(new RegExp(`\\b${mon}[\\s.]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,]+(\\d{4}))?`, 'i')))) [m, d, y] = [MONTHS.indexOf(r[1].toLowerCase()) + 1, +r[2], r[3]];
  else if ((r = s.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/))) [y, m, d] = [r[1], +r[2], +r[3]];
  else if ((r = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/))) [d, m, y] = [+r[1], +r[2], r[3]];
  if (!d || d > 31 || !m || m > 12) return '';
  if (y) y = +y < 100 ? 2000 + +y : +y;
  else { // no year printed: take the latest one that is not far in the future
    y = now.getFullYear();
    if (new Date(y, m - 1, d) - now > 60 * 864e5) y--;
  }
  return `${y}-${pad(m)}-${pad(d)}`;
}

function findTime(s) {
  let r = s.match(/\b(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m\b/i) || s.match(/\b(\d{1,2})()\s*([ap])\.?m\b/i);
  if (r) return `${pad((+r[1] % 12) + (/p/i.test(r[3]) ? 12 : 0))}:${r[2] || '00'}`;
  r = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  return r ? `${pad(r[1])}:${r[2]}` : '';
}

function findSeats(s) {
  const one = '[A-Z]{1,2}\\s?-?\\s?\\d{1,2}(?!\\d)';
  const list = `${one}(?:\\s*(?:,|&|and|\\s)\\s*${one})*`;
  const r = s.match(new RegExp(`\\bseats?(?:\\s*(?:no|nos|number|numbers|info)\\b)?\\s*[.:#()-]*\\s*(?:[A-Za-z ]{3,18}\\s*[-:]\\s*)?(${list})`, 'i'))
    || s.match(new RegExp(`\\b(?:silver|gold|platinum|classic|prime|recliner|executive|royal|balcony|premium|normal|club|box|first class|second class)\\s*(?:plus|xl)?\\s*[-:]\\s*(${list})`, 'i'));
  if (!r) return [];
  return [...r[1].toUpperCase().matchAll(/([A-Z]{1,2})\s?-?\s?(\d{1,2})(?!\d)/g)].map(x => x[1] + +x[2]);
}

function findPrice(s) {
  const n = x => Math.round(parseFloat(x.replace(/,/g, '')));
  const cur = '(?:₹|rs\\.?|inr)\\s*';
  for (const words of ['grand total|total paid|amount paid|total amount|amount payable|total', 'amount|price|rate']) {
    const lab = s.match(new RegExp(`(?:${words})[^\\d\\n₹]{0,24}(?:${cur})?([\\d,]+(?:\\.\\d{1,2})?)`, 'i'));
    if (lab && n(lab[1])) return n(lab[1]);
  }
  const all = [...s.matchAll(new RegExp(cur + '([\\d,]+(?:\\.\\d{1,2})?)', 'gi'))].map(x => n(x[1])).filter(Boolean);
  return all.length ? Math.max(...all) : 0;
}

const tidy = t => t.replace(CERT, ' ').replace(/\b(?:IMAX\s*)?[23]D\b|\bIMAX\b|\b4DX\b/gi, ' ').replace(/^[\s\-–:|*"'.]+|[\s\-–:|*"',(]+$/g, '').replace(/\s{2,}/g, ' ').trim();
const KEEP = /^(PVR|INOX|IMAX|RRR|KGF|KD|GT|NCR|BGS|MGF|JP|SRS|II|III|IV|UI|AD|OG)$/;
const nice = t => t === t.toUpperCase() && /[A-Z]/.test(t) ? t.toLowerCase().replace(/[a-z][a-z']*/g, w => KEEP.test(w.toUpperCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)) : t;

function findTitle(lines, subject) {
  const txt = lines.join('\n');
  let r = txt.match(/^\s*(?:movie|film)(?:\s*name)?\s*[:\-]\s*(.{2,70})$/im);
  if (r) return nice(tidy(r[1]));
  r = lines.find(l => CERT.test(l) && !HALL.test(l) && tidy(l).length > 1);
  if (r) return nice(tidy(r.split(CERT)[0] || r));
  r = (subject + '\n' + txt).match(/tickets?\s+(?:for|to)\s+["'“]?(.{2,60}?)["'”]?(?:\s+(?:is|are|at|on)\b|[!.\n]|$)/i);
  if (r && !/\b(your|the) (show|movie)\b/i.test(r[1])) return nice(tidy(r[1]));
  // counter tickets: the first real line that isn't the theatre, a label or numbers
  r = lines.find(l => {
    const t = tidy(l);
    return t.length > 2 && !HALL.test(l) && (t.match(/[a-z]/gi) || []).length > t.length * .5
      && !/\b(booking|confirmed|screen|audi|seat|show|date|time|gst|admit|ticket|total|amount|price|rate|row|sample|tax|cgst|sgst|road|nagar|street|bengaluru|bangalore|hi|hello|dear|thank|enjoy|balcony|class)\b/i.test(t)
      && !LANGS.some(g => t.toLowerCase().startsWith(g.toLowerCase()));
  });
  return r ? nice(tidy(r)) : '';
}

export function parseTicket(raw, { subject = '', from = '', now = new Date(), source } = {}) {
  const text = String(raw).replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/[*_]{2,}/g, '');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const flat = lines.join('\n'), hay = `${from}\n${subject}\n${flat}`;
  const hallLab = flat.match(/^\s*(?:theat(?:re|er)|cinema|venue)\s*[:\-]\s*(.+)$/im);
  const hall = (hallLab ? hallLab[1] : lines.find(l => HALL.test(l) && l.length < 70 && !/bookmyshow|district|enjoy|thank|http|www/i.test(l)) || '')
    .replace(/[,|-]?\s*\b(?:screen|audi|scr)\b.*$/i, '').trim();
  const inline = !hall && flat.match(/\bat\s+([A-Z][^.\n]{3,60}?)(?=[.\n]|,?\s+(?:seat|screen|audi|booking)|$)/);
  let [theatre, ...rest] = (hall || (inline ? inline[1] : '')).split(/\s*[,|:]\s*/);
  if (rest.length && /^(pvr|inox|pvr inox|cin[eé]polis|miraj|carnival|asian|mythri|movietime)( cinemas?)?$/i.test(theatre)) theatre += ' ' + rest.shift(); // "PVR: Orion Mall" is one hall
  const screen = flat.match(/\b(?:screen|audi(?:torium)?|scr)\s*(?:no)?\s*[.:#-]*\s*(\d{1,2}|[A-D]\b)/i);
  const id = flat.match(/\b(?:booking|ticket|order|transaction|txn)\s*(?:id|no|number|ref)\s*[.:#-]*\s*([A-Z0-9]{5,16})\b/i);
  const fmt = FORMATS.find(f => f[1].test(flat));
  return {
    title: findTitle(lines, subject),
    lang: LANGS.find(l => new RegExp(`\\b${l}\\b`, 'i').test(flat)) || '',
    format: fmt ? fmt[0] : '2D',
    date: findDate(flat, now), time: findTime(flat),
    theatre: nice(theatre || ''), city: nice(rest.at(-1) || ''),
    screen: screen ? screen[1] : '', seats: findSeats(flat), price: findPrice(flat),
    bookingId: id && /\d/.test(id[1]) ? id[1].toUpperCase() : '',
    source: source || (/bookmyshow|\bbms\b/i.test(hay) ? 'BookMyShow' : /\bdistrict\b/i.test(hay) ? 'District' : /\b(booking|order) id\b|booking confirmed/i.test(flat) ? 'Other' : 'Counter'),
  };
}

export const missing = t => [['title', 'film name'], ['date', 'date'], ['time', 'show time'], ['theatre', 'theatre'], ['seats', 'seat']].filter(([k]) => !t[k] || !t[k].length).map(x => x[1]);
export const isBooking = (subject, text) => /\b(seat|screen|audi)\b/i.test(text) && /\b(booking|ticket)\b/i.test(subject + text) && !/\b(cancelled|refund initiated)\b/i.test(subject);
