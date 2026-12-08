"""Enrich data/salts.json entries with PubChem (formula, molecular weight, CAS, CID) and RxClass (ATC classes).
Run from the project folder. Output: data/salts_enrichment.json + data/clean/salts_enrichment.csv. Responses cached in
data/raw/salt_enrichment_cache.json. Only drug NAMES are sent (generic User-Agent, <=3 requests/second).
CAVEATS recorded per row:
  * formula/CAS describe the compound PubChem matched for 'matched_query'. 'salt_form_matched' is True only when the query was the
    full salt name; if PubChem only resolved the base molecule the formula is the FREE BASE/ACID, not the salt: do not display as the salt.
  * ATC is a property of the molecule (not the salt). RxClass may know the molecule under a different name or not at all."""
import json, os, re, time, csv, urllib.parse, urllib.request

CACHE_F = 'data/raw/salt_enrichment_cache.json'
cache = json.load(open(CACHE_F, encoding='utf-8')) if os.path.exists(CACHE_F) else {}
last = [0.0]


def get(url):
    if url in cache:
        return cache[url]
    wait = 0.34 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'hackathon-data-prep/0.1'})
        with urllib.request.urlopen(req, timeout=40) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        data = {'_error': e.code}
    except Exception as e:
        print('ERR', url[:90], e); return None
    last[0] = time.time()
    cache[url] = data
    json.dump(cache, open(CACHE_F, 'w', encoding='utf-8'))
    return data


def pubchem(name):
    q = urllib.parse.quote(name)
    d = get(f'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{q}/property/MolecularFormula,MolecularWeight,Title/JSON')
    try:
        p = d['PropertyTable']['Properties'][0]
    except Exception:
        return None
    cid = p['CID']
    syn = get(f'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/synonyms/JSON')
    cas = []
    try:
        cas = [s for s in syn['InformationList']['Information'][0]['Synonym'] if re.fullmatch(r'\d{2,7}-\d{2}-\d', s)][:3]
    except Exception:
        pass
    return {'cid': cid, 'formula': p.get('MolecularFormula'), 'mol_weight': p.get('MolecularWeight'), 'title': p.get('Title'), 'cas': cas}


RXNAME = {'paracetamol': 'acetaminophen', 'clavulanic acid': 'clavulanate', 'aspirin': 'aspirin', 'cyclosporine': 'cyclosporine'}


def atc(names):
    """ATC classes of the single INGREDIENT (RxNorm rxcui -> RxClass byRxcui). RxClass gives levels 1-4 only (e.g. A10BA), not the 7-char drug code."""
    for nm in names:
        d = get('https://rxnav.nlm.nih.gov/REST/rxcui.json?search=1&name=' + urllib.parse.quote(RXNAME.get(nm.lower(), nm)))
        try:
            rx = d['idGroup']['rxnormId'][0]
        except Exception:
            continue
        c = get(f'https://rxnav.nlm.nih.gov/REST/rxclass/class/byRxcui.json?relaSource=ATC&rxcui={rx}')
        try:
            items = c['rxclassDrugInfoList']['rxclassDrugInfo']
        except Exception:
            continue
        seen, out = set(), []
        for it in items:
            m = it['rxclassMinConceptItem']
            if m['classId'] not in seen:
                seen.add(m['classId']); out.append({'code': m['classId'], 'name': m['className']})
        if out:
            return out, rx
    return [], None


salts = json.load(open('data/salts.json', encoding='utf-8'))['salts']
res = {}
for s in salts:
    full = re.sub(r'\s*\([^)]*\)', '', s['display_name']).strip()
    base = s['base_molecule']
    pc, matched, full_ok = None, None, False
    for q, is_full in ((full, True), (base, False)):
        pc = pubchem(q)
        if pc:
            matched, full_ok = q, is_full and q.lower() != base.lower()
            if is_full and q.lower() == base.lower():
                full_ok = True  # salt name equals the base name (e.g. plain 'Glimepiride')
            break
    a, rx = atc([base] + s['synonyms'])
    top = None  # NO automatic primary: RxNorm links an ingredient to every class of every product containing it (combos, topicals, other uses)
    res[s['id']] = {'display_name': s['display_name'], 'base_molecule': base, 'matched_query': matched, 'salt_form_matched': bool(pc and full_ok),
                    'pubchem': pc, 'rxcui': rx, 'atc': a, 'atc_primary': top}
    print(f"{s['id']:26} {'salt' if (pc and full_ok) else 'base' if pc else 'NONE':4} {pc['formula'] if pc else '-':14} CAS {','.join(pc['cas'][:1]) if pc and pc['cas'] else '-':12} ATC candidates {len(a)}: {','.join(x['code'] for x in a)}", flush=True)

json.dump({'_note': 'PubChem + RxClass enrichment. formula/CAS are for the compound named in matched_query. salt_form_matched=False means the formula is the base molecule, NOT the salt. ATC candidates are every class RxNorm links to the ingredient (includes combination/topical classes); atc_primary is deliberately null until a person picks one.',
           'generated_on': '2026-12-05', 'salts': res}, open('data/salts_enrichment.json', 'w', encoding='utf-8'), indent=1)
with open('data/clean/salts_enrichment.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['salt_id', 'display_name', 'matched_query', 'salt_form_matched', 'pubchem_cid', 'formula', 'mol_weight', 'cas', 'rxcui', 'atc_candidates (code: name)', 'atc_primary_code_CHOOSE_MANUALLY', 'source'])
    for k, v in res.items():
        pc = v['pubchem'] or {}
        w.writerow([k, v['display_name'], v['matched_query'] or '', v['salt_form_matched'], pc.get('cid', ''), pc.get('formula', ''), pc.get('mol_weight', ''),
                    ';'.join(pc.get('cas', [])), v['rxcui'] or '', ' | '.join(x['code'] + ': ' + x['name'] for x in v['atc']), '', 'PubChem; RxNorm/RxClass(ATC levels 1-4)'])
n = len(res)
print(f"\n{n} salts | PubChem found {sum(bool(v['pubchem']) for v in res.values())} | salt form matched {sum(v['salt_form_matched'] for v in res.values())} | CAS {sum(bool(v['pubchem'] and v['pubchem']['cas']) for v in res.values())} | with ATC candidates {sum(bool(v['atc']) for v in res.values())} (primary left blank)")
