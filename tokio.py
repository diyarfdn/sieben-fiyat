"""Japan: the official average prices of Tokyo (Statistics Bureau, Retail Price Survey, table 2), once a month.
tokio.json: ingredient -> number of the good, grams behind the official price, pack of the app; "monat" is the month that was read last.
Needs xlrd, because the table is an old Excel file. Anything odd: nothing is changed, and the old prices stay."""
import datetime, html, json, os, re, sys, time, urllib.request
import urllib.robotparser
import xlrd
BASE = 'https://www.e-stat.go.jp'
AGENT = f"SiebenPreisRoboter/1.0 (+https://github.com/{os.environ.get('GITHUB_REPOSITORY', 'sieben-fiyat')})"
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept-Language': 'en'}), timeout=60) as r: return r.read()
CODE = ['11010301', '11010302', '11010303', '12040604', '12040605', '12040606', '23070907', '23070908', '23070909', '24101210', '24101211', '24101212']
def listing(month):
    y, m = map(int, month.split('-')); return f'{BASE}/en/stat-search/files?page=1&layout=datalist&cycle=1&toukei=00200571&tstat=000000680001&tclass1val=0&year={y}0&month={CODE[m - 1]}&result_back=1'
def files(page):
    """the two food tables of table 2, found by the text in front of the link"""
    out = {}; text = lambda t: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', t)))
    for m in re.finditer(r'href="([^"]*file-download\?[^"]*)"', page):
        before = text(page[max(0, m.start() - 2500):m.start()]); before = before[max(0, before.rfind('Table number')):]
        for part in ('1101', '1001'):
            if 'Ku-area of Tokyo' in before and f'[{part} ' in before: out.setdefault(part, BASE + html.unescape(m[1]))
    return [out[k] for k in ('1101', '1001')] if len(out) == 2 else None
def prices(data):
    """number of the good -> price in the last month of the table"""
    s = xlrd.open_workbook(file_contents=data).sheet_by_index(0); head = next(r for r in range(s.nrows) if sum(isinstance(s.cell_value(r, c), float) and s.cell_value(r, c) > 1000 for c in range(s.ncols)) > 5)
    rows = [r for r in range(head + 1, s.nrows) if sum(isinstance(s.cell_value(r, c), float) for c in range(9, s.ncols)) > s.ncols / 3]; last = rows[-1]
    return {int(s.cell_value(head, c)): s.cell_value(last, c) for c in range(s.ncols) if isinstance(s.cell_value(head, c), float) and isinstance(s.cell_value(last, c), float) and s.cell_value(last, c) > 0}
def put(table, goods, rows, seen, today):
    """new prices into the rows of Japan; what jumps too far is left as it is"""
    n = 0
    for i, (number, per, amount, q, label) in goods.items():
        if number not in table or i not in rows: continue
        price, old = round(table[number] / per * amount), rows[i][0]
        if old[3] not in ('ST', '') or not .5 < (price / q) / (old[2] / old[0]) < 2: continue
        rows[i][0] = [q, label, price, 'ST']; seen[f'{i}.0'] = dict(d=today, b=price); n += 1
    return n
def main():
    today = datetime.date.today(); know = json.load(open('tokio.json')); month = today.strftime('%Y-%m'); before = (today.replace(day=1) - datetime.timedelta(1)).strftime('%Y-%m')
    wanted = [m for m in ((month,) if today.day >= 25 else ()) + (before,) if m > know['monat']]
    if not wanted: print('Tokyo: nothing new to read,', know['monat']); return
    rules = urllib.robotparser.RobotFileParser(); rules.parse(get(BASE + '/robots.txt').decode('utf8', 'replace').splitlines())
    for m in wanted:
        u = listing(m)
        if not rules.can_fetch(AGENT, u): print('Tokyo: robots.txt says no'); return
        two = files(get(u).decode('utf8', 'replace'))
        if not two: print('Tokyo: no table yet for', m); continue
        table = {}
        for f in two: time.sleep(2); table.update(prices(get(f)))
        land, seen = json.load(open('preise/jp.json')), json.load(open('gelesen.json')); n = put(table, know['waren'], land['s'], seen.setdefault('jp', {}), today.isoformat())
        if n < len(know['waren']) * .6: print(f'Tokyo: only {n} prices fit, nothing changed'); return
        dump = lambda o, f: open(f, 'w').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')) + '\n'); dump(land, 'preise/jp.json'); dump(seen, 'gelesen.json'); know['monat'] = m; dump(know, 'tokio.json'); print(f'Tokyo: {n} official prices of {m}'); return
if __name__ == '__main__': main()
