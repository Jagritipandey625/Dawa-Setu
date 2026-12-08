"""Free medicine lists by facility level (issue #10; PLAN §5.2). Python 3 stdlib; deterministic output.

Reads   data/clean/nlem2022_split.csv  (NLEM 2022 rows: levels P/S/T, components, form, release)
        data/clean/aam_phc_eml.csv     (NHSRC AAM-PHC/UPHC essential list: medicine names only)
        data/clean/nhsrc_facility_edl.csv (NHSRC facility-wise EDL, NLEM 2015 based: SC/PHC/CHC/DH; parse_nhsrc_edl.py, #29)
        data/salts.json                (our curated salts), data/mvp/compositions.json (our 883 keys)
Writes  public/data/free_lists.json    { lists: { key -> [{ level, source, sourceRef, match, note? }] } }
        data/free_lists_unmatched.csv  every source row we could not match, with the reason (nothing is guessed)

Level mapping (PLAN §5.2): NLEM P -> PHC, CHC, DH, MC · S -> CHC, DH, MC · T -> MC.
- Row with strength  -> exact composition key (`match: "exact"`), same key rule as the product builder.
- Row without strength, one component -> `saltId|form|release` (`match: "molecule_form"`): labels the prescribed
  medicine only ("listed in this form, ask about the strength"); never used to suggest an alternative.
- PPI oral solids (omeprazole, pantoprazole, rabeprazole, esomeprazole): the product list treats every marketed
  tablet/capsule of these salts as delayed-release (DR); NLEM rows are read with the same documented rule so
  "Omeprazole capsule 20 mg" matches our DR capsules. Such entries carry `note: "release_assumed_dr"`.
- NHSRC facility-wise EDL (#29): each row lists a drug for ONE facility level (SC / PHC / CHC / DH), never "and
  above". Only rows the parser paired with confidence (`align == ok`) and with a numeric strength are used, and only
  as exact composition keys we already have (no molecule_form from this source). The same exact key must also be in
  NLEM 2022 (any level), else the row goes to the unmatched CSV ("not in NLEM 2022") instead of the list. Two
  reasons: it guards against a mis-paired PDF row, and the EDL (2016, NLEM 2015 based) still lists medicines the
  current national list dropped (e.g. ranitidine, atenolol). Entries carry the page number in sourceRef.label.
- AAM-PHC EML: our CSV has names only (no strength/form). It is added as a second source on keys NLEM already lists
  at PHC with the same molecule; it never creates a listing by itself.
Disclaimer shown in the app: national lists (NLEM / NHSRC) — UP's own list may differ.
"""
from __future__ import annotations

import collections
import csv
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "public/data/free_lists.json"
UNMATCHED = ROOT / "data/free_lists_unmatched.csv"
LEVELS = ["SC", "PHC", "CHC", "DH", "MC"]
NLEM_TO_LEVELS = {"P": ["PHC", "CHC", "DH", "MC"], "S": ["CHC", "DH", "MC"], "T": ["MC"]}
IMPLICIT_DR = {"pantoprazole_sodium", "rabeprazole_sodium", "esomeprazole_magnesium", "omeprazole"}  # = build_products.py

NLEM_REF = {"id": "nlem_2022", "label": "National List of Essential Medicines 2022", "date": "2022-09",
            "url": "https://qps.nhsrcindia.org/sites/default/files/2022-09/nlem2022.pdf"}
EDL_REF = {"id": "nhsrc_facility_edl", "label": "NHSRC Facility-wise Essential Drug List (based on NLEM 2015)",
           "date": "2016-07"}  # PDF creation date; download URL not recorded
EDL_LEVEL_NAME = {"SC": "Sub Centre", "PHC": "Primary Health Centre", "CHC": "Community Health Centre",
                  "DH": "District Hospital"}
AAM_REF = {"id": "nhsrc_aam_phc_eml", "label": "NHSRC Essential Medicines List, AAM-PHC/UPHC", "date": None}

sys.path.insert(0, str(ROOT / "data/scripts"))
from names import SALTWORDS  # noqa: E402  (shared with the product builder)

SALTS = json.loads((ROOT / "data/salts.json").read_text(encoding="utf-8"))["salts"]
SALTBY = {s["id"]: s for s in SALTS}
TERMS: dict[str, list[str]] = collections.defaultdict(list)
for s in SALTS:
    for t in {s["base_molecule"], *s["synonyms"]}:
        TERMS[t.lower()].append(s["id"])
SW = set(SALTWORDS.split("|")) | {"hcl"}


def canon(w: str) -> str:
    return "hydrochloride" if w == "hcl" else w


