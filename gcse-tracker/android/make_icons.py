"""Draws the launcher icons: an exam paper with a red tick on highlighter yellow."""
import os
from PIL import Image, ImageDraw

INK, RED, YELLOW, WHITE = (22, 23, 27, 255), (207, 31, 44, 255), (255, 225, 79, 255), (255, 255, 255, 255)
HERE = os.path.dirname(os.path.abspath(__file__))
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def art(d, u, ox=0, oy=0):
    """The paper and tick, in 108-unit adaptive-icon space (safe zone r=33)."""
    p = lambda x, y: (ox + x * u, oy + y * u)
    w = lambda n: max(1, round(n * u))
    d.rounded_rectangle([p(36, 31), p(66, 74)], radius=3 * u, fill=WHITE, outline=INK, width=w(2.8))
    for x1, y, x2 in [(42, 42, 60), (42, 50, 60), (42, 58, 53)]:
        d.line([p(x1, y), p(x2, y)], fill=INK, width=w(2.8))
        for x in (x1, x2):
            cx, cy = p(x, y); r = 1.4 * u
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INK)
    pts = [p(54, 61), p(62, 69), p(78, 48)]
    d.line(pts, fill=RED, width=w(5.2), joint='curve')
    for cx, cy in (pts[0], pts[2]):
        r = 2.6 * u
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=RED)


def save(img, size, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.resize((size, size), Image.LANCZOS).save(path)


SS = 1024
fg = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
art(ImageDraw.Draw(fg), SS / 108)
legacy = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
d = ImageDraw.Draw(legacy)
d.rounded_rectangle([0, 0, SS - 1, SS - 1], radius=SS * 0.22, fill=YELLOW)
u = SS / 72  # show the central 72 units of the 108-unit art
art(d, u, -18 * u, -18 * u)
for name, k in DENSITIES.items():
    save(fg, round(108 * k), f'{HERE}/res/mipmap-{name}/ic_launcher_fg.png')
    save(legacy, round(48 * k), f'{HERE}/res/mipmap-{name}/ic_launcher.png')
save(legacy, 512, f'{HERE}/icon-512.png')
print('icons written')
