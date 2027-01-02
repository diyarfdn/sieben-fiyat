import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs';
import { danish, luxembourg, shelf as lidl, shop, singapore, swedish, turkish, update, visit, single } from './laender.mjs';
import { page } from './seite.mjs';
import { allowed, build, find, german, offers, index, moved, packs, products, shelf, stems } from './lesen.mjs';
const card = (slug, id, brand, name, pack, unit, price, extra = '') => `<div class="tile" title="${name}"><a href="/produkt/${slug}-${id}" class="x"><img src="a.webp"><svg><path d="M1 2,99 €"/></svg><div>${extra}</div><p>${brand}</p><p>${name}</p><p>${pack}</p><p>(${unit}&nbsp;€/1 kg)</p><span>${price}&nbsp;€</span></a><button>Zur Einkaufsliste</button></div>`;
const PAGE = '<html>' + [
  card('bio-bio-mozzarella-125-g', '000000000000202680', 'BIO', 'Bio-Mozzarella 125 g', '125 g', '10,32', '1,29'),
  card('galbani-mozzarella-125-g', '000000000000203508', 'GALBANI', 'Mozzarella 125 g', '125 g', '7,92', '0,99', 'Verfügbar seit 11.12.2026'),
  card('cucina-nobile-mozzarella-rolle-400-g', '000000000000203954', 'CUCINA NOBILE', 'Mozzarella Rolle 400 g', '400 g', '6,48', '2,59'),
  card('cucina-mozzarella-125-g-classic', '000000000202689001', 'CUCINA', 'Mozzarella 125 g, Classic', '125 g', '7,12', '0,89'),
].join('') + '</html>';
const basis = JSON.parse(readFileSync('basis.json', 'utf8'));
test('reads a category page', () => {
  const l = products(PAGE); assert.deepEqual(l.map((p) => p.price), [1.29, 0.99, 2.59, 0.89]); assert.equal(l[3].unit, 7.12); assert.ok(l[2].packs.some(([v, u]) => v === 400 && u === 'g'));
});
test('packs', () => { assert.deepEqual(packs('2,5 kg'), [[2500, 'g']]); assert.deepEqual(packs('2 x 200 g'), [[400, 'g']]); assert.deepEqual(packs('1 l'), [[1000, 'ml']]); });
test('finds the product the price came from', () => { assert.equal(find(basis.items.mozzarella, 0, products(PAGE)).id, '000000000202689001'); assert.ok(stems(['Hähnchenbrust']).includes('haehnch')); assert.equal(find(basis.items.butter, 0, products(PAGE)), null); });
test('robots rules', () => {
  const r = 'User-agent: *\nDisallow: /tools\nDisallow: /*?q=\nAllow: /*?page=*\n\nUser-agent: X\nDisallow: /';
  assert.ok(allowed(r, '/produkte/kaese/k/1')); assert.ok(allowed(r, '/produkte/kaese/k/1?page=2')); assert.ok(!allowed(r, '/suche?q=milch')); assert.ok(!allowed('User-agent: *\nDisallow: /', '/a'));
});
const euro = { value: { 0: 100, 1: 103, 2: 100, 3: 99 }, dimension: { coicop18: { category: { index: { CP0114: 0, CP0117: 1 } } }, time: { category: { index: { '2026-12': 0, '2027-01': 1 } } } } };
test('a day later: the tracked product moves, the rest follows the index', () => {
  const cpi = index(euro); assert.equal(moved(cpi.CP0114, '2026-12'), 1.03); assert.equal(moved({ '2026-12': 100 }, '2026-12'), 1);
  const a = build(basis, products(PAGE), {}, '2027-01-02', {}); assert.deepEqual(a.file.p.mozzarella[0], [0.89, 'AS']); assert.deepEqual(a.file.p.tomate, basis.items.tomate.sell.map((s) => [s[2], s[3]]));
  const b = build(basis, products(PAGE.replace('0,89', '0,95')), cpi, '2027-02-20', a.map); assert.deepEqual(b.file.p.mozzarella[0], [0.95, 'AS']);
  assert.equal(b.file.p.mozzarella[1][1], 'RW~'); assert.equal(b.file.p.mozzarella[1][0], shelf(basis.items.mozzarella.sell[1][2] * 1.03));
  const c = build(basis, [], cpi, '2027-02-25', b.map); assert.deepEqual(c.file.p.mozzarella[0], [0.95, 'AS']);
  const d = build(basis, [], cpi, '2027-04-25', b.map); assert.equal(d.file.p.mozzarella[0][1], 'AS~');
  const wild = build(basis, products(PAGE.replace('0,89', '9,89')), cpi, '2027-02-26', b.map); assert.equal(wild.file.p.mozzarella[0][0], 0.95);
});

