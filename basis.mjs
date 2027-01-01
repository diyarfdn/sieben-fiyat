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
const items = Object.fromEntries(d.items.map((g) => [g.id, { names: [...new Set(`${g.shop?.de ?? ''}|${g.name.de}`.split('|').filter(Boolean))], group: GROUP[g.id] ?? AISLE[g.aisle], sell: g.sell }]));
writeFileSync('basis.json', JSON.stringify({ stand: d.stand, items }, null, 0) + '\n');
console.log(Object.keys(items).length, 'ingredients, base day', d.stand);
