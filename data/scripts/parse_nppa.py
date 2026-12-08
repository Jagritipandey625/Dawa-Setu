import re, csv, sys
sys.path.insert(0, '.pylibs')
from pypdf import PdfReader
cats = ['anti-cancer', 'anti-diabetes', 'anti-hiv', 'anti-tb', 'cardio']
UNITS = r'Tablet|Capsule|ML|Gm|Gram|Vial|Sachet|Patch|Ampoule|Strip|Unit|Dose|Pen'
pat = re.compile(r'(?<!\S)(\d{1,3})\s+(.+?)\s+(?:(\d+(?:\.\d+)?)\s+(' + UNITS + r')|Each\s+(\w+))\s+(\d+(?:\.\d+)?)(?=\s|$)', re.I)
boiler = re.compile(r'\*\s*As on.*?medical practitioner\.?', re.I)
rows, report = [], []
for c in cats:
    t = ' '.join((p.extract_text() or '') for p in PdfReader(f'data/raw/nppa_{c}.pdf').pages)
    t = re.sub(r'\s+', ' ', t)
    t = boiler.sub(' ', t)
    got = []
    for m in pat.finditer(t):
        sn, body = int(m.group(1)), m.group(2).strip()
        h = re.search(r'formulations?\s+1\s+(.*)$', body, re.I)
        if h: sn, body = 1, h.group(1).strip()
        qty, unit = (m.group(3), m.group(4)) if m.group(3) else ('1', 'Each ' + m.group(5))
        got.append(sn)
        rows.append([c, sn, body, qty, unit, m.group(6), 'NPPA ceiling price, as on March 2026 (category PDF)'])
    gaps = sorted(set(range(1, max(got) + 1)) - set(got))
    report.append((c, len(got), 'gaps', gaps, 'dups', len(got) - len(set(got))))
with open('data/clean/nppa_ceiling.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['category','sno','formulation_raw','pack_qty','pack_unit','ceiling_price_inr','source']); w.writerows(rows)
for x in report: print(x)
print('total', len(rows))