test('a word alone is not enough, and a product looked up by hand is taken as it is', () => {
  const P = (slug, price, packs) => ({ id: slug, slug, name: slug.replace(/-/g, ' '), price, packs });
  const speck = { names: ['Schinkenwürfel'], not: 'salat|wuerst', sell: [['', 'g:250', 1.99, 'AS']] };
  assert.equal(find(speck, 0, [P('landbeck-schinken-bockwuerstchen-250-g', 1.99, [[250, 'g']])]), null);
  const mayo = { names: ['Mayonnaise'], pin: '^delikato-mayonnaise-500-ml', sell: [['', 'g:500', 1.69, 'AS']] };
  assert.equal(find(mayo, 0, [P('heinz-mayonnaise-800-ml', 1.69, []), P('delikato-mayonnaise-500-ml', 1.99, [[500, 'ml']])]).price, 1.99);
});

test('an offer shows both prices, and a cheaper pack of the same thing takes the place', () => {
  const tile = (slug, id, del, ins) => `<div><a href="/produkt/${slug}-${id}"><p>x</p></a><del aria-label="Originalpreis: ${del} €">${del} €</del><ins class="base-price__discounted">${ins} €</ins></div>`;
  const l = products(tile('meine-metzgerei-haehnchenbrustfilet-600-g', '000000000000202001', '6,79', '5,49') + tile('haehnchenbrust-salat-200-g', '000000000000202002', '2,49', '0,99')); assert.deepEqual([l[0].price, l[0].was], [5.49, 6.79]);
  const item = { names: ['Hähnchenbrust'], sell: [[600, 'g:600', 6.79, 'AS']] }; assert.deepEqual(offers(item, l).row, [600, 'g:600', 5.49, 'AS', 6.79]); assert.equal(offers({ names: ['Butter'], sell: [[250, 'g:250', 0.99, 'AS']] }, l), null);
  const a = build(basis, [], {}, '2027-01-02', {}), g = german(basis, a.file, l).file; assert.equal(g.land, 'de'); assert.equal(g.s.butter[0].length, 4); assert.equal(g.s.butter[0][0], basis.items.butter.sell[0][0]);
});
test('a country: today\'s price, the offer, a jump that is believed the second time, and a shop that forgot a product', () => {
  const old = { v: 2, land: 'gb', stand: '2027-01-01', s: { milch: [[1136, 'ml:1136', 1.25, 'AL']], butter: [[250, 'g:250', 1.5, 'AL', 1.85]], sago: [[100, 'g:100', 1, '']] } };
  const a = update(old, { 'milch.0': { price: 1.3 }, 'butter.0': { price: 1.4, was: 1.85 } }, {}, '2027-01-02'); assert.deepEqual(a.file.s, { milch: [[1136, 'ml:1136', 1.3, 'AL']], butter: [[250, 'g:250', 1.4, 'AL', 1.85]], sago: [[100, 'g:100', 1, '']] }); assert.equal(a.file.stand, '2027-01-02');
  const b = update(a.file, { 'milch.0': { price: 9.9 } }, a.seen, '2027-01-03'); assert.equal(b.file.s.milch[0][2], 1.3); const c = update(b.file, { 'milch.0': { price: 9.9 } }, b.seen, '2027-01-04'); assert.equal(c.file.s.milch[0][2], 9.9);
  assert.deepEqual(c.file.s.butter[0], [250, 'g:250', 1.85, 'AL']); assert.equal(update(c.file, {}, c.seen, '2027-02-20').file.s.milch[0][3], ''); assert.equal(update(c.file, {}, c.seen, '2027-01-05').file.stand, '2027-01-04');
});
test('the languages of the shops', () => {
  assert.deepEqual(swedish({ priceValue: 33.9, potentialPromotions: [{ campaignType: 'GENERAL', conditionLabel: 'Spara 4,00 kr/st', price: { value: 29.9 } }] }), { price: 29.9, was: 33.9 }); assert.deepEqual(swedish({ priceValue: 33.9, potentialPromotions: [{ campaignType: 'LOYALTY', conditionLabel: 'Spara 4,00 kr/st', price: { value: 29.9 } }] }), { price: 33.9 });
  assert.deepEqual(danish('<script type="application/json">[1,{"id":2,"underline":3,"prices":4},46101,"500 GR.",[5,6],{"price":7},{"price":8},12.5,15]</script>', 46101), { price: 12.5, was: 15 });
assert.deepEqual(shop('{"price":297,"compare_at_price":397,"available":true}'), { price: 2.97, was: 3.97 }); assert.equal(shop('{"price":297,"available":false}').price, 2.97); assert.equal(shop('{"price":297,"available":false}', false).price, null);
  assert.deepEqual(singapore('<h1 class="product-info__name">Milk</h1><div class="product-info__price__x"><span>$5.35</span></div><del class="was">$6.95</del><i class="product-info__atc">'), { price: 5.35, was: 6.95 });
  assert.deepEqual([...lidl('<script>[1,{"fullTitle":2,"price":3,"itemId":4},"Milk",{"price":5,"oldPrice":6},"11237181",1.97,2.49]</script>')], [['11237181', { price: 1.97, was: 2.49 }]]);
  assert.deepEqual(turkish({ productDepotInfoList: [{ marketAdi: 'migros', price: 50 }, { marketAdi: 'a101', price: 42 }, { marketAdi: 'bim', price: 40 }] }, 0), { price: 40, shop: 'BI', chains: { BI: 40, A1: 42 } });
});

