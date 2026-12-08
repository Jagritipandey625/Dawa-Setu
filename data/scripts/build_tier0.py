"""Build the Tier-0 name-only index from the Kaggle 'A-Z Medicine Dataset of India' (1mg scrape). Run from the project folder.
Tier 0 = names for OCR shortlisting ONLY. NO composition is written to the output (plan rule; also the source truncates
combinations to 2 components). Composition is read in memory only to compute coverage stats.
Output: data/clean/tier0_names.csv"""
import csv, re, json
from collections import Counter, defaultdict
csv.field_size_limit(10**7)
nrm = lambda s: re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()
az = list(csv.DictReader(open('data/raw/kaggle_az/A_Z_medicines_dataset_of_India.csv', encoding='utf-8')))
groups = defaultdict(set)
for r in az:
    groups[nrm(r['name'])].add((r['manufacturer_name'].strip().lower(), r['short_composition1'].strip().lower(), r['short_composition2'].strip().lower()))
with open('data/clean/tier0_names.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(['tier0_id', 'name', 'name_norm', 'manufacturer', 'pack_label', 'price_inr_scraped', 'discontinued', 'name_is_ambiguous', 'source'])
    for r in az:
        k = nrm(r['name'])
        w.writerow([f"kaggle_az_{r['id']}", r['name'].strip(), k, r['manufacturer_name'].strip(), r['pack_size_label'].strip(),
                    r['price(₹)'], r['Is_discontinued'] == 'TRUE', len(groups[k]) > 1, 'kaggle_az_1mg_unverified'])
print(len(az), 'rows -> data/clean/tier0_names.csv; ambiguous names:', sum(len(v) > 1 for v in groups.values()))

# cross-checks (in memory)
n250 = {nrm(r['name']) for r in csv.DictReader(open('data/raw/kaggle_250k/medicine_dataset.csv', encoding='utf-8'))}
d11 = list(csv.DictReader(open('data/raw/kaggle_11k/Medicine_Details.csv', encoding='utf-8')))
azn = set(groups)
print('250k names:', len(n250), 'in A-Z:', len(n250 & azn), ' A-Z not in 250k:', len(azn - n250))
n11 = {nrm(r['Medicine Name']) for r in d11}
print('11k names:', len(n11), 'in A-Z:', len(n11 & azn), ' not in A-Z:', len(n11 - azn))
# coverage of our salts: active single-ingredient brands whose composition names the molecule
salts = json.load(open('data/salts.json', encoding='utf-8'))['salts']
cov = {}
for s in salts:
    keys = [s['base_molecule']] + s['synonyms']
    n = 0
    for r in az:
        if r['Is_discontinued'] == 'TRUE' or r['short_composition2'].strip():
            continue
        c = r['short_composition1'].lower()
        if any(k in c for k in keys):
            n += 1
    cov[s['id']] = n
print('active single-ingredient brands per salt (top):', sorted(cov.items(), key=lambda x: -x[1])[:6])
print('salts with 0 brands:', [k for k, v in cov.items() if v == 0])
print('min nonzero:', sorted(v for v in cov.values() if v)[:5])
