/** looks which shops may be read and what their pages look like; started by hand */
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allowed } from './lesen.mjs';
import { page } from './seite.mjs';
const AGENT = 'SiebenPreisRoboter/1.0 (+https://github.com/diyarfdn/sieben-fiyat)', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u, lang = 'en') { const r = await fetch(u, { headers: { 'user-agent': AGENT, 'accept-language': lang }, signal: AbortSignal.timeout(25000) }); const b = Buffer.from(await r.arrayBuffer()); let t; try { t = (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8'); } catch { t = ''; } return { s: r.status, t, u: r.url }; }
const locs = (x) => [...x.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const GOOD = /product|produkt|prodott|producto|produit|item|vara|vorur|goods|sku|artikel|detail|shop|food|lebensmittel/i, FOOD = /milk|milch|latte|leche|lait|melk|butter|burro|onion|zwiebel|cipoll|tomat|rice|mjolk|carrot|karott|pasta/i;
async function one(host) {
  const o = [`== ${host}`]; const log = (x) => o.push(x);
  try {
    const r = await get(`https://${host}/robots.txt`); if (/<html|<!doctype/i.test(r.t)) { log(`robots ${r.s} html ${r.t.length} ${r.u}`); if (r.s !== 200 && r.s !== 404) return o; r.t = ''; }
    const all = allowed(r.t, '/'), ai = /user-agent:\s*(gptbot|claudebot|ccbot)/i.test(r.t); log(`robots ${r.s} all:${all} names-ai-bots:${ai} ${r.u} | ${r.t.split('\n').filter((l) => /^(dis)?allow/i.test(l)).slice(0, 25).join(' ; ').slice(0, 900)}`);
    if (r.s === 403 || r.s === 429 || !all) return o;
    const h = await get(`https://${host}/`); log(`home ${h.s} ${h.t.length} ${h.u} ${/captcha|challenge|cf-chl|access denied/i.test(h.t.slice(0, 20000)) ? 'CHALLENGE' : ''} ${(h.t.match(/"(?:https?:)?\/\/[a-z0-9.-]*api[a-z0-9.-]*[^"]{0,60}"/g) ?? []).slice(0, 5).join(' ')}`); if (h.s === 403 || h.s === 429) return o;
    const maps = [...new Set([...r.t.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]))]; if (!maps.length) maps.push(`https://${host}/sitemap.xml`); let urls = []; const q = maps.slice(0, 8); let n = 0;
    while (q.length && n < 14) { const m = q.shift(); n++; try { const x = await get(m), l = locs(x.t); log(`map ${m} ${x.s} ${l.length} ${l[0] ?? ''}`); const sub = l.filter((u) => /\.xml|\.gz|sitemap/i.test(u)); if (sub.length > l.length / 2) q.push(...sub.sort((a, b) => GOOD.test(b) - GOOD.test(a)).slice(0, 5)); else urls.push(...l); } catch (e) { log(`map ${m} ${e.message}`); } await wait(400); }
    const pick = [...urls.filter((u) => FOOD.test(u) && GOOD.test(u)).slice(0, 400)].filter((_, i, a) => i % Math.ceil(a.length / 3) === 0).slice(0, 3); if (!pick.length) pick.push(...urls.slice(-2)); log(`${urls.length} urls`);
    for (const u of pick) { if (!allowed(r.t, new URL(u).pathname)) { log(`no ${u}`); continue; } const p = await get(u), g = page(p.t); log(`page ${p.s} ${p.t.length} ${u} ${JSON.stringify(g).slice(0, 260)} ld:${/ld\+json/.test(p.t)} next:${/__NEXT_DATA__/.test(p.t)} | ${[...p.t.matchAll(/.{60}"?(?:price|preis|prezzo|precio)[a-zA-Z]*"?[:=].{70}/gi)].slice(0, 2).map((m) => m[0]).join(' ## ')}`); await wait(700); }
  } catch (e) { log(`ERR ${e.cause?.code ?? e.message}`); }
  return o;
}

rmSync('yokla', { recursive: true, force: true }); mkdirSync('yokla', { recursive: true }); mkdirSync('yokla/l', { recursive: true });
const put = (n, t) => writeFileSync(`yokla/${n}.txt`, t);
const robots = {}; const may = async (u) => { const h = new URL(u); robots[h.host] ??= await get(`${h.origin}/robots.txt`).then((r) => (/<html|<!doctype/i.test(r.t) ? '' : r.t), () => ''); return allowed(robots[h.host], h.pathname + h.search); };
async function all(map, part = /./, max = 80) { const out = [], q = [map]; let n = 0; while (q.length && n++ < max) { const m = q.shift(); try { const l = locs((await get(m)).t).map((u) => new URL(u, m).href), sub = l.filter((u) => /sitemap|\.xml|\.gz/i.test(u)); if (sub.length > l.length / 2) q.push(...sub.filter((u) => part.test(u))); else out.push(...l); } catch (e) { out.push(`# ${m} ${e.message}`); } await wait(300); } return out; }
/** what stands around every price on a page, for writing a reader */
const around = (t, re = /(?:price|preis|prezzo|precio|prix|verd|amount)/gi, n = 14) => { const u = t.replace(/<style[\s\S]*?<\/style>/g, '').replace(/--[a-z-]*price[a-z-]*:/g, ''); const o = []; let last = -400; for (const m of u.matchAll(re)) { if (m.index - last < 300) continue; last = m.index; o.push(u.slice(Math.max(0, m.index - 160), m.index + 260).replace(/\s+/g, ' ')); if (o.length >= n) break; } return o.join('\n---\n'); };
const look = async (name, u, lang) => { try { if (!(await may(u))) { put(name, `no ${u}`); return; } const r = await get(u, lang); put(name, `${u} ${r.s} ${r.t.length}\n${JSON.stringify(page(r.t))}\n${[...r.t.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1].slice(0, 1200)).join('\n')}\n=====\n${around(r.t)}`); return r.t; } catch (e) { put(name, `${u} ${e.cause?.code ?? e.message}`); } };
const list = async (name, map, part, max) => { const l = await all(map, part, max); put(`l/${name}`, l.join('\n')); return l; };

const C = JSON.parse(readFileSync('kandidaten.json', 'utf8')), stopAt = Date.now() + 7 * 6e4, GU = new RegExp(C.guard, 'i'), VE = new RegExp(C.veg, 'i');
const flat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/å/g, 'a').toLowerCase();
/** the plainest names for every ingredient */
function pick(lang, urls, name, k) { const N = urls.map((u) => [u, name(u)]), out = new Map(); for (const [id, [p, x, veg]] of Object.entries(C.regeln[lang])) { let y, n; try { y = new RegExp(p, 'i'); n = x ? new RegExp(x, 'i') : null; } catch (e) { continue; } const c = []; for (const [u, m] of N) { const h = y.exec(m); if (!h) continue; const rest = m.replace(h[0], ' '); if ((n && n.test(rest)) || (GU.test(m) && !GU.test(h[0])) || (veg && VE.test(rest))) continue; c.push([m.split(' ').length + (h.index > 20 ? 1.5 : 0), u]); } c.sort((a, b) => a[0] - b[0]); for (const [, u] of c.slice(0, k)) out.set(u, id); } return [...out.keys()]; }
const text = (t) => t.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0|\u202f/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
/** name, size, unit, price, was, and the words that follow the headline */
const row = (t, u) => { const p = page(t), h = t.search(/<h1/), near = text(t.slice(Math.max(0, h), h + 9000)).slice(0, 320), d = /<meta[^>]*name="description"[^>]*content="([^"]{0,200})/.exec(t)?.[1] ?? ''; return [u.replace(/^https:\/\/[^/]+/, ''), p.name, p.size, p.unit, p.price ?? '', p.was ?? '', near, d].map((x) => String(x).replace(/[\t\n]/g, ' ')).join('\t'); };
async function open(name, urls, f, lang, pause = 380) { const o = []; let bad = 0; for (const u of urls) { if (Date.now() > stopAt) { o.push('# out of time'); break; } if (!(await may(u))) { bad++; continue; } try { const r = await get(u, lang); if (r.s === 403 || r.s === 429) { o.push(`STOP ${r.s}`); break; } if (r.s !== 200) { bad++; continue; } o.push(f(r.t, u)); } catch { bad++; } if (o.length % 60 === 0) put(`k-${name}`, o.join('\n')); await wait(pause); } o.push(`# ${bad} not read of ${urls.length}`); put(`k-${name}`, o.join('\n')); }
const last = (u) => flat(decodeURIComponent(u.split('?')[0].replace(/\/$/, '').split('/').pop())).replace(/[-_]+/g, ' ');
/** all products of a Shopify list, 250 at a time; waits as long as the shop asks for */
async function lists(name, base, paths, pause = 2500) { const o = new Map(); let slow = 0; const save = () => put(`k-${name}`, [...o.values()].join('\n')); const log = [];
  for (const p of paths) for (let n = 1; n <= 40; n++) { const u = `${base}${p}/products.json?limit=250&page=${n}`; if (!(await may(u))) { log.push('no ' + u); break; } const h = await fetch(u, { headers: { 'user-agent': AGENT } }).catch(() => null); if (!h) { slow++; break; } if (h.status === 429) { log.push(`429 ${u} ${h.headers.get('retry-after')}`); if (++slow > 4) { put(`s-${name}`, log.join('\n')); save(); return; } await wait(Math.min(120, Number(h.headers.get('retry-after')) || 45) * 1000); n--; continue; } if (h.status !== 200) { log.push(`${h.status} ${u}`); break; } const l = (await h.json()).products ?? []; log.push(`${p} ${n} ${l.length}`); for (const q of l) { const v = q.variants[0] ?? {}; o.set(q.handle, [`/products/${q.handle}`, q.title, v.title && v.title !== 'Default Title' ? v.title : '', q.product_type, v.price, Number(v.compare_at_price) > Number(v.price) ? v.compare_at_price : '', p.split('/').pop(), v.grams].join('\t')); } save(); await wait(pause); if (l.length < 250) break; }
  put(`s-${name}`, log.join('\n')); save(); }

