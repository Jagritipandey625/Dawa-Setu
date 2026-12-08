"""CDSCO "Not of Standard Quality" / spurious batch lists -> public/data/nsq.json (issue #42; PLAN §5.7, §5.4 D6).

Python 3 stdlib only; deterministic output (re-runs are byte-identical).

Source. Since Aug 2025 CDSCO no longer posts the monthly NSQ alerts as PDFs on cdsco.gov.in ("Availability of NSQ
Alert on New Link", 28 Aug 2025). The lists are published on the official CDSCO online portal instead
(https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug, embedded in cdsco.gov.in -> Notifications -> NSQ Alerts), which
serves the same table as JSON. We keep those raw JSON responses in data/raw/cdsco_nsq/ and parse them here. No PDF
parsing is needed for these months.

    python scripts/data/parse_nsq.py            # parse the committed raw files (what `npm run data:build` runs)
    python scripts/data/parse_nsq.py --fetch    # re-download the months in FETCH first (network; run by hand)

Rules (CLAUDE.md §2, PLAN §5.7):
- Copy fields as published (whitespace collapsed). Never guess: a row without a product, batch or manufacturer goes to
  data/nsq_unparsed.csv instead of nsq.json.
- The D6 demo rows from data/demo/nsq_demo.json are merged with `demo: true`. Their manufacturers must be on the
  fictional list below and must not appear in the real rows.
- `months` lists only months with REAL rows (the demo rows do not extend coverage).
"""
from __future__ import annotations

import codecs
import csv
import io
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/cdsco_nsq"
DEMO = ROOT / "data/demo/nsq_demo.json"
OUT = ROOT / "public/data/nsq.json"
UNPARSED = ROOT / "data/nsq_unparsed.csv"

PORTAL = "https://cdscoonline.gov.in/CDSCO"
PUBLIC_PAGE = f"{PORTAL}/viewPublicNSQDrug"
RETRIEVED = "2026-12-09"

