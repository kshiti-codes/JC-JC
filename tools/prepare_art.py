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
op = Image.open(SRC / "1723238A-8F9D-4EF5-8D9E-ACE0B996E719.png").convert("RGB")
POLY = [(1146, 478), (1146, 345), (1148, 330), (1150, 319), (1158, 308), (1172, 299), (1186, 292), (1200, 287),
        (1214, 292), (1228, 299), (1242, 308), (1250, 319), (1253, 330), (1255, 345), (1255, 478)]
SEAM = 1200
bx0, by0 = min(x for x, _ in POLY), min(y for _, y in POLY)
bx1, by1 = max(x for x, _ in POLY) + 1, max(y for _, y in POLY) + 1  # exclusive
m = Image.new("L", op.size, 0)
ImageDraw.Draw(m).polygon(POLY, fill=255)
door = np.array(m) > 0
rgb = np.array(op)
# The lantern and garland strings hang in front of the door: they stay put while the leaves swing.
wood = np.median(rgb[door], axis=0)
front = np.zeros_like(door)
for x0, y0, x1, y1 in [(1233, 280, 1252, 345), (1182, 280, 1193, 303)]:
    d = np.abs(rgb[y0:y1, x0:x1].astype(int) - wood).sum(2)
    front[y0:y1, x0:x1] = d > 80
front = ndimage.binary_closing(front, iterations=2)
lab, k = ndimage.label(front)
sizes = ndimage.sum(front, lab, range(1, k + 1))
front = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 25])
front = ndimage.binary_dilation(front, iterations=1)
fb = front & door
fy, fx = np.where(front)
fr = (fx.min(), fy.min(), fx.max() + 1, fy.max() + 1)
save(Image.fromarray(np.dstack([rgb, front * 255]).astype(np.uint8)[fr[1]:fr[3], fr[0]:fr[2]], "RGBA"), "door-front.png")
# leaves: what the lantern covered is filled with the surrounding wood
filled = cv2.inpaint(rgb, (fb * 255).astype(np.uint8), 4, cv2.INPAINT_TELEA)
for name, a0, a1 in [("door-l.png", bx0, SEAM), ("door-r.png", SEAM, bx1)]:
    save(Image.fromarray(np.dstack([filled, door * 255]).astype(np.uint8)[by0:by1, a0:a1], "RGBA"), name)
# Plain warm glow in the doorway's shape (drawn 4x for a clean edge; it is a smooth gradient, no detail lost).
S = 4
gw, gh = (bx1 - bx0) * S, (by1 - by0) * S
yy, xx = np.mgrid[0:gh, 0:gw]
r = np.clip(np.hypot((xx / gw - 0.5) / 0.7, (yy / gh - 0.62) / 0.6), 0, 1)[..., None]
inner, mid, outer = np.array([255, 244, 214]), np.array([246, 207, 134]), np.array([233, 169, 85])
col = np.where(r < 0.55, inner + (mid - inner) * (r / 0.55), mid + (outer - mid) * ((r - 0.55) / 0.45))
gm = Image.new("L", (gw, gh), 0)
ImageDraw.Draw(gm).polygon([((x - bx0) * S, (y - by0) * S) for x, y in POLY], fill=255)
save(Image.fromarray(np.dstack([col, np.array(gm)]).astype(np.uint8), "RGBA"), "door-glow.png")
W, H = op.size
pct = lambda v, t: round(v / t * 100, 4)
print("DOOR %", dict(x0=pct(bx0, W), x1=pct(bx1, W), y0=pct(by0, H), y1=pct(by1, H), seam=pct(SEAM - bx0, bx1 - bx0)))
print("FRONT %", dict(x0=pct(fr[0], W), x1=pct(fr[2], W), y0=pct(fr[1], H), y1=pct(fr[3], H)))
print("POLY % of box", [(pct(x - bx0, bx1 - bx0), pct(y - by0, by1 - by0)) for x, y in POLY])

# ---------- Toran: the marigold garland from the decoration sheet ----------
deco = Image.open(g("58fc7029d2c126b1.png")).convert("RGBA")
save(trim(deco.crop((0, 0, deco.width, 272))), "toran.png")

# ---------- Cut-outs that are already transparent ----------
for key, h in {
    "scroll": "b36eabfe91ab8e9d.png",    # hanging banner for each function
}.items():
    save(trim(Image.open(g(h)).convert("RGBA")), f"{key}.png")

# ---------- Function pictures, painted on cream paper: lift the figures off the paper ----------
# Solid matte (no colour-to-alpha, so the figures stay fully opaque): everything clearly darker than the
# paper, gaps closed, holes filled, specks dropped, edge softened by about a pixel. Pixels are untouched.
from PIL import ImageFilter
FUNCTIONS = ["haldi-couple", "ganesh-sthapna", "grah-shanti", "mosalu", "jawara", "jaan-prasthan", "hast-melap", "reception"]
THRESH = {"reception": 150}  # its pink wash is darker than the others'
for name in FUNCTIONS:
    hc = Image.open(SRC / f"{name}.jpeg").convert("RGB")
    ha = np.asarray(hc).astype(int)
    ink = np.abs(ha - np.median(ha[50:300, 50:300].reshape(-1, 3), 0)).sum(2) > THRESH.get(name, 100)
    ink[-4:] = False  # a stray coloured line along the very bottom edge
    ink = ndimage.binary_opening(ndimage.binary_fill_holes(ndimage.binary_closing(ink, iterations=4)), iterations=3)
    lab, k = ndimage.label(ink)
    ink = np.isin(lab, [i + 1 for i, sz in enumerate(ndimage.sum(ink, lab, range(1, k + 1))) if sz > 400])
    cut = hc.copy()
    cut.putalpha(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)))
    save(trim(cut), ("haldi" if name == "haldi-couple" else name) + ".png")

# ---------- Full painting, copied untouched ----------
import shutil
shutil.copyfile(g("421f5009f2a8678c.jpeg"), OUT / "room.jpg")    # palace room behind the invitation
shutil.copyfile(g("bf0f3f78bc648b96.jpeg"), OUT / "arcade.jpg")  # arch over the river: the celebrations room
shutil.copyfile(SRC / "1723238A-8F9D-4EF5-8D9E-ACE0B996E719.png", OUT / "opener.png")  # 21:9 opener, never split
shutil.copyfile(g("87032379069d1fbc.jpeg"), OUT / "ceremony.jpg")  # lakeside mandap: the last page (phones)
shutil.copyfile(g("d0be1d41d95f1454.jpeg"), OUT / "ceremony-wide.jpg")  # the same, wide (desktop, landscape)
print("room.jpg, arcade.jpg, opener.png, ceremony.jpg, ceremony-wide.jpg copied")

# ---------- Lake backdrop: river, bridge and town, without the painted gate ----------
# Left part of the panorama plus its mirror image, so it repeats sideways with no seam.
pano = Image.open(SRC / "24F3837E-A64C-4B29-B6E4-FA8EAAF8C15C.png").convert("RGB").crop((0, 0, 915, 640))
tile = Image.new("RGB", (pano.width * 2, pano.height))
tile.paste(pano, (0, 0))
tile.paste(pano.transpose(Image.FLIP_LEFT_RIGHT), (pano.width, 0))
save(tile, "lake.png")
