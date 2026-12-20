"""Check the original ZIP, every CSV/JSON field, and the data relationships."""
import csv
import hashlib
import io
import json
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / "task2-data-design"
OUT = ROOT / "task2-data-implementation"


def validate():
    archive = ROOT / "Nep-Task2-Data-Design.zip"
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    errors = []

    def check(test, message):
        if not test:
            errors.append(message)

    check(digest == archive.with_suffix(".sha256").read_text().split()[0], "ZIP SHA-256 mismatch")
    with zipfile.ZipFile(archive) as z:
        check(z.testzip() is None, "ZIP CRC mismatch")
        docs = []
        for entry in z.infolist():
            if entry.is_dir():
                continue
            parts = Path(entry.filename).parts
            if parts[0] == DESIGN.name:
                parts = parts[1:]
            check(bool(parts) and not any(p in {".", ".."} for p in parts), entry.filename)
            content = z.read(entry)
            target = DESIGN.joinpath(*parts)
            check(target.is_file() and content == target.read_bytes(), f"Extracted file {entry.filename}")
            if target.suffix == ".md":
                docs.append(target.read_text(encoding="utf-8-sig"))

    def load(p):
        return json.loads(p.read_text(encoding="utf-8-sig"))

    def equivalent(value, raw):
        if value is None:
            return raw == ""
        if isinstance(value, (list, dict)):
            return json.loads(raw) == value
        if isinstance(value, bool):
            return raw.casefold() == str(value).casefold()
        return str(value) == raw

    tables = {}
    checks = {}
    for file in sorted((DESIGN / "data").glob("*.csv")):
        records = load(file.with_suffix(".json"))
        tables[file.stem] = records
        with file.open(encoding="utf-8-sig", newline="") as fd:
            reader = csv.DictReader(fd)
            rows = list(reader)
            fields = reader.fieldnames
        start = len(errors)
        check(len(rows) == len(records), f"{file.stem} count")
        check(len(fields) == len(set(fields)), f"{file.stem} duplicate headers")
        check(set(fields) == {k for row in records for k in row}, f"{file.stem} headers")
        for pos, (row, record) in enumerate(zip(rows, records), 2):
            check(None not in row, f"{file.stem}:{pos} extra cells")
            for name in fields:
                try:
                    same = equivalent(record.get(name), row[name])
                except (TypeError, ValueError, AttributeError):
                    same = False
                check(same, f"{file.stem}:{pos}:{name}")
        checks[file.stem] = {"rows": len(records), "fields": len(fields), "matches": start == len(errors)}
    manifest = load(DESIGN / "data" / "manifest.json")
    check(len(tables) == 25, "25 pairs")
    check(manifest["datasetVersion"] == "nep-t2-design-v1", "dataset version")
    check(manifest["commit"] == "027b7731e865b58c7c82e59c49cc62bcb59501a4", "application commit")
    for name, count in manifest["files"].items():
        check(len(tables[name]) == count, f"manifest count: {name}")
    key_overrides = {"existing-service-reclassification": "reviewAlias", "household-allocation": "household",
                     "taxonomy-map": "businessGroup"}
    index = {}
    for name, rows in tables.items():
        key = key_overrides.get(name, "code")
        index[name] = {row[key]: row for row in rows}
        check(len(index[name]) == len(rows), f"duplicate key: {name}")

    def ref(table, code, row, *ownership):
        match = index[table].get(code)
        check(match is not None, f"{row.get('code')} unknown {table}/{code}")
        if match:
            for key in ownership:
                check(match[key] == row[key], f"{row.get('code')} inconsistent {key}/{code}")
        return match

    entities = {"HOUSEHOLD": "households", "PLACE": "places", "ROOM": "rooms", "SERVICE": "services",
                "PRODUCT": "products", "ARTICLE": "articles", "BANNER": "banners"}
    for name, rows in tables.items():
        for row in rows:
            for code in row.get("sourceCodes", row.get("contextSourceCodes", row.get("sources", []))):
                ref("sources", code, row)
            if row.get("household"):
                ref("households", row["household"], row)
            for field in ("place", "contextPlace"):
                if row.get(field):
                    ref("places", row[field], row, "household")
            if row.get("categoryCode"):
                category = ref("categories", row["categoryCode"], row)
                check(category and category["payloadDraft"]["kind"] == ("PRODUCT" if name == "products" else "SERVICE"),
                      f"{row.get('code')} category kind")
            if name == "households":
                ref("accounts", row["accountCode"], row)
            if row.get("service"):
                ref("services", row["service"], row, "household", "place")
            if row.get("offer"):
                ref("offers", row["offer"], row, "household", "service", "place")
            if name == "slots":
                for code in row["offers"]:
                    ref("offers", code, row, "household", "service", "place")
            if name == "slot-assignments":
                slot = ref("slots", row["slot"], row, "household", "place")
                ref("resources", row["resource"], row, "household")
                for rule in row["rules"]:
                    check(slot and rule["offer"] in slot["offers"], f"{row['code']} rule offer")
            if name == "booking-scenarios":
                if row["source"] == "OFFLINE":
                    check(row["customer"] is None and bool(row["contactFixtureCode"]), f"{row['code']} offline contact")
                else:
                    ref("accounts", row["customer"], row)
                for item in row["items"]:
                    if item["kind"] == "ROOM":
                        ref("rooms", item["room"], row, "household")
                    else:
                        slot = ref("slots", item["slot"], row, "household")
                        check(slot and item["offer"] in slot["offers"], f"{row['code']} booking offer")
            if name == "review-scenarios":
                ref("booking-scenarios", row["booking"], row, "household", "customer")
            if name == "media-shot-list":
                ref(entities[row["entityKind"]], row["entity"], row)
                check(not row["canPublish"], f"{row['code']} unexpected preapproved image")

    counts = Counter(row["plannedGroup"] for row in tables["services"])
    check(set(counts.values()) == {18, 24, 12, 6}, "service group totals")
    return {"result": "PASS" if not errors else "FAIL", "zipSha256": digest,
            "documentsRead": len(docs), "pairs": checks, "serviceGroups": counts, "errors": errors}


if __name__ == "__main__":
    result = validate()
    (OUT / "validation-design.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"result": result["result"], "pairs": len(result["pairs"]), "errors": result["errors"]}))
    raise SystemExit(result["result"] != "PASS")
