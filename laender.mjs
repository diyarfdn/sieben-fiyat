/**
 * The countries besides Germany. pins.json says which product stands for which
 * ingredient in which country, preise/<country>.json holds the last prices. Every
 * morning each product is looked up again in its shop and gets today's price, and
 * the usual price when it is on offer. Shops whose robots.txt says no are left alone.
 */
import { allowed, links } from './lesen.mjs';
import { page } from './seite.mjs';

export const HOST = { gb: 'https://www.aldi.co.uk', ie: 'https://www.aldi.ie', at: 'https://www.hofer.at', ch: 'https://www.aldi-suisse.ch', it: 'https://www.aldi.it', nl: 'https://www.aldi.nl', be: 'https://www.aldi.be', fr: 'https://www.aldi.fr', lu: 'https://www.aldi.lu', es: 'https://www.aldi.es', au: 'https://www.aldi.com.au', us: 'https://www.foodlion.com', no: 'https://oda.com', fi: 'https://www.s-kaupat.fi', se: 'https://www.willys.se', dk: 'https://shop.rema1000.dk', ca: 'https://www.realcanadiansuperstore.ca', tr: 'https://api.marketfiyati.org.tr' };
/** chains behind the Turkish service, and their short names in the app */
const CHAIN = [{ a101: 'A1', bim: 'BI', sok: 'SO', tarim_kredi: 'TK' }, { migros: 'MI', carrefour: 'CF' }];
/** a product that was not seen for so many days loses its shop: the app then calls the price estimated */
const FORGET = 21;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/**
 * Today's rows of one country. got: 'ingredient.column' -> { price, was, shop? }.
 * seen remembers the last day every price was read. A price that jumps too far is
 * only believed when it is there again the next day.
 */
