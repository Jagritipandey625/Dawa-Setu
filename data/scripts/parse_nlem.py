import re, csv
lines = [l.rstrip() for l in open('data/raw/nlem2022.txt', encoding='utf-8').read().splitlines()]
ent = re.compile(r'^(\d{1,2}\.\d+(?:\.\d+)+)\s+(.+?)\s+((?:P,\s*)?(?:S,\s*)?T|P,\s*S|P|S)\b\s*(.*)$')
levels = r'(P,\s*S,\s*T|S,\s*T|P,\s*S|P|S|T)'
ent = re.compile(r'^(\d{1,2}\.\d+(?:\.\d+)*)\s+(.+?)\s+' + levels + r'(?:\s+(.*))?$')
skip = re.compile(r'^(NLEM 2022s*$|\*|Section\b|Medicine\s+Level|A\.|B\.|C\.|\d+\.\d+\s*-|\d+\s*$)|also listed|formulations', re.I)
# join "10.1.4 Metoprolol" + next line "P,S,T ..." when level code is on its own line
codeonly = re.compile(r'^\d{1,2}\.\d+(?:\.\d+)*\s+[A-Za-z][^\d]*$')
lvlstart = re.compile(r'^' + levels + r'(\s|$)')
j, k = [], 0
while k < len(lines):
    cur_l = lines[k].strip()
    if codeonly.match(cur_l) and not ent.match(cur_l) and k + 1 < len(lines) and lvlstart.match(lines[k + 1].strip()):
        j.append(cur_l + ' ' + lines[k + 1].strip()); k += 2
    else:
        j.append(lines[k]); k += 1
lines = j
# stop at the alphabetical index appendix (it repeats every medicine name)
for idx, l in enumerate(lines):
    if re.search(r'Alphabetical List of Medicines', l, re.I) and idx > len(lines) // 2:
        lines = lines[:idx]; break
rows, cur = [], None
for l in lines:
    s = l.strip()
    if not s: continue
    m = ent.match(s)
    if m and not s.startswith('Medicine Level'):
        if cur: rows.append(cur)
        cur = [m.group(1), re.sub(r'\*+$', '', m.group(2)).strip(), m.group(3).replace(' ', ''), (m.group(4) or '').strip()]
    elif cur and not skip.search(s) and not re.match(r'^\d+\.\d+', s) and re.search(r'\d|tablet|capsule|injection|liquid|syrup|cream|ointment|drops|inhal|powder|suppositor|gel|solution|lotion|patch|spray|sachet|pessar', s, re.I) and not re.search(r'^(Medicines|Local|Dermatolog|Ophthal|Blood)', s):
        cur[3] = (cur[3] + ' | ' + s).strip(' |')
    elif cur and re.match(r'^\d+\.\d+', s):  # subsection header ends entry
        rows.append(cur); cur = None
if cur: rows.append(cur)
with open('data/clean/nlem2022_medicines.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['nlem_code','medicine','levels','forms_strengths_raw','source']); 
    for r in rows: w.writerow(r + ['NLEM 2022 (NHSRC PDF)'])
print(len(rows), 'rows; no forms:', sum(1 for r in rows if not r[3]))
