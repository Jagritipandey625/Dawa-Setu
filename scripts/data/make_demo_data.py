"""Generate realistic, clearly-labelled DEMO data (issue #14 + the CSV part of #36; PLAN §5.0, §5.4).

Real data is used wherever it exists; this script only fills what does not exist publicly. It never edits
collected files. Fixed seed -> byte-identical output on every run.

Inputs (real):  data/mvp/products.json.gz, data/mvp/compositions.json, data/mvp/safety.json,
                data/clean/nlem2022_split.csv, public/data/outlets.json (build_outlets.py),
                public/data/free_lists.json if it exists (#10), else an interim NLEM-level lookup (below).
Outputs (demo): public/data/stock.demo.json      D1 govt counter + D2 Kendra + D3 private stock (compact rows)
                public/data/radar.seed.json      D5 anonymous patient-tap history (14 days)
                data/demo/sheets/*.csv           D4 three sample outlet inventory sheets (field template columns)
                data/demo/nsq_demo.json          D6 two demo NSQ entries (fictional manufacturers)
                data/demo/demo_cases.json        the scripted demo path (#30 / #47): what each line should show
                data/demo/DEMO_DATA_SUMMARY.md   counts and distributions, for the PR and the judges

Realism rules and the public fact behind each (PLAN §5.4):
  D1 Govt counter stock, per facility x free-list key: average in-stock share by level PHC 0.60 / CHC 0.70 / DH 0.80 /
     MC 0.85 (calibrated) (CAG 8/2024: in Lucknow's PHCs 7-10 of 20 sampled drugs were never available). 15% of keys are in a
     district-wide shortage (x0.35) so stock-outs cluster. Updated by counter taps, mostly during OPD hours.
  D2 Kendra stock: the PMBI stocking mandate (200 commonly used medicines). Popularity = number of brands on the
     market for that composition (real, from our product list). Top-200 JA compositions ~90% in stock, others ~55%,
     carried by half of the Kendras. ~10% of Kendras have not updated recently (stale -> UNKNOWN).
  D3 Private stock: common compositions ~95% in stock; mostly patient reports; many rows missing (stores rarely report).
  D4 Sheets use the columns of data/field/pharmacy_stock_template.xlsx (our field kit) + a leading medicine_id
     (our product id, PLAN §7.5). Real product names and MRPs; batch numbers in common Indian formats; expiry
     6-30 months ahead; staff by role only.
  D5 Taps: OPD hours 08:00-14:00 (peak 10-12), Monday peak, Sunday near zero; patients at bigger hospitals tap
     more; "Not given" is likely where D1 says out of stock; 5 hotspots (a key short at 2-3 nearby facilities).
  D6 NSQ demo rows copy the CDSCO alert columns; manufacturers are FICTIONAL (never a real company).
"""
from __future__ import annotations

import collections
import csv
import datetime as dt
import gzip
import json
import math
import pathlib
import random
import string

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEED = 20261208
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
ANCHOR = dt.datetime(2026, 12, 9, 13, 0, tzinfo=IST)  # demo time; --anchor changes it. Bundle ages are relative
SHEET_DATE = ANCHOR.date()                              # (the app re-anchors at load); sheet times are absolute.

DEMO_FACILITY = "govt_osm_way_212503396"   # Balrampur Hospital (DH), real, with a real on-campus Kendra
CAMPUS_KENDRA = "ja_PMBJK03980"            # PMBI address: "BALRAMPUR DISTRICT HOSPITAL"