# The latest months the portal had on RETRIEVED (NSQ: Jan-Oct 2026; spurious: Jan-Sep 2026, no Jun/Oct list yet).
FETCH = [
    ("nsq", "Aug", 2026), ("nsq", "Sep", 2026), ("nsq", "Oct", 2026),
    ("spurious", "Aug", 2026), ("spurious", "Sep", 2026),
]
MONTHS = {m: i for i, m in enumerate(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"], 1)}

# Fictional makers used by demo rows (PLAN §5.0 rule 4; checked not to exist, INGESTION_LOG #14).
FICTIONAL_MAKERS = {"Kesarbagh Formulations Pvt. Ltd.", "Charbagh Healthline Labs", "Saryu Remedies Lucknow"}
EMPTY = {"", "NA", "N/A", "N.A.", "-", "--", "NIL", "NONE", "NULL"}


def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for tab, mon, year in FETCH:
        path = "filteredNsqDrugTable" if tab == "nsq" else "filteredSpuriousDrugTable"
        q = urllib.parse.urlencode({"month": f"{mon}-{year}", "source": "All", "tab": tab})
        req = urllib.request.Request(f"{PORTAL}/{path}?{q}", headers={"User-Agent": "Mozilla/5.0 (data build script)"})
        with urllib.request.urlopen(req, timeout=90) as r:  # noqa: S310 (fixed https host)
            body = r.read()
        json.loads(decode(body))  # must be JSON
        (RAW / f"{tab}_{year}_{mon}.json").write_bytes(body)
        print(f"fetched {tab} {mon}-{year}: {len(body)} bytes")


def decode(b: bytes) -> str:
    """The portal mixes UTF-8 with a few Windows-1252 bytes (e.g. 0xAE for the registered sign)."""
    return b.decode("utf-8", errors="cp1252_fallback")


def _cp1252_fallback(e: UnicodeDecodeError) -> tuple[str, int]:
    """Decode only the bytes that are not valid UTF-8 as Windows-1252, keep the rest as UTF-8."""
    bad = e.object[e.start:e.end]
    return bad.decode("cp1252", errors="replace"), e.end


codecs.register_error("cp1252_fallback", _cp1252_fallback)


def clean(v) -> str | None:
    if v is None:
        return None
    s = re.sub(r"\s+", " ", str(v)).strip()
    s = re.sub(r"\s+,", ",", s)
    return None if s.upper() in EMPTY else s


def brand_of(v) -> str | None:
    s = clean(v)
    if not s:
        return None
    s = s.strip(" ,;()")
    return None if not s or s.upper() in EMPTY else s


def iso_month(v: str | None) -> str | None:
    m = re.fullmatch(r"([A-Za-z]{3})[A-Za-z]*-(\d{4})", v or "")
    if not m or m.group(1).upper() not in MONTHS:
        return None
    return f"{m.group(2)}-{MONTHS[m.group(1).upper()]:02d}"


def row_from(r: dict, category: str) -> tuple[dict | None, str]:
    name = clean(r.get("str_product_name") if category == "NSQ" else r.get("product_name_from_dtl"))
    brand = brand_of(r.get("str_brand_name"))
    product = name
    if name and brand and brand.lower() not in name.lower():
        product = f"{name} ({brand})"
    rec = {
        "product": product,
        "batchNo": clean(r.get("str_batch_no")),
        "manufacturer": clean(r.get("str_manufactured_by")),
        "mfgDate": clean(r.get("dt_manufacturing_date")),
        "expDate": clean(r.get("dt_expiry_date")),
        "reason": clean(r.get("str_nsq_result")),
        "lab": clean(r.get("str_reported_by_lab_or_state")),
        "category": category,
        "alertMonth": iso_month(clean(r.get("dt_reporting_month_year"))),
        "sourceUrl": PUBLIC_PAGE,
        "demo": False,
    }
    missing = [k for k in ("product", "batchNo", "manufacturer", "alertMonth") if not rec[k]]
    return (None, "missing " + "/".join(missing)) if missing else (rec, "")


def main() -> None:
    if "--fetch" in sys.argv:
        fetch()
    files = sorted(RAW.glob("*.json"))
    if not files:
        sys.exit("parse_nsq: no raw files in data/raw/cdsco_nsq/ (run with --fetch)")

    rows: list[dict] = []
    unparsed: list[dict] = []
    stated: dict[str, int] = {}
    for f in files:
        category = "NSQ" if f.name.startswith("nsq_") else "spurious"
        data = json.loads(decode(f.read_bytes()))
        stated[f.name] = int(data.get("iTotalRecords", -1))
        got = data.get("aaData", [])
        if len(got) != stated[f.name]:
            sys.exit(f"parse_nsq: {f.name} has {len(got)} rows but the portal states {stated[f.name]}")
        for raw in got:
            rec, why = row_from(raw, category)
            if rec:
                rows.append(rec)
            else:
                unparsed.append({"file": f.name, "why": why, "raw": json.dumps(raw, ensure_ascii=False, sort_keys=True)})

    # exact duplicates (the same batch reported twice in one list) collapse to one row
    seen, real = set(), []
    for r in rows:
        k = json.dumps(r, sort_keys=True, ensure_ascii=False)
        if k not in seen:
            seen.add(k)
            real.append(r)
    dupes = len(rows) - len(real)

    demo_rows = json.loads(DEMO.read_text(encoding="utf-8"))["rows"]
    real_makers = " | ".join(r["manufacturer"].lower() for r in real)
    for d in demo_rows:
        if d.get("demo") is not True or d["manufacturer"] not in FICTIONAL_MAKERS:
            sys.exit(f"parse_nsq: demo row maker {d['manufacturer']!r} is not on the fictional list")
        if d["manufacturer"].split()[0].lower() in real_makers:
            sys.exit(f"parse_nsq: demo maker {d['manufacturer']!r} looks like a real maker in the CDSCO rows")

    real.sort(key=lambda r: (r["alertMonth"], r["category"], r["batchNo"], r["product"]))
    months = sorted({r["alertMonth"] for r in real})
    by_month = {m: {c: sum(1 for r in real if r["alertMonth"] == m and r["category"] == c) for c in ("NSQ", "spurious")}
                for m in months}
    out = {
        "schemaVersion": 1,
        "kind": "real",
        "note": "CDSCO NSQ and spurious drug alerts as published on the CDSCO online portal (State + CDSCO labs). "
                "Rows with demo: true are fictional demo entries (fictional manufacturers) and are shown with a Demo "
                "tag. A batch not in this file is not a guarantee of quality: only the months listed were checked.",
        "months": months,
        "source": {"id": "cdsco_nsq", "name": "CDSCO NSQ / spurious drug alerts (CDSCO online portal)",
                   "url": PUBLIC_PAGE, "date": RETRIEVED},
        "counts": {"real": len(real), "demo": len(demo_rows), "byMonth": by_month, "unparsed": len(unparsed),
                   "duplicatesDropped": dupes},
        "rows": real + demo_rows,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")

    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=["file", "why", "raw"], lineterminator="\n")
    w.writeheader()
    w.writerows(unparsed)
    UNPARSED.write_text(buf.getvalue(), encoding="utf-8", newline="\n")

    print(f"nsq.json: {len(real)} real rows ({', '.join(months)}) + {len(demo_rows)} demo; "
          f"{len(unparsed)} unparsed, {dupes} duplicates dropped")
    for name, n in stated.items():
        print(f"  {name}: portal states {n}")
    print("  by month:", by_month)


if __name__ == "__main__":
    main()
