"""Sample medicine-strip photos for the S11 strip check demo (#44/#45): public/demo/sample-strip.jpg (+ -b).

Synthetic foil strips made by us. The makers are the FICTIONAL manufacturers of the D6 demo NSQ rows in
data/demo/nsq_demo.json (CLAUDE.md section 2: never a real maker on a "flagged" strip). Each strip is marked
"DEMO STRIP" so the image cannot pass as a real pack.
    strip A -> sample-strip.jpg    batch KFP25B114, on the demo NSQ list  -> "Pause and ask the pharmacist"
    strip B -> sample-strip-b.jpg  batch SRL25K031, on no list            -> "Not on the lists we checked ... not a guarantee"
Needs Pillow (optional; only to regenerate the committed JPEGs). Fonts are read from C:/Windows/Fonts.
    python scripts/data/make_sample_strip_image.py
"""

import json
import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "demo"
DEMO = ROOT / "data" / "demo" / "nsq_demo.json"
FONTS = os.environ.get("WINDIR", "C:/Windows") + "/Fonts/"
FILES = {"A": "sample-strip.jpg", "B": "sample-strip-b.jpg"}
# Printed dates for the strips (strip A's match its demo NSQ row).
DATES = {"A": ("02/2026", "01/2028"), "B": ("11/2025", "10/2027")}


def font(names, size):
    for n in names:
        try:
            return ImageFont.truetype(FONTS + n, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def draw_strip(strip: dict, seed: int) -> Image.Image:
    rnd = random.Random(seed)
    w, h = 1400, 820
    foil = (196, 200, 206)
    img = Image.new("RGB", (w, h), (60, 64, 70))  # dark table behind the strip
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = 70, 90, w - 70, h - 90
    d.rounded_rectangle((x0, y0, x1, y1), radius=26, fill=foil)
    # brushed-foil streaks
    for _ in range(260):
        y = rnd.randint(y0 + 4, y1 - 4)
        shade = rnd.randint(-14, 14)
        d.line((x0 + 10, y, x1 - 10, y), fill=tuple(max(0, min(255, c + shade)) for c in foil), width=1)
    # perforation lines between the 5 pockets
    pocket_w = (x1 - x0) / 5
    for i in range(1, 5):
        x = int(x0 + i * pocket_w)
        for y in range(y0 + 8, y1 - 8, 18):
            d.line((x, y, x, y + 8), fill=(150, 154, 160), width=2)
    # tablet pockets (seen from the foil side as faint circles)
    for i in range(5):
        cx = int(x0 + (i + 0.5) * pocket_w)
        d.ellipse((cx - 70, y0 + 40, cx + 70, y0 + 180), outline=(170, 174, 180), width=3)

    ink = (24, 46, 120)
    red = (150, 30, 30)
    big = font(["arialbd.ttf", "arial.ttf"], 52)
    mid = font(["arial.ttf"], 38)
    small = font(["arial.ttf"], 30)
    mono = font(["consolab.ttf", "courbd.ttf", "arialbd.ttf"], 40)
    mfg, exp = DATES[strip["strip"]]
    tx = x0 + 50
    d.text((tx, y0 + 215), strip["product"], font=big, fill=ink)
    d.text((tx, y0 + 290), "10 Tablets  |  Store below 30 C, protect from light", font=small, fill=ink)
    d.text((tx, y0 + 350), f"B.No. {strip['batchNo']}", font=mono, fill=(20, 20, 20))
    d.text((tx + 470, y0 + 350), f"MFG. {mfg}", font=mono, fill=(20, 20, 20))
    d.text((tx + 800, y0 + 350), f"EXP. {exp}", font=mono, fill=(20, 20, 20))
    d.text((tx, y0 + 420), f"Mfd. by: {strip['manufacturer']}", font=mid, fill=ink)
    d.text((tx, y0 + 480), "DEMO STRIP - fictional manufacturer, made for the Dawa Setu demo. Not a real product.",
           font=small, fill=red)

    img = img.rotate(-2.0, resample=Image.BICUBIC, expand=False, fillcolor=(60, 64, 70))
    img = img.filter(ImageFilter.GaussianBlur(0.7))
    return img


def main():
    demo = json.loads(DEMO.read_text(encoding="utf-8"))
    fictional = {r["manufacturer"] for r in demo["rows"]} | {"Saryu Remedies Lucknow"}
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for i, strip in enumerate(demo["strips"]):
        name = FILES.get(strip["strip"])
        if not name:
            continue
        if strip["manufacturer"] not in fictional:
            raise SystemExit(f"strip {strip['strip']}: maker {strip['manufacturer']!r} is not a fictional demo maker")
        out = OUT_DIR / name
        draw_strip(strip, 45 + i).save(out, "JPEG", quality=84)
        print(out.relative_to(ROOT), out.stat().st_size, "bytes", f"(expect {strip['expect']})")


if __name__ == "__main__":
    main()