# The scripted demo path (#30). Brand = what the (synthetic) doctor writes. States are what the demo must show.
DEMO_LINES = [
    {"key": "metformin_hcl:500:mg|tablet|SR", "brand": "Glycomet 500 SR Tablet",
     "story": "SR != IR catch: only SR alternatives; NLEM lists metformin 500 IR, not SR -> not on the free list",
     "counter": None, "campus": ("in_stock", 3.0, "outlet_sheet")},
    {"key": "amlodipine_besilate:5:mg|tablet|IR", "brand": "Amlopres 5 Tablet",
     "story": "listed free (NLEM P) -> counter slip; counter 'Available'",
     "counter": ("in_stock", 2.0, "counter_tap"), "campus": ("in_stock", 4.0, "outlet_sheet")},
    {"key": "telmisartan:40:mg|tablet|IR", "brand": "Telma 40 Tablet",
     "story": "listed free but counter 'Reported out' -> Not given -> campus Kendra; radar hotspot",
     "counter": ("out_of_stock", 3.0, "counter_tap"), "campus": ("in_stock", 4.0, "outlet_sheet")},
    {"key": "atorvastatin_calcium:10:mg|tablet|IR", "brand": "Lipvas 10 Tablet",
     "story": "listed free, counter mixed reports; campus Kendra out -> nearby Kendra 'Possibly available'; "
              "a counter tap on phone B turns it into 'Available'",
     "counter": ("out_of_stock", 30.0, "counter_tap"), "campus": ("out_of_stock", 4.0, "outlet_sheet"),
     "nearby": ("in_stock", 30.0, "counter_tap")},
    {"key": "levothyroxine_sodium:50:mcg|tablet|IR", "brand": "Thyronorm 50mcg Tablet",
     "story": "do-not-substitute -> hard stop, no alternatives", "counter": None, "campus": None},
    {"key": "pantoprazole_sodium:40:mg|tablet|DR", "brand": None,
     "story": "optional 6th line: tablet not on NLEM (only the injection is) -> straight to Jan Aushadhi",
     "counter": None, "campus": ("in_stock", 4.0, "outlet_sheet")},
]

# D6: fictional manufacturers. Checked 2026-12-08: no such company in our 37,704-product list or in a web search
# ("Neelgiri ..." was dropped: too close to an existing "Nillgiri" brand).
NSQ_DEMO = [
    {"product": "Paracetamol Tablets IP 500 mg", "batchNo": "KFP25B114", "manufacturer": "Kesarbagh Formulations Pvt. Ltd.",
     "mfgDate": "02/2026", "expDate": "01/2028", "reason": "Dissolution", "lab": None, "category": "NSQ"},
    {"product": "Amoxycillin Capsules IP 500 mg", "batchNo": "CHL2604A", "manufacturer": "Charbagh Healthline Labs",
     "mfgDate": "04/2026", "expDate": "03/2028", "reason": "Assay", "lab": None, "category": "NSQ"},
]
DEMO_STRIPS = [  # printed mock strips (#47): A matches a demo NSQ row, B matches nothing
    {"strip": "A", "product": "Paracetamol Tablets IP 500 mg", "batchNo": "KFP25B114",
     "manufacturer": "Kesarbagh Formulations Pvt. Ltd.", "expect": "flagged"},
    {"strip": "B", "product": "Cetirizine Tablets IP 10 mg", "batchNo": "SRL25K031",
     "manufacturer": "Saryu Remedies Lucknow", "expect": "no_match"},
]

LEVEL_SHARE = {"PHC": 0.60, "CHC": 0.70, "DH": 0.80, "MC": 0.85}  # target average in-stock share (PLAN §5.4 D1)
SHORT_SHARE, SHORT_FACTOR = 0.15, 0.35   # 15% of keys in a district-wide shortage, stock odds x0.35 there
RUN_RANGE = (0.92, 1.06)                 # facility-to-facility spread
LEVEL_TAP_WEIGHT = {"MC": 30, "DH": 12, "CHC": 3, "PHC": 1}
NLEM_TO_LEVELS = {"P": {"PHC", "CHC", "DH", "MC"}, "S": {"CHC", "DH", "MC"}, "T": {"MC"}}
SHEET_HEADER = ["medicine_id", "checked_at (YYYY-MM-DD HH:MM)", "outlet_id", "outlet_name", "product_name_on_pack",
                "composition_on_pack", "dosage_form", "release_type", "pack_size", "pack_unit", "mrp_on_pack_inr",
                "selling_price_inr", "stock_status", "quantity_units", "expiry_month_year (MM/YYYY)", "checked_how",
                "checked_by_role", "notes"]


def r1(x: float) -> float:
    return round(x, 1)


