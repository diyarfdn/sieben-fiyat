/** reads today's prices in every country and writes preise/<country>.json; started every morning by GitHub, see README.md */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { HOST, single, update, visit } from './laender.mjs';
import { allowed, build, german, index, links, near, products } from './lesen.mjs';
// what was written while the shops were being looked for
for (const f of ['probe', 'probe.mjs', 'kandidaten.json', 'yokla', 'yokla.mjs']) if (existsSync(f)) rmSync(f, { recursive: true });
const SITE = 'https://www.aldi-sued.de', AGENT = `SiebenPreisRoboter/1.0 (+https://github.com/${process.env.GITHUB_REPOSITORY ?? 'sieben-fiyat'})`;
const FOOD = /\/produkte\/(backwaren|backzutaten|asiatische|italienischer|griechischer|milchprodukte|kaese|fleisch|wurst|nudeln|konserven|tiefkuehl|saucen|obst|gemuese|suess|snacks|salziges|backen|getraenke\/milch|kuehl|vegetarisch|vegan|bio|feinkost|fruehstueck)/;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 2) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': AGENT, 'accept-language': 'de-DE' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 403 || r.status === 429) throw Object.assign(new Error(`${r.status} ${url}`), { stop: true });
      if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.text();
    } catch (e) { if (e.stop || i >= tries) throw e; await wait(5000); }
  }
}
const read = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const today = new Date().toISOString().slice(0, 10), basis = read('basis.json'), notes = [];
async function shop() {
  const robots = await get(`${SITE}/robots.txt`), seen = new Map();
  const pages = links(await get(`${SITE}/sitemap_categories.xml`)).filter((u) => FOOD.test(u) && allowed(robots, new URL(u).pathname));
  if (!pages.length) throw new Error('no category page may be read');
  for (const url of pages) for (let n = 1; n <= 8; n++) {
    const u = n > 1 ? `${url}?page=${n}` : url; if (!allowed(robots, new URL(u).pathname + new URL(u).search)) break;
    let list; try { list = products(await get(u)); } catch (e) { if (e.stop) throw e; notes.push(e.message); break; }
    const fresh = list.filter((p) => !seen.has(p.id)); fresh.forEach((p) => seen.set(p.id, p)); await wait(1500);
    if (!fresh.length || list.length < 20) break;
  }
  console.log(`${pages.length} pages, ${seen.size} products`); return [...seen.values()];
}
async function official() {
  const groups = [...new Set(Object.values(basis.items).map((i) => i.group))].map((g) => `&coicop18=${g}`).join('');
  return index(JSON.parse(await get(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&geo=DE&unit=I25&sinceTimePeriod=2026-12${groups}`)));
}
const seen = await shop().catch((e) => { notes.push(`ALDI SÜD: ${e.message}`); return []; });
const cpi = await official().catch((e) => { notes.push(`Eurostat: ${e.message}`); return read('index.json', {}); });
const r = build(basis, seen, cpi, today, read('zuordnung.json', {}));
console.log(`${r.read} of ${r.known} ALDI prices read today`); notes.forEach((n) => console.log('!', n));
writeFileSync('index.json', JSON.stringify(cpi) + '\n'); writeFileSync('zuordnung.json', JSON.stringify(r.map, null, 1) + '\n');
const missing = Object.entries(basis.items).flatMap(([id, i]) => i.sell.flatMap((s, c) => (s[3] === 'AS' && !r.map[`${id}.${c}`] ? [`${id}.${c} ${i.names[0]} ${s[1]} ${s[2]}  <  ${near(i, c, seen).map((p) => `${p.slug} ${p.price}`).join(' | ')}`] : [])));
writeFileSync('bericht.txt', `${today}\n${r.read} of ${r.known} read\n${notes.join('\n')}\n\nno product found yet:\n${missing.join('\n')}\n\nfound:\n${Object.entries(r.map).map(([k, v]) => `${k} ${v.price} ${v.slug ?? v.id}`).join('\n')}\n`);
/* Germany for the app, with the offers of the week */
mkdirSync('preise', { recursive: true });
if (r.read >= r.known * 0.3) { const g = german(basis, r.file, seen); writeFileSync('preise/de.json', JSON.stringify(g.file) + '\n'); console.log('offers:', JSON.stringify(g.found)); }
/* the other countries, all at the same time, each shop one page after the other */
const end = Date.now() + 19 * 6e4;
async function ask(url, body) {
  if (Date.now() > end) throw Object.assign(new Error('out of time'), { stop: true });
  for (let i = 0; ; i++) try {
    const q = await fetch(url, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, headers: { 'user-agent': AGENT, 'accept-language': 'en', ...(body ? { 'content-type': 'application/json' } : {}) }, signal: AbortSignal.timeout(40000) });
    if (q.status === 403 || q.status === 429) throw Object.assign(new Error(`${q.status} ${url}`), { stop: true }); if (!q.ok) throw Object.assign(new Error(`${q.status} ${url}`), { no: q.status === 404 }); const b = Buffer.from(await q.arrayBuffer()); return (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8');
  } catch (e) { if (e.stop || e.no || i >= 1) throw e; await wait(4000); }
}
const pins = read('pins.json', {}), seenDays = read('gelesen.json', {}), lines = [];
await Promise.all(Object.keys(HOST).filter((c) => pins[c] && existsSync(`preise/${c}.json`)).map(async (c) => {
  try { const u = update(read(`preise/${c}.json`), await visit(c, pins[c], ask, (x) => { lines.push(x); console.log(x); }), seenDays[c] ?? {}, today); seenDays[c] = u.seen; const x = single(c, u.seen, today); writeFileSync(`preise/${c}.json`, JSON.stringify(x ? { ...u.file, x } : u.file) + '\n'); } catch (e) { lines.push(`${c}: ${e.message}`); console.log('!', c, e.message); }
}));
writeFileSync('gelesen.json', JSON.stringify(seenDays) + '\n'); writeFileSync('laender.txt', `${today}\n${lines.sort().join('\n')}\n`);
// too little was read: the old file stays, its day tells the app how old the prices are, and GitHub sends a mail
if (r.read < r.known * 0.3) { console.error('::error::too few prices read, fiyat.json stays as it was'); process.exit(1); }
writeFileSync('fiyat.json', JSON.stringify(r.file) + '\n');
