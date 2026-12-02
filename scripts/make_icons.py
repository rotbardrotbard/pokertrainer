# -*- coding: utf-8 -*-
# PNG-иконки Suited: тёмный скруглённый квадрат + золотая кайма + золотой крести ♣
# (в стиле эмблемы главного экрана и одобренного макета иконки).
# Рисуем с суперсэмплингом 4x и уменьшаем — гладкие края на любых размерах.
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path

S = 4                 # суперсэмплинг
BASE = 512 * S        # рабочий холст
OUT = Path('/home/z/my-project/public/icons')

GOLD_TOP = (242, 220, 146)
GOLD_MID = (212, 175, 55)
GOLD_BOT = (184, 144, 46)
BG_TOP = (38, 42, 48)     # #262a30
BG_BOT = (14, 15, 18)     # #0e0f12


def vgrad(size, top, bot):
    """Вертикальный градиент."""
    w, h = size
    img = Image.new('RGB', (1, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        px[0, y] = tuple(round(top[i] + (bot[i] - top[i]) * t) for i in range(3))
    return img.resize((w, h))


def rounded_mask(size, radius):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def club_mask(size):
    """Маска креста ♣: сплошной трилистник (три перекрывающихся круга) + ножка."""
    from PIL import ImageChops
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    W, H = size
    r = W * 0.165                      # радиус круга — круги обязаны перекрываться
    # центры в долях W
    top = (W * 0.50, W * 0.335)
    left = (W * 0.345, W * 0.475)
    right = (W * 0.655, W * 0.475)
    for (x, y) in (top, left, right):
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    # ножка: талия внутри трилистника, мягкое расширение книзу
    cx = W * 0.50
    y0 = W * 0.48
    y1 = H * 0.765
    top_w = W * 0.032
    bot_w = W * 0.115
    stem = Image.new('L', size, 0)
    sd = ImageDraw.Draw(stem)
    steps = 120
    pts_l, pts_r = [], []
    for i in range(steps + 1):
        t = i / steps
        hw = top_w + (bot_w - top_w) * (t ** 1.6)
        y = y0 + (y1 - y0) * t
        bow = W * 0.028 * (t * (1 - t)) * 2
        pts_l.append((cx - hw - bow, y))
        pts_r.append((cx + hw + bow, y))
    sd.polygon(pts_l + pts_r[::-1], fill=255)
    sd.ellipse([cx - bot_w * 1.25, y1 - bot_w * 0.7, cx + bot_w * 1.25, y1 + bot_w * 0.45], fill=255)
    return ImageChops.lighter(m, stem)


def make_icon():
    size = (BASE, BASE)
    # фон
    img = vgrad(size, BG_TOP, BG_BOT).convert('RGB')
    # маска скругления всего квадрата
    outer = rounded_mask(size, radius=int(BASE * 0.225))
    base = Image.new('RGB', size, (0, 0, 0))
    base.paste(img, (0, 0), outer)
    # золотое свечение за крестом
    glow = Image.new('L', size, 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([BASE * 0.5 - BASE * 0.34, BASE * 0.45 - BASE * 0.34,
                BASE * 0.5 + BASE * 0.34, BASE * 0.45 + BASE * 0.34], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(BASE * 0.08))
    gold_glow = Image.new('RGB', size, GOLD_MID)
    base = Image.composite(Image.blend(base, gold_glow, 0.5), base, glow.point(lambda p: min(p, int(255 * 0.35))))
    # золотая кайма (кольцо)
    ring = Image.new('L', size, 0)
    rd = ImageDraw.Draw(ring)
    inset = int(BASE * 0.02)
    rw = int(BASE * 0.024)
    rd.rounded_rectangle([inset, inset, BASE - inset - 1, BASE - inset - 1],
                         radius=int(BASE * 0.2), outline=255, width=rw)
    ring_gold = vgrad(size, GOLD_TOP, GOLD_BOT)
    base.paste(ring_gold, (0, 0), ring)
    # крести ♣ с золотым градиентом
    cm = club_mask(size)
    base.paste(vgrad(size, GOLD_TOP, GOLD_BOT), (0, 0), cm)
    return base, outer


def main():
    base, outer_mask = make_icon()
    OUT.mkdir(parents=True, exist_ok=True)
    for px, name in [(512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')]:
        # apple-touch: iOS любит непрозрачные квадраты — оставляем скругление (уже есть фон)
        final = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        small = base.resize((px, px), Image.LANCZOS)
        m = outer_mask.resize((px, px), Image.LANCZOS)
        final.paste(small, (0, 0), m)
        path = OUT / name
        if name == 'apple-touch-icon.png':
            # для apple — непрозрачный фон целиком (iOS само скругляет)
            opaque = Image.new('RGB', (px, px))
            opaque.paste(small, (0, 0))
            opaque.save(path)
        else:
            final.save(path)
        print(f'  {path.name}: {path.stat().st_size} байт')
    print('Готово')


if __name__ == '__main__':
    main()
