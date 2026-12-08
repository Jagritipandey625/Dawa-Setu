import csv, re, sys
sys.path.insert(0, 'data/scripts')
from names import parse, comp_str, base_name
from collections import Counter


def run(src, out, text_col, id_cols, extra=None):
    rows = list(csv.DictReader(open(src, encoding='utf-8')))
    res, c = [], Counter()
    for r in rows:
        p = parse(r[text_col])
        c[p['parse_status']] += 1
        res.append({**{k: r[k] for k in id_cols}, 'raw_text': r[text_col], 'components': comp_str(p['components']),
                    'n_components': len(p['components']),
                    'base_names': ' + '.join(sorted(base_name(n) for n, _, _ in p['components'])),
                    'dosage_form': p['dosage_form'], 'release_type': p['release_type'], 'pack': p['pack'],
                    'parse_status': p['parse_status'], **(extra(r) if extra else {})})
    with open(out, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(res[0].keys()))
        w.writeheader()
        w.writerows(res)
    if res and 'product_type' in res[0]:
        for x in res:
            if x['product_type'] != 'medicine': x['parse_status'] = 'not_a_medicine'
        with open(out, 'w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=list(res[0].keys())); w.writeheader(); w.writerows(res)
        c = Counter(x['parse_status'] for x in res)
    print(src, '->', out, dict(c))


run('data/clean/ja_products.csv', 'data/clean/ja_products_split.csv', 'raw_text', ['sno', 'drug_code'])
# PMBI MRP list: name + pack so the pack size parses like the PIB list ("... 10's")
_rows = list(csv.DictReader(open('data/clean/ja_mrp.csv', encoding='utf-8')))
for _r in _rows: _r['text'] = _r['name_raw'] + ' ' + _r['unit_size']
with open('data/clean/_ja_mrp_tmp.csv', 'w', newline='', encoding='utf-8') as _f:
    _w = csv.DictWriter(_f, fieldnames=list(_rows[0].keys())); _w.writeheader(); _w.writerows(_rows)
run('data/clean/_ja_mrp_tmp.csv', 'data/clean/ja_mrp_split.csv', 'text', ['drug_code'],
    extra=lambda r: {'unit_size': r['unit_size'], 'mrp_inr': r['mrp_inr'],
                     # PMBI codes >= 5000 are surgical/consumable/device lines (verified: none in the PIB medicine list)
                     'product_type': 'device_consumable' if int(r['drug_code']) >= 5000 else 'medicine'})
import os; os.remove('data/clean/_ja_mrp_tmp.csv')
run('data/clean/nppa_ceiling.csv', 'data/clean/nppa_ceiling_split.csv', 'formulation_raw', ['category', 'sno'],
    extra=lambda r: {'pack_qty': r['pack_qty'], 'pack_unit': r['pack_unit'], 'ceiling_price_inr': r['ceiling_price_inr']})

# NLEM: one row per (medicine, form-strength) segment
rows = list(csv.DictReader(open('data/clean/nlem2022_medicines.csv', encoding='utf-8')))
out, c = [], Counter()
for r in rows:
    segs = [s.strip() for s in r['forms_strengths_raw'].split('|') if s.strip()]
    expanded = []
    for s in segs:  # a segment may hold several 'Tablet 5 mg Tablet 10 mg'
        expanded += [x.strip() for x in re.split(r'(?<=[mgLl%)])\s+(?=[A-Z][a-z])', s) if x.strip()]
    for s in expanded or ['']:
        s = re.sub(r'\b(P,\s*S,\s*T|S,\s*T|P,\s*S)\b', ' ', s).strip()  # NLEM level codes leaking into forms text
        p = parse(f"{r['medicine']} {s}")
        c[p['parse_status']] += 1
        out.append({'nlem_code': r['nlem_code'], 'medicine': r['medicine'], 'levels': r['levels'], 'raw_text': s,
                    'components': comp_str(p['components']),
                    'base_names': ' + '.join(sorted(base_name(n) for n, _, _ in p['components'])),
                    'dosage_form': p['dosage_form'], 'release_type': p['release_type'], 'parse_status': p['parse_status']})
with open('data/clean/nlem2022_split.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
    w.writeheader()
    w.writerows(out)
print('nlem ->', len(out), dict(c))