/** the grocer of Luxembourg: the data of a page is a function with its values at the end */
function lux(t, id) { const a = t.indexOf('window.__NUXT__=(function('), d = /\(function\(([^)]*)\)\{/.exec(t.slice(a, a + 60000)), e = t.lastIndexOf('}('), z = t.indexOf('</script>', e); if (a < 0 || !d || e < a) return null; const vals = []; for (const m of t.slice(e + 2, z).matchAll(/"(?:[^"\\]|\\.)*"|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?|true|false|null|void 0|\{\}|\[\]|Array\(\d+\)|new Date\([^)]*\)/g)) vals.push(/^"/.test(m[0]) ? JSON.parse(m[0]) : /^-?[\d.]/.test(m[0]) ? Number(m[0]) : null); const V = Object.fromEntries(d[1].split(',').map((n, i) => [n, vals[i]])), val = (x) => (/^-?[\d.]+$/.test(x) ? Number(x) : /^"/.test(x) ? JSON.parse(x) : V[x]); for (const m of t.matchAll(/\{id:([\w$]+),name:("(?:[^"\\]|\\.)*"|[\w$]+),sellingData:\{price:([\w$.]+)/g)) if (String(val(m[1])) === String(id)) return { price: val(m[3]) / 100, name: val(m[2]), at: t.slice(m.index, m.index + 900) }; return null; }
async function auto(name, host, lang, k, map = `https://${host}/sitemap.xml`, good = /./) { const l = [...new Set(await all(map, /^(?!.*(image|blog|news|cms|recipe|recette|rezept))/i, 24))].filter((u) => u.startsWith('http') && good.test(u) && (lang === 'be' ? !/\/(nl|de|en)\//.test(u) : !/\/(fr|it|en)\//.test(u))); put(`l/${name}`, l.join('\n')); const c = pick(lang, l, (u) => last(u).replace(/ (bio )?\d{3,}$/, '').replace(/^\d+ /, ''), k); await open(name, c, row, lang === 'gb' ? 'en' : lang === 'be' ? 'fr' : 'de', 300); }

const jobs = {
  be2: async () => { const l = (await all('https://www.kazidomi.com/sitemap-fr-product.xml')).filter((u) => /\/fr\//.test(u)); put('l/be2', l.join('\n')); const c = pick('be', l, (u) => last(u).replace(/^.*? \d{2,} /, ''), 3); await open('be2', c, row, 'fr', 500); },
  /** a Swiss organic shop: the shelves of its menu, product by product */
  ch1: async () => { const H = 'https://mahlerundco.ch', log = [], rows = new Map(), seen = new Set(), q = [`${H}/de/`]; let n = 0;
    while (q.length && n < 130 && Date.now() < stopAt) { const u = q.shift(); if (seen.has(u)) continue; seen.add(u); if (!(await may(u))) { log.push('no ' + u); continue; } const r = await get(u, 'de').catch((e) => ({ s: e.message, t: '' })); n++; if (r.s === 403 || r.s === 429) { log.push(`STOP ${r.s} ${u}`); break; } let k = 0;
      const parts = r.t.split(/(?=<(?:article|div|li)[^>]*class="[^"]*(?:product-miniature|js-product|product-container|ajax_block_product)[^"]*")/).slice(1);
      for (const p of parts) { const h = /href="([^"]+\.html[^"]*|[^"]*\/\d+-[^"]*)"/.exec(p)?.[1]; if (!h) continue; const w = text(p.slice(0, 6000)).slice(0, 260), c = /content="([\d.]+)"/.exec(p)?.[1] ?? ''; if (!rows.has(h)) { rows.set(h, [h.replace(H, ''), w, c, u.replace(H, '')].join('\t')); k++; } }
      if (n === 2 || n === 6) put(`p-ch${n}`, r.t.slice(Math.max(0, r.t.search(/product-miniature|js-product|product-container/) - 300), 999999).slice(0, 9000) || r.t.slice(0, 9000));
      log.push(`${r.s} ${k} ${u}`);
      for (const m of r.t.matchAll(/href="(https:\/\/mahlerundco\.ch\/de\/[^"#]*)"/g)) { const v = m[1].replace(/&amp;/g, '&'); if (/\.html|order=|login|konto|warenkorb|content|contact|agb|module|q=|\.(png|jpg|css|js)/.test(v) || seen.has(v) || q.includes(v)) continue; if (/\/de\/\d+-/.test(v)) q.push(v); } await wait(900); }
    put('k-ch1', [...rows.values()].join('\n')); put('s-ch1', log.concat(q.slice(0, 40).map((x) => 'left ' + x)).join('\n')); },
};
await Promise.all(Object.entries(jobs).map(([k, f]) => Promise.race([f(), wait(450000)]).catch((e) => put(`ERR-${k}`, e.stack)))); put('fertig', new Date().toISOString());
rmSync('kandidaten.json'); process.exit(0);