def resolve_salt(name: str) -> tuple[str | None, str | None]:
    """Same rule as data/scripts/build_products.py: one curated salt or nothing (never guess)."""
    n = re.sub(r"\([^)]*\)", " ", name.lower())
    toks = re.sub(r"\s+", " ", n).strip().split()
    sw = {canon(t) for t in toks if t in SW}
    core = " ".join(t for t in toks if t not in SW)
    cands = TERMS.get(core)
    if not cands:
        return None, f"molecule not in our 58 salts: {core}"
    if sw:
        ok = [c for c in cands if sw <= {canon(t) for t in re.sub(r"[()]", " ", SALTBY[c]["display_name"].lower()).split()}]
        return (ok[0], None) if len(ok) == 1 else (None, f"salt form mismatch: {name.strip()}")
    return (cands[0], None) if len(cands) == 1 else (None, f"ambiguous salt (no salt word): {name.strip()}")


def num(v: str):
    f = float(v)
    return int(f) if f == int(f) else round(f, 4)


def row_components(r: dict) -> tuple[list | None, str | None, str, str | None, str | None]:
    """A parsed source row (nlem2022_split.csv columns) -> (components, form, release, note, why-not)."""
    form, rel = r["dosage_form"], r["release_type"]
    if r["parse_status"] in ("no_form", "bad_name") or not form:
        return None, form, rel, None, f"parse_status={r['parse_status']}"
    comps = []
    for part in r["components"].split(" + "):
        nm, v, u = part.rsplit(":", 2)
        sid, why = resolve_salt(nm)
        if not sid:
            return None, form, rel, None, why
        comps.append((sid, v.strip(), u.strip()))
    note = None
    if rel == "IR" and form in ("tablet", "capsule") and any(c[0] in IMPLICIT_DR for c in comps):
        rel, note = "DR", "release_assumed_dr"
    return comps, form, rel, note, None


def exact_key(comps: list, form: str, rel: str) -> str | None:
    if all(v and re.fullmatch(r"\d+(\.\d+)?", v) for _, v, _ in comps):
        return "+".join(sorted(f"{s}:{num(v)}:{u}" for s, v, u in comps)) + f"|{form}|{rel}"
    return None


def edl_rows(comp_keys: set[str], nlem_exact: set[str]):
    """NHSRC facility-wise EDL -> entries[(key, level, page, note)], unmatched rows. Exact keys only."""
    entries, unmatched = [], []
    path = ROOT / "data/clean/nhsrc_facility_edl.csv"
    for n, r in enumerate(csv.DictReader(path.open(encoding="utf-8")), start=2):
        code = f"{r['level']} p{r['page']}"

        def miss(reason: str) -> None:
            unmatched.append(("NHSRC_EDL", code, r["medicine"], r["raw_text"], reason))

        if r["level"] not in EDL_LEVEL_NAME:
            miss(f"level {r['level']} has no app level")
            continue
        if r["align"] != "ok":
            miss(f"row/name pairing {r['align']} in the PDF table (not used)")
            continue
        if r["parse_status"] != "ok":
            miss(f"parse_status={r['parse_status']}")
            continue
        comps, form, rel, note, why = row_components(r)
        if why:
            miss(why)
            continue
        key = exact_key(comps, form, rel)
        if not key:
            miss("non-numeric strength")
        elif key not in comp_keys:
            miss(f"no product in our list with key {key}")
        elif key not in nlem_exact:
            miss(f"not in NLEM 2022 (dropped from the current national list, or a mis-paired PDF row): {key}")
        else:
            entries.append((key, r["level"], r["page"], note))
    return entries, unmatched


def nlem_rows(comp_keys: set[str]):
    """-> entries[(key, level, match, note, code)], unmatched[(source, code, medicine, raw, reason)]"""
    entries, unmatched = [], []
    for r in csv.DictReader((ROOT / "data/clean/nlem2022_split.csv").open(encoding="utf-8")):
        code, med = r["nlem_code"], r["medicine"]

        def miss(reason: str) -> None:
            unmatched.append(("NLEM_2022", code, med, r["raw_text"], reason))

        form, rel = r["dosage_form"], r["release_type"]
        if r["parse_status"] in ("no_form", "bad_name") or not form:
            miss(f"parse_status={r['parse_status']}")
            continue
        comps, why = [], None
        for part in r["components"].split(" + "):
            nm, v, u = part.rsplit(":", 2)
            sid, why = resolve_salt(nm)
            if not sid:
                break
            comps.append((sid, v.strip(), u.strip()))
        if why:
            miss(why)
            continue
        note = None
        if rel == "IR" and form in ("tablet", "capsule") and any(c[0] in IMPLICIT_DR for c in comps):
            rel, note = "DR", "release_assumed_dr"
        levels = sorted({lv for x in r["levels"].split(",") for lv in NLEM_TO_LEVELS.get(x.strip(), [])}, key=LEVELS.index)
        if not levels:
            miss(f"no level: {r['levels']!r}")
            continue
        if all(v and re.fullmatch(r"\d+(\.\d+)?", v) for _, v, _ in comps):
            key = "+".join(sorted(f"{s}:{num(v)}:{u}" for s, v, u in comps)) + f"|{form}|{rel}"
            match = "exact"
            if key not in comp_keys:
                miss(f"no product in our list with key {key}")
                continue
        elif len(comps) == 1 and not comps[0][1]:
            key, match = f"{comps[0][0]}|{form}|{rel}", "molecule_form"
        else:
            miss("strength missing on a combination / non-numeric strength")
            continue
        for lv in levels:
            entries.append((key, lv, match, note, code))
    return entries, unmatched


