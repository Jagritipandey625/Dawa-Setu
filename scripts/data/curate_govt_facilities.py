"""Curate Lucknow government health facilities with a facility level (issue #13, PLAN §5.3).

Inputs (real, collected; never modified):
  data/clean/hospitals_lucknow_osm.csv          OSM hospitals (big state hospitals are in here)
  data/raw/osm_health_centres_lucknow.json      OSM PHC / UPHC / CHC / urban health centres (scripts/data/fetch_osm.py health_centres)
  data/clean/ja_kendras_lucknow_geo.csv          PMBI Kendra list: addresses that name a hospital campus
Output:
  data/clean/govt_facilities_lucknow.csv

Rules (all by name, written down in `level_basis`):
  MC  = medical college hospitals (KGMU and its Queen Mary hospital)
  DH  = district / combined / 100-bed / women's district hospitals of the state health department
  CHC = Community Health Centres (rural CHC, urban UCHC)
  PHC = Primary Health Centres (PHC, NPHC, UPHC, Urban PHC, Urban Health Centre)
Excluded on purpose: SGPGI (autonomous, paid services), central-government schemes (CGHS, ESIC, Railway,
Cantonment), the TB hospital, unnamed/generic entries, duplicates, and centres that belong to Barabanki district.
`low_cost_on_campus` only from a source: KGMU HRF counters (news, Dec 2025) and Jan Aushadhi Kendras whose PMBI
address names the hospital (derived). Hindi names only for the large hospitals, marked unverified.
"""
import csv
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[2]
HOSP = ROOT / "data" / "clean" / "hospitals_lucknow_osm.csv"
CENTRES = ROOT / "data" / "raw" / "osm_health_centres_lucknow.json"
KENDRAS = ROOT / "data" / "clean" / "ja_kendras_lucknow_geo.csv"
OUT = ROOT / "data" / "clean" / "govt_facilities_lucknow.csv"

BBOX = (26.6, 27.1, 80.7, 81.2)  # lat_min, lat_max, lng_min, lng_max (PLAN §5.6)

# Big state hospitals present in the OSM hospital list: osm id -> (level, basis, Hindi name)
HOSPITALS = {
    "osm_way_212500773": ("MC", "medical college (KGMU)", "किंग जॉर्ज चिकित्सा विश्वविद्यालय (KGMU)"),
    "osm_way_214259312": ("MC", "KGMU hospital (Queen Mary)", "क्वीन मैरी अस्पताल"),
    "osm_way_212503396": ("DH", "district hospital (name)", "बलरामपुर अस्पताल"),
    "osm_node_7018564216": ("DH", "district hospital (SPM Civil)", "डॉ. श्यामा प्रसाद मुखर्जी (सिविल) अस्पताल"),
    "osm_way_211515015": ("DH", "combined hospital (name)", "डॉ. राम मनोहर लोहिया संयुक्त चिकित्सालय"),
    "osm_node_7177530143": ("DH", "combined hospital (name)", "लोकबंधु श्री राजनारायण संयुक्त चिकित्सालय"),
    "osm_node_7181171105": ("DH", "combined hospital (name)", "रानी लक्ष्मीबाई संयुक्त चिकित्सालय"),
    "osm_node_7187945600": ("DH", "100-bed hospital (name)", "राम सागर मिश्र 100 शैय्या चिकित्सालय"),
    "osm_node_7182068661": ("DH", "combined hospital (public listing)", "भाऊराव देवरस संयुक्त चिकित्सालय"),
    "osm_node_7205453350": ("DH", "women's hospital (name)", "झलकारी बाई महिला चिकित्सालय"),
    "osm_way_212503397": ("DH", "women's hospital (name)", "अवंती बाई महिला चिकित्सालय"),
    "osm_way_752830439": ("CHC", "name contains CHC", ""),
}

# Health-centre name rules (order matters)
CENTRE_RULES = [
    (re.compile(r"\bU?CHC\b|community health", re.I), "CHC", "name contains CHC / Community Health Centre"),
    (re.compile(r"\bN?U?PHC\b|urban phc|primary health|urban health centre", re.I), "PHC",
     "name contains PHC / UPHC / Urban Health Centre"),
]
EXCLUDE_CENTRES = {
    "7191516483": "duplicate of CHC Indira Nagar (same site, generic name)",
    "7864959084": "generic name 'Urban Health Centre, Lucknow' (no locality)",
}
BARABANKI = re.compile(r"\b(deva|kursi|nawabganj|sharifabad)\b", re.I)  # neighbouring district

