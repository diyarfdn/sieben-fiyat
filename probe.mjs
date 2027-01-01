// fifth one-off look; removes itself
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allowed } from './lesen.mjs';
import { page } from './seite.mjs';
const AGENT = 'SiebenPreisRoboter/1.0 (+https://github.com/diyarfdn/sieben-fiyat)', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u, opt = {}) { const r = await fetch(u, { headers: { 'user-agent': AGENT, 'accept-language': 'en', ...(opt.headers ?? {}) }, method: opt.method, body: opt.body, signal: AbortSignal.timeout(40000) }); const b = Buffer.from(await r.arrayBuffer()); let t; try { t = (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8'); } catch { t = ''; } return { s: r.status, t }; }
const locs = (x) => [...x.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
mkdirSync('probe', { recursive: true });
async function job(name, f) { const o = []; try { await f((x) => o.push(x)); } catch (e) { o.push('ERR ' + e.stack); } writeFileSync(`probe/d-${name}.txt`, o.join('\n')); }
await Promise.all([
  job('ca', async (log) => {
    const b = 'https://www.realcanadiansuperstore.ca', i = locs((await get(b + '/sitemap.xml')).t), cats = new Set();
    for (const m of i) for (const u of /\/c\//.test(m) ? [m] : locs((await get(m)).t)) if (/\/en\/food\/.*\/c\/\d+/.test(u) && !/juice|drink|candy|chocolate-c|baby|pet|snack|ready-made/.test(u)) cats.add(u.split('?')[0]);
    log(`# ${cats.size}`); let shown = 0;
    for (const u of cats) {
      const t = (await get(u)).t.replace(/\\"/g, '"'); let n = 0;
      for (const m of t.matchAll(/"(?:productId|code|sku|articleNumber)":"(\d{8}[0-9]*_(?:EA|KG|C\d+))"/g)) { const near = t.slice(m.index, m.index + 2600), z = near.match(/"(?:packageSizing|packageSize|size)":"([^"]*)"/); if (z) { n++; log([m[1], z[1], near.match(/"title":"([^"]*)"/)?.[1] ?? '', near.match(/"(?:wasPrice|was)":"?([^",}]*)/)?.[1] ?? ''].join('\t')); } }
      if (!n && shown < 2) { shown++; const k = [...t.matchAll(/\b\d+ ?(?:g|kg|ml)\b/g)].slice(0, 6).map((m) => t.slice(Math.max(0, m.index - 200), m.index + 60).replace(/\s+/g, ' ')); log(`? ${u} ${t.length} ${/packageSiz/.test(t)} ${k.join(' ## ')}`); }
      await wait(600);
    }
  }),
  job('dk', async (log) => {
    const b = 'https://shop.rema1000.dk', all = [];
    for (const q of locs((await get(b + '/sitemap.xml')).t)) if (/products-\d/.test(q)) all.push(...locs((await get(q)).t));
    const cats = [...new Set(all.map((u) => u.replace(/\/[^/]+$/, '')))].filter((u) => !/drikke|hushold|personlig|baby|slik|kiosk|dyr|non-food|papir|vin/.test(u)); log(`# ${all.length} ${cats.length} ${cats.join(' ')}`); let n = 0;
    for (const u of cats) { const t = (await get(u)).t; for (const s of t.matchAll(/<script[^>]*>(\[[\s\S]*?\])<\/script>/g)) { let a; try { a = JSON.parse(s[1]); } catch { continue; } for (const o of a) if (o && typeof o === 'object' && !Array.isArray(o) && 'underline' in o && 'name' in o) { const ps = a[o.prices], f = Array.isArray(ps) ? ps.map((z) => a[z]) : []; n++; log([a[o.id], a[o.name], a[o.underline], f[0] ? `${a[f[0].compare_unit_price]}/${a[f[0].compare_unit]}` : '', f[0] ? a[f[0].price] : '', f[1] ? a[f[1].price] : '', u.replace(/^.*varer\//, '')].join('\t')); } } await wait(450); }
    log(`# ${n}`);
  }),
]);
rmSync('probe.mjs');
