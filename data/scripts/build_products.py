"""Build the MVP product database (schema: DawaSetu_medicines_schema.md) from our collected data.
Run from the 'AI Kaushal Hackathon' folder:  python data/scripts/build_products.py
Outputs in data/mvp/: products.json, compositions.json, safety.json, excluded_report.csv

RULES (kept conservative on purpose):
 * Every component must resolve to one of the curated salt_ids. If the source names an explicit salt form that the
   curated salt does not have (e.g. 'Levocetirizine Hydrochloride' vs curated dihydrochloride) the product is EXCLUDED.
   If the source gives no salt word and the molecule maps to >1 salt (metoprolol, diclofenac) it is EXCLUDED (never guess).
 * status = 'demo_unverified' (a schema extension). NEVER 'verified': no pharmacist has reviewed anything.
 * Brands come from the Kaggle A-Z file, which keeps at most 2 compositions. 2-component brands are accepted only if the
   11k file confirms exactly 2 components; otherwise a 3-component brand could masquerade as a 2-component key.
 * Brand release type is read from the NAME only (SR/ER/XL...). Implicit-DR brands (most PPI tablets) therefore get
   key IR and will NOT link to a DR generic: a missed alternative, never a wrong one."""
import csv, json, re, sys, os
from collections import defaultdict, Counter
sys.path.insert(0, 'data/scripts')
from names import strength_of, release_of, form_of, SALTWORDS
csv.field_size_limit(10 ** 7)
TODAY = '2026-12-05'
BRANDS_PER_KEY = 10 ** 9  # keep ALL brands: the patient taps a brand name, so it must exist in the DB
# PPIs: every marketed ORAL SOLID is delayed-release, so brand names rarely say DR. Assumed DR (documented in notes).
IMPLICIT_DR = {'pantoprazole_sodium', 'rabeprazole_sodium', 'esomeprazole_magnesium', 'omeprazole'}
os.makedirs('data/mvp', exist_ok=True)

salts = json.load(open('data/salts.json', encoding='utf-8'))['salts']
SALTBY = {s['id']: s for s in salts}
TERMS = defaultdict(list)  # core name -> salt ids
for s in salts:
    for t in {s['base_molecule'], *s['synonyms']}:
        TERMS[t.lower()].append(s['id'])
SW = set(SALTWORDS.split('|')) | {'hcl'}
DNS = {s['id']: s['dns_reason'] for s in salts if s['do_not_substitute']}


def canon(w):
    return 'hydrochloride' if w == 'hcl' else w


def resolve_salt(name):
    """-> (salt_id, None) or (None, reason)"""
    n = re.sub(r'\([^)]*\)', ' ', name.lower())
    n = re.sub(r'\s+', ' ', n).strip()
    toks = n.split()
    sw = {canon(t) for t in toks if t in SW}
    core = ' '.join(t for t in toks if t not in SW)
    cands = TERMS.get(core)
    if not cands:
        return None, f'unknown molecule: {core}'
    if sw:
        ok = [c for c in cands if sw <= {canon(t) for t in SALTBY[c]['display_name'].lower().replace('(', ' ').replace(')', ' ').split()}]
        if len(ok) == 1:
            return ok[0], None
        return None, f'salt form mismatch: {name.strip()} vs {[SALTBY[c]["display_name"] for c in cands]}'
    if len(cands) == 1:
        return cands[0], None
    return None, f'ambiguous salt (no salt word): {name.strip()}'


def num(v):
    f = float(v)
    return int(f) if f == int(f) else round(f, 4)


def component(name, val, unit):
    if not re.fullmatch(r'\d+(\.\d+)?', val or ''):
        return None, f'non-numeric strength: {val}'
    sid, why = resolve_salt(name)
    if not sid:
        return None, why
    s = SALTBY[sid]
    return {'salt_id': sid, 'salt_name': s['display_name'], 'base_molecule': s['base_molecule'].title(),
            'strength_value': num(val), 'strength_unit': unit, 'strength_basis': None}, None


def adjust_release(comps, form, rel):
    if rel == 'IR' and form in ('tablet', 'capsule') and any(c['salt_id'] in IMPLICIT_DR for c in comps):
        return 'DR', 'release_type DR assumed: all marketed oral solids of this salt are delayed-release'
    return rel, None


def key_of(comps, form, rel):
    return '+'.join(sorted(f"{c['salt_id']}:{c['strength_value']}:{c['strength_unit']}" for c in comps)) + f'|{form}|{rel}'


ROUTE = {'tablet': 'oral', 'capsule': 'oral', 'syrup': 'oral', 'suspension': 'oral', 'injection': 'injectable', 'drops': 'other',
         'ointment': 'topical', 'cream': 'topical', 'inhaler': 'inhalation', 'powder': 'oral', 'other': 'other'}
excluded = []