class Gen:
    def __init__(self) -> None:
        self.rng = random.Random(SEED)
        prod = json.load(gzip.open(ROOT / "data/mvp/products.json.gz", "rt", encoding="utf-8"))["products"]
        self.products = {p["id"]: p for p in prod}
        self.by_key: dict[str, list[dict]] = collections.defaultdict(list)
        for p in prod:
            self.by_key[p["composition_key"]].append(p)
        self.comps = json.loads((ROOT / "data/mvp/compositions.json").read_text(encoding="utf-8"))
        dns = json.loads((ROOT / "data/mvp/safety.json").read_text(encoding="utf-8"))["do_not_substitute"]
        self.dns_salts = {d["salt_id"] for d in dns}
        self.outlets = json.loads((ROOT / "public/data/outlets.json").read_text(encoding="utf-8"))["outlets"]
        self.out_by_id = {o["id"]: o for o in self.outlets}
        self.brand_count = {k: sum(1 for p in self.by_key[k] if p["product_type"] == "brand") for k in self.comps}
        self.levels_of, self.level_source = self.free_list_levels()
        self.stock: dict[tuple[str, str], tuple[int, float | None, str]] = {}

    # ---- free list per level -------------------------------------------------------------------------
    def free_list_levels(self) -> tuple[dict[str, set[str]], str]:
        fl = ROOT / "public/data/free_lists.json"
        if fl.exists():  # issue #10 output wins
            data = json.loads(fl.read_text(encoding="utf-8"))["lists"]
            out = {k: {e["level"] for e in v if e.get("match") == "exact"} for k, v in data.items()}
            return {k: v for k, v in out.items() if v}, "public/data/free_lists.json (#10)"
        # Interim until #10: exact match of (base molecule, strength, unit) + form + release against NLEM 2022 rows.
        idx: dict[tuple, set[str]] = collections.defaultdict(set)
        for n in csv.DictReader((ROOT / "data/clean/nlem2022_split.csv").open(encoding="utf-8")):
            comp = []
            for c in n["components"].split(" + "):
                parts = c.split(":")
                try:
                    comp.append((parts[0].strip().lower(), float(parts[1]), parts[2].strip().lower()))
                except (IndexError, ValueError):
                    comp = []
                    break
            if comp:
                levels = set().union(*(NLEM_TO_LEVELS[x] for x in n["levels"].split(",") if x in NLEM_TO_LEVELS))
                idx[(tuple(sorted(comp)), n["dosage_form"], n["release_type"])] |= levels
        out = {}
        for k, v in self.comps.items():
            if not v["has_nlem"]:
                continue
            p = self.by_key[k][0]
            comp = tuple(sorted((c["base_molecule"].lower(), float(c["strength_value"]), c["strength_unit"].lower())
                                for c in p["components"]))
            out[k] = idx.get((comp, p["dosage_form"], p["release_type"])) or {"CHC", "DH", "MC"}
        return out, "interim NLEM 2022 level lookup in make_demo_data.py (replace with #10 free_lists.json)"

    # ---- helpers ---------------------------------------------------------------------------------------
    def age(self, kind: str) -> float | None:
        x = self.rng.random()
        if kind == "govt":
            if x < 0.70: return r1(self.rng.uniform(0.5, 10))
            if x < 0.90: return r1(self.rng.uniform(12, 60))
            if x < 0.97: return r1(self.rng.uniform(72, 200))
            return None
        if kind == "ja":
            if x < 0.60: return r1(self.rng.uniform(1, 12))
            if x < 0.85: return r1(self.rng.uniform(12, 48))
            if x < 0.95: return r1(self.rng.uniform(48, 72))
            return None
        if x < 0.45: return r1(self.rng.uniform(3, 30))  # private: patient reports
        if x < 0.80: return r1(self.rng.uniform(30, 72))
        return None

    def dist_km(self, a: dict, b: dict) -> float:
        p = math.pi / 180
        h = (math.sin((b["lat"] - a["lat"]) * p / 2) ** 2 + math.cos(a["lat"] * p) * math.cos(b["lat"] * p)
             * math.sin((b["lng"] - a["lng"]) * p / 2) ** 2)
        return 12742 * math.asin(math.sqrt(h))

    def ja_product(self, key: str) -> dict | None:
        return next((p for p in self.by_key[key] if p["product_type"] == "jan_aushadhi"), None)

    def is_dns(self, key: str) -> bool:
        return any(c.split(":")[0] in self.dns_salts for c in key.split("|")[0].split("+"))

    # ---- D1 / D2 / D3 ----------------------------------------------------------------------------------
    def make_stock(self) -> None:
        keys_sorted = sorted(self.comps)
        short = {k for k in keys_sorted if self.rng.random() < SHORT_SHARE}  # district-wide shortages (clustered)
        # Calibrate so the level's AVERAGE in-stock share hits LEVEL_SHARE while shortages and facility quality
        # still spread it: base x E[run] x E[shortage factor] = target.
        mean_mult = (1 - SHORT_SHARE) + SHORT_SHARE * SHORT_FACTOR
        mean_run = sum(RUN_RANGE) / 2
        for o in self.outlets:
            if o["kind"] != "govt":
                continue
            run = self.rng.uniform(*RUN_RANGE)  # some facilities are better run than others
            base = LEVEL_SHARE[o["level"]] / (mean_run * mean_mult)
            for k in sorted(self.levels_of):
                if o["level"] not in self.levels_of[k]:
                    continue
                p = base * run * (SHORT_FACTOR if k in short else 1.0)
                self.stock[(o["id"], k)] = (int(self.rng.random() < min(p, 0.98)), self.age("govt"), "counter_tap")
        self.calibrate_govt(short)

        ja_keys = sorted(k for k, v in self.comps.items() if v["has_jan_aushadhi"])
        top = set(sorted(ja_keys, key=lambda k: (-self.brand_count[k], k))[:200])
        for o in self.outlets:
            if o["kind"] != "ja":
                continue
            stale = self.rng.random() < 0.10
            for k in ja_keys:
                carried = k in top or self.rng.random() < 0.5
                if not carried:
                    continue
                share = 0.90 if k in top else 0.55
                age = (r1(self.rng.uniform(80, 400)) if self.rng.random() < 0.7 else None) if stale else self.age("ja")
                src = "counter_tap" if self.rng.random() < 0.85 else "patient_report"
                self.stock[(o["id"], k)] = (int(self.rng.random() < share), age, src)

        common = sorted((k for k in keys_sorted if self.brand_count[k] >= 20), key=lambda k: (-self.brand_count[k], k))[:300]
        for o in self.outlets:
            if o["kind"] != "private":
                continue
            for k in common:
                if self.rng.random() < 0.35:
                    continue  # no report at all for this store and medicine
                src = "patient_report" if self.rng.random() < 0.8 else "counter_tap"
                self.stock[(o["id"], k)] = (int(self.rng.random() < 0.95), self.age("private"), src)

    def calibrate_govt(self, short: set[str]) -> None:
        """Hit LEVEL_SHARE exactly per level (sampling noise in a ~100-key list is several points). Only rows
        outside the district-wide shortages are flipped, so stock-outs stay clustered."""
        level = {o["id"]: o["level"] for o in self.outlets if o["kind"] == "govt"}
        for lv, target in LEVEL_SHARE.items():
            rows = sorted(r for r in self.stock if r[0] in level and level[r[0]] == lv)
            need = round(target * len(rows)) - sum(self.stock[r][0] for r in rows)
            want = 0 if need > 0 else 1  # flip out->in when below target, in->out when above
            pool = [r for r in rows if self.stock[r][0] == want and r[1] not in short]
            for r in self.rng.sample(pool, min(abs(need), len(pool))):
                s, a, v = self.stock[r]
                self.stock[r] = (1 - s, a, v)

    def apply_demo_states(self) -> str:
        fac = self.out_by_id[DEMO_FACILITY]
        kendras = sorted((o for o in self.outlets if o["kind"] == "ja" and o["id"] != CAMPUS_KENDRA
                          and o["locationAccuracyKm"] <= 1.5), key=lambda o: self.dist_km(fac, o))
        nearby = kendras[0]["id"]
        for line in DEMO_LINES:
            k = line["key"]
            for slot, oid in (("counter", DEMO_FACILITY), ("campus", CAMPUS_KENDRA), ("nearby", nearby)):
                st = line.get(slot)
                if st:
                    self.stock[(oid, k)] = (int(st[0] == "in_stock"), st[1], "counter_tap" if st[2] == "outlet_sheet" else st[2])
        return nearby

    # ---- D5 radar seed ---------------------------------------------------------------------------------
    def make_radar(self) -> tuple[list[dict], list[dict]]:
        govt = [o for o in self.outlets if o["kind"] == "govt"]
        weights = [LEVEL_TAP_WEIGHT[o["level"]] for o in govt]
        listed = {o["id"]: sorted(k for k in self.levels_of if o["level"] in self.levels_of[k]) for o in govt}
        taps = []

        def tap_time(day_back: int) -> dt.datetime:
            hour = self.rng.choices(range(8, 14), weights=[1, 2, 3, 3, 2, 1])[0]
            day = (ANCHOR - dt.timedelta(days=day_back)).replace(hour=hour, minute=self.rng.randrange(60))
            return day

        day_w = []
        for d in range(14):
            wd = (ANCHOR - dt.timedelta(days=d)).weekday()
            day_w.append(1.4 if wd == 0 else 0.15 if wd == 6 else 1.0)
        while len(taps) < 1350:
            d = self.rng.choices(range(14), weights=day_w)[0]
            t = tap_time(d)
            if t > ANCHOR:
                continue
            o = self.rng.choices(govt, weights=weights)[0]
            ks = listed[o["id"]]
            k = self.rng.choices(ks, weights=[1 + self.brand_count[x] for x in ks])[0]
            in_stock = self.stock.get((o["id"], k), (1,))[0]
            not_given = self.rng.random() < (0.15 if in_stock else 0.85)
            taps.append((o["id"], k, "not_given" if not_given else "got", t))

        # hotspots: one key short at 2-3 neighbouring facilities for several days (+ the demo hotspot)
        hotspots = []
        big = [o for o in govt if o["level"] in ("DH", "MC", "CHC")]
        demo_fac = self.out_by_id[DEMO_FACILITY]
        hotspot_specs = [(demo_fac, "telmisartan:40:mg|tablet|IR")]
        for _ in range(4):
            o = self.rng.choice(big)
            k = self.rng.choice([x for x in listed[o["id"]] if self.brand_count[x] > 50])
            hotspot_specs.append((o, k))
        for o, k in hotspot_specs:
            near = sorted((g for g in govt if k in listed[g["id"]]), key=lambda g: self.dist_km(o, g))[:3]
            days = self.rng.randint(3, 6)
            for g in near:
                if g["id"] != DEMO_FACILITY or k != "telmisartan:40:mg|tablet|IR":
                    self.stock[(g["id"], k)] = (0, r1(self.rng.uniform(2, 20)), "counter_tap")
                for _ in range(self.rng.randint(8, 16)):
                    t = tap_time(self.rng.randrange(days))
                    if t <= ANCHOR:
                        taps.append((g["id"], k, "not_given" if self.rng.random() < 0.9 else "got", t))
            hotspots.append({"key": k, "facilities": [g["name"] for g in near], "days": days})
        # demo: "counter mixed reports" for atorvastatin at the demo facility: two "Got it" taps today and one
        # "Not given" this morning, on top of the counter's old "out" -> the confidence engine says mixed (validator
        # R7 needs all four outlooks on the demo path; with only the two "Got it" taps it read recently_in).
        for h in (10, 11):
            taps.append((DEMO_FACILITY, "atorvastatin_calcium:10:mg|tablet|IR", "got", ANCHOR.replace(hour=h, minute=20)))
        taps.append((DEMO_FACILITY, "atorvastatin_calcium:10:mg|tablet|IR", "not_given", ANCHOR.replace(hour=9, minute=20)))

        taps.sort(key=lambda x: (x[3], x[0], x[1]))
        rows = [{"facilityId": f, "key": k, "status": s, "ageHours": r1((ANCHOR - t).total_seconds() / 3600),
                 "source": "patient_tap"} for f, k, s, t in taps]
        return rows, hotspots

    # ---- D4 sheets -------------------------------------------------------------------------------------
    def batch_no(self, prefix: str) -> str:
        style = self.rng.randrange(3)
        yy = self.rng.choice(["25", "26"])
        if style == 0:
            return f"{prefix[:3].upper()}{yy}{self.rng.choice('ABCDEFGHJK')}{self.rng.randrange(10, 999):03d}"
        if style == 1:
            return f"{self.rng.choice(string.ascii_uppercase)}{self.rng.randrange(1, 9)}{self.rng.choice('ABCDEFGHJKLM')}{self.rng.randrange(100, 9999):04d}"
        return f"{yy}{self.rng.randrange(1, 12):02d}{self.rng.randrange(100, 999)}"

    def expiry(self) -> str:
        m = SHEET_DATE.month + self.rng.randint(6, 30)
        return f"{(m - 1) % 12 + 1:02d}/{SHEET_DATE.year + (m - 1) // 12}"

    @staticmethod
    def comp_text(p: dict) -> str:
        return " + ".join(f"{c['salt_name'].split(' (')[0]} {c['strength_value']:g} {c['strength_unit']}" for c in p["components"])

    def checked_at(self, fresh: bool, age_h: float | None = None) -> str:
        if age_h is not None:  # demo rows: exactly the age the demo script needs (relative to ANCHOR)
            return (ANCHOR - dt.timedelta(hours=age_h)).strftime("%Y-%m-%d %H:%M")
        if fresh:
            t = dt.datetime.combine(SHEET_DATE, dt.time(8, 40)) + dt.timedelta(minutes=self.rng.randrange(45))
        else:
            t = dt.datetime.combine(SHEET_DATE - dt.timedelta(days=self.rng.randint(1, 4)), dt.time(9, 0)) \
                + dt.timedelta(minutes=self.rng.randrange(480))
        return t.strftime("%Y-%m-%d %H:%M")

    def sheet_row(self, outlet: dict, p: dict, status: str, qty: int, how: str, role: str, name: str,
                  mrp: str, price: str, notes: str, fresh: bool, age_h: float | None = None) -> list:
        return [p["id"], self.checked_at(fresh, age_h), outlet["id"], outlet["name"], name, self.comp_text(p),
                p["dosage_form"], p["release_type"], p["pack_size"] or "", p["pack_unit"] or "", mrp, price, status,
                qty, self.expiry(), how, role, notes]

    def make_sheets(self) -> dict[str, int]:
        out_dir = ROOT / "data/demo/sheets"
        out_dir.mkdir(parents=True, exist_ok=True)
        demo_keys = [d["key"] for d in DEMO_LINES]
        counts = {}

        def write(name: str, rows: list[list]) -> None:
            with (out_dir / name).open("w", encoding="utf-8", newline="") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow(SHEET_HEADER)
                w.writerows(rows)
            counts[name] = len(rows)

        # 1) the on-campus Jan Aushadhi Kendra (JA products, sold at MRP)
        kendra = self.out_by_id[CAMPUS_KENDRA]
        ja_keys = [k for (oid, k) in self.stock if oid == CAMPUS_KENDRA]
        ja_keys = demo_keys + sorted((k for k in ja_keys if k not in demo_keys), key=lambda k: (-self.brand_count[k], k))
        rows = []
        for k in ja_keys[:130]:
            p = self.ja_product(k)
            if not p or p["mrp"] is None:
                continue
            ins = self.stock.get((CAMPUS_KENDRA, k), (1,))[0]
            demo = next((d for d in DEMO_LINES if d["key"] == k), None)
            if demo and demo["campus"]:
                ins = int(demo["campus"][0] == "in_stock")
            packs = self.rng.choice([0, 1, 2]) if not ins else self.rng.randint(3, 60)
            qty = packs * (p["pack_size"] or 10) if ins else 0
            status = "OUT" if qty == 0 else ("LOW" if packs < 5 else "IN_STOCK")
            rows.append(self.sheet_row(kendra, p, status, qty, "billing_export", "Pharmacist", p["name"],
                                       f"{p['mrp']:.2f}", f"{p['mrp']:.2f}", "", fresh=self.rng.random() < 0.85,
                                       age_h=demo["campus"][1] if demo and demo["campus"] else None))
        write("ja_kendra_balrampur_campus.csv", rows)

        # 2) the government dispensing counter (DDC) of the demo facility: free generics, no price
        fac = self.out_by_id[DEMO_FACILITY]
        listed = sorted((k for k in self.levels_of if fac["level"] in self.levels_of[k]),
                        key=lambda k: (k not in demo_keys, -self.brand_count[k], k))
        rows = []
        for k in listed[:110]:
            p = self.ja_product(k) or self.by_key[k][0]
            ins = self.stock.get((DEMO_FACILITY, k), (1,))[0]
            demo = next((d for d in DEMO_LINES if d["key"] == k and d["counter"]), None)
            qty = self.rng.randrange(5, 200) * 10 if ins else 0
            status = "OUT" if not ins else ("LOW" if qty < 300 else "IN_STOCK")
            generic = f"{self.comp_text(p)} {p['dosage_form']}" + ("" if p["release_type"] == "IR" else f" {p['release_type']}")
            rows.append(self.sheet_row(fac, p, status, qty, "counted_on_shelf", "Pharmacist (DDC)", generic,
                                       "", "", "free at OPD counter", fresh=self.rng.random() < 0.8,
                                       age_h=demo["counter"][1] if demo else None))
        write("hospital_ddc_balrampur.csv", rows)

        # 3) the nearest real private pharmacy: branded products, small discount on MRP
        store = min((o for o in self.outlets if o["kind"] == "private"), key=lambda o: self.dist_km(fac, o))
        keys = sorted((k for (oid, k) in self.stock if oid == store["id"]), key=lambda k: (-self.brand_count[k], k))
        keys = [k for k in demo_keys if k not in keys and self.brand_count.get(k)] + keys
        rows = []
        for k in keys[:100]:
            brands = [p for p in self.by_key[k] if p["product_type"] == "brand" and p["mrp"]]
            if not brands:
                continue
            demo = next((d for d in DEMO_LINES if d["key"] == k and d["brand"]), None)
            p = next((b for b in brands if demo and b["name"] == demo["brand"]), None) or self.rng.choice(brands[:15])
            ins = self.stock.get((store["id"], k), (1,))[0]
            packs = self.rng.randint(2, 25) if ins else 0
            price = round(p["mrp"] * self.rng.uniform(0.82, 1.0) * 2) / 2
            rows.append(self.sheet_row(store, p, "IN_STOCK" if packs else "OUT", packs * (p["pack_size"] or 10),
                                       "billing_export", "Shop owner", p["name"], f"{p['mrp']:.2f}", f"{price:.2f}",
                                       "", fresh=self.rng.random() < 0.7))
        write("private_store_nearest.csv", rows)
        self.sheet_outlets = {"ja": kendra["id"], "ddc": fac["id"], "private": store["id"]}
        return counts

    # ---- outputs ---------------------------------------------------------------------------------------
    def write_stock(self) -> dict:
        oids = sorted({o for o, _ in self.stock})
        keys = sorted({k for _, k in self.stock})
        oi, ki = {o: i for i, o in enumerate(oids)}, {k: i for i, k in enumerate(keys)}
        src = ["counter_tap", "outlet_sheet", "patient_report"]
        rows = [[oi[o], ki[k], s, a, src.index(v)] for (o, k), (s, a, v) in sorted(self.stock.items())]
        doc = {"schemaVersion": 1, "kind": "demo", "_demo": True, "seed": SEED, "dataSource": "simulated",
               "note": "DEMO stock generated by scripts/data/make_demo_data.py (PLAN §5.4 D1-D3). Not real stock.",
               "row": "[outletIndex, keyIndex, inStock(1|0), ageHours|null, sourceIndex]",
               "outlets": oids, "keys": keys, "sources": src, "rows": rows}
        (ROOT / "public/data/stock.demo.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8", newline="\n")
        return {"rows": len(rows), "outlets": len(oids), "keys": len(keys)}

    def run(self) -> None:
        self.make_stock()
        nearby = self.apply_demo_states()
        radar, hotspots = self.make_radar()
        sheet_counts = self.make_sheets()
        stock_info = self.write_stock()
        (ROOT / "public/data/radar.seed.json").write_text(json.dumps(
            {"schemaVersion": 1, "kind": "demo", "_demo": True, "seed": SEED,
             "note": "DEMO anonymous patient taps (PLAN §5.4 D5). ageHours is relative to app load time.",
             "signals": radar}, separators=(",", ":")), encoding="utf-8", newline="\n")
        demo_dir = ROOT / "data/demo"
        months = "2026-10"
        nsq = [dict(r, alertMonth=months, sourceUrl="demo", demo=True) for r in NSQ_DEMO]
        (demo_dir / "nsq_demo.json").write_text(json.dumps(
            {"kind": "demo", "note": "Fictional manufacturers only (PLAN §5.0 rule 4). Merged into nsq.json by #42.",
             "rows": nsq, "strips": DEMO_STRIPS}, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
        cases = {"facility": DEMO_FACILITY, "facilityName": self.out_by_id[DEMO_FACILITY]["name"],
                 "campusKendra": CAMPUS_KENDRA, "nearbyKendra": nearby,
                 "sheetOutlets": self.sheet_outlets, "lines": []}
        for d in DEMO_LINES:
            brand = next((p for p in self.by_key[d["key"]] if p["name"] == d["brand"]), None) if d["brand"] else None
            cases["lines"].append({"key": d["key"], "brand": d["brand"], "brandProductId": brand and brand["id"],
                                   "jaProductId": (self.ja_product(d["key"]) or {}).get("id"),
                                   "listedAt": sorted(self.levels_of.get(d["key"], [])), "dns": self.is_dns(d["key"]),
                                   "story": d["story"]})
        (demo_dir / "demo_cases.json").write_text(json.dumps(cases, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
        self.summary(stock_info, radar, hotspots, sheet_counts, cases)

    def summary(self, stock_info: dict, radar: list, hotspots: list, sheets: dict, cases: dict) -> None:
        kinds = {o["id"]: o for o in self.outlets}
        by = collections.defaultdict(lambda: [0, 0])
        ages = collections.Counter()
        for (o, k), (s, a, v) in self.stock.items():
            g = kinds[o]["kind"] if kinds[o]["kind"] != "govt" else f"govt {kinds[o]['level']}"
            by[g][0] += 1
            by[g][1] += s
            ages["no timestamp" if a is None else "<=12 h" if a <= 12 else "12-72 h" if a <= 72 else ">72 h"] += 1
        ng = sum(1 for r in radar if r["status"] == "not_given")
        lines = ["# Demo data summary (generated — do not edit by hand)", "",
                 f"Generated by `scripts/data/make_demo_data.py`, seed {SEED}. Everything here is **demo data** "
                 "(PLAN §5.0); it is tagged in the files and labelled \"Demo\" in the app.", "",
                 f"Free-list levels from: {self.level_source}.", "",
                 "## D1–D3 stock (`public/data/stock.demo.json`)",
                 f"{stock_info['rows']} rows, {stock_info['outlets']} outlets, {stock_info['keys']} compositions.", "",
                 "| Outlet group | Rows | In stock |", "|---|---|---|"]
        for g in sorted(by):
            lines.append(f"| {g} | {by[g][0]} | {by[g][1] / by[g][0]:.0%} |")
        lines += ["", "Freshness mix (at app load): " + ", ".join(f"{k}: {v}" for k, v in sorted(ages.items())), "",
                  "## D5 patient taps (`public/data/radar.seed.json`)",
                  f"{len(radar)} taps over 14 days; Not given {ng / len(radar):.0%}.", "", "Hotspots:"]
        for h in hotspots:
            lines.append(f"- `{h['key']}` at {', '.join(h['facilities'])} ({h['days']} days)")
        lines += ["", "## D4 sample outlet sheets (`data/demo/sheets/`)"]
        lines += [f"- `{n}`: {c} rows" for n, c in sheets.items()]
        lines += ["", "## Demo path (`data/demo/demo_cases.json`)", f"Facility: {cases['facilityName']} "
                  f"(campus Kendra `{cases['campusKendra']}`, nearby Kendra `{cases['nearbyKendra']}`).", ""]
        for c in cases["lines"]:
            lines.append(f"- `{c['key']}` — {c['brand'] or '(no brand line)'} — listed at {c['listedAt'] or 'none'}"
                         f"{' — DNS' if c['dns'] else ''}: {next(d['story'] for d in DEMO_LINES if d['key'] == c['key'])}")
        lines += ["", "## D6 demo NSQ entries (`data/demo/nsq_demo.json`)",
                  "Two rows with fictional manufacturers; strip A matches one, strip B matches nothing.", ""]
        (ROOT / "data/demo/DEMO_DATA_SUMMARY.md").write_text("\n".join(lines), encoding="utf-8", newline="\n")
        print("\n".join(lines))


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(description="Generate realistic, clearly-labelled demo data (PLAN §5.4).")
    ap.add_argument("--anchor", default=ANCHOR.strftime("%Y-%m-%d %H:%M"),
                    help="demo time (IST) the sample sheets' times are written for, e.g. '2026-12-09 15:30'. "
                         "Re-run with the real demo slot so the sheet rows are 'this morning'.")
    a = ap.parse_args()
    ANCHOR = dt.datetime.strptime(a.anchor, "%Y-%m-%d %H:%M").replace(tzinfo=IST)
    SHEET_DATE = ANCHOR.date()
    Gen().run()
