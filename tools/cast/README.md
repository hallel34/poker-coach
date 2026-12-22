# The players (3D characters)
Our own characters. Every face is a mix we made (`people.py`): shape, age, skin, hair, clothes and props. Nobody real is depicted.

- `human.py` reads the anatomical base head and mixes its shapes.
- `folk.py` makes a person from it: skin, eyes, hair and beard strands, clothes, four moods, hats and glasses.
- `cast.py` holds the hair growing, the materials and the props we sculpted in code.
- `people.py` is the seven players, the lights and the camera.

## Outside material
The base head, its shape targets, the skin pictures, eyes, lashes and clothes are MakeHuman assets, released under **CC0** (free for any use, no credit needed; we credit them anyway):
https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md, section C. No MakeHuman program code is used (that part is GPL). None of these files is in git; only our rendered pictures are.

## Running it
    uv venv -p 3.13 v && uv pip install -p v/bin/python bpy scikit-image scipy pillow
    # base/mpfb  = the unpacked MPFB 2.0.18 add-on (we read only its data/ folder)
    # base/sys   = the "MakeHuman system assets" pack (CC0); zipget.py fetches single files from it
    mkdir -p out && OUT=$PWD/out v/bin/python people.py 600 32 dani:calm dani:smile
    v/bin/python export.py          # writes src/cast/*.webp in two sizes

Moods: `calm`, `smile`, `sour`, `defeated`. A new player = one entry in `P` (people.py), a colour in `src/index.css` (`.c-<id>`), and a line in `src/Faces.tsx`.