export function update(old, got, seen, today) {
  const s = {}, now = {}; let read = 0;
  for (const [id, rows] of Object.entries(old.s)) s[id] = rows.map((row, i) => {
    const key = `${id}.${i}`, g = got[key], last = seen[key] ?? { d: old.stand, b: row[2] }, [pack, label, price, shop] = row;
    if (g && g.price > 0) {
      const usual = g.was && g.was > g.price && g.was < g.price * 3 ? g.was : g.price, r = usual / last.b;
      if ((r > 0.55 && r < 1.8) || (last.odd && Math.abs(last.odd / usual - 1) < 0.02)) { read++; now[key] = { d: today, b: usual }; return usual > g.price ? [pack, label, g.price, g.shop ?? shop, usual] : [pack, label, g.price, g.shop ?? shop]; }
      now[key] = { ...last, odd: usual }; return [pack, label, last.b, shop];
    }
    if (!shop) return row; now[key] = last;
    // an offer that could not be read again is not carried on
    const keep = days(last.d, today) > 1 && row[4] ? [pack, label, row[4], shop] : row;
    return days(last.d, today) > FORGET ? [pack, label, last.b, ''] : keep;
  });
  return { file: { v: 2, land: old.land, stand: read ? today : old.stand, s }, seen: now, read };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** reads what stands in pins for one country */
export async function visit(c, pins, get, log) {
  const host = HOST[c], got = {};
  if (c === 'tr') return turkey(pins, get, log);
  const robots = await get(`${host}/robots.txt`).catch(() => ''), may = (p) => allowed(robots, p); let bad = 0;
  if (c === 'se') {
    const want = new Map(Object.entries(pins).map(([id, u]) => [u, id])), cats = [...new Set((await sitemap(get, `${host}/sitemap.xml`, /Category/)).map((u) => u.replace(/^.*\/sortiment\//, '')))].filter((u) => /^(frukt|mejeri|kott|chark|fisk|skafferi|brod|fryst|vegetar|fardigmat)/.test(u) && u.split('/').length === 2);
    for (const k of cats) for (let n = 0; n < 8; n++) {
      if (!may(`/c/${k}`)) break; let j; try { j = JSON.parse(await get(`${host}/c/${k}?size=100&page=${n}`)); } catch { bad++; break; }
      for (const p of j.results ?? []) if (want.has(p.code)) got[`${want.get(p.code)}.0`] = swedish(p); await wait(700); if ((j.results ?? []).length < 100) break;
    }
  } else if (c === 'dk') {
    const all = await sitemap(get, `${host}/sitemap.xml`, /products-\d/), at = new Map(all.map((u) => [/\/(\d+)-[^/]*$/.exec(u)?.[1], u]));
    for (const [id, n] of Object.entries(pins)) { const u = at.get(String(n)); if (!u || !may(new URL(u).pathname)) { bad++; continue; } try { const g = danish(await get(u), n); if (g) got[`${id}.0`] = g; else bad++; } catch { bad++; } await wait(450); }
  } else if (c === 'ca') {
    // only the shelves carry prices here, and the food shelves are the first part of the site map
    const want = new Map(Object.entries(pins).map(([id, u]) => [u.split('/').pop(), id])), cats = new Set(); let slow = 0;
    for (const m of links(await get(`${host}/sitemap.xml`))) for (const u of /\/c\//.test(m) ? [m] : links(await get(m).catch(() => ''))) { const p = u.replace(/&amp;/g, '&').split('?')[0]; if (/\/(en\/food|fr\/alimentation)\/.*\/c\/\d+/.test(p) && !/juice|jus|drink|boisson|candy|bonbon|baby|bebe|pet|animaux|snack|collation/.test(p) && may(new URL(p).pathname)) cats.add(p); }
    for (const u of cats) { let t; try { t = await get(u); } catch (e) { if (e.stop || ++slow > 8) { log(`ca: ${e.message}`); break; } continue; } for (const [code, g] of canadian(t)) if (want.has(code)) got[`${want.get(code)}.0`] = g; await wait(600); }
  } else {
    let refused = 0;
    for (const [id, u] of Object.entries(pins)) {
      const url = u.startsWith('http') ? u : host + u; if (!may(new URL(url).pathname)) { bad++; continue; }
      try { const p = page(await get(url)); if (p.price) got[`${id}.0`] = { price: p.price, was: p.was ?? undefined }; else bad++; refused = 0; } catch (e) { bad++; if (e.stop && ++refused > 3 || e.message === "out of time") { log(`${c}: ${e.message}`); break; } }
      await wait(450);
    }
  }
  log(`${c}: ${Object.keys(got).length} of ${Object.keys(pins).length} read${bad ? `, ${bad} not found` : ''}`); return got;
}
async function sitemap(get, url, part) { const out = []; for (const m of links(await get(url)).map((u) => u.replace(/&amp;/g, '&'))) if (part.test(m)) out.push(...links(await get(m)).map((u) => u.replace(/&amp;/g, '&'))); return out; }
/** offers for everybody count, those for members do not */
export function swedish(p) {
  const price = Number(p.priceValue ?? p.priceNoUnit), o = (p.potentialPromotions ?? []).find((q) => q.campaignType === 'GENERAL' && !/^\d+ för/i.test(q.conditionLabel ?? '') && /^Spara/i.test(q.conditionLabel ?? '')), low = Number(o?.price?.value);
  return low > 0 && low < price ? { price: low, was: price } : { price };
}
/** every product on a Canadian shelf: number -> price, and the usual price while it is on offer */
export function canadian(html) {
  const out = new Map(), t = html.replace(/\\"/g, '"');
  for (const m of t.matchAll(/"sku":"(\d{8,}_(?:EA|KG|C\d+))"[\s\S]{0,4000}?"price":"?([\d.]+)/g)) out.set(m[1], { price: Number(m[2]) });
  for (const m of t.matchAll(/"(?:productId|code|articleNumber)":"(\d{8,}_(?:EA|KG|C\d+))"/g)) { const g = out.get(m[1]); if (!g || g.was) continue; const near = t.slice(m.index, m.index + 2600), next = near.slice(20).search(/"(?:productId|code|articleNumber)":"\d{8,}_/), w = Number((next > 0 ? near.slice(0, next + 20) : near).match(/"wasPrice":"?\$?([\d.]+)/)?.[1]); if (w > g.price) g.was = w; }
  return out;
}
/** the shop's page carries its data as one flat list in which every number points to another place */
export function danish(html, id) {
  for (const s of html.matchAll(/<script[^>]*>(\[[\s\S]*?\])<\/script>/g)) {
    let a; try { a = JSON.parse(s[1]); } catch { continue; }
    for (const o of a) if (o && typeof o === 'object' && !Array.isArray(o) && 'underline' in o && 'prices' in o && String(a[o.id]) === String(id)) {
      const l = (Array.isArray(a[o.prices]) ? a[o.prices].map((z) => a[a[z]?.price]) : []).filter((x) => x > 0); if (!l.length) return null;
      const price = Math.min(...l), was = Math.max(...l); return was > price ? { price, was } : { price };
    }
  }
  return null;
}
async function turkey(pins, get, log) {
  const got = {}; let n = 0;
  for (const [id, two] of Object.entries(pins)) for (const [col, p] of two.entries()) {
    if (!p) continue; n++;
    try {
      const j = JSON.parse(await get(`${HOST.tr}/api/v2/search`, { keywords: p.q, pages: 0, size: 60, latitude: 41.01, longitude: 28.97, distance: 5 })), x = (j.content ?? []).find((y) => y.id === p.id); if (x) { const g = turkish(x, col); if (g) got[`${id}.${col}`] = g; }
    } catch (e) { if (e.stop) { log(`tr: ${e.message}`); return got; } }
    await wait(500);
  }
  log(`tr: ${Object.keys(got).length} of ${n} read`); return got;
}
/** the cheapest chain of this kind that has the product */
export function turkish(x, col) {
  const l = (x.productDepotInfoList ?? []).filter((d) => CHAIN[col][d.marketAdi] && d.price > 0).sort((a, b) => a.price - b.price); return l.length ? { price: l[0].price, shop: CHAIN[col][l[0].marketAdi] } : null;
}
