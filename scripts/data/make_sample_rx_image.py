"""Sample prescription photo for the S2 demo (#24): public/demo/sample-prescription.jpg.

Fictional clinic and doctor, no real hospital letterhead, no patient (CLAUDE.md section 2). The medicines are the
demo case in data/demo/demo_cases.json. Needs Pillow (optional; only to regenerate the committed JPEG):
    python scripts/data/make_sample_rx_image.py
"""

import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "demo" / "sample-prescription.jpg"
FONTS = os.environ.get("WINDIR", "C:/Windows") + "/Fonts/"
LINES = [
    "Tab Glycomet 500 SR",
    "Tab Amlopres 5",
    "Tab Telma 40",
    "Tab Lipvas 10",
    "Tab Thyronorm 50 mcg",
]


def font(names, size):
    for n in names:
        try:
            return ImageFont.truetype(FONTS + n, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def main():
    rnd = random.Random(24)
    w, h = 1200, 1500
    img = Image.new("RGB", (w, h), (250, 247, 238))
    d = ImageDraw.Draw(img)
    head = font(["arialbd.ttf", "arial.ttf"], 44)
    small = font(["arial.ttf"], 30)
    hand = font(["segoepr.ttf", "Inkfree.ttf", "arial.ttf"], 58)
    d.text((60, 50), "DEMO OPD CLINIC (fictional)", font=head, fill=(20, 40, 90))
    d.text((60, 110), "Dr. A. Example, MBBS  -  sample only, not a real doctor", font=small, fill=(60, 60, 60))
    d.text((60, 155), "SAMPLE PRESCRIPTION FOR THE DAWA SETU DEMO - NO REAL PATIENT", font=small, fill=(150, 40, 40))
    d.line((60, 210, w - 60, 210), fill=(20, 40, 90), width=4)
    d.text((60, 250), "Rx", font=font(["timesbd.ttf", "arialbd.ttf"], 90), fill=(30, 30, 30))
    y = 400
    for i, line in enumerate(LINES, 1):
        d.text((110 + rnd.randint(-8, 8), y + rnd.randint(-6, 6)), f"{i}. {line}", font=hand, fill=(25, 35, 110))
        y += 170
    img = img.rotate(1.2, resample=Image.BICUBIC, expand=False, fillcolor=(250, 247, 238))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "JPEG", quality=82)
    print(OUT.relative_to(ROOT), OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
