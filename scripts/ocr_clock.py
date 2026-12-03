"""Read the broadcast clock off every cropped frame.

Output .cache/clock_raw.json: [{videoT, clock, added}], clock in seconds or null.
"""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pytesseract
from PIL import Image, ImageOps

from extract_frames import FPS, ROOT

FRAMES = ROOT / ".cache" / "frames"
CFG = "--psm 7 -c tessedit_char_whitelist=0123456789:"
TIME = re.compile(r"(\d{1,3}):(\d{2})$")


def is_maroon(img: Image.Image) -> bool:
    """The clock plate is a flat maroon. No plate means no clock on screen."""
    a = np.asarray(img.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return float(((r > 100) & (r < 180) & (g < 50) & (b < 90)).mean()) > 0.45


def is_white_plate(img: Image.Image) -> bool:
    a = np.asarray(img.convert("RGB")).astype(int)
    return float((a.min(axis=2) > 200).mean()) > 0.45


def read(img: Image.Image) -> int | None:
    img = ImageOps.expand(img, border=20, fill=255)
    m = TIME.search(pytesseract.image_to_string(img, config=CFG).strip())
    if not m or int(m[2]) > 59:
        return None
    return int(m[1]) * 60 + int(m[2])


def one(i: int) -> dict:
    row = {"videoT": (i - 1) / FPS, "clock": None, "added": None}
    clock = Image.open(FRAMES / "clock" / f"{i:05d}.png")
    if not is_maroon(clock):
        return row
    row["plate"] = True
    row["clock"] = read(ImageOps.autocontrast(ImageOps.invert(clock.convert("L"))))
    added = Image.open(FRAMES / "added" / f"{i:05d}.png")
    if is_white_plate(added):
        row["added"] = read(ImageOps.autocontrast(added.convert("L")))
    return row


def main() -> None:
    n = len(list((FRAMES / "clock").glob("*.png")))
    with ThreadPoolExecutor(8) as ex:
        rows = list(ex.map(one, range(1, n + 1)))
    (ROOT / ".cache" / "clock_raw.json").write_text(json.dumps(rows))
    plates = sum(1 for r in rows if r.get("plate"))
    print(f"{n} frames, {plates} with a clock plate, {sum(1 for r in rows if r['clock'] is not None)} read")


if __name__ == "__main__":
    main()
