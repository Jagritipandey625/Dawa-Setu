"""Validate geocodes against each pincode's own centroid (Nominatim '<pin>, Lucknow' query, cached).
A street/area match farther than MAXKM from its pincode centroid is treated as a wrong same-name match and demoted
to the pincode centroid. Rows with no match get the pincode centroid. Run after geocode_kendras.py, from the project folder.
Output overwrites data/clean/ja_kendras_lucknow_geo.csv (adds geo_note, error_radius_km)."""
import csv, math, sys
sys.path.insert(0, 'data/scripts')
src = open('data/scripts/geocode_kendras.py', encoding='utf-8').read()
exec(src[:src.index('rows = list(csv.DictReader')])  # reuses nominatim(), in_box(), cache
MAXKM = 5.0
km = lambda a, b: math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 98)
F = 'data/clean/ja_kendras_lucknow_geo.csv'
rows = list(csv.DictReader(open(F, encoding='utf-8')))
cent = {}
for p in sorted({r['pincode'] for r in rows}):
    res = nominatim(f'{p}, Lucknow, Uttar Pradesh, India')
    if res and in_box(float(res[0]['lat']), float(res[0]['lon'])):
        cent[p] = (float(res[0]['lat']), float(res[0]['lon']))
print(len(cent), 'of', len({r['pincode'] for r in rows}), 'pincodes have a centroid')
RAD = {'address': 0.2, 'locality': 1.5, 'pincode': 4.0, 'pincode_median': 5.0}
for r in rows:
    note, q, c = '', r['geo_quality'], cent.get(r['pincode'])
    has = bool(r['lat'])
    if has and q in ('address', 'locality') and c and km((float(r['lat']), float(r['lng'])), c) > MAXKM:
        d = km((float(r['lat']), float(r['lng'])), c)
        note = f'rejected {q} match {d:.0f} km from pincode centroid'
        r['lat'], r['lng'], r['geo_quality'] = round(c[0], 6), round(c[1], 6), 'pincode'
    elif not has and c:
        r['lat'], r['lng'], r['geo_quality'] = round(c[0], 6), round(c[1], 6), 'pincode'; note = 'no match; pincode centroid'
    elif not has:
        r['geo_quality'] = 'failed'
    r['geo_note'] = note
    r['error_radius_km'] = RAD.get(r['geo_quality'], '')
flds = list(rows[0].keys())
with open(F, 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=flds); w.writeheader(); w.writerows(rows)
from collections import Counter
print(dict(Counter(r['geo_quality'] for r in rows)), 'rejected:', sum('rejected' in r['geo_note'] for r in rows))
