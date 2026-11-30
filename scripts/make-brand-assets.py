# POKIO brand assets from the owner's approved renders (design/source/).
# - Spade poses: the 3×2 sheet is cut into six poses on a transparent background
#   (flood fill of the green studio background from the edges — the emerald gem
#   is enclosed by the gold rim, so it is never reached), trimmed, and saved as
#   WebP @1x/@2x in src/assets/spade/.
# - Emblem: the dimensional spade (from the loader video frame), cut out the same
#   way, saved as WebP in src/assets/ and as a PNG source for the app icons.
# Re-run after replacing a source render:  python3 scripts/make-brand-assets.py
import os
from collections import deque
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'source')
OUT = os.path.join(ROOT, 'src', 'assets')
os.makedirs(os.path.join(OUT, 'spade'), exist_ok=True)


def cutout(im, is_bg):
    """Flood-fill the background from the image border; return RGBA with soft edges."""
    im = im.convert('RGB')
    w, h = im.size
    px = im.load()
    bg = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if bg[i] or not is_bg(px[x, y]):
            continue
        bg[i] = 1
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    # enclosed pockets of backdrop (between legs, under arms): same colour, not
    # touching the border. Large dark-green components only, so the emerald gem
    # (small and bright) is never removed.
    seen = bytearray(w * h)
    for y0 in range(h):
        for x0 in range(w):
            i0 = y0 * w + x0
            if bg[i0] or seen[i0] or not is_bg(px[x0, y0]):
                continue
            comp, gsum = [], 0
            q2 = deque([(x0, y0)]); seen[i0] = 1
            while q2:
                x, y = q2.popleft(); comp.append(y * w + x); gsum += px[x, y][1]
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        j = ny * w + nx
                        if not seen[j] and not bg[j] and is_bg(px[nx, ny]):
                            seen[j] = 1; q2.append((nx, ny))
            if len(comp) >= 120 and gsum / len(comp) < 80:
                for j in comp: bg[j] = 1
    alpha = Image.new('L', (w, h), 255)
    a = alpha.load()
    out = im.copy()
    o = out.load()
    for y in range(h):
        for x in range(w):
            if bg[y * w + x]:
                a[x, y] = 0
    # edge pixels next to the background: half alpha and no green spill
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            i = y * w + x
            if bg[i]:
                continue
            if bg[i - 1] or bg[i + 1] or bg[i - w] or bg[i + w]:
                r, g, b = o[x, y]
                o[x, y] = (r, min(g, max(r, b) + 6), b)
                a[x, y] = 150
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.6))
    out.putalpha(alpha)
    return out


def trim(im, pad=6):
    box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    l, t, r, b = box
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def save_webp(im, path, height):
    w = round(im.width * height / im.height)
    im.resize((w, height), Image.LANCZOS).save(path, 'WEBP', quality=86, method=6)
    return os.path.getsize(path)


# --- Spade poses (sheet 1536×1024 = 3 × 2 cells of 512) ---
sheet_bg = lambda p: p[1] - p[0] > 28 and p[1] - p[2] > 6 and p[1] < 140  # green studio backdrop + its shadows
POSES = ['wave', 'celebrate', 'thumbs', 'think', 'crown', 'rest']
sheet = Image.open(os.path.join(SRC, 'spade-poses-sheet.jpg'))
for k, name in enumerate(POSES):
    cx, cy = k % 3, k // 3
    top, bottom = (0, 492) if cy == 0 else (512, 1024)  # row 1 ends above row 2's crowns / question marks
    cell = sheet.crop((cx * 512, top, cx * 512 + 512, bottom))
    cut = trim(cutout(cell, sheet_bg))
    sizes = []
    for hgt in (120, 200, 320):  # the browser picks by rendered size × screen density (srcset w descriptors)
        sizes.append(save_webp(cut, os.path.join(OUT, 'spade', f'{name}-{hgt}.webp'), hgt) // 1024)
    print(f'spade/{name}: {cut.size} → 120/200/320 px tall: {sizes} KB')

# --- Emblem (loader frame 720×1280; crop above the gold progress line) ---
frame = Image.open(os.path.join(SRC, 'emblem-loader-frame.png')).crop((0, 0, 720, 880))
emblem_bg = lambda p: p[1] - p[0] > 14 and p[1] >= p[2] and p[0] < 40
em = trim(cutout(frame, emblem_bg), pad=4)
em.save(os.path.join(SRC, 'emblem-cutout.png'))
for hgt, name in [(96, 'emblem.webp'), (192, 'emblem@2x.webp'), (440, 'emblem-hero.webp')]:
    print(f'{name}: {save_webp(em, os.path.join(OUT, name), hgt) // 1024} KB')
