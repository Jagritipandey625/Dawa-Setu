"""Parse the NPPA 'Compendium of Prices' PDF (updated as on 10.08.2022) -> data/clean/nppa_compendium_2022.csv
Run from the project folder (needs .pylibs for pypdf). Columns: nlem_section, medicine, form_strength, unit_pack, ceiling_price_inr,
so_no, notified_on, raw_line. PRICES ARE AS OF THEIR notified_on DATE (2022). NPPA revises ceilings every April (WPI), so these
are NOT current maxima: always show the date; never present as today's legal limit."""
import sys, re, csv
sys.path.insert(0, '.pylibs'); sys.path.insert(0, 'data/scripts')
from pypdf import PdfReader
from names import KEY

lines = []
for p in PdfReader('data/raw/nppa_compendium_2022.pdf').pages:
    lines += [l.strip() for l in (p.extract_text() or '').splitlines() if l.strip()]
TAIL = re.compile(r'^(?P<head>.*?)\s+(?P<unit>\S+(?:\s+\S+)?)\s+(?P<price>\d+(?:\.\d+)?)\s+(?P<so>\d+\s*\(E\))\s+(?P<date>\d{2}\.\d{2}\.\d{4})\s*$')
CODE = re.compile(r'^(\d{1,2}(?:\.\d+)+)\s+(.*)$')
SKIP = re.compile(r'^(\(1\) \(2\)|Section of|NLEM|Medicines\s+Dosage|\(Rs\.\)|S\.O\. No|91333/2022|Ceiling Price|DISCLAIMER|National Pharmaceuticals|Department of|Ministry of|Government of)', re.I)
rows, med, code, pending, unparsed = [], '', '', [], 0
for l in lines:
    m = TAIL.match(l)
    if not m:
        if SKIP.match(l) or re.fullmatch(r'\d{1,3}', l):
            continue
        if '(E)' in l and re.search(r'\d{2}\.\d{2}\.\d{4}', l):
            unparsed += 1
        c = CODE.match(l)
        if c:  # new medicine whose name wraps onto following lines
            code, pending = c.group(1), [c.group(2)]
        else:
            pending.append(l)
        continue
    head = m.group('head')
    c = CODE.match(head)
    if c:
        code, rest = c.group(1), c.group(2)
        k = KEY.search(rest)
        if k and k.start() > 0:
            med, fs = rest[:k.start()].strip(), rest[k.start():].strip()
        elif k:  # form keyword first: name is in 'pending' (wrapped lines before)
            med, fs = ' '.join(pending).strip(), rest
        else:
            med, fs = rest, ''
    else:
        k = KEY.search(head)
        if k and k.start() == 0:  # row starts with a form keyword: same medicine as before (or a wrapped name collected in 'pending')
            fs = head
            med = ' '.join(pending).strip() if pending else med
        elif pending:  # wrapped-name lines + the start of this line
            med = ' '.join(pending + [head[:k.start()] if k else head]).strip()
            fs = head[k.start():] if k else ''
        elif k:
            med, fs = head[:k.start()].strip(), head[k.start():]
        else:
            med, fs = head, ''
    pending = []
    rows.append([code, re.sub(r'\s+', ' ', med), re.sub(r'\s+', ' ', fs), m.group('unit'), m.group('price'), m.group('so').replace(' ', ''), m.group('date'), l])

# a continuation row (no code, starts with a form) keeps the previous medicine: fix up after the fact
last = ''
for r in rows:
    if r[1] and r[1] != last and r[2]:
        last = r[1]
    elif not r[1]:
        r[1] = last
def quality(r):
    med, fs = r[1], r[2]
    if not fs or not (KEY.match(fs) or re.match(r'(?i)(modified|extended|prolonged|sustained|oral|eye|ear|nasal|dry|powder|solid|sublingual|transdermal|rectal|gastro)', fs)):
        return 'check'
    if re.search(r'\(E\)|\d{2}\.\d{2}\.\d{4}', med) or len(med) < 4 or KEY.match(med) or re.fullmatch(r'[A-Z/ ]{1,6}', med):
        return 'check'
    return 'ok'


for r in rows:
    r.insert(7, quality(r))
with open('data/clean/nppa_compendium_2022.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['nlem_section', 'medicine', 'form_strength', 'unit_pack', 'ceiling_price_inr', 'so_no', 'notified_on', 'parse_quality', 'raw_line'])
    w.writerows(rows)
from collections import Counter
print(dict(Counter(r[7] for r in rows)))
print(len(rows), 'rows; lines with (E)+date not parsed:', unparsed, '; no medicine:', sum(not r[1] for r in rows), '; no form_strength:', sum(not r[2] for r in rows))
