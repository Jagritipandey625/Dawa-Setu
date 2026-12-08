"""Self-test for validate_bundle.py (#28): the real bundle passes; the ISSUES.md #28 fixtures fail as expected.

Fixtures (each on a fresh copy of the bundle in ./tmp/, never touching the real files):
  - a 0 price                              -> R4
  - a real manufacturer marked demo         -> R8
  - an unknown sheet medicine_id            -> R9
  - a key with unsorted components          -> R1
  - a do-not-substitute product without dns -> R2
Usage: python scripts/data/test_validate_bundle.py   (stdlib only; exits 1 on any failure)
"""
from __future__ import annotations

import json
import pathlib
import shutil
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import validate_bundle  # noqa: E402

COPY = ["public/data", "functions/api/_data", "data/demo"]


def fixture(tmp: pathlib.Path, name: str) -> pathlib.Path:
    root = tmp / name
    for rel in COPY:
        shutil.copytree(ROOT / rel, root / rel)
    return root


def edit_json(path: pathlib.Path, fn) -> None:
    d = json.loads(path.read_text(encoding="utf-8"))
    fn(d)
    path.write_text(json.dumps(d), encoding="utf-8")


def zero_price(d: dict) -> None:
    d["products"][0]["mrp"] = 0


def real_maker_demo(d: dict) -> None:
    d["rows"].append({**d["rows"][0], "manufacturer": "Cipla Ltd.", "demo": True})


def unsorted_key(d: dict) -> None:
    i = next(i for i, k in enumerate(d["keys"]) if "+" in k.split("|")[0])
    comps, form, rel = d["keys"][i].split("|")
    d["keys"][i] = "+".join(reversed(comps.split("+"))) + f"|{form}|{rel}"


def dns_dropped(d: dict) -> None:
    next(p for p in d["products"] if p.get("dns")).pop("dns")


def unknown_sheet_id(root: pathlib.Path) -> None:
    sheet = sorted((root / "data/demo/sheets").glob("*.csv"))[0]
    lines = sheet.read_text(encoding="utf-8").splitlines()
    lines[1] = "p_99999999" + lines[1][lines[1].index(","):]
    sheet.write_text("\n".join(lines) + "\n", encoding="utf-8")


CASES = [
    ("zero_price", "R4", lambda r: edit_json(r / "public/data/products.min.json", zero_price)),
    ("real_maker_demo", "R8", lambda r: edit_json(r / "data/demo/nsq_demo.json", real_maker_demo)),
    ("unknown_sheet_id", "R9", unknown_sheet_id),
    ("unsorted_key", "R1", lambda r: edit_json(r / "public/data/products.min.json", unsorted_key)),
    ("dns_dropped", "R2", lambda r: edit_json(r / "public/data/products.min.json", dns_dropped)),
]


def main() -> int:
    failures = []
    real = validate_bundle.validate(ROOT)
    if real.errors:
        failures.append(f"real bundle should pass, got: {real.errors[:5]}")
    (ROOT / "tmp").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / "tmp") as t:
        for name, rule, mutate in CASES:
            root = fixture(pathlib.Path(t), name)
            mutate(root)
            errs = validate_bundle.validate(root).errors
            if not any(e.startswith(f"[{rule}]") for e in errs):
                failures.append(f"{name}: expected a [{rule}] failure, got {errs[:5]}")
            else:
                print(f"ok  {name}: {next(e for e in errs if e.startswith(f'[{rule}]'))}")
    for f in failures:
        print("FAIL", f)
    print("validator self-test", "FAILED" if failures else "OK")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
