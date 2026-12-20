"""Prepare two licensed contextual images for editorial use only."""
import hashlib
import io
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
FILES = [
    ("AR12-IMG01", "AR12", "Ao Bà Om, Trà Vinh", "ASM at Vietnamese Wikipedia",
     "https://commons.wikimedia.org/wiki/File:Ao_B%C3%A0_Om,_Tr%C3%A0_Vinh.jpg",
     "https://upload.wikimedia.org/wikipedia/commons/1/18/Ao_B%C3%A0_Om,_Tr%C3%A0_Vinh.jpg",
     "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/"),
    ("AR10-IMG01", "AR10", "Biển Ba Động, vùng Trà Vinh cũ", "Baoothersks",
     "https://commons.wikimedia.org/wiki/File:Bi%E1%BB%83n_Ba_%C4%90%E1%BB%99ng,_Tr%C3%A0_Vinh.jpg",
     "https://upload.wikimedia.org/wikipedia/commons/9/95/Bi%E1%BB%83n_Ba_%C4%90%E1%BB%99ng,_Tr%C3%A0_Vinh.jpg",
     "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
]


def difference_hash(image):
    pixels = list(ImageOps.grayscale(image).resize((9, 8)).getdata())
    return int("".join(str(int(pixels[y * 9 + x] < pixels[y * 9 + x + 1]))
                       for y in range(8) for x in range(8)), 2)


def main():
    assets = ROOT / "editorial-media"
    assets.mkdir(exist_ok=True)
    records = []
    checked = datetime.now(timezone(timedelta(hours=7))).date().isoformat()
    for code, entity, subject, credit, page, original, license_name, license_url in FILES:
        record = {"code": code, "entity": entity, "subject": subject, "author": credit, "sourceUrl": page,
                  "downloadUrl": original, "license": license_name, "licenseUrl": license_url,
                  "checkedOn": checked, "label": "Ảnh thật về địa danh, minh họa bài viết",
                  "publication": "EDITORIAL_ONLY"}
        try:
            with urlopen(Request(original, headers={"User-Agent": "NepCommunityTourism-Task2/1.0 (editorial preview)"}), timeout=20) as stream:
                raw = stream.read(8 * 1024 * 1024 + 1)
            if len(raw) > 8 * 1024 * 1024:
                raise ValueError("Source exceeds size limit")
            with Image.open(io.BytesIO(raw)) as loaded:
                image = ImageOps.exif_transpose(loaded).convert("RGB")
                image.thumbnail((1440, 1100), Image.Resampling.LANCZOS)
                out = io.BytesIO()
                image.save(out, format="WEBP", quality=83, method=6)
                optimized = out.getvalue()
                sha = hashlib.sha256(optimized).hexdigest()
                phash = difference_hash(image)
                for prior in records:
                    if "dHash" in prior and (sha == prior["sha256"] or (phash ^ int(prior["dHash"], 16)).bit_count() <= 6):
                        raise ValueError("Duplicate or near-duplicate image")
                path = assets / (code + ".webp")
                path.write_bytes(optimized)
                record.update(file=str(path.relative_to(ROOT).as_posix()), sha256=sha, width=image.width,
                              height=image.height, bytes=len(optimized), dHash=f"{phash:016x}",
                              changes="Chuyển WebP và giảm kích thước; giữ tỷ lệ ảnh.", sourceSha256=hashlib.sha256(raw).hexdigest())
        except (OSError, ValueError) as error:
            record.update(publication="BLOCKED_DOWNLOAD_OR_VALIDATION", error=str(error))
        records.append(record)
    (ROOT / "media-manifest.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
