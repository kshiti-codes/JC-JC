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


def on_paper(path: Path, margin=24) -> Image.Image:
    """Figures painted on cream paper: crop to the painting (lossless).
    The page blends the paper away (multiply + soft edge mask), so no pixel is erased."""
    rgb = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    paper = np.median(rgb[:40].reshape(-1, 3), axis=0)
    ink = np.linalg.norm(rgb - paper, axis=2) > 45
    ink = ndimage.binary_opening(ink, iterations=2)
    ys, xs = np.where(ink)
    h, w = ink.shape
    box = (max(xs.min() - margin, 0), max(ys.min() - margin, 0), min(xs.max() + margin, w), min(ys.max() + margin, h))
    return Image.open(path).convert("RGB").crop(box)


# ---------- Gate: facade with an empty doorway + two door leaves ----------
gate = Image.open(g("e9744f59e09e222a.png")).convert("RGBA").crop((25, 352, 731, 993))
A = np.array(gate)
H, W = A.shape[:2]
r, gr, b = (A[..., i].astype(int) for i in range(3))
X0, X1, Y0, Y1 = 244, 463, 262, 616  # door box in the cropped gate
brown = (A[..., 3] > 200) & (r - b > 30) & (r < 225) & (gr < 195) & (r > 50)
box = np.zeros_like(brown)
box[Y0:Y1, X0:X1] = brown[Y0:Y1, X0:X1]
box = ndimage.binary_closing(box, iterations=3)
# door = every pixel between the left- and right-most door pixel on each row (it is a solid shape)
door = np.zeros_like(box)
for y in range(Y0, Y1):
    xs = np.where(box[y])[0]
    if len(xs) > 8:
        door[y, xs.min():xs.max() + 1] = True
door = ndimage.binary_opening(door, iterations=2)
# Lanterns and garland strings hang in front of the door: they stay on the facade.
front = np.zeros_like(door)
lum = 0.3 * r + 0.59 * gr + 0.11 * b
for x0, x1, y0, y1 in [(255, 282, 250, 350), (285, 322, 255, 345), (395, 432, 255, 345), (432, 462, 250, 350)]:
    sl = (slice(y0, y1), slice(x0, x1))
    pearl = lum[sl] > 175
    orange = (r[sl] > 190) & (r[sl] - b[sl] > 90) & (gr[sl] > 90)
    front[sl] = pearl | orange
front = ndimage.binary_dilation(front, iterations=1) & door
# drop tiny specks: keep only sizeable pieces of lantern / garland
lab, k = ndimage.label(front)
sizes = ndimage.sum(front, lab, range(1, k + 1))
front = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= 60])
# lantern bodies: brighter gold than the wooden door, connected to the strings
gold = (lum > 140) & (r - b > 40)
lant = np.zeros_like(door)
for x0, x1 in [(285, 322), (395, 432)]:
    lant[262:345, x0:x1] = gold[262:345, x0:x1]
lant = ndimage.binary_dilation(lant, iterations=1) & door
lab, k = ndimage.label(lant)
sizes = ndimage.sum(lant, lab, range(1, k + 1))
front |= np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= 60])

hole = door & ~front
fac = A.copy()
fac[..., 3] = np.where(ndimage.binary_dilation(hole, iterations=0) if False else hole, 0, fac[..., 3])
save(Image.fromarray(fac, "RGBA"), "facade.png")

# door leaves: fill what the lanterns covered with the surrounding wood
bgr = cv2.cvtColor(A[..., :3], cv2.COLOR_RGB2BGR)
filled = cv2.inpaint(bgr, (front * 255).astype(np.uint8), 5, cv2.INPAINT_TELEA)
filled = cv2.cvtColor(filled, cv2.COLOR_BGR2RGB)
ys, xs = np.where(door)
dx0, dx1, dy0, dy1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
mid = 354  # the seam between the two leaves
for name, a0, a1 in [("door-left.png", dx0, mid), ("door-right.png", mid, dx1)]:
    leaf = np.dstack([filled, door * 255]).astype(np.uint8)[dy0:dy1, a0:a1]
    save(Image.fromarray(leaf, "RGBA"), name)
print("DOORWAY %", dict(left=round(dx0 / W * 100, 2), right=round((W - dx1) / W * 100, 2),
                       top=round(dy0 / H * 100, 2), bottom=round((H - dy1) / H * 100, 2),
                       w_of_h=round((dx1 - dx0) / H, 4), h_of_h=round((dy1 - dy0) / H, 4),
                       bottom_of_h=round((H - dy1) / H, 4), aspect=f"{W}/{H}"))

# ---------- Toran: the marigold garland from the decoration sheet ----------
deco = Image.open(g("58fc7029d2c126b1.png")).convert("RGBA")
save(trim(deco.crop((0, 0, deco.width, 272))), "toran.png")

# ---------- Cut-outs that are already transparent ----------
for key, h in {
    "scroll": "b36eabfe91ab8e9d.png",    # hanging banner for each function
    "mandap": "2fb42ab8b795d62b.png",
    "guests": "94eb2c13ed1a6390.png",    # seated guests facing the priest
}.items():
    save(trim(Image.open(g(h)).convert("RGBA")), f"{key}.png")

# ---------- Figures painted on paper: lift them off the paper ----------
for key, h in {
    "haldi": "582568fb118cfe88 3.jpeg",  # couple at haldi
    "ladies": "582568fb118cfe88 2.jpeg", # ladies' gathering (mehendi)
    "baraat": "582568fb118cfe88.jpeg",   # groom's procession
}.items():
    save(on_paper(g(h)), f"{key}.png")

# ---------- Full painting, copied untouched ----------
import shutil
shutil.copyfile(g("421f5009f2a8678c.jpeg"), OUT / "room.jpg")    # palace room behind the invitation
shutil.copyfile(g("bf0f3f78bc648b96.jpeg"), OUT / "arcade.jpg")  # arch over the river: the celebrations room
shutil.copyfile(SRC / "1723238A-8F9D-4EF5-8D9E-ACE0B996E719.png", OUT / "opener.png")  # 21:9 opener, never split
print("room.jpg, arcade.jpg, opener.png copied")

# ---------- Lake backdrop: river, bridge and town, without the painted gate ----------
# Left part of the panorama plus its mirror image, so it repeats sideways with no seam.
pano = Image.open(SRC / "24F3837E-A64C-4B29-B6E4-FA8EAAF8C15C.png").convert("RGB").crop((0, 0, 915, 640))
tile = Image.new("RGB", (pano.width * 2, pano.height))
tile.paste(pano, (0, 0))
tile.paste(pano.transpose(Image.FLIP_LEFT_RIGHT), (pano.width, 0))
save(tile, "lake.png")
