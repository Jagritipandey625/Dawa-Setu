"""Generate the PWA icons (stdlib only, no Pillow).

Design: navy rounded tile, teal medical cross, amber "bridge" arc under it.
Run:  python scripts/make_icons.py   -> public/icons/*.png and public/favicon.svg
"""
import math
import pathlib
import struct
import zlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "public"
NAVY, TEAL, AMBER, WHITE = (0x0F, 0x2A, 0x43), (0x0E, 0x8C, 0x7F), (0xE0, 0xA1, 0x00), (0xFF, 0xFF, 0xFF)


def png(path: pathlib.Path, w: int, h: int, pixels: list[list[tuple[int, int, int, int]]]) -> None:
    raw = b"".join(b"\x00" + b"".join(struct.pack("4B", *px) for px in row) for row in pixels)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    data = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    path.write_bytes(data)


def draw(size: int, maskable: bool) -> list[list[tuple[int, int, int, int]]]:
    s = size
    radius = 0 if maskable else s * 0.22          # maskable icons must fill the square
    scale = 0.62 if maskable else 0.78             # keep artwork inside the maskable safe zone
    cx, cy = s / 2, s * 0.46
    arm, bar = s * 0.30 * scale, s * 0.11 * scale  # cross half-length and half-thickness
    arc_r, arc_w = s * 0.34 * scale, s * 0.045 * scale
    arc_cy = s * 0.80 if not maskable else s * 0.74
    rows = []
    for y in range(s):
        row = []
        for x in range(s):
            px, py = x + 0.5, y + 0.5
            # rounded-square background
            dx = max(radius - px, 0, px - (s - radius))
            dy = max(radius - py, 0, py - (s - radius))
            if radius and dx * dx + dy * dy > radius * radius:
                row.append((0, 0, 0, 0))
                continue
            col = NAVY
            # bridge arc (upper half of a ring)
            d = math.hypot(px - cx, py - arc_cy)
            if py <= arc_cy and abs(d - arc_r) <= arc_w:
                col = AMBER
            # cross: white outline, teal fill
            in_v = abs(px - cx) <= bar and abs(py - cy) <= arm
            in_h = abs(py - cy) <= bar and abs(px - cx) <= arm
            o = s * 0.018
            in_vo = abs(px - cx) <= bar + o and abs(py - cy) <= arm + o
            in_ho = abs(py - cy) <= bar + o and abs(px - cx) <= arm + o
            if in_vo or in_ho:
                col = WHITE
            if in_v or in_h:
                col = TEAL
            row.append((*col, 255))
        rows.append(row)
    return rows


SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="#0F2A43"/>
<path d="M14 51a18 18 0 0 1 36 0" fill="none" stroke="#E0A100" stroke-width="4"/>
<path d="M27 11h10v11h11v10H37v11H27V32H16V22h11z" fill="#0E8C7F" stroke="#FFFFFF" stroke-width="1.5"/>
</svg>
"""

if __name__ == "__main__":
    (OUT / "icons").mkdir(parents=True, exist_ok=True)
    for name, size, mask in [("icon-192", 192, False), ("icon-512", 512, False),
                             ("icon-maskable-512", 512, True), ("apple-touch-icon", 180, True)]:
        png(OUT / "icons" / f"{name}.png", size, size, draw(size, mask))
        print("wrote", f"icons/{name}.png")
    (OUT / "favicon.svg").write_text(SVG, encoding="utf-8", newline="\n")
    print("wrote favicon.svg")