# ---- NLEM key set
nlem_keys = set()
for r in csv.DictReader(open('data/clean/nlem2022_split.csv', encoding='utf-8')):
    if r['parse_status'] != 'ok':
        continue
    cs = []
    for part in r['components'].split(' + '):
        nm, v, u = part.rsplit(':', 2)
        c, _ = component(nm, v, u)
        if not c:
            cs = None; break
        cs.append(c)
    if cs:
        nlem_keys.add(key_of(cs, r['dosage_form'], r['release_type']))

# ---- Jan Aushadhi products (PMBI list, medicines only)
products, by_key = [], defaultdict(list)


def pack_of(unit_size, form):
    m = re.search(r"(\d+)\s*'s", unit_size)
    if m:
        return int(m.group(1)), ('capsules' if form == 'capsule' else 'tablets' if form == 'tablet' else 'units')
    m = re.search(r'(\d+(?:\.\d+)?)\s*(ml|gm|g)\b', unit_size, re.I)
    if m:
        return num(m.group(1)), 'g' if m.group(2).lower() in ('gm', 'g') else 'ml'
    return 1, 'units'


def aliases(name):
    low = name.lower()
    a = {low, re.sub(r'[^a-z0-9]', '', low), re.sub(r'\s+(tablets?|capsules?|syrup|injection)\b', '', low)}
    a.discard(name)
    return sorted(a)


for r in csv.DictReader(open('data/clean/ja_mrp_split.csv', encoding='utf-8')):
    if r['product_type'] != 'medicine':
        continue
    if r['parse_status'] != 'ok':
        excluded.append(('jan_aushadhi', r['drug_code'], r['raw_text'][:60], 'parse_status=' + r['parse_status'])); continue
    comps, bad = [], None
    for part in r['components'].split(' + '):
        nm, v, u = part.rsplit(':', 2)
        c, why = component(nm, v, u)
        if not c:
            bad = why; break
        comps.append(c)
    if bad:
        excluded.append(('jan_aushadhi', r['drug_code'], r['raw_text'][:60], bad)); continue
    rel_ja, note_ja = adjust_release(comps, r['dosage_form'], r['release_type'])
    r['release_type'] = rel_ja
    k = key_of(comps, r['dosage_form'], rel_ja)
    size, unit = pack_of(r['unit_size'], r['dosage_form'])
    mrp = float(r['mrp_inr'])
    products.append({
        'id': '', 'name': re.sub(r'\s+', ' ', r['raw_text']).replace(r['unit_size'], '').strip() or r['raw_text'], 'name_aliases': aliases(r['raw_text']),
        'product_type': 'jan_aushadhi', 'manufacturer': 'PMBI (Jan Aushadhi)', 'components': comps, 'dosage_form': r['dosage_form'],
        'release_type': r['release_type'], 'route': ROUTE.get(r['dosage_form'], 'other'), 'pack_size': size, 'pack_unit': unit,
        'mrp': mrp if mrp > 0 else None, 'price_per_unit': round(mrp / size, 4) if mrp > 0 and size else None,
        'price_source': 'PMBI Product & MRP List' if mrp > 0 else None, 'price_date': TODAY if mrp > 0 else None,
        'jan_aushadhi': {'listed': True, 'product_code': r['drug_code']}, 'nlem': {'listed': k in nlem_keys, 'edition': '2022', 'section': None},
        'schedule': 'unknown', 'do_not_substitute': any(c['salt_id'] in DNS for c in comps), 'lasa_group': None,
        'status': 'demo_unverified', 'source': 'PMBI Product & MRP List (parsed by script, composition not pack-checked)',
        'verified_by': None, 'verified_on': None, 'notes': '; '.join(x for x in [note_ja, None if mrp > 0 else 'MRP listed as 0 (under process): price unknown'] if x) or None,
        '_key': k})
ja_keys = {p['_key'] for p in products}

# ---- brands (Kaggle A-Z), only for keys that exist among JA products OR single-ingredient chronic salts
val11 = {}
for r in csv.DictReader(open('data/raw/kaggle_11k/Medicine_Details.csv', encoding='utf-8')):
    val11[re.sub(r'[^a-z0-9]+', ' ', r['Medicine Name'].lower()).strip()] = r['Composition'].count('+') + 1


def az_comp(s):
    s = re.sub(r'\s+', ' ', s).strip()
    m = re.match(r'^(.*?)\s*\((.*)\)\s*$', s)
    if not m:
        return s, '', ''
    st = strength_of(m.group(2))
    return m.group(1).strip(), (st[0] if st else ''), (st[1] if st else '')


def brand_pack(label):
    m = re.search(r'of\s+(\d+(?:\.\d+)?)\s*(tablets?|capsules?|ml|g|gm)?', label, re.I)
    if not m:
        return 1, 'units'
    u = (m.group(2) or '').lower()
    return num(m.group(1)), ('tablets' if u.startswith('tablet') else 'capsules' if u.startswith('capsule') else 'ml' if u == 'ml' else 'g' if u in ('g', 'gm') else 'units')


