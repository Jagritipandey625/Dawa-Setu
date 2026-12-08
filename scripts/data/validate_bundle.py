"""`npm run data:validate` (issue #28): check the generated data bundle against every rule in docs/PLAN.md §5.6.

Exits 1 with a readable list of every failure (not just the first); exits 0 with a short summary when clean.
Standard library only. Reads:
  public/data/*.json               the app bundle (generated; never hand-edited)
  functions/api/_data/med_ids.json  medicine_id -> key (server side)
  data/demo/demo_cases.json         the demo path (PLAN §12.2)
  data/demo/sheets/*.csv            sample outlet sheets (D4)
  data/demo/nsq_demo.json           demo NSQ rows (D6); public/data/nsq.json too once #42 lands

Rules (PLAN §5.6, numbered as there; extra integrity checks are tagged "R0"):
  R1  every product key is well formed: components `salt:strength:unit` sorted by salt id, canonical strength,
      non-empty form and release (plain = IR); an unkeyed row's c/f/r would rebuild to no key; keys[] unique+sorted
  R2  any key containing a do-not-substitute salt -> the product has dns: 1 (and only those)
  R3  no row claims `verified`; stock rows have a dataSource; every public/data file is in meta.json with a kind,
      source(s) and matching size/hash
  R4  no price is 0; every non-null price has a source id and a date; priceSource 'demo' only on demo medicines
  R5  every free_lists key is in compositions, or every entry is match 'molecule_form' with a `salt|form|release` key
  R6  every outlet is inside the Lucknow box (26.6-27.1 N, 80.7-81.2 E) and has a source
  R7  demo medicines resolve to a key with JA + stock rows; all three freshness states and all four outlooks
      appear on the demo path
  R8  every demo NSQ row's manufacturer is on the fictional list; no fictional name is a real product/maker
  R9  every medicine_id in the sample sheets exists in med_ids.json (and maps to the row's form/release)
  R10 total gzipped size of public/data/ <= 3.5 MB
  R0  ids unique; references resolve (composition ids, JA ids, stock outlets/keys, radar facilities, campus Kendras,
      med_ids); radar signals have exactly the five patient-tap fields

Usage: python scripts/data/validate_bundle.py [--root DIR]   (DIR defaults to the repo root; used by the self-test)
"""
from __future__ import annotations

import argparse
import ast
import csv
import gzip
import hashlib
import json
import math
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
LEVELS = {"SC", "PHC", "CHC", "DH", "MC"}
BBOX = (26.6, 27.1, 80.7, 81.2)
GZIP_BUDGET = int(3.5 * 1024 * 1024)
VERIFICATION_SOURCES = {"counter_tap", "outlet_sheet", "patient_report"}
STOCK_DATA_SOURCES = {"simulated", "counter_mode", "sample_sheet", "live_sheet"}
SIGNAL_FIELDS = {"facilityId", "key", "status", "ageHours", "source"}  # bundle form: ts is stored as ageHours
COMPONENT_RE = re.compile(r"^([a-z0-9_]+):([0-9]+(?:\.[0-9]+)?):([^:|+]+)$")
TOKEN_RE = re.compile(r"^[a-z0-9_]+$")


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def err(self, rule: str, msg: str) -> None:
        self.errors.append(f"[{rule}] {msg}")

    def warn(self, rule: str, msg: str) -> None:
        self.warnings.append(f"[{rule}] {msg}")


def trim_scale(text: str) -> str:
    """Canonical strength text, the same as compositionKey.ts trimScale / Python num(): 5.0 -> 5, 0.50 -> 0.5."""
    v = float(text)
    return str(int(v)) if v.is_integer() else str(round(v, 4))


