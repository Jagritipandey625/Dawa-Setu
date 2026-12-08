import json, csv
d = json.load(open('data/raw/lucknow_pharmacies_osm.json', encoding='utf-8'))
rows = []
for e in d['elements']:
    t = e.get('tags', {})
    lat = e.get('lat') or e.get('center', {}).get('lat'); lng = e.get('lon') or e.get('center', {}).get('lon')
    rows.append([f"osm_{e['type']}_{e['id']}", t.get('name',''), lat, lng, t.get('addr:full') or t.get('addr:street',''),
                 t.get('phone') or t.get('contact:phone',''), t.get('opening_hours',''), 'private_pharmacy', 'osm',
                 d['osm3s']['timestamp_osm_base'], 'False'])
with open('data/clean/pharmacies_lucknow_osm.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['outlet_id','name','lat','lng','address','phone','opening_hours','outlet_type','source','fetched_at','location_verified'])
    w.writerows(rows)
print(len(rows), 'rows; unnamed:', sum(1 for r in rows if not r[1]), '; no phone:', sum(1 for r in rows if not r[5]))