test('Luxembourg writes its page as a function, Sweden sells a whole cabbage', async () => {
  const nuxt = (id) => `<script>window.__NUXT__=(function(a,b,c,d){return {x:[{id:a,name:b,sellingData:{price:c,unit:d}},{id:77,name:"Salt \\"fin\\"",sellingData:{price:95}}]}}(${id},"Carrots 1 kg",249,null));</script>`;
  assert.deepEqual(luxembourg(nuxt(4711), '4711'), { price: 2.49 }); assert.deepEqual(luxembourg(nuxt(4711), '77'), { price: 0.95 }); assert.equal(luxembourg(nuxt(4711), '5'), null); assert.equal(luxembourg('<html></html>', '5'), null);
  const map = { 'https://www.willys.se/sitemap.xml': '<loc>https://www.willys.se/Category.xml</loc>', 'https://www.willys.se/Category.xml': '<loc>https://www.willys.se/sortiment/frukt-och-gront/kal</loc>' };
  const got = await visit('se', { rkohl: '100_KG#0.45', lauch: '200_KG' }, async (u) => (/robots/.test(u) ? '' : map[u] ?? JSON.stringify({ results: [{ code: '100_KG', priceValue: 20 }, { code: '200_KG', priceValue: 9.9 }] })), () => {});
  assert.deepEqual(got, { 'rkohl.0': { price: 9, was: undefined }, 'lauch.0': { price: 9.9, was: undefined } });
});

