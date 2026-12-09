"""Render install and touch icons from the same SVG used in the masthead.

Run after npm install. Sharp is included in the project's locked toolchain.
"""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent
RENDER = """
const sharp = require('sharp')
const [size, inset, target] = process.argv.slice(1)
const side = Number(size)
const pad = Number(inset)
sharp('public/favicon.svg', { density: 600 })
  .resize(side - pad * 2, side - pad * 2)
  .extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#ffffff' })
  .flatten({ background: '#ffffff' })
  .png().toFile(target)
  .catch(error => { console.error(error); process.exitCode = 1 })
"""


if __name__ == "__main__":
    (ROOT / "public/icons").mkdir(parents=True, exist_ok=True)
    for name, size, inset in [
        ("icon-192", 192, 14),
        ("icon-512", 512, 38),
        ("icon-maskable-512", 512, 100),
        ("apple-touch-icon", 180, 16),
    ]:
        subprocess.run(
            ["node", "-e", RENDER, str(size), str(inset), f"public/icons/{name}.png"],
            cwd=ROOT, check=True,
        )
