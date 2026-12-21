# PNG renders (out/) -> the app's two sizes: the full bust (480) and a close-up for round avatars (156)
import glob, os
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); dst = os.path.join(here, '..', '..', 'src', 'cast')
for f in sorted(glob.glob(os.path.join(os.environ.get('OUT', os.path.join(here, 'out')), '*.png'))):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA'); w = im.width
    im.resize((480, 480), Image.LANCZOS).save(f'{dst}/{n}.webp', quality=82, method=6)
    im.crop((int(w * .18), 0, int(w * .82), int(w * .64))).resize((156, 156), Image.LANCZOS).save(f'{dst}/{n}-s.webp', quality=84, method=6)
