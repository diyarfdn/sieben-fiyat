/** pure functions, tested in test.mjs */
const text = (h) => h.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü').replace(/&szlig;/g, 'ß').replace(/&euro;/g, '€').replace(/\s+/g, ' ').trim();
const num = (s) => Number(s.replace(/\.(?=\d{3})/g, '').replace(',', '.'));
/** "2,5 kg" -> [2500, 'g'] */
export function packs(t) {
  const out = []; const re = /(?:(\d+)\s?x\s?)?(\d+(?:[.,]\d+)?)\s?(kg|g|l|ml|Stück|St\b)/gi; let m;
  while ((m = re.exec(t))) { const u = m[3].toLowerCase(), k = u === 'kg' || u === 'l' ? 1000 : 1; out.push([(m[1] ? +m[1] : 1) * Number(m[2].replace(',', '.')) * k, u === 'kg' || u === 'g' ? 'g' : u === 'l' || u === 'ml' ? 'ml' : 'pc']); }
  return out;
}
/** every product of a category page: number, name, packs, price, unit price */
export function products(html) {
  const re = /href="(?:https:\/\/www\.aldi-sued\.de)?\/produkt\/([a-z0-9-]+?)-(\d{15,18})"/g, hits = []; let m;
  while ((m = re.exec(html))) hits.push([m.index, m[1], m[2]]);
  const out = new Map();
  hits.forEach(([at, slug, id], i) => {
    const raw = html.slice(at, hits[i + 1]?.[0] ?? at + 6000).slice(0, 12000), t = text('<a ' + raw);
    // on offer: the usual price stands first, struck through
    const was = /Originalpreis:\s*(\d{1,3},\d{2})/.exec(raw)?.[1], cut = /base-price__discounted[^>]*>\s*(?:<[^>]*>\s*)*(\d{1,3},\d{2})/.exec(raw)?.[1];
    const unit = t.match(/\((\d+(?:,\d+)?)\s?€\s?\/\s?(?:1\s?)?(kg|l|Stück|St|100 g|100 ml)\)/i);
    const price = was && cut ? num(cut) : [...t.replace(/\([^)]*€[^)]*\)/g, ' ').matchAll(/(\d{1,3},\d{2})\s?€/g)].map((x) => num(x[1]))[0];
    if (price === undefined || out.has(id)) return;
    const name = `${slug.replace(/-/g, ' ')} ${t.slice(0, 260)}`.toLowerCase();
    out.set(id, { id, slug, name, packs: packs(`${slug.replace(/(\d)-(g|kg|ml|l)\b/g, '$1 $2').replace(/-/g, ' ')} ${t}`), price, unit: unit ? num(unit[1]) : null, ...(was && cut && num(was) > num(cut) ? { was: num(was) } : {}) });
  });
  return [...out.values()];
}
export const links = (xml) => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]);
/** true when robots.txt lets everybody read this path */
export function allowed(robots, path) {
  let mine = false, last = ''; const rules = [];
  for (const raw of robots.split('\n')) {
    const l = raw.replace(/#.*/, '').trim(), m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { mine = v === '*' || (last === 'user-agent' && mine); last = k; continue; }
    last = k; if (mine && (k === 'allow' || k === 'disallow') && v) rules.push([k === 'allow', v]);
  }
  let best = [true, -1];
  for (const [ok, p] of rules) { const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')); if (re.test(path) && (p.length > best[1] || (p.length === best[1] && ok))) best = [ok, p.length]; }
  return best[0];
}
const plain = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const STOP = new Set('tk oder im in mit und dose glas gegart eigenen saft art getrocknet pulver grünes grüne scheiben gemischtes geriebener schwarze schwarzer rote weiße griechischer getrocknete passierte'.split(' ').map(plain));
/** the word that has to be in the product's name */
export const stems = (names) => [...new Set(names.flatMap((n) => plain(n).replace(/[(),.]/g, ' ').split(/[\s-]+/)).filter((w) => w.length > 2 && !STOP.has(w) && w !== 'tk').map((w) => w.slice(0, Math.max(4, Math.min(7, w.length - 1)))))];
const inBio = (p) => /\bbio\b|gut bio|nur nur natur/.test(p.name);
const size = (label) => { const [k, v] = label.split(':'); return { jar: /jar|can/.test(k), n: Number(v), u: k === 'g' ? 'g' : k === 'pc' || k === 'bunch' ? 'pc' : 'ml' }; };
/** nothing in the product's name speaks against it */
export const suits = (item, p) => item.pin ? new RegExp(item.pin).test(p.slug) : !item.not || !new RegExp(item.not).test(plain(p.slug));
/** finds the product an old price came from: same pack, right word, almost the same price */
export function find(item, col, list) {
  const [, label, base] = item.sell[col], s = size(label), st = stems(item.names);
  if (item.pin && col === 0) return list.find((p) => suits(item, p)) ?? null;
  const fit = list.filter((p) => { const n = plain(p.slug); return suits(item, p) && st.some((w) => n.includes(w)) && Math.abs(p.price / base - 1) <= (s.jar ? 0.004 : 0.12) && (s.jar || s.u === 'pc' || p.packs.some(([v, u]) => u === s.u && Math.abs(v / s.n - 1) < 0.02)) && (col === 2 ? inBio(p) || Math.abs(p.price - base) < 0.005 : true); });
  const cost = (p) => Math.abs(p.price - base) * 10 + (col === 0 && inBio(p) ? 1 : 0) - st.filter((w) => plain(p.slug).includes(w)).length * 0.5 + p.slug.length / 200;
  return fit.sort((a, b) => cost(a) - cost(b))[0] ?? null;
}
/** what the shop has under that name, for the report */
export const near = (item, col, list) => { const st = stems(item.names), base = item.sell[col][2]; return list.filter((p) => suits(item, p) && st.some((w) => plain(p.slug).includes(w))).sort((a, b) => Math.abs(a.price / base - 1) - Math.abs(b.price / base - 1)).slice(0, 6); };
export const shelf = (v) => Math.max(0.19, Math.round(Math.round(v * 10) * 10 - 1) / 100);
/** Eurostat's answer as { CP0111: { '2026-12': 101.2 } } */
export function index(j) {
  const g = j.dimension.coicop18.category.index, t = j.dimension.time.category.index, n = Object.keys(t).length, out = {};
  for (const [c, a] of Object.entries(g)) { out[c] = {}; for (const [m, b] of Object.entries(t)) { const v = j.value[a * n + b]; if (typeof v === 'number') out[c][m] = v; } }
  return out;
}
/** how far prices of a group moved since the base month; 1 as long as no later month is out */
export function moved(series, baseMonth) {
  if (!series?.[baseMonth]) return 1; const last = Object.keys(series).sort().at(-1); return last > baseMonth ? Math.min(1.6, Math.max(0.6, series[last] / series[baseMonth])) : 1;
}
/** one day's file from the base prices, what was read today and the index */
export function build(basis, seen, cpi, today, memory) {
  const month = basis.stand.slice(0, 7) === '2027-01' ? '2026-12' : basis.stand.slice(0, 7), p = {}, map = { ...memory }; let read = 0, known = 0;
  for (const [id, item] of Object.entries(basis.items)) p[id] = item.sell.map(([, , base, shop], col) => {
    const key = `${id}.${col}`, f = moved(cpi[item.group], month);
    if (shop === 'AS') {
      known++; if (map[key]?.slug && !suits(item, map[key])) delete map[key]; const old = map[key], hit = old ? seen.find((q) => q.id === old.id) : find(item, col, seen);
      if (hit && hit.price >= base * 0.4 && hit.price <= base * 2.5) { read++; map[key] = { id: hit.id, slug: hit.slug, price: hit.price, day: today, ...(hit.was ? { was: hit.was } : {}) }; return hit.was ? [hit.price, 'AS', hit.was] : [hit.price, 'AS']; }
      if (old && (Date.parse(today) - Date.parse(old.day)) / 864e5 <= 21) return [old.was ?? old.price, 'AS'];
    }
    if (Math.abs(f - 1) < 0.004) return [base, shop];
    return [shelf(base * f), shop ? `${shop}~` : ''];
  });
  return { file: { v: 1, stand: today, p }, map, read, known };
}

/**
 * The weekly offers: a product on offer that is the same thing in a similar pack
 * and cheaper than the one that is usually bought takes its place for the day.
 */
const OTHER = /salat|suppe|sauce|sosse|chips|wuerst|spiess|paniert|gefuellt|mariniert|burger|pizza|aufstrich|creme|dip|drink|saft|eis\b|kuchen|keks|riegel|geschmack|gewuerzt|snack|schoko|joghurt-|pfanne|gericht|cordon|nugget|rolle|tasche|aufschnitt|vegan|veggie|pulver|dessert|torte|stange|ecke|taler|baellchen/;
export function offers(item, list) {
  const [pack, label, base] = item.sell[0], s = size(label); if (s.u === 'pc' && s.n < 2) return null; const st = plain(item.names[0]).replace(/\(.*\)/, '').split(/[\s-]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => new RegExp(`(^|-)[a-z]*${w.replace(/(en|n|e|s)$/, '')}(en|n|e|s)?(filets?|scheiben|stuecke|wuerfel|steaks?)?(-|$)`)); if (!st.length) return null;
  const fit = list.filter((p) => p.was && p.packs.length && suits(item, p) && st.every((w) => w.test(plain(p.slug))) && !(OTHER.test(plain(p.slug)) && !OTHER.test(plain(item.names.join(' ')))))
    .flatMap((p) => { const k = p.packs.find(([v, u]) => u === s.u && v / s.n >= 0.4 && v / s.n <= 2.6); if (!k) return []; const r = (p.price / k[0]) / (base / s.n); return r >= 0.35 && r < 0.97 ? [{ r, p, v: k[0] }] : []; }).sort((a, b) => a.r - b.r)[0];
  return fit ? { row: [Math.round((pack * fit.v / s.n) * 100) / 100, `${label.split(':')[0]}:${fit.v}`, fit.p.price, 'AS', fit.p.was], slug: fit.p.slug } : null;
}
/** the file the app reads for Germany */
export function german(basis, file, list) {
  const s = {}, found = {};
  for (const [id, item] of Object.entries(basis.items)) {
    s[id] = item.sell.map(([pack, label], i) => [pack, label, ...file.p[id][i]]); const o = s[id][0][4] ? null : offers(item, list); if (o) { s[id][0] = o.row; found[id] = o.slug; }
  }
  return { file: { v: 2, land: 'de', stand: file.stand, s }, found };
}
