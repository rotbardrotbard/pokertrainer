#!/usr/bin/env python3
"""Рисует золотой крести (та же геометрия, что в фавиконе) на пустом столе."""
from PIL import Image, ImageDraw, ImageFilter

SRC = "/home/z/my-project/download/design-preview/hero-table-empty.png"
OUT = "/home/z/my-project/download/design-preview/hero-A3-club.png"

img = Image.open(SRC).convert("RGBA")
W, H = img.size

CX, CY = 672, 415          # центр символа
U = 5.4                    # масштаб: единица viewBox 64 → px

overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))

# 1) приглушаем родное свечение стола под символом (тёмный ореол)
dark = Image.new("RGBA", img.size, (0, 0, 0, 0))
dd = ImageDraw.Draw(dark)
dd.ellipse([CX - 230, CY - 200, CX + 230, CY + 220], fill=(10, 10, 12, 150))
dark = dark.filter(ImageFilter.GaussianBlur(70))
overlay = Image.alpha_composite(overlay, dark)

# 1б) золотое свечение под символом
glow_r = 260
glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([CX - glow_r, CY - glow_r, CX + glow_r, CY + glow_r], fill=(212, 175, 55, 80))
glow = glow.filter(ImageFilter.GaussianBlur(80))
overlay = Image.alpha_composite(overlay, glow)

# 2) тень под символом (заземляет фигуру)
shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.ellipse([CX - 150, CY + 135, CX + 150, CY + 185], fill=(0, 0, 0, 160))
shadow = shadow.filter(ImageFilter.GaussianBlur(18))
overlay = Image.alpha_composite(overlay, shadow)

# 3) сам крести: три круга + стебель (геометрия фавикона, viewBox 64)
d = ImageDraw.Draw(overlay)
GOLD = (212, 175, 55, 255)
def P(x, y):
    return (CX + (x - 32) * U, CY + (y - 34) * U)

r = 10 * U
for cx, cy in [(32, 21), (22, 33.5), (42, 33.5)]:
    x, y = P(cx, cy)
    d.ellipse([x - r, y - r, x + r, y + r], fill=GOLD)

# стебель: M32 30 c-1.8 9.5 -5.6 15.6 -10 18.5 v2.5 h20 v-2.5 c-4.4 -2.9 -8.2 -9 -10 -18.5 z
stem = [(32, 30)]
# левая кривая (безье c -1.8 9.5 -5.6 15.6 -10 18.5)
x0, y0 = 32, 30; cx1, cy1, cx2, cy2, x1, y1 = 30.2, 39.5, 26.4, 45.6, 22, 48.5
for t in [i / 24 for i in range(1, 25)]:
    mt = 1 - t
    bx = mt**3*x0 + 3*mt**2*t*cx1 + 3*mt*t**2*cx2 + t**3*x1
    by = mt**3*y0 + 3*mt**2*t*cy1 + 3*mt*t**2*cy2 + t**3*y1
    stem.append((bx, by))
stem += [(22, 51), (42, 51), (42, 48.5)]
# правая кривая обратно (c -4.4 -2.9 -8.2 -9 -10 -18.5) от (42,48.5) к (32,30)
x0, y0 = 42, 48.5; cx1, cy1, cx2, cy2, x1, y1 = 37.6, 45.6, 33.8, 39.5, 32, 30
for t in [i / 24 for i in range(1, 25)]:
    mt = 1 - t
    bx = mt**3*x0 + 3*mt**2*t*cx1 + 3*mt*t**2*cx2 + t**3*x1
    by = mt**3*y0 + 3*mt**2*t*cy1 + 3*mt*t**2*cy2 + t**3*y1
    stem.append((bx, by))

d.polygon([P(x, y) for x, y in stem], fill=GOLD)

# 4) блик сверху (объём)
hl = Image.new("RGBA", img.size, (0, 0, 0, 0))
hd = ImageDraw.Draw(hl)
x, y = P(32, 18)
hd.ellipse([x - 36, y - 20, x + 36, y + 16], fill=(240, 210, 120, 70))
hl = hl.filter(ImageFilter.GaussianBlur(14))
overlay = Image.alpha_composite(overlay, hl)

out = Image.alpha_composite(img, overlay).convert("RGB")
out.save(OUT)
print("saved", OUT, out.size)
