/**
 * The countries besides Germany. pins.json says which product stands for which
 * ingredient in which country, preise/<country>.json holds the last prices. Every
 * morning each product is looked up again in its shop and gets today's price, and
 * the usual price when it is on offer. Shops whose robots.txt says no are left alone.
 */
import { allowed, links } from './lesen.mjs';
import { page } from './seite.mjs';

export const HOST = { gb: 'https://www.aldi.co.uk', ie: 'https://www.aldi.ie', at: 'https://www.hofer.at', ch: 'https://www.aldi-suisse.ch', it: 'https://www.aldi.it', nl: 'https://www.aldi.nl', be: 'https://www.aldi.be', fr: 'https://www.aldi.fr', lu: 'https://www.aldi.lu', es: 'https://www.aldi.es', au: 'https://www.aldi.com.au', us: 'https://www.foodlion.com', no: 'https://oda.com', fi: 'https://www.s-kaupat.fi', se: 'https://www.willys.se', dk: 'https://shop.rema1000.dk', ca: 'https://www.gianttiger.com', sg: 'https://coldstorage.com.sg', jp: 'https://seijoishii.com', tr: 'https://api.marketfiyati.org.tr' };
/** chains behind the Turkish service, and their short names in the app */
const CHAIN = [{ a101: 'A1', bim: 'BI', sok: 'SO', tarim_kredi: 'TK' }, { migros: 'MI', carrefour: 'CF' }];
/** the American shops, by their address */
const AMERICA = { 'foodlion.com': 'FL', 'lidl.com': 'LI', 'hannaford.com': 'HA', 'giantfood.com': 'GI' };
/** a product that was not seen for so many days loses its shop: the app then calls the price estimated */
const FORGET = 21;
/** official averages (Japan) come once a month */
const MONTHLY = { ST: 75 };
/** an offer in Turkey: at least this much below what the same chain usually asked in the last weeks */
const CHEAPER = 0.92, WEEKS = 28, KNOWN = 5;
export const middle = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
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
    // the middle of several shops: what was not read today counts with its last price
    if (g?.parts) { const p = { ...last.p, ...g.parts }; for (const k of Object.keys(p)) if (!g.of.includes(k)) delete p[k]; g.price = round(middle(Object.values(p))); g.p = p; }
    // what each chain asked before today, one price a day
    if (g?.chains) {
      const h = last.h ?? {}, before = (h[g.shop] ?? []).filter(([d]) => d !== today).map((x) => x[1]); if (!g.was && before.length >= KNOWN) { const u = middle(before); if (g.price <= u * CHEAPER) g.was = round(u); }
      g.h = Object.fromEntries([...new Set([...Object.keys(h), ...Object.keys(g.chains)])].map((k) => [k, [...(h[k] ?? []).filter(([d]) => d !== today && days(d, today) <= WEEKS), ...(g.chains[k] ? [[today, g.chains[k]]] : [])]]).filter((x) => x[1].length));
    }
    const more = g ? { ...(g.p && { p: g.p }), ...(g.h && { h: g.h }) } : {};
    if (g && g.price > 0) {
      const usual = g.was && g.was > g.price && g.was < g.price * 3 ? g.was : g.price, r = usual / last.b;
      if ((r > 0.55 && r < 1.8) || (last.odd && Math.abs(last.odd / usual - 1) < 0.02)) { read++; now[key] = { d: today, b: usual, ...more }; return usual > g.price ? [pack, label, g.price, g.shop ?? shop, usual] : [pack, label, g.price, g.shop ?? shop]; }
      now[key] = { ...last, ...more, odd: usual }; return [pack, label, last.b, shop];
    }
    if (!shop) return row; now[key] = last;
    // an offer that could not be read again is not carried on
    const keep = days(last.d, today) > 1 && row[4] ? [pack, label, row[4], shop] : row;
    return days(last.d, today) > (MONTHLY[shop] ?? FORGET) ? [pack, label, last.b, ''] : keep;
  });
  return { file: { v: 2, land: old.land, stand: read ? today : old.stand, s }, seen: now, read };
}

