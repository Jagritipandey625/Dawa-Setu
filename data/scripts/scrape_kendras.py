"""Scrape Jan Aushadhi Kendra list for a state/district from pmbi.co.in/KendraDetails.aspx (WebForms cascade:
state postback -> district list -> Search). Run from the 'AI Kaushal Hackathon' folder.
Usage: python data/scripts/scrape_kendras.py "UTTAR PRADESH" "LUCKNOW"   -> data/clean/ja_kendras_<district>.csv"""
import re, sys, csv, html, urllib.parse, urllib.request, http.cookiejar
U = 'https://www.pmbi.co.in/KendraDetails.aspx'
STATE, DIST = sys.argv[1].upper(), sys.argv[2].upper()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
op.addheaders = [('User-Agent', 'Mozilla/5.0')]
def hid(h): return {n: re.search(r'name="%s"[^>]*value="([^"]*)"' % n, h).group(1) for n in ('__VIEWSTATE', '__VIEWSTATEGENERATOR', '__EVENTVALIDATION')}
def sel(h, i):
    m = re.search(r'<select[^>]*id="%s".*?</select>' % i, h, re.S)
    return [html.unescape(v) for v in re.findall(r'<option[^>]*value="([^"]*)"', m.group(0))] if m else []
def post(f): return op.open(urllib.request.Request(U, urllib.parse.urlencode(f).encode(), {'Content-Type': 'application/x-www-form-urlencoded'}), timeout=90).read().decode('utf-8', 'ignore')
h = op.open(U, timeout=60).read().decode('utf-8', 'ignore')
f = hid(h); f.update({'__EVENTTARGET': 'ctl00$Bppi_body$ddlState', '__EVENTARGUMENT': '', 'ctl00$Bppi_body$ddlState': STATE})
h = post(f)
ds = sel(h, 'Bppi_body_ddlDistrict'); print(len(ds), 'districts; match:', [d for d in ds if DIST in d.upper()])
f = hid(h); f.update({'ctl00$Bppi_body$ddlState': STATE, 'ctl00$Bppi_body$ddlDistrict': next(d for d in ds if d.upper() == DIST), 'ctl00$Bppi_body$btnSearch': 'Search'})
h = post(f)
open('data/raw/_probe/kendra_result.html', 'w', encoding='utf-8').write(h)
def cell(c):
    c = re.sub(r'<br\s*/?>', ', ', c, flags=re.I)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<.*?>', ' ', c)).replace(' ', ' ')).strip(' ,')
rows = re.findall(r'<tr[^>]*>(.*?)</tr>', h, re.S)
data = [[cell(c) for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', r, re.S)] for r in rows]
data = [r for r in data if len(r) >= 7 and r[1].startswith('PMBJK')]
out = 'data/clean/ja_kendras_%s.csv' % DIST.lower().replace(' ', '_')
with open(out, 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(['store_code', 'district', 'state', 'address', 'pincode', 'status', 'source'])
    for r in data:  # r[5] = contact person: deliberately NOT stored (personal data, not needed)
        w.writerow([r[1], r[2], STATE, r[3], r[4], r[6], 'PMBI Kendra locator (pmbi.co.in/KendraDetails.aspx)'])
print(len(data), 'kendras ->', out)
