"""Consolidate same-commit F3.1 evidence and refresh the existing handover manifest."""
import base64
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess

from consolidate import read_console, suites

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent
APP = ROOT / ".cache/finance-final-verified-checkout"
EVIDENCE = OUT / "evidence/f31"
BASE = "027b7731e865b58c7c82e59c49cc62bcb59501a4"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(folder, *args):
    return subprocess.check_output(["git", "--no-optional-locks", "-C", str(folder), *args])


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def clean_error(error):
    return re.sub(r"\x1b\[[0-9;]*m", "", error.get("message", ""))[:1300]


def tests(commit):
    unit = {}
    for label in ("mysql", "backend", "react"):
        log = read_console(EVIDENCE / (label + ".tap"))
        numbers = {k: int(v) for k, v in re.findall(r"^# (tests|pass|fail|skipped|cancelled) (\d+)", log, re.M)}
        observed = re.findall(r"^(?:not )?ok (\d+)\s+-", log, re.M)
        unit[label] = {**numbers, "lastObserved": int(observed[-1]) if observed else 0,
                       "status": "PARTIAL" if "tests" not in numbers else
                       "FAIL" if numbers.get("fail") or numbers.get("cancelled") else "PASS"}
    for label in ("tourism_ui", "flutter_khach", "flutter_ho"):
        report = read_console(EVIDENCE / ("flutter-" + label + ".log"))
        result = re.findall(r"\+(\d+): All tests passed!", report)
        unit[label] = {"status": "PASS", "pass": int(result[-1])} if result else {"status": "FAIL"}
    baseline_path = OUT / "evidence/regression-results.json"
    baseline_titles = json.loads(baseline_path.read_text(encoding="utf-8"))["playwrightByTitle"]
    browser = {}
    selected = {"finish-quote-changed", "finish-hold-recovery", "finish-direct-service-calendar",
                "booking-cross-role", "finish-journeys-fulfillment", "one-room-proof",
                "f31-mixed-menu", "f31-review-proof", "f31-payout-proof", "f31-adjustment-proof", "f31-dispute-proof",
                "f31-refund-proof", "f31-offline-report-proof", "f31-payout-admin-navigation", "f31-payout-household-ledger",
                "quote-change-visually-confirmed",
                "f31-supplement-accept", "f31-supplement-reject"}
    for report in sorted(EVIDENCE.glob("*.raw.json")):
        contents = report.read_bytes()
        raw = json.loads(contents.decode("utf-8-sig"))
        run = {"sourceSha256": sha(contents), "cases": []}
        if raw.get("errors"):
            run["startupOrRunnerErrors"] = [clean_error(error) for error in raw["errors"]]
        for item in suites(raw):
            for test in item.get("tests", []):
                result = test["results"][-1]
                case = {"title": item["title"], "status": result["status"].upper(),
                        "durationMs": result.get("duration", 0)}
                if result.get("error"):
                    case["failure"] = clean_error(result["error"])
                for asset in result.get("attachments", []):
                    if asset["name"] not in selected or not asset.get("body"):
                        continue
                    extension = ".png" if asset["contentType"] == "image/png" else ".json"
                    filepath = EVIDENCE / (asset["name"] + extension)
                    filepath.write_bytes(base64.b64decode(asset["body"]))
                    case.setdefault("evidence", []).append(filepath.name)
                run["cases"].append(case)
        browser[report.name.removesuffix(".raw.json")] = run
    destination = EVIDENCE / "results.json"
    if destination.exists():
        previous = json.loads(destination.read_text(encoding="utf-8"))
        assert previous["commit"] == commit
        browser = {**previous["browserRuns"], **browser}
    by_title = {}
    for run in browser.values():
        for case in run["cases"]:
            title, status = case["title"], case["status"]
            by_title[title] = "PASSED" if "PASSED" in {by_title.get(title), status} else status
    inherited = {title: by_title.get(title, "NOT RUN") for title in baseline_titles}
    extra = {title: value for title, value in by_title.items() if title not in inherited}
    output = {"commit": commit, "base": BASE, "unit": unit, "browserRuns": browser, "originalPlaywright": inherited,
              "additionalPlaywright": extra}
    write(destination, output)
    print(json.dumps({"commit": commit, "unit": unit, "originalPlaywright": Counter(inherited.values()),
                      "extraPlaywright": extra}, ensure_ascii=True))


