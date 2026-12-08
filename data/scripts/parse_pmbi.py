import re, csv, sys
sys.path.insert(0, '.pylibs')
from pypdf import PdfReader
r = PdfReader('data/raw/pib_pmbjp_product_list.pdf')
text = '\n'.join((p.extract_text() or '') for p in r.pages)
lines = [l.strip() for l in text.splitlines() if l.strip()]
start = re.compile(r'^(\d+)\s+(\d+)\s+(.*)$')
recs, cur = [], None
for l in lines:
    if l.startswith('S. No') or l.startswith('Code') or l.lower().startswith('annexure'):
        continue
    m = start.match(l)
    if m:
        if cur: recs.append(cur)
        cur = [m.group(1), m.group(2), m.group(3)]
    elif cur:
        cur[2] += ' ' + l
if cur: recs.append(cur)
unit = re.compile(r"^(.*?)\s+((?:\d+\s*(?:'s|ml|gm|g|mg)\b.*)|Vial.*|Ampoule.*|Tube.*|Bottle.*|Pack.*|Strip.*|Cap.*|\d+.*)$", re.I)
out = []
for sn, code, rest in recs:
    rest = re.split(r'\s+This information was given', rest)[0].strip()
    raw = rest
    m = unit.match(rest)
    name, size = (m.group(1), m.group(2)) if m else (rest, '')
    out.append((sn, code, raw, name.strip(), size.strip(), 'PIB PMBJP product annexure, till 31.12.2025'))
with open('data/clean/ja_products.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['sno','drug_code','raw_text','name_part','unit_part','source']); w.writerows(out)
print(len(out), 'rows; empty unit_size:', sum(1 for o in out if not o[4]))