def main() -> None:
    comp_keys = set(json.loads((ROOT / "data/mvp/compositions.json").read_text(encoding="utf-8")))
    entries, unmatched = nlem_rows(comp_keys)
    nlem_exact = {e[0] for e in entries if e[2] == "exact"}
    edl_entries, edl_unmatched = edl_rows(comp_keys, nlem_exact)
    unmatched += edl_unmatched

    lists: dict[str, dict[tuple, dict]] = collections.defaultdict(dict)
    for key, lv, match, note, code in sorted(entries):
        e = lists[key].setdefault((lv, "NLEM_2022"), {"level": lv, "source": "NLEM_2022",
                                                      "sourceRef": dict(NLEM_REF, label=f"{NLEM_REF['label']} ({code})"),
                                                      "match": match})
        if note:
            e["note"] = note

    # NHSRC facility-wise EDL: its own level only (exact keys, cross-checked above)
    for key, lv, page, note in sorted(edl_entries):
        e = lists[key].setdefault((lv, "NHSRC_EDL"), {"level": lv, "source": "NHSRC_EDL",
                                                      "sourceRef": dict(EDL_REF, label=f"{EDL_REF['label']}, {EDL_LEVEL_NAME[lv]}, p. {page}"),
                                                      "match": "exact"})
        if note:
            e["note"] = note

    # AAM-PHC EML: confirm PHC listings NLEM already gives for the same molecule (never a listing on its own)
    phc_molecules = collections.defaultdict(list)
    for key, d in lists.items():
        if ("PHC", "NLEM_2022") in d:
            for part in key.split("|")[0].split("+"):
                phc_molecules[SALTBY[part.split(":")[0]]["base_molecule"].lower()].append(key)
    for r in csv.DictReader((ROOT / "data/clean/aam_phc_eml.csv").open(encoding="utf-8")):
        name = re.sub(r"\([^)]*\)", " ", r["medicine"].lower())
        sid, why = resolve_salt(name)
        mol = SALTBY[sid]["base_molecule"].lower() if sid else None
        keys = phc_molecules.get(mol, []) if mol else []
        if not keys:
            unmatched.append(("NHSRC_AAM_EML", r["sno"], r["medicine"], "", why or "molecule not on an NLEM PHC key of ours"))
            continue
        for key in keys:
            lists[key][("PHC", "NHSRC_AAM_EML")] = {"level": "PHC", "source": "NHSRC_AAM_EML", "sourceRef": AAM_REF,
                                                    "match": lists[key][("PHC", "NLEM_2022")]["match"]}

    out = {k: [d[x] for x in sorted(d, key=lambda t: (LEVELS.index(t[0]), t[1]))] for k, d in sorted(lists.items())}
    OUT.write_text(json.dumps({
        "schemaVersion": 1, "kind": "derived",
        "note": "Free medicine lists by facility level, built by scripts/data/build_free_lists.py (#10). National lists "
                "(NLEM 2022, NHSRC facility-wise EDL, NHSRC AAM-PHC EML) — UP's own list may differ. Keys are exact composition keys "
                "(match 'exact') or 'saltId|form|release' (match 'molecule_form': strength not given in the list; "
                "label only, never an alternative).",
        "lists": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    with UNMATCHED.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["source", "code", "medicine", "raw_text", "reason"])
        w.writerows(sorted(unmatched))

    # coverage report (for the PR)
    exact = {k: v for k, v in out.items() if "|" in k and ":" in k}
    print(f"free_lists.json: {len(out)} keys ({len(exact)} exact, {len(out) - len(exact)} molecule_form); "
          f"unmatched source rows: {len(unmatched)} -> {UNMATCHED.relative_to(ROOT)}")
    print(f"Of our {len(comp_keys)} composition keys, listed (exact) at:")
    for lv in LEVELS:
        print(f"  {lv:<4} {sum(any(e['level'] == lv for e in v) for v in exact.values())}")
    reasons = collections.Counter(re.sub(r":.*", "", u[4]) for u in unmatched)
    print("unmatched by reason:", dict(reasons.most_common()))
    print(f"NHSRC facility EDL: {len(edl_entries)} rows used; per level (exact keys listed by this source / "
          f"keys it adds that no other source lists at that level):")
    for lv in EDL_LEVEL_NAME:
        mine = {k for k, l, _, _ in edl_entries if l == lv}
        only = {k for k in mine if all(e["source"] == "NHSRC_EDL" for e in out[k] if e["level"] == lv)}
        print(f"  {lv:<4} {len(mine):>3} / {len(only):>3} new")
    print("PPI rows read as DR:", sum(1 for v in out.values() for e in v if e.get("note")))


if __name__ == "__main__":
    main()
