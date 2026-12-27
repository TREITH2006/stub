// Reads the .env file next to this one, before anything else needs it. Real environment variables win.
import { existsSync, readFileSync } from 'node:fs';
const f = new URL('.env', import.meta.url);
if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && m[2] && !(m[1] in process.env)) process.env[m[1]] = m[2]; }
