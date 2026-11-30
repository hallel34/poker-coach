# PokerBear brand assets from the owner's approved renders (design/source/bear/).
# - The bear's six poses, cut out on transparency (flood fill of the green studio
#   backdrop from the edges; the emerald gem is enclosed by gold, so it stays):
#   the pose sheet for wave / thumbs / think / rest, and the motion videos' frames
#   (higher resolution) for celebrate (the correct moment) and crown (achievements).
#   Saved as WebP, 120/200/320 px tall, in src/assets/bear/.
# - The head emblem (from the loader video frame) in src/assets/ and as the PNG
#   source for icons; the app icon tile (the owner's icon) without its white corners.
# Re-run after replacing a source:  python3 scripts/make-brand-assets.py
import os
from collections import deque
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'source', 'bear')
OUT = os.path.join(ROOT, 'src', 'assets')
os.makedirs(os.path.join(OUT, 'bear'), exist_ok=True)


def cutout(im, is_bg, pocket_min=120, pocket_g=80):
    """Flood-fill the background from the border (plus large enclosed pockets of it); soft edges."""
    im = im.convert('RGB')
    w, h = im.size
    px = im.load()
    bg = bytearray(w * h)
    q = deque([(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)])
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
            if len(comp) >= pocket_min and gsum / len(comp) < pocket_g:
                for j in comp: bg[j] = 1
    alpha = Image.new('L', (w, h), 255)
    a = alpha.load()
    out = im.copy()
    o = out.load()
    for y in range(h):
        for x in range(w):
            if bg[y * w + x]:
                a[x, y] = 0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            i = y * w + x
            if bg[i]:
                continue
            if bg[i - 1] or bg[i + 1] or bg[i - w] or bg[i + w]:
                r, g, b = o[x, y]
                o[x, y] = (r, min(g, max(r, b) + 6), b)
                a[x, y] = 150
    out.putalpha(alpha.filter(ImageFilter.GaussianBlur(0.6)))
    return out


def trim(im, pad=6):
    l, t, r, b = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def keep_main(im, min_area_ratio=0.004):
    """Drop small detached specks (particles, text fragments); keep the bear and real props."""
    a = im.getchannel('A').point(lambda v: 255 if v > 24 else 0)
    w, h = im.size
    m = a.load()
    seen = bytearray(w * h)
    comps = []
    for y0 in range(h):
        for x0 in range(w):
            if not m[x0, y0] or seen[y0 * w + x0]:
                continue
            comp = []; q = deque([(x0, y0)]); seen[y0 * w + x0] = 1
            while q:
                x, y = q.popleft(); comp.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and m[nx, ny] and not seen[ny * w + nx]:
                        seen[ny * w + nx] = 1; q.append((nx, ny))
            comps.append(comp)
    big = max(len(c) for c in comps)
    al = im.getchannel('A').load()
    for c in comps:
        if len(c) < big * min_area_ratio:
            for x, y in c: al[x, y] = 0
    return im


def save_webp(im, path, height):
    w = round(im.width * height / im.height)
    im.resize((w, height), Image.LANCZOS).save(path, 'WEBP', quality=86, method=6)
    return os.path.getsize(path) // 1024


def save_pose(name, im):
    sizes = [save_webp(im, os.path.join(OUT, 'bear', f'{name}-{h}.webp'), h) for h in (120, 200, 320)]
    print(f'bear/{name}: {im.size} → 120/200/320 px: {sizes} KB, ratio {im.width / im.height:.3f}')


studio = lambda p: p[1] - p[0] > 28 and p[1] - p[2] > 6 and p[1] < 140    # flat studio green (7,59,46)
video = lambda p: p[1] - p[0] > 16 and p[1] >= p[2] and p[0] < 40          # the videos' green gradient

# pose sheet 1080×430: 3 × 2 cells of 360×215
sheet = Image.open(os.path.join(SRC, 'poses-sheet.jpg'))
for k, name in enumerate(['wave', 'celebrate_small', 'thumbs', 'think', 'crown_small', 'rest']):
    if name.endswith('_small'):
        continue
    cx, cy = k % 3, k // 3
    cell = sheet.crop((cx * 360, cy * 215, cx * 360 + 360, cy * 215 + 215))
    save_pose(name, trim(keep_main(cutout(cell, studio, pocket_min=30))))

# higher-resolution poses from the motion videos (720×1280 frames; crop out the text below)
for name, frame, box in [('celebrate', 'correct-frame.png', (40, 230, 680, 880)), ('crown', 'crown-frame.png', (40, 215, 680, 895))]:
    im = Image.open(os.path.join(SRC, frame)).crop(box)
    save_pose(name, trim(keep_main(cutout(im, video))))

# head emblem (loader frame; crop above the gold progress line)
head = trim(keep_main(cutout(Image.open(os.path.join(SRC, 'loader-frame.png')).crop((60, 200, 660, 860)), video, pocket_min=10**9)), pad=4)  # no pockets: keeps the emerald gem and eyes
head.save(os.path.join(ROOT, 'design', 'source', 'bear', 'head-cutout.png'))
print('head', head.size, [f'{n}: {save_webp(head, os.path.join(OUT, n), h)} KB' for n, h in [('emblem.webp', 96), ('emblem@2x.webp', 192), ('emblem-hero.webp', 440)]])
