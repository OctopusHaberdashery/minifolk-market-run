"""Draws the app icons: a crate of produce on a sunny green, in the Minifolk ink-outline style.
Usage: python pwa/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

here = Path(__file__).resolve().parent
INK = (61, 42, 31)
S = 4                      # drawn four times too big, then shrunk, for smooth edges


def draw(size, pad, rounded):
    n = size * S
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    bg = Image.new('RGBA', (n, n))
    d = ImageDraw.Draw(bg)
    for y in range(n):     # a soft top-to-bottom wash
        t = y / n
        d.line([(0, y), (n, y)], fill=(int(158 - 60 * t), int(212 - 50 * t), int(112 - 56 * t), 255))
    mask = Image.new('L', (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, n - 1, n - 1], radius=int(n * 0.22) if rounded else 0, fill=255)
    im.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(im)
    u = (n - 2 * pad * S) / 100.0          # the picture is laid out on a 100 x 100 grid
    o = pad * S
    P = lambda x, y: (o + x * u, o + y * u)
    lw = max(2, int(3.2 * u))

    def ball(cx, cy, r, col, hi):
        d.ellipse([*P(cx - r, cy - r), *P(cx + r, cy + r)], fill=col, outline=INK, width=lw)
        d.ellipse([*P(cx - r * 0.55, cy - r * 0.62), *P(cx - r * 0.05, cy - r * 0.2)], fill=hi)

    def leaf(x0, y0, x1, y1, col):
        d.ellipse([*P(x0, y0), *P(x1, y1)], fill=col, outline=INK, width=lw)

    # ground shadow
    d.ellipse([*P(12, 80), *P(88, 94)], fill=(84, 150, 62, 255))
    # what is in the crate, back row first
    leaf(22, 20, 44, 40, (106, 170, 58)); leaf(34, 14, 52, 38, (140, 200, 74))                     # lettuce
    ball(33, 40, 14, (140, 200, 74), (190, 230, 130))
    ball(66, 38, 15, (245, 160, 32), (255, 205, 110))                                               # orange
    d.line([P(50, 22), P(52, 14)], fill=INK, width=lw)                                              # apple stalk
    leaf(52, 9, 66, 18, (106, 170, 58))
    ball(50, 37, 17, (216, 70, 58), (245, 140, 120))                                                # apple
    # the crate
    d.rounded_rectangle([*P(14, 44), *P(86, 86)], radius=int(4 * u), fill=(200, 154, 90), outline=INK, width=lw)
    for y in (58, 72):
        d.line([P(14, y), P(86, y)], fill=INK, width=max(2, lw * 2 // 3))
    for x in (22, 78):
        d.rounded_rectangle([*P(x - 4, 44), *P(x + 4, 86)], radius=int(1.5 * u), fill=(176, 122, 66), outline=INK, width=max(2, lw * 2 // 3))
    d.line([P(18, 49), P(82, 49)], fill=(232, 196, 140), width=max(2, lw // 2))
    # a little yellow tag: fresh today
    d.rounded_rectangle([*P(38, 61), *P(62, 79)], radius=int(3 * u), fill=(251, 243, 223), outline=INK, width=max(2, lw * 2 // 3))
    d.ellipse([*P(45, 64), *P(55, 74)], fill=(242, 194, 58), outline=INK, width=max(2, lw // 2))
    return im.resize((size, size), Image.LANCZOS)


draw(192, 16, True).save(here / 'icon-192.png')
draw(512, 44, True).save(here / 'icon-512.png')
draw(512, 96, False).save(here / 'icon-maskable-512.png')
flat = Image.new('RGB', (180, 180), (118, 178, 84)); flat.paste(draw(180, 18, False).convert('RGB')); flat.save(here / 'apple-touch-icon.png')
print('icons written to', here)
