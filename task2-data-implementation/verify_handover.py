"""Validate the handover and write a content-addressed manifest."""
import hashlib
import json
import csv
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load(name):
    return json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def register(name):
    with (ROOT / f"final-{name}-register.csv").open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def main():
    static = load("validation-design")
    runtime = load("validation-runtime")
    verification = load("validation-verification")
    branch = load("validation-proof-branch")
    reviews = load("validation-admin-ui")
    flutter = load("validation-flutter-ui")
    prepared = load("data-prepared")
    media = load("media-manifest")
    final = load("validation-final-reconcile")
    banners = load("validation-banners")
    legacy = load("validation-legacy-reclassification")
    followup = load("validation-final-proof")
    ui = load("validation-final-ui")
    marker = runtime["identity"]
    assert static["result"] == verification["result"] == "PASS"
    assert marker == verification["identity"]
    assert marker["schema"] != branch["identity"]["schema"]
    assert branch.get("schemaDisposed") is True
    assert branch["status"] == "PASS"
    assert not runtime["failures"]
    assert reviews["result"] == flutter["customer"]["status"] == flutter["household"]["status"] == "PASS"
    assert marker == final["identity"] == banners["identity"]
    separate = {marker["schema"], legacy["schema"], branch["identity"]["schema"], followup["identity"]["schema"]}
    assert len(separate) == 4 and followup["schemaDisposed"] is True
    assert not final["unresolvedCommands"] and final["confirmedExistingMappings"] == len(runtime["mapped"])
    assert not any(final[key] for key in ("catalogWrites", "bookingWrites", "scheduleWrites"))
    assert len(legacy["cases"]) == 7 and {row["status"] for row in legacy["cases"]} == {"PASS API"}
    assert {row["status"] for row in followup["cases"].values()} == {"PASS theo nhánh"}
    assert len(ui["cases"]) == len({row["code"] for row in ui["cases"]})
    slots, bookings, media_register = (register(name) for name in ("slot", "booking", "media"))
    assert (len(slots), len(bookings), len(media_register)) == (240, 60, 285)
    assert sum(bool(row["apiId"]) for row in slots) == final["slotExisting"] == 114
    assert sum(bool(row["bookingId"]) for row in bookings) == final["bookingsExisting"] == 37
    assert sum(row["branchStatus"] == "PASS theo nhánh" for row in bookings) == len(followup["cases"]) + 1
    assert Counter(row["status"] for row in media_register) == final["mediaCounts"]
    published = [row for row in banners["results"] if row["status"] == "PASS API"]
    assert len(published) == 1 and len(banners["results"]) == 5
    assert banners["submitted"] == 0
    result = {
        "datasetVersion": "nep-t2-design-v1",
        "implementationVersion": "nep-t2-implementation-v1",
        "status": "PARTIAL_VERIFIED",
        "designZipSha256": static["zipSha256"],
        "validatedCsvJsonPairs": len(static["pairs"]),
        "standardRun": marker,
        "preparedContentSha256": runtime["contentDigest"],
        "actualByKind": Counter(row["kind"] for row in runtime["mapped"].values()),
        "notSeededByGroup": Counter(row["section"] for row in runtime["blocked"]),
        "bookingSources": Counter(row["source"] for row in runtime["checks"]["bookingCases"].values()),
        "dishesActuallyVerifiedViaOffer": sum(row.get("menus", 0) for row in runtime["mapped"].values()),
        "preparedEditorialDerivatives": sum(bool(row.get("file")) for row in media),
        "publishedImages": len(published),
        "standardCounts": {"bookings": final["bookingsExisting"], "slots": final["slotExisting"],
                           "banners": len(published), "articles": len(final["articles"])},
        "mediaStatuses": final["mediaCounts"],
        "legacyReclassification": {"schema": legacy["schema"], "markerHash": legacy["markerHash"],
                                   "cases": [row["code"] for row in legacy["cases"]]},
        "proofRun": {**branch["identity"], "schemaDisposed": branch["schemaDisposed"], "cases": branch["completed"]},
        "followupProofRun": {**followup["identity"], "schemaDisposed": followup["schemaDisposed"],
                             "cases": sorted(followup["cases"])},
        "testEvidence": {
            "catalogApi": verification["result"], "admin": reviews["result"],
            "customerFlutter": flutter["customer"]["status"], "householdFlutter": flutter["household"]["status"],
            "followupUi": {row["code"]: row["status"] for row in ui["cases"]},
        },
    }
    assert result["dishesActuallyVerifiedViaOffer"] == len(prepared["menu"]) == 27
    for record in media:
        if record.get("file"):
            assert sha(ROOT / record["file"]) == record["sha256"]
        elif record.get("publication") == "BANNER_CONTEXT_ONLY":
            assert record["sha256"] == published[0]["imageSha256"]
            assert record["imageUrl"] == published[0]["imageUrl"]
    by_type = {}
    ids = {}
    for code, entity in runtime["mapped"].items():
        kind = entity["kind"]
        row_id = entity["id"]
        assert (kind, row_id) not in ids, (kind, row_id, ids.get((kind, row_id)), code)
        ids[kind, row_id] = code
        by_type.setdefault(kind, set()).add(row_id)
    for item in runtime["mapped"].values():
        if item["owner"] is not None:
            owner_kind = "account" if item["kind"] == "household" else "household"
            assert item["owner"] in by_type[owner_kind]
    files = {}
    for path in sorted(ROOT.rglob("*")):
        if not path.is_file() or path.name == "manifest.json" or "__pycache__" in path.parts:
            continue
        assert path.suffix not in {".apk", ".aab", ".zip"}
        files[path.relative_to(ROOT).as_posix()] = {"bytes": path.stat().st_size, "sha256": sha(path)}
    result["files"] = files
    result["filesBytesExcludingManifest"] = sum(item["bytes"] for item in files.values())
    (ROOT / "manifest.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": result["status"], "files": len(files), "bytes": result["filesBytesExcludingManifest"]}))


if __name__ == "__main__":
    main()
