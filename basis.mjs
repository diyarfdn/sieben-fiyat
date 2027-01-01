/** turns the app's price table into basis.json, the starting point of the robot: node basis.mjs ../sieben-app/src/data/zutaten.json */
import { readFileSync, writeFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
/** food group of the official price index for each ingredient */
const SPECIAL = {
  CP0113: 'lachs seelachs garnelen fischstaebchen rlachs thunfisch', CP0114: 'eier milch joghurt gjoghurt quark skyr sahne cremefraiche frischkaese huettenkaese hartkaese reibekaese kaese feta mozzarella camembert halloumi',
  CP0115: 'butter margarine oel rapsoel', CP0116: 'apfel banane birne orange trauben kiwi zitrone limette avocado beeren himbeeren kirschen ananas rosinen datteln walnuesse mandeln cashews erdnuesse kuerbiskerne sonnenblumenkerne leinsamen chia kokosraspel apfelmus',
  CP0117: 'rlinsen linsen kichererbsen kidneybohnen schwarzebohnen weissebohnen mais oliven trockentomaten sauerkraut rotkohl gewuerzgurken kapern erbsen blattspinat bohnen passata dosentomaten tomatenmark pommes tofu rtofu rkohl',
  CP0118: 'zucker vanillezucker honig konfituere preiselbeeren schokolade kakao', CP0119: 'hummus pesto falafel ketchup mayo senf meerrettich sojasosse essig balsamico bruehe erdnussmus sojajoghurt haferdrink hafercreme kokosmilch',
};
const GROUP = Object.fromEntries(Object.entries(SPECIAL).flatMap(([c, l]) => l.split(' ').map((id) => [id, c])));
const AISLE = { veg: 'CP0117', bread: 'CP0111', cold: 'CP0114', meat: 'CP0112', dry: 'CP0111', frozen: 'CP0117', staple: 'CP0119' };
/** words a product may not have in its name, so that a salad with ham does not pass for ham */
const NOT = {
  speck: 'salat|penne|nudel|pizza|wuerst|teller', oliven: 'oel|grissin|brot|ciabatta|antipasti', trockentomaten: 'pizza|salat|makkaroni|sauce|aufstrich', thunfisch: 'gemuese|salat|pizza|aufstrich', lyoner: 'salat|gefluegel', eier: 'gekocht|bunte|likoer|nudel|spaetzle', meerrettich: 'sahne|frischkaese|almette',
  pesto: 'rosso|calabrese', mozzarella: 'light|rolle|burrata|mini', rlinsen: 'berg|teller|beluga|suppe', linsen: 'rote|beluga|suppe', sgulasch: 'gyros|suppe', gulasch: 'suppe', kartoffel: 'kruest|knoed|puffer|wedges|salat|suppe|suess|chips', toast: 'broetchen', baguette: 'butter|meggle|chili|salami', schokolade: 'keks|muesli', milch: 'reis|schnitte|shake|mandel|hafer|soja',
  joghurt: 'drink|frucht|erdbeer|griech', reis: 'milchreis|waffel|nudel', mais: 'waffel|chips|snack', tomate: 'mark|sauce', senf: 'sauce|creme|hering|honig|gurken', zimt: 'porridge|chips|milchreis|pudding|sterne', zucker: 'ohne|weniger|trauben|vanille|puder', kaese: 'kuchen|spaetzle', hefe: 'weizen', mandeln: 'gebrannt|schoko', spaghetti: 'sauce|gericht|bolognese', honig: 'senf|melone', salami: 'pizza|snack|gefluegel', schinken: 'salat|pizza|nudel|wuerfel', knaecke: 'snack', butter: 'kraeuter|milch|keks|knoblauch', mayo: 'remoulade|salat', ketchup: 'curry|gewuerz',
};
/** goods whose product was looked up by hand, because pack or price are written differently in the shop */
const PIN = {
  speck: '(schinken|speck)wuerfel|bacon', trockentomaten: 'getrocknete-tomaten|tomaten-getrocknet',
  sahne: '^milsani-schlagsahne-200-g', bandnudeln: '^landfreude-bandnudeln-500-g', ketchup: '^delikato-tomaten-ketchup-500-ml', mayo: '^delikato-mayonnaise-500-ml', senf: '^delikato-delikatess-senf-mittelscharf-200-ml', baguette: 'rustikales-baguette-250-g',
};
const items = Object.fromEntries(d.items.map((g) => [g.id, { names: [...new Set(`${g.shop?.de ?? ''}|${g.name.de}`.split('|').filter(Boolean))], group: GROUP[g.id] ?? AISLE[g.aisle], ...(NOT[g.id] ? { not: NOT[g.id] } : {}), ...(PIN[g.id] ? { pin: PIN[g.id] } : {}), sell: g.sell }]));
writeFileSync('basis.json', JSON.stringify({ stand: d.stand, items }, null, 0) + '\n');
console.log(Object.keys(items).length, 'ingredients, base day', d.stand);
