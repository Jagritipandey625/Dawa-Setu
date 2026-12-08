"""Build data/salts.json (DRAFT). Run from the 'AI Kaushal Hackathon' folder.
Curated list = chronic/common molecules. NLEM / Jan Aushadhi / NPPA presence is COMPUTED from clean/*_split.csv.
salt_id = the SALT (metoprolol succinate != tartrate). Every salt form below is from general knowledge and
must be confirmed on a pack photo / by the pharmacist reviewer before use: salt_form_confirmed stays false."""
import csv, json, sys
from collections import Counter, defaultdict
sys.path.insert(0, 'data/scripts')
from names import base_name

# (salt_id, display_name, base_molecule, note)
SALTS = [
    ('metformin_hcl', 'Metformin Hydrochloride', 'metformin', ''),
    ('glimepiride', 'Glimepiride', 'glimepiride', ''),
    ('glipizide', 'Glipizide', 'glipizide', ''),
    ('gliclazide', 'Gliclazide', 'gliclazide', ''),
    ('pioglitazone_hcl', 'Pioglitazone Hydrochloride', 'pioglitazone', ''),
    ('sitagliptin_phosphate', 'Sitagliptin Phosphate', 'sitagliptin', ''),
    ('vildagliptin', 'Vildagliptin', 'vildagliptin', ''),
    ('teneligliptin_hbr', 'Teneligliptin Hydrobromide', 'teneligliptin', ''),
    ('atorvastatin_calcium', 'Atorvastatin Calcium', 'atorvastatin', ''),
    ('rosuvastatin_calcium', 'Rosuvastatin Calcium', 'rosuvastatin', ''),
    ('simvastatin', 'Simvastatin', 'simvastatin', ''),
    ('fenofibrate', 'Fenofibrate', 'fenofibrate', ''),
    ('amlodipine_besilate', 'Amlodipine Besilate', 'amlodipine', 'Jan Aushadhi/NLEM list plain "Amlodipine"; besilate is assumed.'),
    ('telmisartan', 'Telmisartan', 'telmisartan', ''),
    ('losartan_potassium', 'Losartan Potassium', 'losartan', ''),
    ('olmesartan_medoxomil', 'Olmesartan Medoxomil', 'olmesartan', ''),
    ('ramipril', 'Ramipril', 'ramipril', ''),
    ('enalapril_maleate', 'Enalapril Maleate', 'enalapril', ''),
    ('atenolol', 'Atenolol', 'atenolol', ''),
    ('metoprolol_succinate', 'Metoprolol Succinate', 'metoprolol', 'NOT interchangeable with metoprolol tartrate: different salt, different key.'),
    ('metoprolol_tartrate', 'Metoprolol Tartrate', 'metoprolol', 'NOT interchangeable with metoprolol succinate.'),
    ('bisoprolol_fumarate', 'Bisoprolol Fumarate', 'bisoprolol', ''),
    ('carvedilol', 'Carvedilol', 'carvedilol', ''),
    ('hydrochlorothiazide', 'Hydrochlorothiazide', 'hydrochlorothiazide', ''),
    ('chlorthalidone', 'Chlorthalidone', 'chlorthalidone', ''),
    ('furosemide', 'Furosemide', 'furosemide', ''),
    ('spironolactone', 'Spironolactone', 'spironolactone', ''),
    ('clopidogrel_bisulfate', 'Clopidogrel Bisulfate', 'clopidogrel', ''),
    ('acetylsalicylic_acid', 'Acetylsalicylic Acid (Aspirin)', 'aspirin', 'NPPA/NLEM call it "Acetylsalicylic acid"; Jan Aushadhi calls it "Aspirin".'),
    ('pantoprazole_sodium', 'Pantoprazole Sodium', 'pantoprazole', 'Jan Aushadhi lists plain "Pantoprazole"; sodium is assumed. Tablet is DR (gastro-resistant).'),
    ('omeprazole', 'Omeprazole', 'omeprazole', ''),
    ('rabeprazole_sodium', 'Rabeprazole Sodium', 'rabeprazole', ''),
    ('esomeprazole_magnesium', 'Esomeprazole Magnesium', 'esomeprazole', ''),
    ('domperidone', 'Domperidone', 'domperidone', ''),
    ('ranitidine_hcl', 'Ranitidine Hydrochloride', 'ranitidine', ''),
    ('azithromycin', 'Azithromycin', 'azithromycin', 'Often as dihydrate; confirm on pack.'),
    ('amoxicillin_trihydrate', 'Amoxicillin Trihydrate', 'amoxicillin', 'Docs spell it amoxycillin; both appear in sources.'),
    ('clavulanate_potassium', 'Potassium Clavulanate', 'clavulanic acid', 'Combination partner of amoxicillin.'),
    ('cefixime', 'Cefixime', 'cefixime', ''),
    ('ciprofloxacin_hcl', 'Ciprofloxacin Hydrochloride', 'ciprofloxacin', ''),
    ('levofloxacin', 'Levofloxacin', 'levofloxacin', ''),
    ('doxycycline_hyclate', 'Doxycycline Hyclate', 'doxycycline', ''),
    ('paracetamol', 'Paracetamol', 'paracetamol', ''),
    ('diclofenac_sodium', 'Diclofenac Sodium', 'diclofenac', 'NOT interchangeable with diclofenac potassium.'),
    ('diclofenac_potassium', 'Diclofenac Potassium', 'diclofenac', 'NOT interchangeable with diclofenac sodium.'),
    ('ibuprofen', 'Ibuprofen', 'ibuprofen', ''),
    ('levocetirizine_dihcl', 'Levocetirizine Dihydrochloride', 'levocetirizine', ''),
    ('montelukast_sodium', 'Montelukast Sodium', 'montelukast', ''),
    ('folic_acid', 'Folic Acid', 'folic acid', ''),
    ('cholecalciferol', 'Cholecalciferol (Vitamin D3)', 'cholecalciferol', ''),
    # starter do-not-substitute list (docs: ILLUSTRATIVE, pharmacist must confirm)
    ('warfarin_sodium', 'Warfarin Sodium', 'warfarin', 'Narrow therapeutic index.'),
    ('levothyroxine_sodium', 'Levothyroxine Sodium', 'levothyroxine', 'Narrow therapeutic index.'),
    ('phenytoin_sodium', 'Phenytoin Sodium', 'phenytoin', 'Narrow therapeutic index.'),
    ('lithium_carbonate', 'Lithium Carbonate', 'lithium', 'Narrow therapeutic index.'),
    ('digoxin', 'Digoxin', 'digoxin', 'Narrow therapeutic index.'),
    ('carbamazepine', 'Carbamazepine', 'carbamazepine', 'Narrow therapeutic index (per starter list).'),
    ('cyclosporine', 'Cyclosporine', 'cyclosporine', 'Narrow therapeutic index.'),
    ('tacrolimus', 'Tacrolimus', 'tacrolimus', 'Narrow therapeutic index.'),
]
DNS = {'warfarin_sodium', 'levothyroxine_sodium', 'phenytoin_sodium', 'lithium_carbonate', 'digoxin',
       'carbamazepine', 'cyclosporine', 'tacrolimus'}
