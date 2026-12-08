"""Fetch public OpenStreetMap data for Lucknow (Overpass API). Public data only, generic User-Agent.

    python scripts/data/fetch_osm.py health_centres   -> data/raw/osm_health_centres_lucknow.json
    python scripts/data/fetch_osm.py pharmacies       -> data/raw/osm_pharmacies_extra_lucknow.json

health_centres: PHC / UPHC / CHC / urban health centres (the 2026-12-05 hospital query found only one CHC).
pharmacies:     pharmacies + chemists + names like "medical store" (the 2026-12-05 query used amenity=pharmacy only).
Both name filters are broad on purpose; curate_govt_facilities.py / build_outlets.py keep only real matches.
Results are saved as returned, with _fetched_at, _query and _source added.
"""
import datetime
import json
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
BBOX = "26.6,80.7,27.1,81.2"  # south, west, north, east (PLAN §5.6 Lucknow box)
QUERIES = {
    "health_centres": (
        "osm_health_centres_lucknow.json",
        "[out:json][timeout:60];("
        'nwr["name"~"(U\\\\.?P\\\\.?H\\\\.?C|P\\\\.?H\\\\.?C|C\\\\.?H\\\\.?C|Primary Health|Community Health|'
        'Urban Health|Swasthya Kendra|Aarogya Mandir|Arogya Mandir)",i](' + BBOX + ");"
        ");out center tags;",
    ),
    "pharmacies": (
        "osm_pharmacies_extra_lucknow.json",
        "[out:json][timeout:60];("
        'nwr["amenity"="pharmacy"](' + BBOX + ');nwr["healthcare"="pharmacy"](' + BBOX + ");"
        'nwr["shop"="chemist"](' + BBOX + ');nwr["shop"="medical_supply"](' + BBOX + ");"
        'nwr["name"~"medical store|medicos|medicals|pharmacy|chemist|drug house",i](' + BBOX + ");"
        ");out center tags;",
    ),
}


def fetch(which: str) -> None:
    fname, query = QUERIES[which]
    out = ROOT / "data" / "raw" / fname
    body = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=body,
                                 headers={"User-Agent": "hackathon-data-prep/0.1"})
    for attempt in range(4):  # the public Overpass server often answers 429/502/504 when busy
        try:
            data = json.load(urllib.request.urlopen(req, timeout=90))
            break
        except urllib.error.HTTPError as e:
            if attempt == 3 or e.code not in (429, 502, 503, 504):
                raise
            print(f"Overpass busy ({e.code}), retrying in {20 * (attempt + 1)} s")
            time.sleep(20 * (attempt + 1))
    save(out, data, query)


def save(out: pathlib.Path, data: dict, query: str, fetched_at: str | None = None) -> None:
    data["_fetched_at"] = fetched_at or datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    data["_query"] = query
    data["_source"] = "OpenStreetMap contributors via Overpass API (ODbL)"
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT)}: {len(data['elements'])} elements")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in QUERIES:
        sys.exit(f"usage: python scripts/data/fetch_osm.py [{'|'.join(QUERIES)}]")
    fetch(sys.argv[1])