test('two shops in one country, and a price per kilo that becomes the price of a pack', async () => {
  const ld = (p) => `<h1>x</h1><script type="application/ld+json">{"@type":"Product","name":"x","offers":{"price":"${p}","priceCurrency":"EUR"}}</script>`, asked = [];
  const pages = { 'https://www.hofer.at/a': ld(1.99), 'https://www.mpreis.at/shop/p/b': ld(3.49), 'https://www.mpreis.at/shop/p/c': ld(20) };
  const get = async (u) => { asked.push(u); if (/robots/.test(u)) return u.includes('mpreis') ? 'User-agent: *\nDisallow: /cart' : ''; return pages[u]; };
  const got = await visit('at', { milch: '/a', tomate: 'https://www.mpreis.at/shop/p/b', lachs: 'https://www.mpreis.at/shop/p/c#0.2' }, get, () => {});
  assert.deepEqual(got, { 'milch.0': { price: 1.99, was: undefined }, 'tomate.0': { price: 3.49, was: undefined }, 'lachs.0': { price: 4, was: undefined } }); assert.ok(asked.includes('https://www.mpreis.at/robots.txt'));
  assert.equal(page('<h1>Carote</h1><span>Prezzo intero: € 3,98</span>' + ld(3.58)).was, 3.98);
});
test('several shops for one ingredient: the middle price, offers do not count, and a shop that is silent keeps its last one', async () => {
  const ld = (p) => `<h1>x</h1><script type="application/ld+json">{"@type":"Product","name":"x","offers":{"price":"${p}","priceCurrency":"USD"}}</script>`, pages = { 'https://www.foodlion.com/a': ld(4), 'https://hannaford.com/b': ld(3), 'https://giantfood.com/c': ld(9) };
  const get = async (u) => { if (/robots/.test(u)) return ''; if (!pages[u]) throw new Error('404'); return pages[u]; }, pins = { tomate: ['/a', 'https://hannaford.com/b#2', 'https://giantfood.com/c'], milch: '/a' };
  const one = await visit('us', pins, get, () => {}); assert.equal(one['tomate.0'].price, 6); assert.equal(one['milch.0'].price, 4);
  const old = { v: 2, land: 'us', stand: '2027-01-01', s: { tomate: [[1, 'pc:1', 6, 'US']], milch: [[1, 'ml:1', 4, 'FL']] } }, a = update(old, one, {}, '2027-01-02'); assert.deepEqual(a.file.s.tomate[0], [1, 'pc:1', 6, 'US']);
  delete pages['https://giantfood.com/c']; pages['https://hannaford.com/b'] = ld(3.5); const b = update(a.file, await visit('us', pins, get, () => {}), a.seen, '2027-01-03'); assert.equal(b.file.s.tomate[0][2], 7);
});
test('Turkey: an offer is what costs clearly less than the same chain asked before', () => {
  let f = { v: 2, land: 'tr', stand: '2027-01-01', s: { milch: [[1000, 'ml:1000', 50, 'BI']] } }, seen = {};
  const day = (d, chains) => { const [shop, price] = Object.entries(chains).sort((a, b) => a[1] - b[1])[0], r = update(f, { 'milch.0': { price, shop, chains } }, seen, `2027-01-${String(d).padStart(2, '0')}`); f = r.file; seen = JSON.parse(JSON.stringify(r.seen)); return f.s.milch[0]; };
  for (let d = 2; d < 8; d++) assert.deepEqual(day(d, { BI: 50, A1: 52 }), [1000, 'ml:1000', 50, 'BI']);
  assert.deepEqual(day(8, { BI: 50, A1: 39.9 }), [1000, 'ml:1000', 39.9, 'A1', 52]); assert.deepEqual(day(8, { BI: 50, A1: 39.9 }), [1000, 'ml:1000', 39.9, 'A1', 52]);
  for (let d = 9; d < 18; d++) day(d, { BI: 50, A1: 39.9 }); assert.equal(day(18, { BI: 50, A1: 39.9 })[4], undefined); assert.deepEqual(day(19, { BI: 49, A1: 51 }), [1000, 'ml:1000', 49, 'BI']);
});
test('Turkey: the service says how much was taken off', () => {
  assert.deepEqual(turkish({ productDepotInfoList: [{ marketAdi: 'carrefour', price: 39.95, discount: true, discountRatio: 0.33361134 }, { marketAdi: 'migros', price: 59.5, discount: false, discountRatio: null }] }, 1), { price: 39.95, shop: 'CF', chains: { CF: 39.95, MI: 59.5 }, was: 59.95 });
});
test('every chain with its own price, for people who name their shop', () => {
  assert.deepEqual(single('us', { 'milch.0': { d: '2027-01-02', p: { 'https://www.foodlion.com/a': 4, 'https://hannaford.com/b': 3.005 } }, 'tomate.0': { d: '2026-12-01', p: { 'https://giantfood.com/c': 2 } } }, '2027-01-03'), { FL: { 'milch.0': 4 }, HA: { 'milch.0': 3.01 } });
  assert.deepEqual(single('tr', { 'milch.1': { d: '2027-01-02', h: { MI: [['2027-01-01', 50], ['2027-01-02', 51]], CF: [['2026-12-01', 40]] } } }, '2027-01-03'), { MI: { 'milch.1': 51 } }); assert.equal(single('at', {}, '2027-01-03'), null);
});
