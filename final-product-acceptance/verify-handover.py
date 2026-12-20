"""Validate small handover files and compare the two Git worktrees to the baseline."""
import hashlib
import json
import re
import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent
EVIDENCE = OUT / "evidence"
APP = ROOT / ".cache/finance-final-verified-checkout"
COMMIT = "027b7731e865b58c7c82e59c49cc62bcb59501a4"
EMPTY = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
REFS = "f86c0cca9845e241c2257abfb1c75e0f7c4134370ea23f604ddf640cf4b80aac"
BEFORE = {
    "main": {"head": "19a8423963d07e75cf3ef7c7e5ed20945fa2521d",
             "status": "d6c491aef2030c37c5174e219c59499150a06b68d72184fb354651414668bf63",
             "working": "8668529d67b4c8d2d20fd0c4411945fdc92d234ebbb313cbee7707115569dd83",
             "staged": EMPTY, "refs": REFS},
    "approved": {"head": COMMIT, "status": EMPTY, "working": EMPTY, "staged": EMPTY, "refs": REFS},
}


def digest(content):
    return hashlib.sha256(content).hexdigest()


def git(folder, *argv):
    return subprocess.check_output(["git", "--no-optional-locks", "-C", str(folder), *argv], stderr=subprocess.DEVNULL)


def snapshot(folder):
    raw = git(folder, "status", "--porcelain=v1", "-z", "-uall")
    filtered = b"\0".join(line for line in raw.split(b"\0") if not line.startswith(b"?? final-product-acceptance/"))
    return {"head": git(folder, "rev-parse", "HEAD").decode().strip(), "status": digest(filtered),
            "working": digest(git(folder, "diff", "--binary", "--no-ext-diff")),
            "staged": digest(git(folder, "diff", "--cached", "--binary", "--no-ext-diff")),
            "refs": digest(git(folder, "for-each-ref", "--format=%(objectname) %(refname)", "refs/heads", "refs/tags", "refs/remotes"))}


def load(name):
    return json.loads((EVIDENCE / name).read_text(encoding="utf-8"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    after = {"main": snapshot(ROOT), "approved": snapshot(APP)}
    assert after == BEFORE, (BEFORE, after)
    write(EVIDENCE / "git-status.json", {"baseline": BEFORE, "after": after, "match": True,
                                        "scope": "Git status -uall, staged and working diff, branch/tag/remote refs; excludes new handover folder.",
                                        "trackedStatusLinesBeforeAndAfter": {
                                            "main": git(ROOT, "status", "--short", "-uno").decode().splitlines(),
                                            "approved": git(APP, "status", "--short", "-uno").decode().splitlines(),
                                        }})
    files = {}
    for item in sorted(OUT.rglob("*")):
        if not item.is_file() or item.name == "manifest.json":
            continue
        assert not item.name.endswith(".raw.json")
        assert item.suffix not in {".apk", ".aab", ".zip", ".wasm"}
        files[item.relative_to(OUT).as_posix()] = {"size": item.stat().st_size, "sha256": digest(item.read_bytes())}
    for file in OUT.glob("*.md"):
        for link in re.findall(r"\]\(([^\s)]+)\)", file.read_text(encoding="utf-8")):
            if link.startswith(("#", "https://", "http://")):
                continue
            target = file.parent / link.split("#")[0]
            if target != OUT / "manifest.json":
                assert target.is_file(), (file.name, link)
    expected_names = {f"{i:02d}" for i in range(1, 15)}
    assert {file.name.split("_")[0] for file in OUT.glob("*.md")} == expected_names
    f1 = load("f1-results.json")
    keys = ("households", "places", "rooms", "services", "offers", "menu", "products", "articles", "bookingsNow")
    assert tuple(f1["counts"][key] for key in keys) == (12, 17, 16, 60, 63, 27, 20, 16, 37)
    assert all(record["sha256"] == digest((OUT / record["file"]).read_bytes())
               for record in f1["assets"] if "file" in record)
    for name in ("validation-proof-branch.json", "validation-final-proof.json"):
        branch = load(name)
        assert branch["identity"]["schema"] != f1["identity"]["schema"]
        assert branch["identity"]["commit"] == COMMIT and branch["schemaDisposed"] is True
    result = {
        "commit": COMMIT, "status": "PARTIAL", "dataset": "nep-t2-design-v1", "schema": f1["identity"]["schema"],
        "financialMode": "MOCK", "history": "No application diff in this phase",
        "manifestBytesExcluded": sum(x["size"] for x in files.values()),
        "removedTestFilesBytes": sum(x["bytes"] for x in load("cleanup.json")),
        "productIssues": {"P0": 0, "P1": 0, "P2": 4, "P3": 1},
        "deliverables": files,
    }
    write(OUT / "manifest.json", result)
    print(json.dumps({"verifiedFiles": len(files), "handoverBytes": result["manifestBytesExcluded"],
                      "cleanedBytes": result["removedTestFilesBytes"], "gitMatches": True}))


if __name__ == "__main__":
    main()