ALIASES = {'aspirin': ['acetylsalicylic acid', 'aspirin'], 'amoxicillin': ['amoxicillin', 'amoxycillin'],
           'clavulanic acid': ['clavulanic acid', 'clavulanate', 'clavulanic'], 'cyclosporine': ['cyclosporine', 'ciclosporin'],
           'hydrochlorothiazide': ['hydrochlorothiazide', 'hctz'], 'furosemide': ['furosemide', 'frusemide'],
           'olmesartan': ['olmesartan', 'olmesartan medoxomil'], 'lithium': ['lithium', 'lithium carbonate'], 'levothyroxine': ['levothyroxine', 'levo-thyroxine', 'thyroxine'],
           'levocetirizine': ['levocetirizine', 'levocetrizine'], 'cholecalciferol': ['cholecalciferol', 'vitamin d3', 'colecalciferol'], 'paracetamol': ['paracetamol', 'acetaminophen']}


def load(f):
    return list(csv.DictReader(open(f'data/clean/{f}.csv', encoding='utf-8')))


# Jan Aushadhi = PMBI Product & MRP list (superset of the PIB list), medicines only
ja = [r for r in load('ja_mrp_split') if r['product_type'] == 'medicine']
nppa, nlem = load('nppa_ceiling_split'), load('nlem2022_split')


def single_names(rows):
    c = Counter()
    for r in rows:
        if r['components'] and ' + ' not in r['components']:
            c[r['base_names']] += 1
    return c


def raw_variants(rows):
    d = defaultdict(set)
    for r in rows:
        if r['components'] and ' + ' not in r['components']:
            d[r['base_names']].add(r['components'].rsplit(':', 2)[0])
    return d


import re
NLTXT = open('data/raw/nlem2022.txt', encoding='utf-8', errors='ignore').read().lower()
ja_c, np_c, nl_c = single_names(ja), single_names(nppa), single_names(nlem)
ja_v = raw_variants(ja)
out = []
for sid, disp, base, note in SALTS:
    keys = ALIASES.get(base, [base])
    cnt = lambda c: sum(c.get(k, 0) for k in keys)
    variants = sorted({v for k in keys for v in ja_v.get(k, [])})
    out.append({
        'id': sid, 'display_name': disp, 'base_molecule': base, 'synonyms': [k for k in keys if k != base],
        'do_not_substitute': sid in DNS,
        'dns_reason': 'Narrow therapeutic index. Starter list, pharmacist must confirm.' if sid in DNS else None,
        'in_nlem_2022': cnt(nl_c) > 0, 'nlem_single_ingredient_forms': cnt(nl_c),
        'nlem_raw_text_mentions': sum(len(re.findall(r'\b' + re.escape(k) + r'\b', NLTXT)) for k in keys),
        'jan_aushadhi_single_products': cnt(ja_c), 'jan_aushadhi_name_variants': variants,
        'nppa_ceiling_single_formulations': cnt(np_c),
        'salt_form_confirmed': False, 'status': 'draft_unverified', 'notes': note or None,
    })
doc = {'schema_version': '0.1-draft', 'generated_on': '2026-12-05',
       '_WARNING': 'DRAFT. Salt forms come from general knowledge, not packs. salt_form_confirmed=false everywhere. A pharmacist must confirm each salt against a pack before any row is used by the matcher. Presence counts are computed from data/clean/*_split.csv (single-ingredient rows only; base-name match, salt words stripped).',
       'salts': out}
json.dump(doc, open('data/salts.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
print(len(out), 'salts;', 'in NLEM:', sum(s['in_nlem_2022'] for s in out), '; in Jan Aushadhi:',
      sum(s['jan_aushadhi_single_products'] > 0 for s in out), '; with NPPA ceiling:',
      sum(s['nppa_ceiling_single_formulations'] > 0 for s in out))
print('NOT in Jan Aushadhi:', [s['id'] for s in out if not s['jan_aushadhi_single_products']])
print('NOT in NLEM parsed:', [s['id'] for s in out if not s['in_nlem_2022']])
print('...and also 0 mentions in raw NLEM text:', [s['id'] for s in out if not s['in_nlem_2022'] and not s['nlem_raw_text_mentions']])
ids = [s['id'] for s in out]
assert len(ids) == len(set(ids)), 'duplicate id'
