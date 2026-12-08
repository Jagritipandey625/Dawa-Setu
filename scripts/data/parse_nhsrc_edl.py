"""Parse the NHSRC "Facility-wise Essential Drug List based on NLEM 2015" (issue #29; PLAN §5.2).

Reads   data/raw/nhsrc_facility_wise_edl.pdf  (46 pp; sections Sub Centre, Primary Health Centre, Community Health
                                               Centre, District Hospital)
Writes  data/clean/nhsrc_facility_edl.csv     one row per (level, drug, dosage line), with the same parsed columns as
                                               data/clean/nlem2022_split.csv (components, dosage_form, release_type,
                                               parse_status) plus `align` (how sure the row/name pairing is)

Needs `pdftotext` (poppler) on PATH; stdlib otherwise. Not part of `npm run data:build` (the CSV is committed, like the
other parsed sources); re-run by hand: python scripts/data/parse_nhsrc_edl.py

The tables are messy: the drug name sits in a merged cell, vertically centred across its dosage lines, and serial
numbers drift. With `pdftotext -layout` we read three columns per line (name | NLEM level codes | dosage) and pair
each dosage line with the NEAREST name line on the same page (by line distance). A tie between two names, or a name
more than MAX_GAP lines away, is recorded with align = 'ambiguous' / 'far' and never used for a listing.
build_free_lists.py then keeps only rows that resolve to one of our exact composition keys (and cross-checks them).
"""
from __future__ import annotations

import csv
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PDF = ROOT / "data/raw/nhsrc_facility_wise_edl.pdf"
OUT = ROOT / "data/clean/nhsrc_facility_edl.csv"
TXT = ROOT / "tmp/nhsrc_facility_wise_edl.txt"

sys.path.insert(0, str(ROOT / "data/scripts"))
sys.path.insert(0, str(HERE))
from names import STR, comp_str, parse  # noqa: E402
from build_free_lists import resolve_salt  # noqa: E402

LEVEL_HEADINGS = {"sub centre": "SC", "primary health centre": "PHC", "community health centre": "CHC",
                  "sub district hospital": "SDH", "district hospital": "DH"}
LEVEL_TOKEN = re.compile(r"^[PST](?:\s*,\s*[PST])*$")
SERIAL = re.compile(r"^\d+\.?$")
FORM_START = re.compile(
    r"^(tab(?:let)?s?|cap(?:sule)?s?|injection|inj\.?|powder for injection|oral liquid|oral suspension|syrup|"
    r"suspension|drops?|eye drops?|ear drops?|cream|ointment|gel|lotion|suppository|inhalation|solution|"
    r"effervescent|dispersible|enteric|topical|lozenges?|pessary|spray|paint|infusion|nasal|respirator|"
    r"dry syrup|chewable|granules?|sachet|mouth ?wash|powder)\b", re.I)
MAX_GAP = 4
HEADER_NOISE = re.compile(r"facility-wise edl|national health mission|essential drug list|facility wise|p\s*a\s*g\s*e|"
                          r"^sr\.? ?no|name of drug|level of care|dosage type|^nlem$", re.I)


def segments(line: str) -> list[tuple[int, str]]:
    """Text runs separated by 2+ spaces, with their start column."""
    return [(m.start(), m.group().strip()) for m in re.finditer(r"\S+(?: \S+)*", line)]


def incomplete(text: str) -> bool:
    """A dosage cell that wraps onto the next line: no strength yet, or it ends mid-phrase ("100", "to", "+")."""
    return not STR.search(text) or bool(re.search(r"(\d|\bto|\+|\(|,|/|-)\s*$", text, re.I))


def page_rows(page: str, level: str, pno: int) -> list[dict]:
    lines = page.split("\n")
    segs = [segments(ln) for ln in lines]
    lvl_cols = [c for ss in segs for c, t in ss if LEVEL_TOKEN.match(t)]
    if not lvl_cols:
        return []
    lvl_col = sorted(lvl_cols)[len(lvl_cols) // 2]

    names: dict[int, str] = {}      # line -> name text (anchors)
    nlem: dict[int, str] = {}
    dosage: list[list] = []          # [line, text]
    for i, ss in enumerate(segs):
        if any(HEADER_NOISE.search(t) for _, t in ss):
            continue
        has_level = any(LEVEL_TOKEN.match(t) for _, t in ss)
        name_parts, dos_parts = [], []
        for c, t in ss:
            if SERIAL.match(t):
                continue
            t = re.sub(r"^\d+\.\s+", "", t)  # serial glued to the name ("16. Lignocaine")
            if LEVEL_TOKEN.match(t):
                nlem[i] = t
            elif c < lvl_col - 2:
                name_parts.append(t)
            elif c > lvl_col + 2:
                dos_parts.append(t)
        name = " ".join(name_parts).strip()
        if name and (has_level or resolve_salt(name)[0]):
            names[i] = name
        d = " ".join(dos_parts).strip()
        if d:
            if FORM_START.match(d):
                dosage.append([i, d])
            elif dosage and i - dosage[-1][0] <= 2 and not has_level and incomplete(dosage[-1][1]):
                dosage[-1][1] += " " + d  # wrapped dosage text ("Powder for Injection 100" / "mg")
    # wrapped names: "Ferrous salt (A) +" / "Folic acid (B)"
    for i in sorted(names):
        if names[i].endswith(("+", "-")) and i + 1 < len(segs):
            nxt = " ".join(t for c, t in segs[i + 1] if c < lvl_col - 2 and not SERIAL.match(t))
            names[i] = f"{names[i]} {nxt}".strip()

    rows = []
    for i, d in dosage:
        dist = sorted((abs(i - j), j) for j in names)
        if not dist:
            continue
        best_d, j = dist[0]
        align = "ok"
        if len(dist) > 1 and dist[1][0] == best_d:
            align = "ambiguous"
        elif best_d > MAX_GAP:
            align = "far"
        med = names[j]
        p = parse(f"{med} {d}")
        status = p["parse_status"]
        # Never read a strength we are unsure of: combination cells, ranges, "equivalent to ... elemental".
        if re.search(r"\([AB]\)|\+", f"{med} {d}"):
            status = "combination_not_parsed"
        elif re.search(r"\bto\b|\d\s*-\s*\d", d, re.I):
            status = "strength_range"
        elif re.search(r"equivalent|elemental|\bor\b|\*", d, re.I):
            status = "strength_qualified"
        rows.append({"level": level, "page": pno, "medicine": med, "nlem_levels": nlem.get(j, ""), "raw_text": d,
                     "components": comp_str(p["components"]), "dosage_form": p["dosage_form"],
                     "release_type": p["release_type"], "parse_status": status, "align": align})
    return rows


def main() -> None:
    TXT.parent.mkdir(exist_ok=True)
    subprocess.run(["pdftotext", "-layout", str(PDF), str(TXT)], check=True)
    pages = TXT.read_text(encoding="utf-8", errors="replace").split("\f")
    level, rows = None, []
    for pno, page in enumerate(pages, start=1):
        for ln in page.split("\n"):
            lv = LEVEL_HEADINGS.get(re.sub(r"\s+", " ", ln.strip().lower()))
            if lv:
                level = lv
        if level:
            rows += page_rows(page, level, pno)
    with OUT.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    by = {}
    for r in rows:
        by.setdefault(r["level"], {}).setdefault(r["align"], 0)
        by[r["level"]][r["align"]] += 1
    print(f"{OUT.relative_to(ROOT)}: {len(rows)} dosage rows; by level/alignment: {by}")


if __name__ == "__main__":
    main()
