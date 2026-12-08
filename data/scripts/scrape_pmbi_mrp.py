"""Scrape Product & MRP list from pmbi.co.in/ProductList.aspx (public page, ASP.NET WebForms search).
The page has no 'list all' mode (empty search and Export-to-PDF return nothing), so we query many short
substring terms (digits, letters, bigrams) and merge rows by drug_code. Run from the 'AI Kaushal Hackathon' folder.
Output: data/clean/ja_mrp.csv (drug_code, name_raw, unit_size, mrp_inr, source). Polite: 1 s between requests."""
import re, csv, sys, time, json, itertools, urllib.parse, urllib.request, http.cookiejar, html

URL = 'https://www.pmbi.co.in/ProductList.aspx'
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.addheaders = [('User-Agent', 'Mozilla/5.0')]
page = op.open(URL, timeout=60).read().decode('utf-8', 'ignore')
hid = {n: re.search(r'name="%s"[^>]*value="([^"]*)"' % n, page).group(1)
       for n in ('__VIEWSTATE', '__VIEWSTATEGENERATOR', '__EVENTVALIDATION')}
CELL = re.compile(r'<th[^>]*>(.*?)</th>', re.S)
ROW = re.compile(r'<tr>\s*((?:<th.*?</th>\s*){5})</tr>', re.S)


def query(term):
    f = dict(hid)
    f['ctl00$Bppi_body$txtSearch'] = term
    f['ctl00$Bppi_body$btnSearch'] = 'Search'
    r = op.open(urllib.request.Request(URL, urllib.parse.urlencode(f).encode(), {'Content-Type': 'application/x-www-form-urlencoded'}), timeout=90)
    h = r.read().decode('utf-8', 'ignore')
    out = []
    for m in ROW.finditer(h):
        c = [html.unescape(re.sub(r'<.*?>', '', x)).replace('\xa0', ' ').strip() for x in CELL.findall(m.group(1))]
        if len(c) == 5 and c[1].isdigit():
            out.append(c)
    return out


store = {}
# drug codes contain digits; '0','1','2' together returned the full list (verified against the page's own total).
total = int(re.search(r'lbltotalcount[^>]*>(\d+)<', page).group(1))
terms = list('0123456789')
counts = {}
for t in terms:
    try:
        rows = query(t)
    except Exception as e:
        print('ERR', t, e); continue
    new = 0
    for sno, code, name, unit, mrp in rows:
        if code not in store:
            store[code] = (code, name, unit, mrp); new += 1
    counts[t] = (len(rows), new)
    print(f'{t!r}: {len(rows)} rows, {new} new, total {len(store)}', flush=True)
    time.sleep(1)
    if len(store) >= total:
        break

with open('data/clean/ja_mrp.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['drug_code', 'name_raw', 'unit_size', 'mrp_inr', 'source'])
    for k in sorted(store, key=int):
        w.writerow(list(store[k]) + ['PMBI Product & MRP List (pmbi.co.in/ProductList.aspx)'])
print('TOTAL', len(store), 'site says', total)
assert len(store) == total, 'incomplete'