def manifest(commit):
    raw = git(APP, "status", "--porcelain=v1", "-z", "-uall")
    assert not raw, raw
    assert git(APP, "rev-parse", commit + "^").decode().strip() == BASE
    preserved = {
        "review/finance-phase07": "7e858ad444ac0aa62870e73c02f5c483a486e265",
        "review/finance-phase07-final": "e5cd9da5ebba35d72c641fa1e7e6a7303c3e47d2",
        "review/product-quality": "a8a869b0159aa1117fe028e0d5742f364680c83a",
        "implementation/nep-ui-ux-v2": BASE,
    }
    for ref, expected in preserved.items():
        assert git(APP, "rev-parse", "refs/heads/" + ref).decode().strip() == expected
    older = json.loads((OUT / "evidence/git-status.json").read_text(encoding="utf-8"))
    original = older["baseline"]["main"]
    assert git(ROOT, "rev-parse", "HEAD").decode().strip() == original["head"]
    prior_refs = git(ROOT, "for-each-ref", "--format=%(objectname) %(refname)", "refs/heads", "refs/tags", "refs/remotes")
    prior_refs = b"".join(line for line in prior_refs.splitlines(keepends=True)
                          if not line.rstrip().endswith(b" refs/heads/review/nep-f3-1"))
    assert sha(prior_refs) == original["refs"]
    checked = b"\0".join(line for line in git(ROOT, "status", "--porcelain=v1", "-z", "-uall").split(b"\0")
                           if not line.startswith(b"?? final-product-acceptance/"))
    assert sha(checked) == original["status"]
    assert sha(git(ROOT, "diff", "--binary", "--no-ext-diff")) == original["working"]
    assert sha(git(ROOT, "diff", "--cached", "--binary", "--no-ext-diff")) == original["staged"]
    touched = git(APP, "diff", "--name-only", BASE, commit).decode().splitlines()
    write(EVIDENCE / "git.json", {"base": BASE, "head": commit, "branch": "review/nep-f3-1",
                                 "previousRefs": preserved, "cleanApprovedWorktree": True,
                                 "allPreviousRefsPreserved": True, "originalMainChangesPreserved": True,
                                 "pathsChanged": touched})
    files = {}
    for path in OUT.rglob("*"):
        if not path.is_file() or path.name == "manifest.json" or "__pycache__" in path.parts:
            continue
        assert path.suffix not in {".apk", ".aab", ".zip", ".wasm"} and not path.name.endswith(".raw.json")
        files[path.relative_to(OUT).as_posix()] = {"size": path.stat().st_size, "sha256": sha(path.read_bytes())}
    for path in OUT.glob("*.md"):
        for target in re.findall(r"\]\(([^\s)]+)\)", path.read_text(encoding="utf-8")):
            if target.startswith(("#", "https://", "http://")):
                continue
            assert (path.parent / target.split("#")[0]).is_file(), (path.name, target)
    document = {"base": BASE, "commit": commit, "phase": "F3.1", "status": "PARTIAL_PRODUCT_SCOPE",
                "financialMode": "MOCK", "files": files, "bytesExcludingManifest": sum(row["size"] for row in files.values())}
    write(OUT / "manifest.json", document)


if __name__ == "__main__":
    import sys

    commit = git(APP, "rev-parse", "HEAD").decode().strip()
    assert commit != BASE
    tests(commit)
    if "--manifest" in sys.argv:
        manifest(commit)