# Low-cost counters on campus: facility osm id -> list of (kind, note, source dict)
HRF_KGMU = {
    "id": "amarujala_2025_12_07_kgmu_hrf",
    "label": "Amar Ujala, 7 Dec 2025: KGMU has 22 HRF counters",
    "date": "2025-12-07",
    "url": "https://www.amarujala.com/lucknow/information-about-medicines-of-the-entire-campus-will-be-available"
           "-from-the-hrf-counter-lucknow-news-c-13-lko1070-1504364-2025-12-07",
}
KENDRA_ON_CAMPUS = {  # PMBI store code -> facility osm id (address names the hospital)
    "PMBJK03980": "osm_way_212503396",    # "BALRAMPUR DISTRICT HOSPITAL"
    "PMBJK03981": "osm_way_211515015",    # "DR RAM MANOHAR LOHIA HOSPITAL"
    "PMBJK03982": "osm_node_7018564216",  # "S.P.M. CIVIL HOSPITAL"
    "PMBJK03985": "osm_node_7177530143",  # "R. N. JOINT HOSPITAL, KANPUR ROAD" (Lokbandhu Raj Narain)
    "PMBJK03992": "osm_node_7187945600",  # "100BEDED HOSPITAL BKT" (Ram Sagar Mishra, Bakshi Ka Talab)
}


def in_bbox(lat: float, lng: float) -> bool:
    return BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lng <= BBOX[3]


def main() -> None:
    rows = []
    hospitals = {r["outlet_id"]: r for r in csv.DictReader(HOSP.open(encoding="utf-8"))}
    for oid, (level, basis, name_hi) in HOSPITALS.items():
        h = hospitals[oid]
        rows.append({"facility_id": f"govt_{oid}", "name": h["name"].strip(), "name_hi": name_hi,
                     "name_hi_source": "team (unverified)" if name_hi else "", "level": level,
                     "level_basis": basis, "lat": float(h["lat"]), "lng": float(h["lng"]), "osm_id": oid,
                     "source": "OpenStreetMap (hospitals_lucknow_osm.csv)", "source_date": h["fetched_at"][:10]})

    centres = json.loads(CENTRES.read_text(encoding="utf-8"))
    fetched = centres.get("_fetched_at", "")[:10]
    skipped = []
    for e in centres["elements"]:
        t = e.get("tags", {})
        name = (t.get("name") or "").strip()
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lng = e.get("lon") or e.get("center", {}).get("lon")
        if t.get("amenity") not in (None, "clinic", "hospital", "doctors") and t.get("healthcare") != "centre":
            continue  # restaurants, schools, churches caught by the broad name regex
        rule = next(((lvl, why) for rx, lvl, why in CENTRE_RULES if rx.search(name)), None)
        if not rule:
            continue  # "... Research Centre" private hospitals etc.
        sid = str(e["id"])
        reason = EXCLUDE_CENTRES.get(sid) or ("Barabanki district" if BARABANKI.search(name) else None) \
            or (None if in_bbox(lat, lng) else "outside Lucknow box")
        if reason:
            skipped.append(f"{name}: {reason}")
            continue
        oid = f"osm_{e['type']}_{sid}"
        if any(r["osm_id"] == oid for r in rows):
            continue  # already added from the hospital list (e.g. CHC Indira Nagar)
        rows.append({"facility_id": f"govt_{oid}", "name": name, "name_hi": "", "name_hi_source": "",
                     "level": rule[0], "level_basis": rule[1], "lat": round(lat, 7), "lng": round(lng, 7),
                     "osm_id": oid, "source": "OpenStreetMap (osm_health_centres_lucknow.json)",
                     "source_date": fetched})

    # low-cost counters on campus (sourced only)
    campus = {r["osm_id"]: [] for r in rows}
    campus["osm_way_212500773"].append({"kind": "hrf", "note": "22 Hospital Revolving Fund counters on campus",
                                        "source": HRF_KGMU})
    kendras = {r["store_code"]: r for r in csv.DictReader(KENDRAS.open(encoding="utf-8"))}
    for code, oid in KENDRA_ON_CAMPUS.items():
        k = kendras[code]
        campus[oid].append({"kind": "ja", "note": f"Jan Aushadhi Kendra {code} on campus",
                            "outletId": f"ja_{code}",
                            "source": {"id": f"pmbi_{code}", "label": f"PMBI Kendra list: \"{k['address'].strip()}\"",
                                       "date": "2026-12-05"}})
    for r in rows:
        r["low_cost_on_campus"] = json.dumps(campus[r["osm_id"]], ensure_ascii=False) if campus[r["osm_id"]] else ""

    order = {"MC": 0, "DH": 1, "CHC": 2, "PHC": 3}
    rows.sort(key=lambda r: (order[r["level"]], r["name"].lower()))
    with OUT.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    counts = {lvl: sum(1 for r in rows if r["level"] == lvl) for lvl in order}
    print(f"wrote {OUT.relative_to(ROOT)}: {len(rows)} facilities {counts}; "
          f"{sum(1 for r in rows if r['low_cost_on_campus'])} with a low-cost counter on campus")
    for s in skipped:
        print("  skipped:", s)


if __name__ == "__main__":
    main()
