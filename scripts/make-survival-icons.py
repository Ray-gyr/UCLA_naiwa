"""Cut the white background out of the item reference renders for the hotbar icons.

python scripts/make-survival-icons.py  ->  src/survival/media/{egg,poop}.webp
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'survival' / 'media'
OUT.mkdir(parents=True, exist_ok=True)

for name in ['egg', 'poop']:
    im = Image.open(ROOT / 'references' / 'views' / name / 'front.webp').convert('RGB')
    w, h = im.size
    # Flood-fill the near-white background from every corner with a marker colour.
    marker = (255, 0, 255)
    for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        ImageDraw.floodfill(im, corner, marker, thresh=28)
    rgba = im.convert('RGBA')
    alpha = Image.new('L', (w, h), 255)
    px, ap = rgba.load(), alpha.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][:3] == marker:
                ap[x, y] = 0
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.2))
    rgba.putalpha(alpha)
    rgba = rgba.crop(alpha.getbbox())
    rgba.thumbnail((160, 160), Image.LANCZOS)
    canvas = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
    canvas.paste(rgba, ((160 - rgba.width) // 2, (160 - rgba.height) // 2))
    canvas.save(OUT / f'{name}.webp', 'WEBP', quality=88)
    print(name, canvas.size)
