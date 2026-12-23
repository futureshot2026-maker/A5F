"""Builds all app icon assets from the final Elak logo (assets/brand/elak-logo-full.png).
Run: python3 scripts/build-assets-from-logo.py   (needs Pillow)
The symbol (bag + e) is cropped from the top part of the lockup; the wordmark is not used in icons."""
from PIL import Image, ImageChops
import os
HERE = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(HERE, '..', 'assets')
CREAM = (247, 244, 237)
src = Image.open(os.path.join(A, 'brand', 'elak-logo-full.png')).convert('RGB')
W, H = src.size
bg = Image.new('RGB', src.size, CREAM)
dist = ImageChops.difference(src, bg).convert('L')               # 0 = background
# only the symbol: the wordmark starts below ~58% of the height
sym_zone = dist.crop((0, 0, W, int(H * 0.58)))
bbox = sym_zone.point(lambda v: 255 if v > 40 else 0).getbbox()
pad = 6
box = (bbox[0] - pad, bbox[1] - pad, bbox[2] + pad, bbox[3] + pad)
sym_rgb = src.crop(box)
alpha = dist.crop(box).point(lambda v: 0 if v < 8 else 255 if v > 60 else int((v - 8) * 255 / 52))
sym = sym_rgb.convert('RGBA'); sym.putalpha(alpha)

def place(size, frac, bgcolor=None):
    w, h = sym.size; s = size * frac / max(w, h)
    r = sym.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), bgcolor + (255,) if bgcolor else (0, 0, 0, 0))
    canvas.alpha_composite(r, ((size - r.width) // 2, (size - r.height) // 2))
    return canvas

icon = place(1024, 0.62, CREAM).convert('RGB')                    # iOS/Play icon: opaque, no alpha
icon.save(os.path.join(A, 'icon.png'))
icon.resize((48, 48), Image.LANCZOS).save(os.path.join(A, 'favicon.png'))
place(1024, 0.50).save(os.path.join(A, 'android-icon-foreground.png'))   # stays inside the 66% adaptive safe zone
Image.new('RGB', (1024, 1024), CREAM).save(os.path.join(A, 'android-icon-background.png'))
# Themed (monochrome) icon uses alpha only: dark ink strokes stay fully opaque, the gold bag body becomes
# a lighter tint, so the "e" and handle remain readable instead of one solid blob.
mono = place(1024, 0.50); lum = mono.convert('L')
a = mono.split()[3]
tint = Image.eval(lum, lambda v: 255 if v < 90 else 120)
alpha_m = ImageChops.multiply(a, tint)
m = Image.new('RGBA', mono.size, (0, 0, 0, 0)); m.paste((0, 0, 0, 255), mask=alpha_m)
m.save(os.path.join(A, 'android-icon-monochrome.png'))
place(1024, 0.55).save(os.path.join(A, 'splash-icon.png'))
print('symbol box', box, 'done')
