"""Build public/data/outlets.json (issue #13, PLAN §5.3) in the app's `Outlet` shape (src/core/types.ts).

Inputs (real; never modified):
  data/clean/govt_facilities_lucknow.csv   (curate_govt_facilities.py)
  data/clean/ja_kendras_lucknow_geo.csv     212 functional Kendras, geocoded (error_radius_km)
  data/clean/pharmacies_lucknow_osm.csv     OSM pharmacies (2026-12-05, amenity=pharmacy)
  data/raw/osm_pharmacies_extra_lucknow.json  OSM chemists / medical stores (fetch_osm.py pharmacies)
  Private: unnamed, generic, Kendra, dispensary, surgical-supply and delivery-only entries are skipped.
Derived, not invented:
  - A Kendra whose PMBI address names a hospital campus is placed at that hospital (accuracy 0.3 km).
  - Display names are tidied (spacing, ALL CAPS -> Title Case); the raw name stays in the source label.
"""
import csv
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[2]
GOVT = ROOT / "data" / "clean" / "govt_facilities_lucknow.csv"
KENDRAS = ROOT / "data" / "clean" / "ja_kendras_lucknow_geo.csv"
PHARM = ROOT / "data" / "clean" / "pharmacies_lucknow_osm.csv"
PHARM_EXTRA = ROOT / "data" / "raw" / "osm_pharmacies_extra_lucknow.json"  # fetch_osm.py pharmacies
OUT = ROOT / "public" / "data" / "outlets.json"

BBOX = (26.6, 27.1, 80.7, 81.2)
SMALL = {"of", "and", "the", "ka", "ki", "ke"}
NOT_PRIVATE_RETAIL = re.compile(r"jan\s*aushadh|kendra|esic|dispensary|chikitsalay|surgical|delivery", re.I)


def tidy(name: str) -> str:
    name = re.sub(r"\s+", " ", name.replace(",", ", ")).strip(" ,")
    name = re.sub(r"\s*\(\s*", " (", name)
    name = re.sub(r"\s*\)", ")", name)
    name = re.sub(r"\s+,", ",", name)
    if name.isupper():
        words = name.lower().split(" ")
        name = " ".join(w if (i and w in SMALL) else (w.upper() if w in {"chc", "phc", "uphc", "uchc", "bkt"}
                        else w.capitalize()) for i, w in enumerate(words))
    return name.replace("Dr.Shyama", "Dr. Shyama").replace("Beded", "Bedded").replace("Hospitals", "Hospital")


def main() -> None:
    outlets = []
    campus_of = {}  # JA outlet id -> govt facility row
    for r in csv.DictReader(GOVT.open(encoding="utf-8")):
        low = json.loads(r["low_cost_on_campus"]) if r["low_cost_on_campus"] else None
        for c in low or []:
            if c.get("outletId"):
                campus_of[c["outletId"]] = r
        o = {"id": r["facility_id"], "name": tidy(r["name"]), "kind": "govt", "level": r["level"],
             "lat": float(r["lat"]), "lng": float(r["lng"]), "locationAccuracyKm": 0.2,
             "source": {"id": r["osm_id"], "label": f"{r['source']}; level: {r['level_basis']}",
                        "date": r["source_date"] or None,
                        "url": "https://www.openstreetmap.org/" + "/".join(r["osm_id"].split("_")[1:3])},
             "lowCostOnCampus": low}
        if r["name_hi"]:
            o["nameHi"] = r["name_hi"]
        outlets.append(o)

    for r in csv.DictReader(KENDRAS.open(encoding="utf-8")):
        oid = f"ja_{r['store_code']}"
        if r["lat"] == "" or r["geo_quality"] == "failed":
            continue  # no usable location
        lat, lng, acc = float(r["lat"]), float(r["lng"]), float(r["error_radius_km"] or 4.0)
        note = f"geocoded ({r['geo_quality']})"
        if oid in campus_of:
            h = campus_of[oid]
            lat, lng, acc = float(h["lat"]), float(h["lng"]), 0.3
            note = f"on the campus of {tidy(h['name'])} (PMBI address names the hospital)"
        outlets.append({"id": oid, "name": f"Jan Aushadhi Kendra {r['store_code']}", "nameHi": "जन औषधि केंद्र",
                        "kind": "ja", "lat": lat, "lng": lng, "locationAccuracyKm": acc,
                        "address": re.sub(r"\s+", " ", r["address"]).strip(),
                        "source": {"id": "pmbi_kendra_locator", "label": f"PMBI Kendra locator; location {note}",
                                   "date": "2026-12-05", "url": "https://www.pmbi.co.in/KendraDetails.aspx"}})

    pharmacies = [(r["outlet_id"], r["name"], float(r["lat"]), float(r["lng"]), r["fetched_at"][:10],
                   "OpenStreetMap (amenity=pharmacy)") for r in csv.DictReader(PHARM.open(encoding="utf-8"))]
    extra = json.loads(PHARM_EXTRA.read_text(encoding="utf-8"))
    for e in extra["elements"]:
        t = e.get("tags", {})
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lng = e.get("lon") or e.get("center", {}).get("lon")
        kind = t.get("amenity") or t.get("shop") or t.get("healthcare") or "name match"
        pharmacies.append((f"osm_{e['type']}_{e['id']}", t.get("name", ""), lat, lng, extra["_fetched_at"][:10],
                           f"OpenStreetMap ({kind})"))
    kept = []
    for oid, name, lat, lng, date, label in pharmacies:
        name = name.strip()
        if not name or name.lower() in {"medical store", "pharmacy", "chemist", "chemistry"}:
            continue  # unnamed or generic: a patient could not find it
        if NOT_PRIVATE_RETAIL.search(name):
            continue  # Kendras (they come from the PMBI list), dispensaries, surgical supply, delivery-only
        if any(k[0] == oid or (tidy(k[1]).lower() == tidy(name).lower()
                               and abs(k[2] - lat) < 0.002 and abs(k[3] - lng) < 0.002) for k in kept):
            continue  # the same shop mapped twice
        kept.append((oid, name, lat, lng, date, label))
    for oid, name, lat, lng, date, label in kept:
        outlets.append({"id": f"pvt_{oid}", "name": tidy(name), "kind": "private",
                        "lat": lat, "lng": lng, "locationAccuracyKm": 0.1,
                        "source": {"id": oid, "label": label, "date": date,
                                   "url": "https://www.openstreetmap.org/" + "/".join(oid.split("_")[1:3])}})

    bad = [o["id"] for o in outlets if not (BBOX[0] <= o["lat"] <= BBOX[1] and BBOX[2] <= o["lng"] <= BBOX[3])]
    if bad:
        raise SystemExit(f"outside the Lucknow box: {bad}")
    ids = [o["id"] for o in outlets]
    assert len(ids) == len(set(ids)), "duplicate outlet ids"

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = {"schemaVersion": 1, "kind": "derived",
           "note": "Real public sources (OSM, PMBI). Ownership and level by name rules; locations not checked on the ground.",
           "outlets": outlets}
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    counts = {k: sum(1 for o in outlets if o["kind"] == k) for k in ("govt", "ja", "private")}
    print(f"wrote {OUT.relative_to(ROOT)}: {len(outlets)} outlets {counts}, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
