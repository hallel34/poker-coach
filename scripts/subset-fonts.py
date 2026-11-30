# Builds the app's self-hosted fonts: ONE woff2 per face, holding only the
# characters the app uses (Hebrew block + basic Latin + a few symbols).
# The output in src/fonts/ is committed, so the normal build needs no Python.
# Re-run after adding text with new symbols:  pip install fonttools brotli
#   python3 scripts/subset-fonts.py
import glob, os, re
from fontTools.merge import Merger
from fontTools.subset import Subsetter, Options
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(__file__), '..')
FS = os.path.join(ROOT, 'node_modules', '@fontsource')
OUT = os.path.join(ROOT, 'src', 'fonts')
FACES = [  # (family dir, file prefix, weight)
    ('heebo', 'heebo', 400), ('heebo', 'heebo', 700), ('heebo', 'heebo', 800),
    ('outfit', 'outfit', 700), ('outfit', 'outfit', 800),  # POKIO brand guide v2: Outfit (Latin headings, numbers, wordmark) + Heebo (Hebrew) — two families
]
# every character in the source + the ranges any text can need
chars = set()
for f in glob.glob(os.path.join(ROOT, 'src', '**', '*.ts*'), recursive=True) + [os.path.join(ROOT, 'index.html')]:
    chars |= {ord(c) for c in open(f, encoding='utf8').read()}
keep = set(range(0x20, 0x7F)) | set(range(0x590, 0x600)) | {0xA0, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x200E, 0x200F}
keep |= {c for c in chars if 0xA0 <= c < 0x1F000 and not (0x590 <= c < 0x600)}

os.makedirs(OUT, exist_ok=True)
for fam, pre, w in FACES:
    parts = [p for p in (os.path.join(FS, fam, 'files', f'{pre}-{s}-{w}-normal.woff2') for s in ('latin', 'hebrew', 'latin-ext', 'symbols', 'math')) if os.path.exists(p)]
    tmp = []
    for p in parts:  # Merger wants plain sfnt files
        t = TTFont(p); t.flavor = None; q = p.replace('/', '_')[-60:] + '.ttf'; q = os.path.join('/tmp', q); t.save(q); tmp.append(q)
    font = Merger().merge(tmp) if len(tmp) > 1 else TTFont(tmp[0])
    opts = Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
    sub = Subsetter(opts); sub.populate(unicodes=keep); sub.subset(font)
    dst = os.path.join(OUT, f'{pre}-{w}.woff2'); font.flavor = 'woff2'; font.save(dst)
    have = set(font.getBestCmap())
    print(f'{os.path.basename(dst)}: {os.path.getsize(dst)//1024} KB, {len(have)} chars (from {len(parts)} subsets)')
    for q in tmp: os.remove(q)
