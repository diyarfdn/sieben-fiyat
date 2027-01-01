/** looks which shops may be read and what their pages look like; started by hand */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allowed } from './lesen.mjs';
import { page } from './seite.mjs';
const AGENT = 'SiebenPreisRoboter/1.0 (+https://github.com/diyarfdn/sieben-fiyat)', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: { 'user-agent': AGENT, 'accept-language': 'en' }, signal: AbortSignal.timeout(25000) }); const b = Buffer.from(await r.arrayBuffer()); let t; try { t = (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8'); } catch { t = ''; } return { s: r.status, t, u: r.url }; }
const locs = (x) => [...x.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const SHOPS = {
  ca: 'voila.ca www.metro.ca www.saveonfoods.com www.iga.net www.gianttiger.com www.walmart.ca www.tntsupermarket.com shop.longos.com www.costco.ca www.well.ca www.pccoop.ca www.calgarycoop.com',
  at: 'shop.billa.at www.billa.at www.gurkerl.at www.interspar.at www.spar.at www.mpreis.at www.unimarkt.at www.penny.at www.lidl.at www.adeg.at',
  it: 'www.carrefour.it www.esselunga.it spesaonline.esselunga.it spesaonline.conad.it www.cosicomodo.it www.easycoop.com www.tigros.it www.lidl.it www.penny.it www.iperalspesaonline.it www.cicalia.com www.bennet.com www.pampanorama.it www.eurospin.it www.sezamo.it',
  is: 'www.kronan.is kronan.is www.netto.is netto.is www.samkaup.is bonus.is www.hagkaup.is www.heimkaup.is',
  sg: 'www.fairprice.com.sg coldstorage.com.sg shengsiong.com.sg giant.sg www.littlefarms.com www.ryansgrocery.com',
  jp: 'shop.aeon.com www.iy-net.jp netsuper.rakuten.co.jp www.costco.co.jp www.life-netsuper.jp www.oisix.com www.seiyu.co.jp www.mandai-netsuper.com delivery-store.daimaru.co.jp www.kakuyasu.co.jp www.itoyokado.co.jp',
  kr: 'www.kurly.com emart.ssg.com www.homeplus.co.kr mfront.homeplus.co.kr www.lotteon.com www.costco.co.kr www.oasis.co.kr',
  ch: 'www.migros.ch www.coop.ch www.farmy.ch www.lidl.ch www.denner.ch',
  fr: 'www.auchan.fr www.carrefour.fr www.houra.fr www.monoprix.fr courses.monoprix.fr www.intermarche.com www.lidl.fr www.coursesu.com',
  be: 'www.colruyt.be www.delhaize.be www.carrefour.be www.lidl.be',
  nl: 'www.ah.nl www.jumbo.com www.dirk.nl www.plus.nl www.hoogvliet.com www.vomar.nl www.lidl.nl',
  es: 'tienda.mercadona.es www.dia.es www.carrefour.es tienda.consum.es www.compraonline.alcampo.es supermercado.eroski.es www.lidl.es www.condisline.com',
  lu: 'www.auchan.lu www.luxcaddy.lu www.cactus.lu www.delhaize.lu www.pall-center.lu',
  gb: 'www.tesco.com groceries.morrisons.com www.sainsburys.co.uk www.waitrose.com www.ocado.com www.iceland.co.uk groceries.asda.com',
  ie: 'www.dunnesstoresgrocery.com shop.supervalu.ie www.tesco.ie shop.musgravemarketplace.ie',
  au: 'www.woolworths.com.au www.coles.com.au www.igashop.com.au www.harrisfarm.com.au',
  de: 'www.bringmeister.de www.globus.de www.edeka24.de www.penny.de',
};
const GOOD = /product|produkt|prodott|producto|produit|item|vara|vorur|goods|sku|artikel|detail|shop|food|lebensmittel/i, FOOD = /milk|milch|latte|leche|lait|melk|butter|burro|onion|zwiebel|cipoll|tomat|rice|mjolk|carrot|karott|pasta/i;
mkdirSync('yokla', { recursive: true });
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
await Promise.all(Object.entries(SHOPS).map(async ([c, l]) => { const out = []; await Promise.all(l.split(' ').map(async (h) => { const r = await Promise.race([one(h), wait(240000).then(() => [`== ${h}`, 'too slow'])]); out.push(r.join('\n')); })); writeFileSync(`yokla/${c}.txt`, out.join('\n\n')); }));
process.exit(0);
