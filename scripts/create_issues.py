#!/usr/bin/env python3
"""Create the GitHub labels and issues described in docs/ISSUES.md.

Usage (from the repo root, with `gh auth login` done):
    python scripts/create_issues.py --dry-run     # parse and print, create nothing
    python scripts/create_issues.py               # first run: create labels + all issues in number order
    python scripts/create_issues.py --sync --dry-run   # show what --sync would change
    python scripts/create_issues.py --sync        # update existing issues from ISSUES.md (title, body,
                                                  # labels, assignees) and create new ones in number order

Safety:
- Refuses to start if the repo already has issues or PRs (numbers would drift),
  unless --allow-existing is passed.
- Creates issues strictly in numeric order and stops if GitHub assigns a different number.
- Skips an issue whose exact title already exists (safe to re-run after a failure).
- --sync matches issues by NUMBER, never closes or deletes anything, and only creates a new issue
  when GitHub's next number equals the number in ISSUES.md.
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys
import tempfile

REPO = "Jagritipandey625/Dawa-Setu"
ROOT = pathlib.Path(__file__).resolve().parent.parent
ISSUES_MD = ROOT / "docs" / "ISSUES.md"
TMP_DIR = ROOT / "tmp"  # keep temp files inside the repo folder (never C:)

OWNERS = {"M": "manojk909", "J": "Jagritipandey625"}

LABELS = {
    "P0": ("b60205", "Must have for the demo"),
    "P1": ("d93f0b", "Should have"),
    "P2": ("fbca04", "Stretch"),
    "core": ("0e8c7f", "src/core pure logic"),
    "data": ("1d76db", "Data scripts and bundle"),
    "ui": ("5319e7", "Screens and UI components"),
    "ai": ("c5def5", "OCR / Gemini / matching"),
    "infra": ("0f2a43", "Build, PWA, deploy"),
    "safety": ("c0392b", "Medicine-safety or honesty rule"),
    "demo": ("e0a100", "Demo, video, pitch"),
    "docs": ("eef4f7", "Documentation"),
    "bug": ("d73a4a", "Something is broken"),
}

HEADING = re.compile(r"^### #(\d+) (.+)$")
OWNER = re.compile(r"\*\*Owner:\*\*\s*([MJ])(?:\s*\+\s*([MJ]))?")
LABELS_RE = re.compile(r"\*\*Labels:\*\*\s*([^·\n]+)")


def gh(*args, check=True):
    r = subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8")
    if check and r.returncode != 0:
        sys.exit(f"gh {' '.join(args[:3])} failed:\n{r.stderr.strip()}")
    return r


def parse():
    lines = ISSUES_MD.read_text(encoding="utf-8").splitlines()
    issues, cur = [], None
    for line in lines:
        m = HEADING.match(line)
        if m:
            cur = {"num": int(m.group(1)), "title": m.group(2).strip(), "body": []}
            issues.append(cur)
            continue
        if cur is None:
            continue
        if line.startswith("## ") or line.strip() == "---":
            cur = None  # end of this issue's section
            continue
        cur["body"].append(line)

    for it in issues:
        body = "\n".join(it["body"]).strip()
        om, lm = OWNER.search(body), LABELS_RE.search(body)
        if not om or not lm:
            sys.exit(f"#{it['num']}: missing Owner or Labels line")
        it["assignees"] = [OWNERS[g] for g in om.groups() if g]
        it["labels"] = [x.strip() for x in lm.group(1).split(",") if x.strip()]
        unknown = set(it["labels"]) - LABELS.keys()
        if unknown:
            sys.exit(f"#{it['num']}: unknown labels {unknown}")
        it["body"] = (
            f"{body}\n\n---\n"
            "Before starting: read `CLAUDE.md`, the `docs/PLAN.md` section above, and this issue. "
            "Follow the general definition of done at the bottom of `docs/ISSUES.md`."
        )

    issues.sort(key=lambda i: i["num"])
    nums = [i["num"] for i in issues]
    if nums != list(range(1, len(nums) + 1)):
        sys.exit(f"Issue numbers are not a clean 1..N sequence: {nums}")
    return issues


def sync(issues, dry_run):
    raw = gh("issue", "list", "-R", REPO, "--state", "all", "--limit", "500",
             "--json", "number,title,body,labels,assignees").stdout
    existing = {e["number"]: e for e in json.loads(raw)}
    prs = json.loads(gh("pr", "list", "-R", REPO, "--state", "all", "--limit", "500",
                        "--json", "number").stdout)
    next_num = max([*existing.keys(), *[p["number"] for p in prs], 0]) + 1

    if not dry_run:
        for name, (color, desc) in LABELS.items():
            gh("label", "create", name, "-R", REPO, "--color", color, "--description", desc, "--force")
        print(f"labels ok ({len(LABELS)})")
    TMP_DIR.mkdir(exist_ok=True)

    def body_file(text):
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".md", dir=TMP_DIR,
                                         delete=False) as f:
            f.write(text)
            return f.name

    for it in issues:
        n = it["num"]
        cur = existing.get(n)
        if cur is None:
            if n != next_num:
                sys.exit(f"#{n} does not exist and GitHub's next number is #{next_num}; "
                         "fix the numbering in ISSUES.md first. Stopping.")
            if dry_run:
                print(f"would create #{n}: {it['title']}")
                next_num += 1
                continue
            path = body_file(it["body"])
            cmd = ["issue", "create", "-R", REPO, "--title", it["title"], "--body-file", path]
            for lab in it["labels"]:
                cmd += ["--label", lab]
            for a in it["assignees"]:
                cmd += ["--assignee", a]
            url = gh(*cmd).stdout.strip()
            pathlib.Path(path).unlink(missing_ok=True)
            got = int(url.rstrip("/").rsplit("/", 1)[-1])
            print(f"made  #{got}: {it['title']}")
            if got != n:
                sys.exit(f"Expected #{n} but GitHub gave #{got}. Stopping.")
            next_num += 1
            continue

        have_labels = {l["name"] for l in cur["labels"]}
        have_people = {a["login"] for a in cur["assignees"]}
        want_labels, want_people = set(it["labels"]), set(it["assignees"])
        changes = []
        if cur["title"] != it["title"]:
            changes.append("title")
        if cur["body"].replace("\r\n", "\n").strip() != it["body"].strip():
            changes.append("body")
        if have_labels != want_labels:
            changes.append(f"labels {sorted(have_labels)} -> {sorted(want_labels)}")
        if have_people != want_people:
            changes.append(f"assignees {sorted(have_people)} -> {sorted(want_people)}")
        if not changes:
            print(f"same  #{n}")
            continue
        if dry_run:
            print(f"would edit #{n} ({'; '.join(changes)}): {it['title']}")
            continue
        path = body_file(it["body"])
        cmd = ["issue", "edit", str(n), "-R", REPO, "--title", it["title"], "--body-file", path]
        for lab in sorted(want_labels - have_labels):
            cmd += ["--add-label", lab]
        for lab in sorted(have_labels - want_labels):
            cmd += ["--remove-label", lab]
        for a in sorted(want_people - have_people):
            cmd += ["--add-assignee", a]
        for a in sorted(have_people - want_people):
            cmd += ["--remove-assignee", a]
        gh(*cmd)
        pathlib.Path(path).unlink(missing_ok=True)
        print(f"edit  #{n} ({'; '.join(changes)})")


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # Windows console (cp1252) cannot print arrows
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--allow-existing", action="store_true")
    ap.add_argument("--sync", action="store_true", help="update existing issues by number, create new ones")
    args = ap.parse_args()

    issues = parse()
    if args.sync:
        gh("auth", "status")
        sync(issues, args.dry_run)
        return
    if args.dry_run:
        for i in issues:
            print(f"#{i['num']:>2} [{', '.join(i['labels'])}] -> {', '.join(i['assignees'])}: {i['title']}")
        print(f"\n{len(issues)} issues parsed, {len(LABELS)} labels. Nothing created (dry run).")
        return

    gh("auth", "status")
    existing = json.loads(gh("issue", "list", "-R", REPO, "--state", "all", "--limit", "500",
                             "--json", "number,title").stdout)
    prs = json.loads(gh("pr", "list", "-R", REPO, "--state", "all", "--limit", "500",
                        "--json", "number").stdout)
    if (existing or prs) and not args.allow_existing:
        sys.exit(f"Repo already has {len(existing)} issues and {len(prs)} PRs; numbers would drift. "
                 "Re-run with --allow-existing to continue anyway (re-runs skip titles that exist).")
    by_title = {e["title"]: e["number"] for e in existing}

    for name, (color, desc) in LABELS.items():
        gh("label", "create", name, "-R", REPO, "--color", color, "--description", desc, "--force")
    print(f"labels ok ({len(LABELS)})")

    TMP_DIR.mkdir(exist_ok=True)
    for it in issues:
        if it["title"] in by_title:
            print(f"skip  #{by_title[it['title']]} (exists): {it['title']}")
            continue
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".md", dir=TMP_DIR,
                                         delete=False) as f:
            f.write(it["body"])
            body_path = f.name
        cmd = ["issue", "create", "-R", REPO, "--title", it["title"], "--body-file", body_path]
        for lab in it["labels"]:
            cmd += ["--label", lab]
        for a in it["assignees"]:
            cmd += ["--assignee", a]
        url = gh(*cmd).stdout.strip()
        pathlib.Path(body_path).unlink(missing_ok=True)
        got = int(url.rstrip("/").rsplit("/", 1)[-1])
        print(f"made  #{got}: {it['title']}")
        if got != it["num"] and not args.allow_existing:
            sys.exit(f"Expected #{it['num']} but GitHub gave #{got}. Stopping so dependencies stay correct.")


if __name__ == "__main__":
    main()
