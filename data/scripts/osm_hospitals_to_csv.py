"""OSM Overpass JSON (data/raw/lucknow_hospitals_osm.json) -> data/clean/hospitals_lucknow_osm.csv. Run from the project folder.
OSM rarely tags ownership (operator:type present on ~4%), so 'ownership_guess' is a conservative NAME match:
  government_likely = name clearly says government/known public institution; everything else = unknown (NEVER 'private').
ownership_verified is always False: confirm with the facility / UP health dept / HFR before showing as 'free government'."""
import json, re, csv
els = json.load(open('data/raw/lucknow_hospitals_osm.json', encoding='utf-8'))['elements']
GOV = re.compile(r"\b(kgmu|king george'?s?|balrampur|lohia|sgpgi|sanjay gandhi|shyama prasad|civil hospital|\(civil\)|queen mary|jhalkari|"
                 r"veerangana|community health cent(?:re|er)|chc|phc|primary health cent(?:re|er)|district (?:hospital|women)|"
                 r"government|govt|railway|cantonment|esi|e\.s\.i|police hospital|command hospital|military|ayush)\b", re.I)
rows, seen = [], set()
for e in els:
    t = e.get('tags', {})
    lat, lng = (e.get('lat'), e.get('lon')) if e['type'] == 'node' else (e.get('center', {}).get('lat'), e.get('center', {}).get('lon'))
    if lat is None:
        continue
    name = t.get('name', '').strip()
    addr = ', '.join(t[k] for k in ('addr:housenumber', 'addr:street', 'addr:suburb', 'addr:city', 'addr:postcode') if k in t)
    rows.append({'outlet_id': f"osm_{e['type']}_{e['id']}", 'name': name, 'lat': lat, 'lng': lng,
                 'kind': t.get('healthcare') or t.get('amenity'), 'operator': t.get('operator', ''), 'operator_type_osm': t.get('operator:type', ''),
                 'address': addr, 'phone': t.get('phone', t.get('contact:phone', '')), 'opening_hours': t.get('opening_hours', ''),
                 'ownership_guess': 'government_likely' if GOV.search(name + ' ' + t.get('operator', '')) or t.get('operator:type') == 'government' else 'unknown',
                 'ownership_verified': False, 'source': 'osm', 'fetched_at': '2026-12-05'})
with open('data/clean/hospitals_lucknow_osm.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
from collections import Counter
print(len(rows), 'rows;', dict(Counter(r['ownership_guess'] for r in rows)), '; unnamed:', sum(not r['name'] for r in rows))
for r in rows:
    if r['ownership_guess'] == 'government_likely':
        print('  ', r['name'][:60], '|', r['kind'], '|', round(r['lat'], 4), round(r['lng'], 4))