/** what each single chain asks, for people who name their shop: code -> 'ingredient.column' -> price. Older than a week does not count. */
export function single(c, seen, today) {
  const x = {}, put = (code, key, p) => { if (code && p > 0) (x[code] ??= {})[key] = round(p); };
  for (const [key, v] of Object.entries(seen)) {
    if (c === 'us' && days(v.d, today) <= 7) for (const [url, p] of Object.entries(v.p ?? {})) put(AMERICA[new URL(url).hostname.replace(/^www\./, '')], key, p);
    if (c === 'tr') for (const [code, l] of Object.entries(v.h ?? {})) { const q = l[l.length - 1]; if (q && days(q[0], today) <= 7) put(code, key, q[1]); }
  }
  return Object.keys(x).length ? x : null;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** reads what stands in pins for one country */
export async function visit(c, pins, get, log) {
  const host = HOST[c], got = {};
  if (c === 'tr') return turkey(pins, get, log);
  const robots = await get(`${host}/robots.txt`).catch(() => ''), may = (p) => allowed(robots, p); let bad = 0;
  if (c === 'se') {
    const want = new Map(Object.entries(pins).map(([id, u]) => { const [code, part] = u.split('#'); return [code, [id, Number(part) || 1]]; })), cats = [...new Set((await sitemap(get, `${host}/sitemap.xml`, /Category/)).map((u) => u.replace(/^.*\/sortiment\//, '')))].filter((u) => /^(frukt|mejeri|kott|chark|fisk|skafferi|brod|fryst|vegetar|fardigmat)/.test(u) && u.split('/').length === 2);
    for (const k of cats) for (let n = 0; n < 8; n++) {
      if (!may(`/c/${k}`)) break; let j; try { j = JSON.parse(await get(`${host}/c/${k}?size=100&page=${n}`)); } catch { bad++; break; }
      for (const p of j.results ?? []) { const w = want.get(p.code); if (w) got[`${w[0]}.0`] = part(swedish(p), w[1]); } await wait(700); if ((j.results ?? []).length < 100) break;
    }
  } else if (c === 'dk') {
    const all = await sitemap(get, `${host}/sitemap.xml`, /products-\d/), at = new Map(all.map((u) => [/\/(\d+)-[^/]*$/.exec(u)?.[1], u]));
    for (const [id, n] of Object.entries(pins)) { const u = at.get(String(n)); if (!u || !may(new URL(u).pathname)) { bad++; continue; } try { const g = danish(await get(u), n); if (g) got[`${id}.0`] = g; else bad++; } catch { bad++; } await wait(450); }
  } else {
    // a country can have a second shop: its products stand in pins.json with their whole address
    const shops = new Map(); for (const [id, pin] of Object.entries(pins)) for (const u of [pin].flat()) { const [url, part] = (u.startsWith('http') ? u : host + u).split('#'), h = new URL(url).origin; if (!shops.has(h)) shops.set(h, []); shops.get(h).push([id, url, Number(part) || 1, Array.isArray(pin) || c === 'us' ? [pin].flat().map((x) => address(x, host)) : null]); }
    await Promise.all([...shops].map(async ([h, list]) => {
      const rules = h === host ? robots : await get(`${h}/robots.txt`).catch(() => ''), ok = (p) => allowed(rules, p); let refused = 0;
      if (h === LIDL) { bad += await lidl(h, list, ok, get, got, log); return; }
      const shopify = SHOPIFY.has(h);
      for (const [id, url, share, all] of list) {
        const u = shopify ? `${url}.js` : url; if (!ok(new URL(u).pathname)) { bad++; continue; }
        try { const t = await get(u), p = shopify ? shop(t, h !== HARRIS) : h === HOST.sg ? singapore(t) : h === LUX ? luxembourg(t, u.split('/').pop()) : page(t); if (p?.price) put(got, id, url, part(p, share), all); else bad++; refused = 0; } catch (e) { bad++; if ((e.stop && ++refused > 3) || e.message === 'out of time') { log(`${c}: ${e.message}`); break; } if (e.stop) await wait(20000); }
        await wait(shopify ? 2600 : h === LUX ? 7000 : 450);
      }
    }));
  }
  for (const g of Object.values(got)) if (g.parts) g.price = round(middle(Object.values(g.parts)));
  log(`${c}: ${Object.keys(got).length} of ${Object.keys(pins).length} read${bad ? `, ${bad} not found` : ''}`); return got;
}
const address = (u, host) => (u.startsWith('http') ? u : host + u).split('#')[0];
/** several shops for one ingredient: their usual prices are kept side by side, offers do not count */
function put(got, id, url, p, all) { const k = `${id}.0`; if (!all) got[k] = p; else { const g = (got[k] ??= { parts: {}, of: all }); g.parts[url] = p.was ?? p.price; } }
async function sitemap(get, url, part) { const out = []; for (const m of links(await get(url)).map((u) => u.replace(/&amp;/g, '&'))) if (part.test(m)) out.push(...links(await get(m)).map((u) => u.replace(/&amp;/g, '&'))); return out; }
const round = (x) => Math.round(x * 100) / 100;
/** the price of a part of a pack, or of a piece of what is sold by the kilo */
const part = (p, share) => ({ price: round(p.price * share), was: p.was ? round(p.was * share) : undefined });
/** shops built on Shopify answer with the product as data; they want few questions per minute */
const HARRIS = 'https://www.harrisfarm.com.au', SHOPIFY = new Set(['https://www.gianttiger.com', HARRIS, 'https://seijoishii.com', 'https://www.planetorganic.com', 'https://evergreen.ie']), LIDL = 'https://www.lidl.com', LUX = 'https://luxcaddy.lu';
/** soldOut: the price of something that is out of stock counts too, unless the shop then shows a made-up one (Harris Farm) */
export function shop(text, soldOut = true) { const j = JSON.parse(text), price = j.price / 100, was = j.compare_at_price / 100; return (j.available === false && !soldOut) || !(price > 0) ? { price: null } : { price, was: was > price ? was : undefined }; }
export function singapore(t) {
  const a = t.indexOf('product-info__name'), d = t.slice(Math.max(0, a), a + 12000), price = Number(/product-info__price__[^>]*>\s*(?:<[^>]*>)*\s*\$([\d.]+)/.exec(t)?.[1]), was = Number(/(?:original|old|strike|was)[^>]*>\s*\$([\d.]+)/i.exec(d)?.[1]); return { price: price > 0 ? price : null, was: was > price ? was : undefined };
}
/** Lidl shows its prices on the shelves: one flat list in which every number points to another place */
export function shelf(html) {
  const out = new Map(); for (const s of html.matchAll(/<script[^>]*>(\[[\s\S]*?\])<\/script>/g)) {
    let a; try { a = JSON.parse(s[1]); } catch { continue; } const at = (i) => (typeof i === 'number' ? a[i] : i);
    for (const x of a) if (x && typeof x === 'object' && !Array.isArray(x) && 'fullTitle' in x && 'price' in x) { const p = at(x.price), price = at(p?.price), was = at(p?.oldPrice) ?? at(at(p?.discount)?.deletedPrice); if (price > 0) out.set(String(at(x.itemId ?? x.erpNumber)), { price, was: was > price ? was : undefined }); }
  } return out;
}
/** the page of the Luxembourg shop is a function whose values stand at its end; prices are in cents */
export function luxembourg(t, id) {
  const a = t.indexOf('window.__NUXT__=(function('), names = /\(function\(([^)]*)\)\{/.exec(t.slice(a, a + 60000)), e = t.lastIndexOf('}('), z = t.indexOf('</script>', e); if (a < 0 || !names || e < a) return null;
  const list = [...t.slice(e + 2, z).matchAll(/"(?:[^"\\]|\\.)*"|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?|true|false|null|void 0|\{\}|\[\]|Array\(\d+\)|new Date\([^)]*\)/g)].map(([x]) => (x[0] === '"' ? JSON.parse(x) : /^-?[\d.]/.test(x) ? Number(x) : null));
  const at = Object.fromEntries(names[1].split(',').map((n, i) => [n, list[i]])), val = (x) => (/^-?[\d.]+$/.test(x) ? Number(x) : x[0] === '"' ? JSON.parse(x) : at[x]);
  for (const m of t.matchAll(/\{id:([\w$]+),name:(?:"(?:[^"\\]|\\.)*"|[\w$]+),sellingData:\{price:([\w$.]+)/g)) if (String(val(m[1])) === String(id)) return { price: val(m[2]) / 100 };
  return null;
}
async function lidl(h, list, ok, get, got, log) {
  const want = new Map(list.map((x) => [x[1].split('/').pop(), x])), names = new Set(list.map(([, u]) => u.split('/').at(-2))), pages = new Set(); let n = 0;
  for (const m of links(await get(`${h}/static/sitemap.xml`))) if (/pages|explore/.test(m)) for (const u of links(await get(m).catch(() => ''))) { const p = new URL(u).pathname.split('/'); if (p[1] === 'h' && names.has(p[2])) pages.add(u); }
  for (const u of pages) { if (!ok(new URL(u).pathname)) continue; try { for (const [k, g] of shelf(await get(u))) if (want.has(k)) { const [id, url, share, all] = want.get(k); put(got, id, url, part(g, share), all); n++; } } catch (e) { if (e.stop) { log(`lidl: ${e.message}`); break; } } await wait(600); }
  return Math.max(0, want.size - n);
}
/** offers for everybody count, those for members do not */
export function swedish(p) {
  const price = Number(p.priceValue ?? p.priceNoUnit), o = (p.potentialPromotions ?? []).find((q) => q.campaignType === 'GENERAL' && !/^\d+ för/i.test(q.conditionLabel ?? '') && /^Spara/i.test(q.conditionLabel ?? '')), low = Number(o?.price?.value);
  return low > 0 && low < price ? { price: low, was: price } : { price };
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
  log(`tr: ${Object.keys(got).length} of ${n} read, ${Object.values(got).filter((g) => g.was).length} on offer`); return got;
}
/** the cheapest chain of this kind that has the product */
export function turkish(x, col) {
  const l = (x.productDepotInfoList ?? []).filter((d) => CHAIN[col][d.marketAdi] && d.price > 0).sort((a, b) => a.price - b.price); const chains = {}; for (const d of l) chains[CHAIN[col][d.marketAdi]] ??= d.price;
  const q = Number(l[0]?.discountRatio), was = l[0]?.discount === true && q > 0.04 && q < 0.7 ? round(l[0].price / (1 - q)) : 0; // the service names the share taken off: 39.95 at 0.33361 was 59.95
  return l.length ? { price: l[0].price, shop: CHAIN[col][l[0].marketAdi], chains, ...(was && { was }) } : null;
}
