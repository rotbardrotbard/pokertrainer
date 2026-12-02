#!/usr/bin/env python3
"""Вырезает экраны макета из полного скриншота по координатам рамок (JSON на stdin)."""
import json, sys
from PIL import Image

SHOT = "/tmp/shot-full.png"
OUT = "/home/z/my-project/download/design-preview"

rects = json.load(sys.stdin)
img = Image.open(SHOT)
print("full size:", img.size)

for name, r in rects.items():
    # координаты документа; скриншот full-page снимается с DPR=1 → 1:1
    box = (int(r["x"]), int(r["y"]), int(r["x"] + r["w"]), int(r["y"] + r["h"]))
    crop = img.crop(box)
    path = f"{OUT}/{name}.png"
    crop.save(path)
    print(name, box, "->", path, crop.size)