def key_problem(key: str) -> str | None:
    """Why `key` is not a well-formed exact composition key (None when it is)."""
    parts = key.split("|")
    if len(parts) != 3:
        return "needs exactly 3 '|' parts"
    comps, form, release = parts
    if not form or not release:
        return "empty dosage form or release type"
    if not TOKEN_RE.match(form.replace("-", "_").replace(" ", "_")):
        return f"odd dosage form {form!r}"
    if not re.match(r"^[A-Z0-9]+$", release):
        return f"odd release type {release!r} (plain must be IR)"
    salts = []
    texts = comps.split("+")
    for c in texts:
        m = COMPONENT_RE.match(c)
        if not m:
            return f"component {c!r} is not salt:strength:unit"
        salt, strength, _unit = m.groups()
        if trim_scale(strength) != strength:
            return f"strength {strength!r} is not canonical ({trim_scale(strength)!r})"
        salts.append(salt)
    if texts != sorted(texts):
        return "components not sorted"
    if len(set(salts)) != len(salts):
        return "duplicate salt in key"
    return None


def key_salts(key: str) -> list[str]:
    return [c.split(":")[0] for c in key.split("|")[0].split("+")]


def load(path: pathlib.Path, rep: Report, rule: str = "R3"):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        rep.err(rule, f"missing file {path.as_posix()}")
    except json.JSONDecodeError as e:
        rep.err(rule, f"{path.as_posix()} is not valid JSON: {e}")
    return None


def fictional_manufacturers() -> set[str]:
    """NSQ_DEMO + DEMO_STRIPS manufacturers, read from make_demo_data.py without running it."""
    tree = ast.parse((HERE / "make_demo_data.py").read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in ("NSQ_DEMO", "DEMO_STRIPS") for t in node.targets):
            for row in ast.literal_eval(node.value):
                names.add(row["manufacturer"])
    return names


def outlook_of(evidence: list[tuple[str, float, str]]) -> tuple[str, str]:
    """Python port of stockScore.ts scoreStock -> (outlook, confidence). evidence: (status, ageHours, source)."""
    live_window = [e for e in evidence if e[1] is not None and e[1] <= 72]
    newest_named: dict[str, float] = {}
    for st, h, src in live_window:
        if src != "patient_report":
            newest_named[src] = min(newest_named.get(src, math.inf), h)
    live = [e for e in live_window if e[2] == "patient_report" or e[1] == newest_named.get(e[2])]
    if not live:
        return "unknown", "UNKNOWN"
    total = net = 0.0
    for st, h, src in live:
        base, half = (0.5, 12) if src == "patient_report" else (1.0, 24)
        w = base * 0.5 ** (h / half)
        total += w
        net += w if st == "in_stock" else -w
    st, h, src = sorted(live, key=lambda e: (e[1], e[2] == "patient_report"))[0]
    conf = "ESTIMATED" if src == "patient_report" or h > 12 else "VERIFIED"
    if total < 0.1:
        return "unknown", conf
    if net > 0.3 * total:
        return "recently_in", conf
    if net < -0.3 * total:
        return "recently_out", conf
    return "mixed", conf


