// Scans tracked files for things that look like API keys or tokens.
// Run with `npm run check:secrets`. Exits non-zero if anything suspicious is found.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter((f) => !f.startsWith('node_modules') && !f.endsWith('package-lock.json') && !/\.(png|jpg|svg|ico)$/.test(f));

const patterns = [
  { name: 'assignment of a long key-like literal', re: /(api[_-]?key|apikey|token|secret)\s*[:=]\s*['"][A-Za-z0-9_\-]{20,}['"]/i },
  { name: 'GitHub token', re: /gh[pousr]_[A-Za-z0-9]{30,}/ },
  { name: 'AWS key', re: /AKIA[0-9A-Z]{16}/ },
  { name: 'private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'key in query string', re: /[?&](apikey|token|api_key)=[A-Za-z0-9]{16,}/i },
];

let bad = 0;
for (const f of files) {
  let text;
  try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const p of patterns) {
    const m = text.match(p.re);
    if (m) { bad++; console.error(`✗ ${f}: possible ${p.name}: ${m[0].slice(0, 40)}…`); }
  }
}
if (bad) { console.error(`\n${bad} possible secret(s) found.`); process.exit(1); }
console.log(`✓ No secrets found in ${files.length} tracked files.`);
