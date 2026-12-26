# Android icons and splash from the brand's own files. Run from the repo root: python3 scripts/android-art.py
from pathlib import Path
from PIL import Image
RES = Path('android/app/src/main/res')
GREEN = (7, 59, 46, 255)
head = Image.open('design/source/bear/head-cutout.png').convert('RGBA')
def bear(canvas, share, bg=None, circle=False):
    im = Image.new('RGBA', (canvas, canvas), bg or (0, 0, 0, 0))
    w = round(canvas * share); h = round(w * head.height / head.width)
    im.alpha_composite(head.resize((w, h), Image.LANCZOS), ((canvas - w) // 2, (canvas - h) // 2))
    if circle:
        from PIL import ImageDraw
        m = Image.new('L', (canvas * 4, canvas * 4)); ImageDraw.Draw(m).ellipse((0, 0, canvas * 4 - 1, canvas * 4 - 1), fill=255)
        im.putalpha(m.resize((canvas, canvas), Image.LANCZOS))
    return im
for d, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
    out = RES / f'mipmap-{d}'
    bear(round(108 * k), .56).save(out / 'ic_launcher_foreground.png')  # the launcher may crop to the middle 66 of 108
    bear(round(48 * k), .74, GREEN).save(out / 'ic_launcher.png')
    bear(round(48 * k), .70, GREEN, circle=True).save(out / 'ic_launcher_round.png')
(RES / 'drawable-nodpi').mkdir(exist_ok=True)
bear(864, .52).save(RES / 'drawable-nodpi' / 'splash_bear.png')
Path('docs/store').mkdir(exist_ok=True)
bear(512, .74, GREEN).save('docs/store/icon-512.png')