perkey = Counter()
for r in csv.DictReader(open('data/raw/kaggle_az/A_Z_medicines_dataset_of_India.csv', encoding='utf-8')):  # file is in popularity-ish id order
    if r['Is_discontinued'] == 'TRUE':
        continue
    name = r['name'].strip()
    c1, c2 = r['short_composition1'].strip(), r['short_composition2'].strip()
    parts = [az_comp(c1)] + ([az_comp(c2)] if c2 else [])
    if c2:
        n11 = val11.get(re.sub(r'[^a-z0-9]+', ' ', name.lower()).strip())
        if n11 != 2:
            continue  # unconfirmed 2-component brand: could really have 3 (source truncation) -> skip silently
    comps, bad = [], None
    for nm, v, u in parts:
        c, why = component(nm, v, u)
        if not c:
            bad = why; break
        comps.append(c)
    if bad:
        continue  # not one of our salts: expected for most of 250k rows, not reported individually
    form = form_of(name + ' ' + r['pack_size_label'])
    if form not in ROUTE:
        continue
    rel, note_b = adjust_release(comps, form, release_of(name))
    k = key_of(comps, form, rel)
    if k not in ja_keys and len(comps) > 1:
        continue
    if perkey[k] >= BRANDS_PER_KEY:
        continue
    perkey[k] += 1
    size, unit = brand_pack(r['pack_size_label'])
    mrp = float(r['price(₹)'])
    products.append({
        'id': '', 'name': name, 'name_aliases': aliases(name), 'product_type': 'brand', 'manufacturer': r['manufacturer_name'].strip(),
        'components': comps, 'dosage_form': form, 'release_type': rel, 'route': ROUTE[form], 'pack_size': size, 'pack_unit': unit,
        'mrp': mrp if mrp > 0 else None, 'price_per_unit': round(mrp / size, 4) if mrp > 0 and size else None,
        'price_source': 'Kaggle A-Z (1mg scrape), unverified' if mrp > 0 else None, 'price_date': None,
        'jan_aushadhi': {'listed': False, 'product_code': None}, 'nlem': {'listed': k in nlem_keys, 'edition': '2022', 'section': None},
        'schedule': 'unknown', 'do_not_substitute': any(c['salt_id'] in DNS for c in comps), 'lasa_group': None,
        'status': 'demo_unverified', 'source': 'Kaggle A-Z (1mg scrape) composition string, mapped to curated salts by script',
        'verified_by': None, 'verified_on': None, 'notes': '; '.join(x for x in [f"tier0_id=kaggle_az_{r['id']}", note_b] if x), '_key': k})

# ---- ids, compositions
products.sort(key=lambda p: (p['product_type'] != 'jan_aushadhi', int(p['jan_aushadhi']['product_code'] or 0), p['name']))
comp = defaultdict(lambda: {'product_ids': [], 'has_jan_aushadhi': False, 'has_nlem': False, 'cheapest_per_unit': None})
for i, p in enumerate(products, 1):
    p['id'] = f'p_{i:04d}'
    c = comp[p['_key']]
    c['product_ids'].append(p['id'])
    c['has_jan_aushadhi'] |= p['jan_aushadhi']['listed']
    c['has_nlem'] |= p['nlem']['listed']
    if p['price_per_unit'] is not None and (c['cheapest_per_unit'] is None or p['price_per_unit'] < c['cheapest_per_unit']['price_per_unit']):
        c['cheapest_per_unit'] = {'product_id': p['id'], 'price_per_unit': p['price_per_unit']}
pby = {p['id']: p for p in products}
for c in comp.values():
    c['product_ids'].sort(key=lambda i: (pby[i]['price_per_unit'] is None, pby[i]['price_per_unit'] or 0))  # cheapest first, unknown price last
for p in products:
    p['composition_key'] = p.pop('_key')
json.dump({'_WARNING': 'DEMO DATA. status=demo_unverified: compositions parsed by script from public lists, NOT checked against packs or by a pharmacist. Brand prices are a 1mg scrape.',
           'schema_version': '0.1+demo', 'generated_on': TODAY, 'products': products}, open('data/mvp/products.json', 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
json.dump(dict(comp), open('data/mvp/compositions.json', 'w', encoding='utf-8'), separators=(',', ':'))
json.dump({'do_not_substitute': [{'salt_id': k, 'reason': v} for k, v in DNS.items()], 'lasa_groups': [],
           '_note': 'starter list from the project docs, not pharmacist-reviewed; lasa_groups not built yet'}, open('data/mvp/safety.json', 'w', encoding='utf-8'), indent=1)
with open('data/mvp/excluded_report.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['source', 'code', 'text', 'reason']); w.writerows(excluded)

# ---- report
ja_n = sum(p['product_type'] == 'jan_aushadhi' for p in products)
linked = [k for k, v in comp.items() if v['has_jan_aushadhi'] and len(v['product_ids']) > 1]
print('products', len(products), '| jan_aushadhi', ja_n, '| brands', len(products) - ja_n, '| compositions', len(comp))
print('compositions with a Jan Aushadhi product AND at least one other product:', len(linked))
print('JA excluded:', len(excluded), Counter(e[3].split(':')[0] for e in excluded).most_common(6))
print('do_not_substitute products:', sum(p['do_not_substitute'] for p in products))
