"""Geocode data/clean/ja_kendras_lucknow.csv with Nominatim (OSM). Run from the 'AI Kaushal Hackathon' folder.
Policy: <=1 request/second, generic User-Agent, results cached in data/raw/nominatim_cache.json (resumable).
Only public shop addresses are sent. Output: data/clean/ja_kendras_lucknow_geo.csv with lat, lng, geo_quality:
  address  = full cleaned address matched at street/building level (place_rank >= 26)
  locality = full address or trailing area words matched an area-level place (neighbourhood centre, ~1 km error)
  pincode  = only the pincode matched (centroid of the postcode area, several km error)
  pincode_median / failed = fallbacks if even the pincode query fails
All matches must fall inside a generous Lucknow bounding box.
Every row keeps location_verified=False: none is checked on the ground."""
import csv, json, os, re, statistics, time, urllib.parse, urllib.request

BBOX = (26.70, 27.05, 80.78, 81.15)  # lat_min, lat_max, lng_min, lng_max (Lucknow district, generous)
CACHE_F = 'data/raw/nominatim_cache.json'
cache = json.load(open(CACHE_F, encoding='utf-8')) if os.path.exists(CACHE_F) else {}
last = [0.0]


def nominatim(q):
    if q in cache:
        return cache[q]
    wait = 1.1 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
        {'q': q, 'format': 'jsonv2', 'limit': 1, 'countrycodes': 'in', 'addressdetails': 0})
    req = urllib.request.Request(url, headers={'User-Agent': 'hackathon-data-prep/0.1'})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=40))
    except Exception as e:
        print('ERR', q[:50], e); return None
    last[0] = time.time()
    cache[q] = res
    json.dump(cache, open(CACHE_F, 'w', encoding='utf-8'))
    return res


def clean(addr):
    a = re.sub(r'Jan\s*Aushadhi\s*(Medical\s*)?(Store|Kendra)?', ' ', addr, flags=re.I)
    a = re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', a)  # split run-together words: StoreShop -> Store Shop
    a = re.sub(r'\b(Shop|Plot|House|H\.?\s?No|Flat|Gala)\.?\s*(No\.?)?\s*[\w/\-]+', ' ', a, flags=re.I)
    a = re.sub(r'\b(G\.?F\.?|L\.?G\.?F\.?|Ground Floor|1st Floor|First Floor|Basement)\b', ' ', a, flags=re.I)
    a = re.sub(r'\b(Dist\.?|District|PO|PS|UP|Uttar Pradesh|Lucknow)\b', ' ', a, flags=re.I)
    a = re.sub(r'\b\d{6}\b', ' ', a)
    return re.sub(r'\s+', ' ', a).strip(' ,.-')


def in_box(lat, lng):
    return BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lng <= BBOX[3]


rows = list(csv.DictReader(open('data/clean/ja_kendras_lucknow.csv', encoding='utf-8')))
out = []
for i, r in enumerate(rows, 1):
    pin, c = r['pincode'], clean(r['address'])
    tries = []  # (query, label_if_matched); a full-address match only counts as 'address' at street level
    if c:
        tries.append((f'{c}, Lucknow', 'full'))
        words = c.split()
        for n in (3, 2):
            if len(words) > n:
                tries.append((f"{' '.join(words[-n:])}, Lucknow", 'locality'))
    tries.append((f'{pin}, Lucknow, Uttar Pradesh, India', 'pincode'))
    got = None
    for q, lab in tries:
        res = nominatim(q)
        if res:
            h = res[0]; lat, lng, rk = float(h['lat']), float(h['lon']), int(h.get('place_rank', 0))
            if in_box(lat, lng) and rk >= 16:
                quality = ('address' if rk >= 26 else 'locality') if lab == 'full' else lab
                got = (lat, lng, quality, rk, q); break
    out.append({**r, 'lat': got[0] if got else '', 'lng': got[1] if got else '',
                'geo_quality': got[2] if got else 'failed', 'place_rank': got[3] if got else '',
                'geo_query': got[4] if got else ''})
    if i % 20 == 0:
        print(i, 'of', len(rows), flush=True)

# pincode median fallback from the good rows
good = {}
for o in out:
    if o['geo_quality'] in ('address', 'locality'):
        good.setdefault(o['pincode'], []).append((o['lat'], o['lng']))
for o in out:
    if o['geo_quality'] == 'failed' and o['pincode'] in good:
        pts = good[o['pincode']]
        o['lat'] = round(statistics.median(p[0] for p in pts), 6)
        o['lng'] = round(statistics.median(p[1] for p in pts), 6)
        o['geo_quality'] = 'pincode_median'
for o in out:
    o['location_verified'] = False
flds = list(out[0].keys())
with open('data/clean/ja_kendras_lucknow_geo.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=flds); w.writeheader(); w.writerows(out)
from collections import Counter
print(dict(Counter(o['geo_quality'] for o in out)))
