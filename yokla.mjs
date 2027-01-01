/** one trial run of tokio.py on GitHub: reads December again and puts everything back */
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('yokla', { recursive: true });
const run = (c) => { try { return execSync(c, { encoding: 'utf8', shell: '/bin/bash', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return `ERR ${e.status}\n${e.stdout}\n${e.stderr}`; } };
const keep = ['preise/jp.json', 'gelesen.json', 'tokio.json'].map((f) => [f, readFileSync(f)]), k = JSON.parse(readFileSync('tokio.json', 'utf8'));
k.monat = '2026-11'; writeFileSync('tokio.json', JSON.stringify(k));
const out = run('pip install -q --break-system-packages xlrd==2.0.1 2>&1; python3 tokio.py 2>&1; git diff --stat'), jp = JSON.parse(readFileSync('preise/jp.json', 'utf8')).s;
for (const [f, t] of keep) writeFileSync(f, t);
writeFileSync('yokla/tokio.txt', `${new Date().toISOString()}\n${out}\n${Object.entries(jp).filter(([, r]) => r[0][3] === 'ST').slice(0, 8).map(([i, r]) => `${i} ${r[0].join(' ')}`).join('\n')}\n`);
