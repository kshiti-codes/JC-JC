"""Turn the paintings in /assets into the layers the invitation uses (public/art).

Lossless only: everything is written as PNG, nothing is resized or recompressed.
Run: python3 tools/prepare_art.py
"""
from pathlib import Path
import numpy as np
from PIL import Image
import cv2
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "assets", ROOT / "public" / "art"
OUT.mkdir(parents=True, exist_ok=True)
g = lambda h: SRC / f"Gemini_Generated_Image_{h}"


def save(im: Image.Image, name: str):
    im.save(OUT / name, optimize=True)  # PNG: lossless
    print(name, im.size)


def trim(im: Image.Image, pad=2) -> Image.Image:
    """Crop away fully transparent margins (alpha > 8 counts as content)."""
    a = np.array(im.getchannel("A")) > 8
    ys, xs = np.where(a)
    return im.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0),
                    min(xs.max() + pad + 1, im.width), min(ys.max() + pad + 1, im.height)))


# ---------- Opener door: the two leaves of the painted door, traced by hand ----------
# The door blends with the stone, so colour thresholds fail: the outline is a hand-picked polygon
# (image px), checked by overlay. The page clips the same polygon (in %) out of the painting.
from PIL import ImageDraw
op = Image.open(SRC / "opener-groom.jpg").convert("RGB")
POLY = [(1184, 470), (1184, 341), (1186, 321), (1188, 309), (1192, 301), (1198, 293), (1207, 285), (1219, 277), (1233, 269),
        (1240, 265), (1247, 269), (1261, 277), (1273, 285), (1282, 293), (1288, 301), (1292, 305), (1294, 309), (1296, 321),
        (1298, 341), (1298, 470)]
SEAM = 1240
bx0, by0 = min(x for x, _ in POLY), min(y for _, y in POLY)
bx1, by1 = max(x for x, _ in POLY) + 1, max(y for _, y in POLY) + 1  # exclusive
m = Image.new("L", op.size, 0)
ImageDraw.Draw(m).polygon(POLY, fill=255)
door = np.array(m) > 0
rgb = np.array(op)
# nothing hangs in front of this door, so the leaves are the painting itself
for name, a0, a1 in [("door-l.png", bx0, SEAM), ("door-r.png", SEAM, bx1)]:
    save(Image.fromarray(np.dstack([rgb, door * 255]).astype(np.uint8)[by0:by1, a0:a1], "RGBA"), name)
W, H = op.size
pct = lambda v, t: round(v / t * 100, 4)
print("DOOR %", dict(x0=pct(bx0, W), x1=pct(bx1, W), y0=pct(by0, H), y1=pct(by1, H), seam=pct(SEAM - bx0, bx1 - bx0)))

# ---------- Toran: the marigold garland from the decoration sheet ----------
deco = Image.open(g("58fc7029d2c126b1.png")).convert("RGBA")
save(trim(deco.crop((0, 0, deco.width, 272))), "toran.png")

# ---------- Opener door dressing: the toran, marigold strands and two hanging diyas from the same sheet ----------
# Drawn at 4x painting px over the box DECOR (painting px); it stays put in front of the door while the leaves swing.
DA = np.array(deco)
dlab, _ = ndimage.label(ndimage.binary_closing(DA[..., 3] > 20, iterations=3))
def piece(x, y):  # the sheet element under one of its pixels, on its own
    i = dlab[y, x]; sl = ndimage.find_objects(dlab)[i - 1]
    c = DA[sl].copy(); c[..., 3] = np.where(dlab[sl] == i, c[..., 3], 0)
    return Image.fromarray(c)
lamp, strand = piece(381, 1290), piece(582, 1200)  # the long-chain diya, the orange marigold strand
DECOR, S = (1140, 228, 1320, 400), 4
dress = Image.new("RGBA", ((DECOR[2] - DECOR[0]) * S, (DECOR[3] - DECOR[1]) * S))
def put(im, cx, top, w):
    im = im.resize((round(w * S), round(im.height * w * S / im.width)), Image.LANCZOS)
    dress.alpha_composite(im, (round((cx - DECOR[0]) * S - im.width / 2), round((top - DECOR[1]) * S)))
