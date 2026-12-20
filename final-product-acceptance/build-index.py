"""Build the cross-referenced acceptance matrix and the reconciled media register."""
import csv
import json
import re
from pathlib import Path

OUT = Path(__file__).resolve().parent
PROJECT = OUT.parent
EVIDENCE = OUT / "evidence"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def md_rows(file, pattern):
    for line in file.read_text(encoding="utf-8").splitlines():
        if re.match(pattern, line):
            yield [part.strip() for part in line.strip("|").split("|")]


def matrix():
    product = PROJECT / "docs/product-review/02_FEATURE_INVENTORY.md"
    finance = PROJECT / "docs/finance-review/02_REQUIREMENTS_TRACEABILITY.md"
    runtime = load(EVIDENCE / "runtime-ui.json")
    assert len(runtime["cases"]) >= 8
    # These mappings refer to the precise coverage in the evidence table, not full feature certification.
    related = {
        "ACC-01": ("E2E-04", "PARTIAL"),
        "ACC-02": ("F2-C03, F2-H01, F2-A01", "PARTIAL"),
        "ACC-03": ("F2-C03 mở form", "PARTIAL"),
        "ACC-04": ("Hồi quy phiên và mật khẩu", "PARTIAL"),
        "ACC-05": ("Playwright Admin", "PASS UI trong lát cắt khóa/mở/xóa"),
        "ACC-06": ("Ngoài phạm vi", "NOT RUN"),
        "DISC-01": ("F2-C01 + BN01/BN04", "PARTIAL"),
        "DISC-02": ("F2-C02 + Task 2", "PARTIAL"),
        "DISC-03": ("Tọa độ/thiết bị thật", "BLOCKED"),
        "DISC-04": ("F2-C02 mở Đã lưu", "PARTIAL"),
        "DISC-05": ("F2-C03", "PARTIAL"),
        "CAT-01": ("E2E-04", "PARTIAL"),
        "CAT-02": ("Playwright Admin", "PASS UI trong lát cắt duyệt/từ chối"),
        "CAT-03": ("Playwright Admin + E2E-04", "PARTIAL"),
        "CAT-04": ("Playwright ảnh riêng/công khai", "PARTIAL"),
        "CAT-05": ("E2E-01, E2E-02", "PARTIAL"),
        "CAT-06": ("Playwright Admin + H05-S05", "PARTIAL"),
        "CAT-07": ("Task 2 và BKD031", "PARTIAL"),
        "CAT-08": ("Task 2 public + F1", "PARTIAL"),
        "CAT-09": ("Ngoài phạm vi", "NOT RUN"),
        "CAT-10": ("Hồi quy catalog", "PARTIAL"),
        "OPS-01": ("F2-H01 + lịch Playwright", "PARTIAL"),
        "OPS-02": ("E2E-04, hồi quy", "PARTIAL"),
        "OPS-03": ("Nhánh lịch và hồi quy", "PARTIAL"),
        "OPS-04": ("F1 quote + E2E-02", "PARTIAL"),
        "OPS-05": ("E2E-02, E2E-03", "PARTIAL"),
        "OPS-06": ("Kiểu FIXED_PACKAGE / Admin", "PARTIAL"),
        "OPS-07": ("E2E-01, E2E-03, hết hạn theo nhánh", "PARTIAL"),
        "OPS-08": ("E2E-11", "PARTIAL"),
        "OPS-09": ("E2E-07", "PASS UI trong lát cắt đổi lịch"),
        "OPS-10": ("E2E-08", "PARTIAL"),
        "OPS-11": ("E2E-05", "MOCK"),
        "OPS-12": ("E2E-06", "MOCK"),
        "MSG-01": ("Playwright hỏi và trả lời", "PASS UI trong lát cắt hai vai"),
        "MSG-02": ("Hồi quy nhắn tin, quyền và tải ảnh", "PARTIAL"),
        "MSG-03": ("Đọc badge, hồi quy thông báo", "PARTIAL"),
        "MOD-01": ("E2E-09", "PASS theo nhánh"),
        "MOD-02": ("E2E-12 + Playwright phản ánh", "PARTIAL"),
        "MOD-03": ("F2-A01 + Task 2 AR12", "PARTIAL"),
        "MOD-04": ("F2-A01 + F1", "PARTIAL"),
        "FIN-01": ("E2E-04", "MOCK"),
        "FIN-02": ("E2E-01, E2E-05, E2E-07", "MOCK"),
        "FIN-03": ("E2E-08, E2E-10", "MOCK"),
        "FIN-04": ("Hồi quy tài chính", "MOCK"),
        "FIN-05": ("Hồi quy Voucher", "MOCK"),
        "FIN-06": ("E2E-10, E2E-11", "PARTIAL / MOCK"),
        "FIN-07": ("E2E-10, API báo cáo", "MOCK"),
        "FIN-08": ("E2E-10 và CSV ba vai", "MOCK"),
        "SET-01": ("Hồi quy tùy chọn", "PARTIAL"),
        "SET-02": ("11 ca quyền và toàn vẹn", "PARTIAL"),
        "SET-03": ("Kiểm hiển thị trong từng lát cắt", "PARTIAL"),
    }
    lines = ["# Ma trận nghiệm thu sản phẩm", "",
             "K/H/A/V là khách, hộ, Admin và vãng lai. Cột giao diện, API và bảng dữ liệu dùng kiểm kê hiện hành. "
             "Các ID F2/E2E chỉ xác nhận lát cắt đã chạy. Các quyết định F4 chờ chủ dự án.", "",
             "| Mã | Chức năng · vai | UI | API | Dữ liệu | Tự động / liên vai | Kết quả | Minh chứng và hạn chế | Trước F4 |",
             "|---|---|---|---|---|---|---|---|---|"]
    count = 0
    for code, function, interfaces, _, ui, limitation, *_ in md_rows(product, r"^\| [A-Z]+-\d+ \|"):
        parts = interfaces.split(" · ", maxsplit=1)
        endpoint, tables = (parts + ["Xem kiểm kê"])[:2]
        test, status = related.get(code, ("Chưa ánh xạ đích danh trong F2", "NOT RUN"))
        before = "Quyết định" if status in {"BLOCKED", "PARTIAL", "NOT RUN"} else "Theo phạm vi demo"
        lines.append(f"| {code} | {function} | {ui} | {endpoint} | {tables} | {test} | {status} | {limitation} [Chi tiết](06_CROSS_ROLE_E2E_RESULTS.md) | {before} |")
        count += 1
    lines += ["", f"**{count} chức năng trong kiểm kê sản phẩm.**",
              "", "## Đối chiếu 86 yêu cầu tài chính", "",
              "Trạng thái lấy nguyên từ ma trận Phase 00–07. Các lượt F1–F3 chỉ củng cố minh chứng các lát cắt Mock. "
              "Tuyến, bảng và vai chi tiết theo kiểm kê FIN-01–FIN-08 và ma trận nguồn.", "",
              "| Mã | Phạm vi | Trạng thái kế thừa | Hạn chế và quyết định F4 | Minh chứng |",
              "|---|---|---|---|---|"]
    fin_count = 0
    for code, title, status, _, _, gap, scope, live, *_ in md_rows(finance, r"^\| [IVX]+-\d+ \|"):
        lines.append(f"| {code} | {title} | {status} | {gap} {scope}. {live}. | [Ma trận gốc](../docs/finance-review/02_REQUIREMENTS_TRACEABILITY.md) |")
        fin_count += 1
    assert fin_count == 86, fin_count
    (OUT / "12_PRODUCT_ACCEPTANCE_MATRIX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Product rows: {count}; finance rows: {fin_count}")


def media():
    f1 = load(EVIDENCE / "f1-results.json")
    picked = {row["code"]: row for row in f1["assets"]}
    with (PROJECT / "task2-data-implementation/final-media-register.csv").open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    assert len(rows) == 285
    for row in rows:
        matched = picked.get(row["code"])
        if matched:
            row["status"] = matched["publication"]
            row["next"] = "Bản biên tập có quyền" if matched.get("file") else "Ảnh HTTPS đã đối chiếu"
            row["license"] = matched["license"]
            row["licenseUrl"] = matched["licenseUrl"]
            row["assetSource"] = matched["sourceUrl"]
    assert sum(row["status"] == "BLOCKED" for row in rows) == 279
    with (EVIDENCE / "media-register.csv").open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=[*rows[0].keys(), "license", "licenseUrl", "assetSource"])
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    media()
    matrix()
