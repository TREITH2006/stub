// Email and password accounts. Passwords are stored only as scrypt hashes; login cookies only as SHA-256 hashes.
import { randomBytes, scrypt, timingSafeEqual, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
const kdf = promisify(scrypt);
export const hash = async p => { const s = randomBytes(16); return s.toString('hex') + ':' + (await kdf(p, s, 64)).toString('hex'); };
const DUMMY = await hash(randomBytes(12).toString('hex'));
export const check = async (p, stored) => { const [s, h] = (stored || DUMMY).split(':'); const ok = timingSafeEqual(await kdf(p, Buffer.from(s, 'hex'), 64), Buffer.from(h, 'hex')); return ok && !!stored; };
export const token = () => randomBytes(32).toString('base64url');
export const digest = t => createHash('sha256').update(t).digest('hex');
export const cleanEmail = e => String(e || '').trim().toLowerCase();
export const goodEmail = e => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length < 200;

// a few tries, then a pause
const tries = new Map();
export function tooMany(key, max, minutes = 15) {
  const now = Date.now(), t = tries.get(key); if (tries.size > 5000) for (const [k, v] of tries) if (v.until < now) tries.delete(k);
  if (!t || t.until < now) { tries.set(key, { n: 1, until: now + minutes * 60e3 }); return false; }
  return ++t.n > max;
}
export const forgive = key => tries.delete(key);

// the mailbox app password is kept only in locked form (AES-256-GCM); the key is never in the database
const k32 = key => createHash('sha256').update(key).digest();
export const lock = (v, key) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k32(key), iv), b = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64'); };
export const unlock = (s, key) => { try { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', k32(key), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); } catch { return null; } };
