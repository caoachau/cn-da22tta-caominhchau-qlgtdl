"""Collect compact acceptance evidence instead of retaining browser attachment bundles."""
import base64
import hashlib
import json
import re
from pathlib import Path

OUT = Path(__file__).resolve().parent
EVIDENCE = OUT / "evidence"
COMMIT = "027b7731e865b58c7c82e59c49cc62bcb59501a4"
PREFERRED_ATTACHMENTS = {
    "booking-cross-role",
    "finish-journeys-fulfillment",
    "finish-hold-recovery",
    "finish-direct-service-calendar",
    "one-room-proof",
    "one-room-admin-paid",
    "customer-completed",
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_console(path):
    content = path.read_bytes()
    return content.decode("utf-16" if content.startswith(b"\xff\xfe") else "utf-8", errors="replace")


def suites(node):
    for spec in node.get("specs", []):
        yield spec
    for child in node.get("suites", []):
        yield from suites(child)


def playwright():
    runs = []
    for raw in sorted(EVIDENCE.glob("*.raw.json")):
        doc = json.loads(raw.read_text(encoding="utf-8-sig"))
        name = raw.name.removesuffix(".raw.json")
        run = {"name": name, "originalReportSha256": sha(raw), "tests": []}
        for spec in suites(doc):
            for test in spec.get("tests", []):
                result = test.get("results", [])[-1] if test.get("results") else {}
                outcome = {"title": spec["title"], "status": result.get("status", "NOT RUN").upper(),
                           "durationMs": result.get("duration", 0), "attachments": []}
                for attach in result.get("attachments", []):
                    if attach["name"] not in PREFERRED_ATTACHMENTS or not attach.get("body"):
                        continue
                    ext = ".png" if attach["contentType"] == "image/png" else ".json"
                    output = EVIDENCE / (attach["name"] + ext)
                    output.write_bytes(base64.b64decode(attach["body"]))
                    outcome["attachments"].append(output.name)
                error = result.get("error", {}).get("message", "")
                if error and result.get("status") != "passed":
                    clean = re.sub(r"\x1b\[[0-9;]*m", "", error)
                    outcome["failureHeadline"] = clean.splitlines()[0].strip()
                run["tests"].append(outcome)
        if not run["tests"]:
            run["status"] = "BLOCKED"
        runs.append(run)
    if not runs:
        return json.loads((EVIDENCE / "playwright-results.json").read_text(encoding="utf-8"))["runs"]
    data = {"commit": COMMIT, "runs": runs}
    (EVIDENCE / "playwright-results.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return runs


def unit():
    result = {}
    for name in ("backend-unit.tap", "react-unit.tap", "mysql-integration.tap", "mysql-retry.tap"):
        path = EVIDENCE / name
        if not path.exists():
            continue
        content = read_console(path)
        numbers = {k: int(v) for k, v in re.findall(r"^# (tests|pass|fail|cancelled|skipped) (\d+)", content, re.M)}
        last = re.findall(r"^(?:not )?ok (\d+)\s+-", content, re.M)
        result[name] = {**numbers, "lastObservedCase": int(last[-1]) if last else None,
                        "status": "PARTIAL" if "tests" not in numbers else
                        "FAIL" if numbers.get("fail") or numbers.get("cancelled") else "PASS"}
    for app in ("tourism_ui", "flutter_khach", "flutter_ho"):
        name = f"flutter-{app}.log"
        content = read_console(EVIDENCE / name)
        ends = re.findall(r"\+(\d+): All tests passed!", content)
        result[name] = {"pass": int(ends[-1]), "status": "PASS"} if ends else {"status": "FAIL"}
    return result


def main():
    runs = playwright()
    result = unit()
    result["commit"] = COMMIT
    result["playwrightRuns"] = {run["name"]: {k: sum(test["status"] == k for test in run["tests"])
                                   for k in ("PASSED", "FAILED", "SKIPPED", "TIMEDOUT")} for run in runs}
    unique = {}
    for run in runs:
        for case in run["tests"]:
            status = "PASSED" if "PASSED" in {unique.get(case["title"]), case["status"]} else case["status"]
            unique[case["title"]] = status
    result["playwrightByTitle"] = unique
    (EVIDENCE / "regression-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=True))


if __name__ == "__main__":
    main()
