/** one product page: name, size, unit price, price, and the old price when it is on offer */
const strip = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;|\u00a0|\u202f/g, ' ').replace(/\s+/g, ' ').trim();
const num = (s) => { const m = String(s ?? '').replace(/[\u202f\u00a0’' ]/g, '').match(/\d+(?:[.,]\d+)*/); if (!m) return null; let x = m[0]; const c = Math.max(x.lastIndexOf(','), x.lastIndexOf('.')); if (c >= 0 && x.length - c <= 3) x = x.slice(0, c).replace(/[.,]/g, '') + '.' + x.slice(c + 1); else x = x.replace(/[.,]/g, ''); return Number(x); };
function product(t) {
  for (const m of t.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch { continue; } const q = [j];
    while (q.length) { const o = q.pop(); if (!o || typeof o !== 'object') continue; const f = Array.isArray(o.offers) ? o.offers[0] : o.offers; if (f && (f.price ?? f.lowPrice) !== undefined && (o.name || o['@type'] === 'Product')) return { name: o.name ?? '', price: num(f.price ?? f.lowPrice), cur: f.priceCurrency }; q.push(...Object.values(o)); }
  }
  return null;
}
export function page(t) {
  const g = (re) => { const m = re.exec(t); return m ? strip(m[1]) : ''; }, p = product(t), h1 = g(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  let name = p?.name || h1, price = p?.price ?? null, size = '', unit = '', was = null;
  if (t.includes('tag-current-price')) { size = g(/tag-sales-unit"[^>]*>([\s\S]*?)<\/span>/); unit = g(/tag-base-price"[^>]*>([\s\S]*?)<\/span>/); price ??= num(g(/tag-current-price-amount"[^>]*>([\s\S]*?)<\/span>/)); was = num(g(/tag-cross-price-label"[^>]*>([\s\S]*?)<\/span>/)); name = h1 || name; }
  else if (t.includes('product-details__')) { const a = t.indexOf('product-details__buying-area'), d = t.slice(Math.max(0, a), a + 9000), q = (re) => { const m = re.exec(d); return m ? strip(m[1]) : ''; }; size = q(/unit-of-measurement">([\s\S]*?)<\/span>/); unit = q(/comparison-price"?[^>]*>([\s\S]*?)<\/(?:span|p)>/); was = num(q(/<del[^>]*>([\s\S]*?)<\/del>/)); price ??= num(q(/base-price__(?:regular|discounted)[^>]*>([\s\S]*?)<\/(?:ins|span)>/)); }
  else if (/"comparisonPrice":/.test(t)) { const c = num(/"comparisonPrice":([\d.]+)/.exec(t)?.[1]), u = /"comparisonUnit":"(\w+)"/.exec(t)?.[1]; price = num(/"comparisonUnit":"\w+","price":([\d.]+)/.exec(t)?.[1]) ?? price; unit = `${c}/${u === 'KGM' ? 'kg' : u === 'LTR' ? 'l' : u}`; if (c && price && /KGM|LTR/.test(u)) size = `${Math.round((price / c) * 1000)} ${u === 'KGM' ? 'g' : 'ml'}`; name = h1 || name; }
  else unit = strip(/(?:per|pr\.?)\s*(?:kg|l|stk)|[\d.,]+\s*(?:kr|€|\$)?\s*\/\s*(?:kg|l|lb|oz)\b/i.exec(t.replace(/<script[\s\S]*?<\/script>/g, ''))?.[0] ?? '');
  // the line under the name: "120 g, Blue Dragon"
  if (!size) size = g(/<h1[^>]*>[\s\S]{0,400}?<\/h1>(?:\s*<div[^>]*>\s*<\/div>)*\s*<p[^>]*>([\s\S]{0,160}?)<\/p>/) || g(/"packageSize":"([^"]{1,60})"/) || g(/package-size[^>]*>([\s\S]{0,120}?)<\//) || g(/\\"packageSize\\":\\"([^"\\]{1,60})/);
  // Cortilia in Italy writes the old price into the sentence for screen readers
  was ??= num(/Prezzo intero:(?:<[^>]*>|\s|€)*([\d.,]+)/.exec(t)?.[1]);
  return { name, size, unit, price, was: was && price && was > price ? was : null };
}