put(strand, 1162, 248, 8); put(strand, 1306, 248, 8)
put(lamp, 1176, 250, 19); put(lamp.transpose(Image.FLIP_LEFT_RIGHT), 1294, 250, 19)
put(trim(deco.crop((0, 0, deco.width, 272))), (1184 + 1299) / 2, 244, 134)
save(dress, "door-decor.png")

# ---------- Cut-outs that are already transparent ----------
for key, h in {
    "scroll": "b36eabfe91ab8e9d.png",    # hanging banner for each function
}.items():
    save(trim(Image.open(g(h)).convert("RGBA")), f"{key}.png")

# ---------- Function pictures, painted on cream paper: lift the figures off the paper ----------
# Solid matte (no colour-to-alpha, so the figures stay fully opaque): everything clearly darker than the
# paper, gaps closed, holes filled, specks dropped, edge softened by about a pixel. Pixels are untouched.
from PIL import ImageFilter
FUNCTIONS = ["haldi-couple", "ganesh-sthapna", "grah-shanti", "mosalu", "jawara", "jaan-prasthan", "hast-melap", "reception", "garba"]
THRESH = {"reception": 150, "garba": 120}  # their washes are darker than the others'
# garba: its paper is sampled beside the dancers (the sky wash above is pinker), and only the dancers are kept
PAPER = {"garba": (slice(1290, 1480), slice(65, 320))}
KEEP_BELOW = {"garba": 1100}
for name in FUNCTIONS:
    hc = Image.open(SRC / f"{name}.jpeg").convert("RGB")
    ha = np.asarray(hc).astype(int)
    paper = ha[PAPER.get(name, (slice(50, 300), slice(50, 300)))]
    ink = np.abs(ha - np.median(paper.reshape(-1, 3), 0)).sum(2) > THRESH.get(name, 100)
    ink[-12:] = False  # a stray coloured line along the very bottom edge
    ink[: KEEP_BELOW.get(name, 0)] = False
    ink = ndimage.binary_opening(ndimage.binary_fill_holes(ndimage.binary_closing(ink, iterations=4)), iterations=3)
    lab, k = ndimage.label(ink)
    ink = np.isin(lab, [i + 1 for i, sz in enumerate(ndimage.sum(ink, lab, range(1, k + 1))) if sz > 400])
    cut = hc.copy()
    cut.putalpha(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)))
    save(trim(cut), ("haldi" if name == "haldi-couple" else name) + ".png")

# ---------- Full painting, copied untouched ----------
import shutil
shutil.copyfile(SRC / "ghat-mandap.jpg", OUT / "room.jpg")           # riverside mandap: behind the door and the invitation
shutil.copyfile(g("bf0f3f78bc648b96.jpeg"), OUT / "arcade.jpg")  # arch over the river: the celebrations room
shutil.copyfile(SRC / "opener-groom.jpg", OUT / "opener.jpg")  # 21:9 opener, never split
shutil.copyfile(g("87032379069d1fbc.jpeg"), OUT / "ceremony.jpg")  # lakeside mandap: the last page (phones)
shutil.copyfile(g("d0be1d41d95f1454.jpeg"), OUT / "ceremony-wide.jpg")  # the same, wide (desktop, landscape)
print("room.jpg, arcade.jpg, opener.jpg, ceremony.jpg, ceremony-wide.jpg copied")

# ---------- Lake backdrop: river, bridge and town, without the painted gate ----------
# Left part of the panorama plus its mirror image, so it repeats sideways with no seam.
pano = Image.open(SRC / "24F3837E-A64C-4B29-B6E4-FA8EAAF8C15C.png").convert("RGB").crop((0, 0, 915, 640))
tile = Image.new("RGB", (pano.width * 2, pano.height))
tile.paste(pano, (0, 0))
tile.paste(pano.transpose(Image.FLIP_LEFT_RIGHT), (pano.width, 0))
save(tile, "lake.png")
