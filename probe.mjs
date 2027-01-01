// one-off look at which shops can be read; removes itself
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allowed } from './lesen.mjs';
const AGENT = 'SiebenPreisRoboter/1.0 (+https://github.com/diyarfdn/sieben-fiyat)', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u, opt = {}) { const r = await fetch(u, { headers: { 'user-agent': AGENT, 'accept-language': 'en', ...(opt.headers ?? {}) }, method: opt.method, body: opt.body, signal: AbortSignal.timeout(40000) }); const b = Buffer.from(await r.arrayBuffer()); let t; try { t = (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8'); } catch { t = ''; } return { s: r.status, t, u: r.url }; }
const locs = (x) => [...x.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const SITES = { de: 'https://www.aldi-sued.de', uk: 'https://www.aldi.co.uk', us: 'https://www.aldi.us', ie: 'https://www.aldi.ie', au: 'https://www.aldi.com.au', at: 'https://www.hofer.at', ch: 'https://www.aldi-suisse.ch', it: 'https://www.aldi.it', nl: 'https://www.aldi.nl', fr: 'https://www.aldi.fr', be: 'https://www.aldi.be', es: 'https://www.aldi.es', lu: 'https://www.aldi.lu', pt: 'https://www.aldi.pt', dk: 'https://www.rema1000.dk', trm: 'https://www.migros.com.tr', trs: 'https://www.sokmarket.com.tr', tra: 'https://www.a101.com.tr', trc: 'https://www.carrefoursa.com', se: 'https://www.willys.se', no: 'https://oda.com', fi: 'https://www.s-kaupat.fi', ca: 'https://www.realcanadiansuperstore.ca' };
mkdirSync('probe', { recursive: true });
async function site(cc, base) {
  const out = [`# ${cc} ${base}`]; const log = (x) => out.push(x);
  try {
    const r = await get(base + '/robots.txt'); log(`robots ${r.s}\n${r.t.slice(0, 3500)}\n---`); if (r.s !== 200) { writeFileSync(`probe/${cc}.txt`, out.join('\n')); return; }
    let maps = [...r.t.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]); if (!maps.length) maps = [base + '/sitemap.xml']; const prods = new Set(), seen = new Set(), queue = [...maps]; let n = 0;
    while (queue.length && n < 24) {
      const m = queue.shift(); if (seen.has(m)) continue; seen.add(m); n++; const x = await get(m); const l = locs(x.t), sub = l.filter((q) => /\.xml(\.gz)?($|\?)/.test(q)); log(`map ${m} ${x.s} ${l.length} e.g. ${l.slice(0, 2).join(' ')}`);
      queue.push(...sub.sort((a, b) => +/prod|urun|item/i.test(b) - +/prod|urun|item/i.test(a))); l.filter((q) => /\/(product|produkt|prodotto|prodotti|producto|products|produits|produit|producten|urun)[\/-]|-p-[0-9a-f]+|\/p\/|-p-\d+/i.test(q)).forEach((q) => prods.add(q)); await wait(800);
    }
    const list = [...prods]; log(`products ${list.length}`);
    for (const u of [list[5], list[Math.floor(list.length / 2)]].filter(Boolean)) { const p = new URL(u); const x = allowed(r.t, p.pathname + p.search) ? await get(u) : { s: 'not allowed', t: '' }; const ld = [...x.t.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1].trim()).join(' ').slice(0, 1800); const at = x.t.search(/[€£$₺]\s?\d|\d[.,]\d\d\s?(€|TL|₺|kr|CHF)/); log(`\npage ${u} ${x.s} ${x.t.length}\nLD ${ld}\nNEAR ${at < 0 ? '-' : x.t.slice(Math.max(0, at - 900), at + 500).replace(/\s+/g, ' ')}`); await wait(800); }
    writeFileSync(`probe/${cc}-liste.txt`, list.map((u) => u.replace(base, '')).join('\n'));
  } catch (e) { log('ERR ' + e.message + ' ' + (e.cause?.code ?? '')); }
  writeFileSync(`probe/${cc}.txt`, out.join('\n'));
}
await Promise.all(Object.entries(SITES).map(([c, b]) => site(c, b)));
// how the German shop writes a lowered price
for (const [n, p] of [['frisch', '/produkte/wochenangebote/frischeprodukte-im-angebot/k/1588161427299187'], ['eigen', '/produkte/wochenangebote/eigenmarken-im-angebot/k/1588161427299188'], ['guenstig', '/produkte/dauerhaft-guenstig/k/1588161425467260']]) { const x = await get('https://www.aldi-sued.de' + p); const a = x.t.indexOf('/produkt/'); writeFileSync(`probe/angebot-${n}.txt`, `${x.s}\n${x.t.slice(a - 200, a + 7000)}\n=====TEXT\n${x.t.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 9000)}`); }
try { const x = await get('https://api.marketfiyati.org.tr/api/v2/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keywords: 'süt', pages: 0, size: 5, latitude: 41.01, longitude: 28.97, distance: 5 }) }); writeFileSync('probe/marketfiyati.txt', `${x.s} ${x.t.slice(0, 5000)}\n${(await get('https://marketfiyati.org.tr/robots.txt')).t.slice(0, 800)}`); } catch (e) { writeFileSync('probe/marketfiyati.txt', e.message); }
rmSync('probe.mjs');