def validate(root: pathlib.Path) -> Report:
    rep = Report()
    pub = root / "public" / "data"
    meta = load(pub / "meta.json", rep)
    prod = load(pub / "products.min.json", rep)
    comps = load(pub / "compositions.min.json", rep)
    free = load(pub / "free_lists.json", rep)
    outl = load(pub / "outlets.json", rep)
    stock = load(pub / "stock.demo.json", rep)
    radar = load(pub / "radar.seed.json", rep)
    safety = load(pub / "safety.json", rep)
    med_ids = load(root / "functions" / "api" / "_data" / "med_ids.json", rep, "R9")
    cases = load(root / "data" / "demo" / "demo_cases.json", rep, "R7")
    if rep.errors:
        return rep  # structural failure: later rules would only repeat it

    # ---- R3: meta.json lists every file with a kind, sources, matching size/hash -----------------------------
    listed = {f["name"]: f for f in meta.get("files", [])}
    on_disk = {p.name for p in pub.glob("*.json") if p.name != "meta.json"}
    for name in sorted(on_disk - listed.keys()):
        rep.err("R3", f"public/data/{name} is not listed in meta.json")
    for name, f in sorted(listed.items()):
        if f.get("kind") not in ("real", "derived", "demo"):
            rep.err("R3", f"meta.json: {name} has kind {f.get('kind')!r} (need real|derived|demo)")
        if name not in on_disk:
            rep.err("R3", f"meta.json lists {name} but the file does not exist")
            continue
        data = (pub / name).read_bytes()
        if f.get("bytes") != len(data):
            rep.err("R3", f"meta.json: {name} bytes {f.get('bytes')} != actual {len(data)} (rebuild with npm run data:build)")
        if f.get("sha256") and not hashlib.sha256(data).hexdigest().startswith(f["sha256"]):
            rep.err("R3", f"meta.json: {name} sha256 does not match the file (rebuild with npm run data:build)")
        srcs = f.get("sources") or []
        if not srcs:
            rep.err("R3", f"meta.json: {name} has no sources")
        for s in srcs:
            if not s.get("id") or not s.get("name") or "date" not in s:
                rep.err("R3", f"meta.json: {name} source {s.get('id')!r} needs id, name and date (date may be null)")
            elif s["date"] is None:
                rep.warn("R3", f"meta.json: {name} source {s['id']!r} has no date (shown as 'date unknown')")
        file_kind = json.loads(data).get("kind") if name != "meta.json" else None
        if file_kind and file_kind != f.get("kind"):
            rep.err("R3", f"{name} says kind {file_kind!r} but meta.json says {f.get('kind')!r}")
    for name in ("stock.demo.json", "radar.seed.json"):
        if listed.get(name, {}).get("kind") != "demo":
            rep.err("R3", f"{name} must be kind 'demo' in meta.json")

    # ---- R1 / R2: product keys + do-not-substitute ---------------------------------------------------------
    keys: list[str] = prod["keys"]
    if prod.get("dataStatus") != "demo_unverified":
        rep.err("R3", f"products.min.json dataStatus is {prod.get('dataStatus')!r}, must be 'demo_unverified'")
    if len(set(keys)) != len(keys):
        rep.err("R1", "products.min.json keys[] has duplicates")
    if keys != sorted(keys):
        rep.err("R1", "products.min.json keys[] is not sorted")
    for k in keys:
        why = key_problem(k)
        if why:
            rep.err("R1", f"bad key {k!r}: {why}")
    dns_salts = {d["saltId"] for d in safety.get("doNotSubstitute", [])}
    if not dns_salts:
        rep.err("R2", "safety.json has no do-not-substitute salts")
    products: dict[str, dict] = {}
    demo_ids = {i for line in cases.get("lines", []) for i in (line.get("brandProductId"), line.get("jaProductId")) if i}
    for p in prod["products"]:
        pid = p.get("id")
        if pid in products:
            rep.err("R0", f"duplicate product id {pid}")
        products[pid] = p
        if "verified" in json.dumps(p).replace("demo_unverified", ""):
            rep.err("R3", f"product {pid} claims 'verified'")
        if p.get("t") not in ("ja", "brand"):
            rep.err("R0", f"product {pid} has t {p.get('t')!r}")
        k_idx = p.get("k")
        key = None
        if k_idx is None:
            # Unkeyed rows must carry c/f/r, and those must NOT rebuild to a key (else it should have been keyed).
            c, f, r = p.get("c"), p.get("f"), p.get("r")
            if all(x and x[0] and x[1] is not None and x[2] for x in (c or [])) and c and f and r:
                rep.err("R1", f"product {pid} has no key but its c/f/r are complete (a key was dropped)")
        elif not isinstance(k_idx, int) or not 0 <= k_idx < len(keys):
            rep.err("R0", f"product {pid} key index {k_idx!r} out of range")
        else:
            key = keys[k_idx]
            if any(x in p for x in ("c", "f", "r")):
                rep.err("R1", f"product {pid} is keyed but also carries c/f/r")
            for s in key_salts(key):
                if s not in prod["salts"]:
                    rep.err("R0", f"product {pid} key salt {s!r} missing from salts{{}}")
        has_dns = key is not None and any(s in dns_salts for s in key_salts(key))
        if has_dns and p.get("dns") != 1:
            rep.err("R2", f"product {pid} ({p.get('n')}) contains a do-not-substitute salt but dns is not 1")
        if not has_dns and p.get("dns"):
            rep.err("R2", f"product {pid} ({p.get('n')}) has dns but no do-not-substitute salt")
        # ---- R4: prices
        for fld in ("mrp", "ppu"):
            v = p.get(fld)
            if v is not None and (not isinstance(v, (int, float)) or v <= 0):
                rep.err("R4", f"product {pid} {fld} is {v!r} (must be > 0 or null; never 0)")
        if p.get("mrp") is not None or p.get("ppu") is not None:
            if not p.get("ps"):
                rep.err("R4", f"product {pid} has a price but no price source id (ps)")
            if not p.get("pd") and p.get("ps") != "kaggle_1mg":
                rep.err("R4", f"product {pid} has a price but no price date (pd)")
        if p.get("ps") == "demo" and pid not in demo_ids:
            rep.err("R4", f"product {pid} has priceSource 'demo' but is not a demo medicine")
    undated = sum(1 for p in products.values() if p.get("ppu") is not None and not p.get("pd"))
    if undated:
        rep.warn("R4", f"{undated} prices come from the Kaggle scrape with no known date (the chip says 'date unknown')")

    # ---- R0: compositions resolve ---------------------------------------------------------------------------
    compositions: dict = comps["compositions"]
    for key, c in compositions.items():
        why = key_problem(key)
        if why:
            rep.err("R1", f"compositions key {key!r}: {why}")
        ids = c.get("ids") or []
        if not ids:
            rep.err("R0", f"composition {key} has no product ids")
        for pid in ids:
            p = products.get(pid)
            if not p:
                rep.err("R0", f"composition {key} lists unknown product {pid}")
            elif p.get("k") is None or keys[p["k"]] != key:
                rep.err("R0", f"composition {key} lists {pid}, whose key differs")
        ja = c.get("ja")
        if ja is not None and (ja not in products or products[ja].get("t") != "ja" or ja not in ids):
            rep.err("R0", f"composition {key} ja {ja!r} is not a same-key Jan Aushadhi product")
        cp = c.get("cheapestPpu")
        if cp is not None and cp <= 0:
            rep.err("R4", f"composition {key} cheapestPpu is {cp!r} (never 0)")
    keyed = {keys[p["k"]] for p in products.values() if isinstance(p.get("k"), int) and 0 <= p["k"] < len(keys)}
    for key in sorted(keyed - compositions.keys()):
        rep.err("R0", f"product key {key} has no compositions entry")

    # ---- R5: free lists -------------------------------------------------------------------------------------
    lists: dict = free.get("lists", {})
    for key, entries in lists.items():
        if not entries:
            rep.err("R5", f"free_lists {key} has no entries")
            continue
        molecule_only = all(e.get("match") == "molecule_form" for e in entries)
        if key not in compositions and not molecule_only:
            rep.err("R5", f"free_lists key {key} is not in compositions and is not marked molecule_form")
        for e in entries:
            if e.get("match") not in ("exact", "molecule_form"):
                rep.err("R5", f"free_lists {key}: match {e.get('match')!r}")
            if e.get("match") == "exact" and key_problem(key):
                rep.err("R1", f"free_lists exact key {key!r}: {key_problem(key)}")
            if e.get("match") == "molecule_form" and len(key.split("|")) != 3:
                rep.err("R5", f"free_lists molecule_form key {key!r} must be salt|form|release")
            if e.get("level") not in LEVELS:
                rep.err("R5", f"free_lists {key}: level {e.get('level')!r}")
            ref = e.get("sourceRef") or {}
            if not e.get("source") or not ref.get("id") or not ref.get("label") or "date" not in ref:
                rep.err("R5", f"free_lists {key}: entry needs source + sourceRef {{id, label, date}}")
        seen = [(e.get("level"), e.get("source"), e.get("match")) for e in entries]
        if len(set(seen)) != len(seen):
            rep.err("R0", f"free_lists {key}: duplicate (level, source, match) entries")
    if list(lists) != sorted(lists):
        rep.err("R0", "free_lists keys are not sorted (the build must be byte-stable)")

    # ---- R6: outlets ----------------------------------------------------------------------------------------
    outlets: dict[str, dict] = {}
    for o in outl.get("outlets", []):
        oid = o.get("id")
        if oid in outlets:
            rep.err("R0", f"duplicate outlet id {oid}")
        outlets[oid] = o
        lat, lng = o.get("lat"), o.get("lng")
        if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lng <= BBOX[3]):
            rep.err("R6", f"outlet {oid} ({o.get('name')}) at {lat},{lng} is outside the Lucknow box")
        src = o.get("source") or {}
        if not src.get("id") or not src.get("label"):
            rep.err("R6", f"outlet {oid} has no source id/label")
        if o.get("kind") not in ("govt", "ja", "private"):
            rep.err("R0", f"outlet {oid} kind {o.get('kind')!r}")
        if o.get("kind") == "govt" and o.get("level") not in LEVELS:
            rep.err("R0", f"govt outlet {oid} has level {o.get('level')!r}")
        if not isinstance(o.get("locationAccuracyKm"), (int, float)):
            rep.err("R0", f"outlet {oid} has no locationAccuracyKm")
    for o in outlets.values():
        for c in o.get("lowCostOnCampus") or []:
            if not (c.get("source") or {}).get("id"):
                rep.err("R6", f"outlet {o['id']} lowCostOnCampus entry has no source")
            if c.get("outletId") and outlets.get(c["outletId"], {}).get("kind") != "ja":
                rep.err("R0", f"outlet {o['id']} campus Kendra {c['outletId']} is not a Kendra in outlets.json")

    # ---- R3 / R0: demo stock + radar ------------------------------------------------------------------------
    if stock.get("dataSource") not in STOCK_DATA_SOURCES or stock.get("dataSource") == "live_sheet":
        rep.err("R3", f"stock.demo.json dataSource is {stock.get('dataSource')!r} (demo stock must not be live_sheet)")
    if not stock.get("_demo"):
        rep.err("R3", "stock.demo.json must carry _demo: true")
    s_out, s_keys, s_src = stock.get("outlets", []), stock.get("keys", []), stock.get("sources", [])
    for oid in s_out:
        if oid not in outlets:
            rep.err("R0", f"stock.demo.json outlet {oid} is not in outlets.json")
    for k in s_keys:
        if key_problem(k):
            rep.err("R1", f"stock.demo.json key {k!r}: {key_problem(k)}")
    for s in s_src:
        if s not in VERIFICATION_SOURCES:
            rep.err("R3", f"stock.demo.json source {s!r}")
    evidence: dict[tuple[str, str], list] = {}
    bad_rows = 0
    for row in stock.get("rows", []):
        try:
            oi, ki, st, age, si = row
            oid, k, src = s_out[oi], s_keys[ki], s_src[si]
            assert st in (0, 1) and (age is None or age >= 0)
        except (ValueError, IndexError, AssertionError, TypeError):
            bad_rows += 1
            continue
        evidence.setdefault((oid, k), []).append(("in_stock" if st else "out_of_stock", age, src))
    if bad_rows:
        rep.err("R0", f"stock.demo.json has {bad_rows} malformed rows")
    if not radar.get("_demo") or radar.get("kind") != "demo":
        rep.err("R3", "radar.seed.json must be kind 'demo' with _demo: true")
    bad_sig = 0
    for s in radar.get("signals", []):
        f = outlets.get(s.get("facilityId"))
        if set(s) != SIGNAL_FIELDS or not f or f.get("kind") != "govt" or s.get("status") not in ("got", "not_given") \
                or s.get("source") != "patient_tap" or key_problem(s.get("key", "")):
            bad_sig += 1
            continue
        evidence.setdefault((s["facilityId"], s["key"]), []).append(
            ("in_stock" if s["status"] == "got" else "out_of_stock", s["ageHours"], "patient_report"))
    if bad_sig:
        rep.err("R0", f"radar.seed.json has {bad_sig} signals that are not exactly {{facilityId, key, status, ageHours, source}} at a govt facility")

    # ---- R9 / R0: med_ids ----------------------------------------------------------------------------------
    mids: dict = med_ids.get("ids", {})
    for pid, p in products.items():
        k = keys[p["k"]] if isinstance(p.get("k"), int) and 0 <= p["k"] < len(keys) else None
        if k and mids.get(pid) != k:
            rep.err("R0", f"med_ids.json {pid} -> {mids.get(pid)!r}, but the product key is {k!r}")
    for pid in mids:
        if pid not in products:
            rep.err("R0", f"med_ids.json has unknown product {pid}")
    sheets = sorted((root / "data" / "demo" / "sheets").glob("*.csv"))
    if not sheets:
        rep.err("R9", "no sample outlet sheets in data/demo/sheets/")
    for sh in sheets:
        with sh.open(encoding="utf-8", newline="") as fh:
            for n, row in enumerate(csv.DictReader(fh), start=2):
                mid = row.get("medicine_id", "")
                if mid not in mids:
                    rep.err("R9", f"{sh.name} line {n}: medicine_id {mid!r} is not in med_ids.json")
                    continue
                k = mids[mid]
                if row.get("release_type") and not k.endswith("|" + row["release_type"]):
                    rep.err("R9", f"{sh.name} line {n}: {mid} release {row['release_type']} != key {k}")
                if row.get("outlet_id") not in outlets:
                    rep.err("R9", f"{sh.name} line {n}: outlet_id {row.get('outlet_id')!r} is not in outlets.json")
                for fld in ("mrp_on_pack_inr", "selling_price_inr"):
                    if row.get(fld) not in (None, "") and float(row[fld]) <= 0:
                        rep.err("R4", f"{sh.name} line {n}: {fld} is {row[fld]} (never 0)")

    # ---- R7: demo path -------------------------------------------------------------------------------------
    fac = cases.get("facility")
    path_outlets = [o for o in {fac, cases.get("campusKendra"), cases.get("nearbyKendra"), *cases.get("sheetOutlets", {}).values()} if o]
    for oid in path_outlets:
        if oid not in outlets:
            rep.err("R7", f"demo path outlet {oid} is not in outlets.json")
    if outlets.get(fac, {}).get("kind") != "govt":
        rep.err("R7", f"demo facility {fac} is not a government facility")
    outlooks: set[str] = set()
    confs: set[str] = set()
    for line in cases.get("lines", []):
        k = line.get("key")
        for fld in ("brandProductId", "jaProductId"):
            pid = line.get(fld)
            if pid and (pid not in products or products[pid].get("k") is None or keys[products[pid]["k"]] != k):
                rep.err("R7", f"demo line {k}: {fld} {pid} does not resolve to that key")
        if k not in compositions:
            rep.err("R7", f"demo line {k} has no compositions entry")
            continue
        if not compositions[k].get("ja"):
            rep.err("R7", f"demo line {k} has no Jan Aushadhi product")
        if line.get("dns"):
            continue  # hard stop: no stock rows needed
        if not any((oid, k) in evidence for oid in path_outlets):
            rep.err("R7", f"demo line {k} has no stock rows on the demo path")
        listed_at = sorted({e["level"] for e in lists.get(k, []) if e.get("match") == "exact"})
        if sorted(line.get("listedAt", [])) != listed_at:
            rep.err("R7", f"demo line {k}: demo_cases says listedAt {line.get('listedAt')} but free_lists says {listed_at}")
        for oid in path_outlets:
            o, c = outlook_of(evidence.get((oid, k), []))
            outlooks.add(o)
            confs.add(c)
    for o in ("recently_in", "recently_out", "mixed", "unknown"):
        if o not in outlooks:
            rep.err("R7", f"outlook {o!r} never appears on the demo path")
    for c in ("VERIFIED", "ESTIMATED", "UNKNOWN"):
        if c not in confs:
            rep.err("R7", f"freshness {c!r} never appears on the demo path")

    # ---- R8: demo NSQ rows ---------------------------------------------------------------------------------
    fictional = fictional_manufacturers()
    real_names = " ".join(p.get("n", "").lower() for p in products.values())
    for f in sorted(fictional):
        first = f.split()[0].lower()
        if len(first) > 4 and re.search(rf"\b{re.escape(first)}\b", real_names):
            rep.err("R8", f"fictional manufacturer {f!r} shares a word with a real product name ({first!r})")
    for nsq_path in (root / "data" / "demo" / "nsq_demo.json", pub / "nsq.json"):
        if not nsq_path.exists():
            continue
        nsq = load(nsq_path, rep, "R8") or {}
        for i, r in enumerate(nsq.get("rows", [])):
            if r.get("demo") is True and r.get("manufacturer") not in fictional:
                rep.err("R8", f"{nsq_path.name} row {i}: demo row with manufacturer {r.get('manufacturer')!r} not on the fictional list")
            if r.get("demo") is not True and r.get("manufacturer") in fictional:
                rep.err("R8", f"{nsq_path.name} row {i}: fictional manufacturer {r.get('manufacturer')!r} must be demo: true")
            if not r.get("sourceUrl"):
                rep.err("R8", f"{nsq_path.name} row {i}: no sourceUrl")

    # ---- R10: size budget ----------------------------------------------------------------------------------
    total = sum(len(gzip.compress(p.read_bytes(), 9, mtime=0)) for p in pub.iterdir() if p.is_file())
    if total > GZIP_BUDGET:
        rep.err("R10", f"public/data gzipped is {total / 1048576:.2f} MB > 3.5 MB")
    big = [p.name for p in pub.iterdir() if p.is_file() and p.stat().st_size > 5 * 1024 * 1024]
    if big:
        rep.err("R10", f"files over the 5 MB repo limit: {big}")
    rep.total_gzip = total  # type: ignore[attr-defined]
    rep.outlooks, rep.confs = outlooks, confs  # type: ignore[attr-defined]
    return rep


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=str(HERE.parents[1]), help="repo root (default: this repo)")
    ap.add_argument("-q", "--quiet", action="store_true", help="no warnings")
    a = ap.parse_args()
    rep = validate(pathlib.Path(a.root))
    if sys.stdout.encoding and sys.stdout.encoding.lower() not in ("utf-8", "utf8"):
        sys.stdout.reconfigure(errors="replace")  # type: ignore[attr-defined]
    if not a.quiet:
        for w in rep.warnings:
            print("warning", w)
    if rep.errors:
        print(f"\ndata:validate FAILED: {len(rep.errors)} problem(s)")
        shown = rep.errors[:200]
        for e in shown:
            print("  -", e)
        if len(rep.errors) > len(shown):
            print(f"  ... and {len(rep.errors) - len(shown)} more")
        return 1
    print(f"data:validate OK (10 rules of PLAN 5.6; gzipped bundle {rep.total_gzip / 1048576:.2f} MB; "  # type: ignore[attr-defined]
          f"demo path outlooks {sorted(rep.outlooks)}, freshness {sorted(rep.confs)})")  # type: ignore[attr-defined]
    return 0


if __name__ == "__main__":
    sys.exit(main())
