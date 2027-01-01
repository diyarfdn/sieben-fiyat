import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs';
import { allowed, build, find, index, moved, packs, products, shelf, stems } from './lesen.mjs';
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
