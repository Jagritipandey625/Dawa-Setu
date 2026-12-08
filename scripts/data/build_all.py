"""`npm run data:build` (issue #8): run the offline data scripts in dependency order. Stops at the first failure.

Network fetches are NOT part of the build (run scripts/data/fetch_osm.py by hand; raw responses are committed).
"""
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
STEPS = [
    "curate_govt_facilities.py",  # data/raw OSM -> data/clean/govt_facilities_lucknow.csv (#13)
    "build_outlets.py",           # -> public/data/outlets.json (#13)
    "build_free_lists.py",        # -> public/data/free_lists.json (#10); demo stock uses it
    "make_demo_data.py",          # -> stock.demo.json, radar.seed.json, data/demo/* (#14)
    "parse_nsq.py",               # data/raw/cdsco_nsq + data/demo/nsq_demo.json -> nsq.json (#42)
    "build_bundle.py",            # -> products/compositions/safety + meta.json + functions/api/_data (#8)
    "validate_bundle.py",         # PLAN §5.6 checks over the fresh bundle (#28); any failure = red build
]

for step in STEPS:
    print(f"\n== {step}", flush=True)
    r = subprocess.run([sys.executable, str(HERE / step)], stdout=subprocess.DEVNULL if step == "make_demo_data.py" else None)
    if r.returncode:
        sys.exit(f"data:build failed at {step}")
print("\ndata:build OK")
