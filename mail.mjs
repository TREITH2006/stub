// Finds cinema booking emails in one mailbox over IMAP, read-only.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { parseTicket, isBooking, missing } from './public/parse.js';

const HOSTS = { 'gmail.com': 'imap.gmail.com', 'googlemail.com': 'imap.gmail.com', 'yahoo.com': 'imap.mail.yahoo.com', 'yahoo.in': 'imap.mail.yahoo.com', 'icloud.com': 'imap.mail.me.com', 'zoho.com': 'imap.zoho.com', 'zoho.in': 'imap.zoho.in', 'zohomail.in': 'imap.zoho.in' };
const SENDERS = ['bookmyshow', 'district.in', 'pvrcinemas', 'pvrinox', 'inoxmovies', 'cinepolis'];

export function mailText(html) {
  return html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|td|th|h\d|li|table)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&#8377;/g, '₹').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function client({ email, password }) {
  const e = process.env, host = e.IMAP_HOST || HOSTS[email.split('@')[1]?.toLowerCase()] || 'imap.gmail.com';
  return new ImapFlow({ host, port: +(e.IMAP_PORT || 993), secure: e.IMAP_PLAIN !== '1', auth: { user: email, pass: password.replace(/\s/g, '') }, logger: false, connectionTimeout: 20000 });
}

export async function testLogin(login) {
  const c = client(login);
  await c.connect();
  await c.logout();
}

export async function importTickets(login, { since, now = new Date() } = {}) {
  const c = client(login), found = [];
  let checked = 0;
  await c.connect();
  try {
    const boxes = await c.list();
    const all = boxes.find(b => b.specialUse === '\\All') || { path: 'INBOX' }; // Gmail's All Mail also has archived ones
    const lock = await c.getMailboxLock(all.path, { readOnly: true });
    try {
      const ids = new Set();
      for (const from of SENDERS) for (const id of await c.search({ from, ...(since ? { since } : {}) }, { uid: true }) || []) ids.add(id);
      if (ids.size) for await (const m of c.fetch([...ids].join(','), { source: true }, { uid: true })) {
        checked++;
        const mail = await simpleParser(m.source), subject = mail.subject || '';
        const text = mail.html ? mailText(mail.html) : mail.text || '';
        if (!isBooking(subject, text)) continue;
        const t = parseTicket(text, { subject, from: mail.from?.text || '', now: mail.date || now });
        found.push({ ...t, via: 'email', raw: missing(t).length ? text : undefined }); // raw: still unclear, a better reader may manage
      }
    } finally { lock.release(); }
  } finally { await c.logout().catch(() => {}); }
  return { checked, found };
}
