"""Compose the 21:9 scene images from the painted pieces in ./assets/.

Option C of the build: the supplied artwork is a kit (two 21:9 openers, one 21:9 hall,
portrait cut-outs and vignettes), so scenes 3-8 are assembled here on a painted wall.
Photo windows are filled with pure green (0,255,0), as the spec's painted windows are;
prepare_web.py detects them with OpenCV and turns them transparent.

Writes assets/<spec name>.png and tools/compose_meta.json (text and flame positions,
in percent of the scene).
Run:  python3 tools/compose_scenes.py
"""
import json, math, os
import numpy as np, cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'assets')
W, H = 2560, 1097          # 21:9, same ratio as the openers (1493x640)
FLOOR = 0.80               # wall / floor line, fraction of H
GREEN = np.array([0, 255, 0], np.float32)

SRC = {
    'opener':  '1723238A-8F9D-4EF5-8D9E-ACE0B996E719.png',
    'openerG': '24F3837E-A64C-4B29-B6E4-FA8EAAF8C15C.png',
    'hall':    'Gemini_Generated_Image_421f5009f2a8678c.jpeg',
    'lake':    'Gemini_Generated_Image_23d88ac829422a3b.jpeg',
    'jharokha':'Gemini_Generated_Image_246d7ea79a34aa7a.png',
    'pavilion':'Gemini_Generated_Image_2fb42ab8b795d62b.png',
    'haldi':   'Gemini_Generated_Image_582568fb118cfe88 2.jpeg',
    'couple':  'Gemini_Generated_Image_582568fb118cfe88 3.jpeg',
    'baraat':  'Gemini_Generated_Image_582568fb118cfe88.jpeg',
    'sheet':   'Gemini_Generated_Image_58fc7029d2c126b1.png',
    'arch':    'Gemini_Generated_Image_6e951770041a3302.png',
    'guests':  'Gemini_Generated_Image_94eb2c13ed1a6390.png',
    'scroll':  'Gemini_Generated_Image_b36eabfe91ab8e9d.png',
    'archview':'Gemini_Generated_Image_bf0f3f78bc648b96.jpeg',
}
# pieces of the decoration sheet (x, y, w, h), found by connected components on alpha
SHEET = {'toran': (19, 22, 719, 252), 'ribbon': (450, 765, 280, 90),
         'diyaL': (292, 1063, 66, 161), 'diyaLong': (342, 1064, 79, 241), 'diyaR': (398, 1064, 67, 160)}


def load(name):
    im = Image.open(os.path.join(A, SRC[name]))
    return np.array(im.convert('RGBA')).astype(np.float32) / 255.0


def sheet_piece(key):
    s = load('sheet'); x, y, w, h = SHEET[key]
    p = s[y:y + h, x:x + w].copy()
    # keep only the largest alpha component (drop bits of neighbours inside the box)
    m = (p[:, :, 3] > 0.05).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(m, np.ones((5, 5), np.uint8)))
    k = 1 + int(np.argmax(st[1:, 4]))
    p[:, :, 3] *= (lab == k)
    return p


def crop_alpha(p):
    ys, xs = np.where(p[:, :, 3] > 0.02)
    return p[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def resize(p, s):
    h, w = p.shape[:2]
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    # premultiply so transparent edges do not bleed grey
    q = p.copy(); q[:, :, :3] *= q[:, :, 3:4]
    q = cv2.resize(q, (nw, nh), interpolation=cv2.INTER_LANCZOS4 if s > 1 else cv2.INTER_AREA)
    q = np.clip(q, 0, 1)
    a = q[:, :, 3:4]
    q[:, :, :3] = np.where(a > 1e-4, q[:, :, :3] / np.maximum(a, 1e-4), 0)
    return np.clip(q, 0, 1)


def noise(shape, sigma, rng):
    """smooth noise in [-1,1]-ish, made at low resolution and scaled up (fast)."""
    h, w = shape
    f = max(1, int(sigma / 3))
    n = rng.standard_normal((h // f + 2, w // f + 2)).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 3)
    n = cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC)
    return n / (n.std() + 1e-6)


def wall(seed, warm=0.0):
    """Painted ivory wall with a marble floor, toned to match the hall scene."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    fy = FLOOR
    top = np.array([0.905, 0.84, 0.735]); mid = np.array([0.945, 0.905, 0.825])
    low = np.array([0.86, 0.80, 0.70])
    t1 = np.clip(y / 0.25, 0, 1)
    t2 = np.clip((y - 0.45) / (fy - 0.45), 0, 1) ** 2
    col = top * (1 - t1[..., None]) + mid * t1[..., None]
    col = col * (1 - t2[..., None]) + low * t2[..., None]
    floor_far = np.array([0.89, 0.83, 0.71]); floor_near = np.array([0.80, 0.72, 0.61])
    tf = np.clip((y - fy) / (1 - fy), 0, 1)
    fcol = floor_far * (1 - tf[..., None]) + floor_near * tf[..., None]
    isf = (y >= fy)[..., None]
    col = np.where(isf, fcol, col)
    img = np.broadcast_to(col, (H, 1, 3)).repeat(W, 1).astype(np.float32).copy()
    # skirting shadow and a thin stone ledge at the wall/floor line
    yy = np.arange(H, dtype=np.float32)[:, None]
    fl = fy * H
    img *= (1 - 0.10 * np.exp(-((yy - fl + 6) / 10) ** 2))[..., None]
    img += (0.05 * np.exp(-((yy - fl - 3) / 2.5) ** 2))[..., None]
    # watercolour mottling, paper grain, faint marble tiles on the floor
    m = 0.035 * noise((H, W), 180, rng) + 0.018 * noise((H, W), 45, rng) + 0.008 * noise((H, W), 9, rng)
    img *= (1 + m)[..., None]
    xx = np.arange(W, dtype=np.float32)[None, :]
    tiles = (np.abs(((xx - W / 2) / (W * 0.12 + (yy - fl) * 1.8 + 1e-3)) % 1 - 0.5) > 0.495) & (yy > fl + 4)
    img[tiles] *= 0.965
    # soft vignette
    vx = (xx / W - 0.5) * 2
    img *= (1 - 0.06 * vx ** 2)[..., None]
    if warm:
        img[..., 0] *= 1 + warm; img[..., 2] *= 1 - warm
    return np.clip(img, 0, 1)


class Canvas:
    def __init__(self, rgb):
        self.rgb = rgb.astype(np.float32)
        self.hole = np.zeros(rgb.shape[:2], np.float32)   # 1 = photo window

    def paste(self, p, cx, top, s=1.0, flip=False, mode='normal', shadow=0.0, opacity=1.0, anchor='top'):
        """paste piece p (RGBA float) scaled by s, centred on cx (px); top edge at `top` px."""
        if flip: p = p[:, ::-1]
        if s != 1.0: p = resize(p, s)
        h, w = p.shape[:2]
        x0 = int(round(cx - w / 2)); y0 = int(round(top if anchor == 'top' else top - h))
        if shadow:
            pad = 40   # room for the blur, so the shadow is not cut off at the piece's box
            a = np.pad(p[:, :, 3], pad)
            sh = cv2.GaussianBlur(a, (0, 0), 9) * shadow
            self._blend_alpha(np.zeros(sh.shape + (3,), np.float32) + np.array([0.35, 0.25, 0.15], np.float32), sh, x0 + 8 - pad, y0 + 12 - pad, 'normal')
        self._blend_alpha(p[:, :, :3], p[:, :, 3] * opacity, x0, y0, mode)
        return (x0, y0, w, h)

    def _blend_alpha(self, rgb, a, x0, y0, mode):
        h, w = a.shape
        X0, Y0 = max(0, x0), max(0, y0); X1, Y1 = min(W, x0 + w), min(H, y0 + h)
        if X1 <= X0 or Y1 <= Y0: return
        sr = rgb[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]; sa = a[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0, None]
        dst = self.rgb[Y0:Y1, X0:X1]
        src = dst * sr if mode == 'multiply' else sr
        self.rgb[Y0:Y1, X0:X1] = dst * (1 - sa) + src * sa
        self.hole[Y0:Y1, X0:X1] *= (1 - sa[..., 0])

    def window(self, mask, x0, y0):
        """mark a photo window: mask (float 0..1) at x0,y0. Later pastes cover it."""
        h, w = mask.shape
        X0, Y0 = max(0, x0), max(0, y0); X1, Y1 = min(W, x0 + w), min(H, y0 + h)
        m = mask[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
        self.hole[Y0:Y1, X0:X1] = np.maximum(self.hole[Y0:Y1, X0:X1], m)

    def save(self, path):
        out = self.rgb * (1 - self.hole[..., None]) + GREEN / 255 * self.hole[..., None]
        Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)


def pct(x, y): return [round(100 * x / W, 2), round(100 * y / H, 2)]


def flame_in(p):
    """centre of the brightest yellow blob (a lamp flame) inside a piece, in piece px."""
    rgb = (p[:, :, :3] * 255).astype(np.uint8)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    m = ((hsv[..., 0] >= 12) & (hsv[..., 0] <= 35) & (hsv[..., 1] > 70) & (hsv[..., 2] > 200) & (p[:, :, 3] > 0.5)).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(m)
    if n < 2: return None
    k = 1 + int(np.argmax(st[1:, 4]))
    return cen[k]


META = {}


def hang_diya(cv, key, cx, top, s, flames, flip=False):
    p = crop_alpha(sheet_piece(key))
    if flip: p = p[:, ::-1]
    x0, y0, w, h = cv.paste(p, cx, top, s, shadow=0.25)
    f = flame_in(resize(p, s))
    if f is not None: flames.append(pct(x0 + f[0], y0 + f[1]) + [1.0])


# ---------------------------------------------------------------- scene 2: hall with blank panel
def openers():
    for k, name in (('opener', 'opener.jpg'), ('openerG', 'opener-groom.jpg')):
        im = Image.open(os.path.join(A, SRC[k])).convert('RGB').resize((W, H), Image.LANCZOS)
        im.save(os.path.join(A, name), quality=95)


def scene2():
    im = np.array(Image.open(os.path.join(A, SRC['hall'])).convert('RGB')).astype(np.float32) / 255
    # inner picture of the centre frame (hall px, measured on a gridded crop): x 599-892, y 241-405
    x0, y0, x1, y1 = 600, 242, 891, 404
    rng = np.random.default_rng(2)
    h, w = y1 - y0, x1 - x0
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx / w - 0.5) * 2) ** 2 + ((yy / h - 0.5) * 2) ** 2)
    base = np.array([0.965, 0.935, 0.865], np.float32)
    par = base * (1 - 0.07 * np.clip(d - 0.3, 0, 1))[..., None]
    par = par * (1 + 0.025 * noise((h, w), 30, rng) + 0.01 * noise((h, w), 6, rng))[..., None]
    # thin gold inner rule
    r = np.zeros((h, w), np.float32)
    r[6:8, 6:-6] = 1; r[-8:-6, 6:-6] = 1; r[6:-6, 6:8] = 1; r[6:-6, -8:-6] = 1
    gold = np.array([0.74, 0.58, 0.30], np.float32)
    par = par * (1 - 0.8 * r[..., None]) + gold * 0.8 * r[..., None]
    # feather 2px into the frame edge
    im[y0:y1, x0:x1] = par
    im = cv2.resize(im, (W, H), interpolation=cv2.INTER_LANCZOS4)
    cv = Canvas(np.clip(im, 0, 1))
    cv.save(os.path.join(A, 'scene2.png'))
    sx, sy = W / 1493, H / 640
    META['scene2'] = {'panel': [round(100 * x0 / 1493, 2), round(100 * y0 / 640, 2), round(100 * (x1 - x0) / 1493, 2), round(100 * (y1 - y0) / 640, 2)]}


# ---------------------------------------------------------------- scene 3: couple frames
def scene3():
    cv = Canvas(wall(3))
    flames = []
    j = load('jharokha')
    hole = np.zeros(j.shape[:2], np.float32)
    a = j[:, :, 3]
    m = (a < 0.5).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    for i in range(1, n):
        x, y, w, h, ar = st[i]
        if ar > 50000 and x > 0 and y > 0: hole[lab == i] = 1
    hole = cv2.dilate(hole, np.ones((9, 9), np.uint8))   # tuck under the painted edge
    jc = j[72:1273, 23:732]; hc = hole[72:1273, 23:732]
    s = 0.74 * H / jc.shape[0]
    plates = []
    for cx, flip in ((0.27 * W, False), (0.73 * W, True)):
        hm = resize(np.dstack([hc] * 4), s)[:, :, 0]
        if flip: hm = hm[:, ::-1]
        w = hm.shape[1]; top = 0.045 * H
        cv.window(hm, int(round(cx - w / 2)), int(round(top)))
        x0, y0, w, h = cv.paste(jc, cx, top, s, flip=flip, shadow=0.35)
        plates.append(pct(cx, y0 + h + 0.035 * H))
    toran = crop_alpha(sheet_piece('toran'))
    for cx in (0.5 * W,):
        cv.paste(toran, cx, -0.01 * H, 0.98, shadow=0.2)
    hang_diya(cv, 'diyaLong', 0.06 * W, -0.02 * H, 1.5, flames)
    hang_diya(cv, 'diyaLong', 0.94 * W, -0.02 * H, 1.5, flames, flip=True)
    cv.save(os.path.join(A, 'scene3.png'))
    META['scene3'] = {'plates': plates, 'text': pct(0.5 * W, 0.55 * H), 'flames': flames}


# ---------------------------------------------------------------- scene 4: family frames
def scene4():
    cv = Canvas(wall(4))
    flames = []
    sc = crop_alpha(load('scroll'))
    # inner cream panel: a smooth rounded shape fitted inside the floral border and corner
    # flourishes (measured on the cut-out: centre 333,560 px; half sizes 150 x 255)
    hh, ww = sc.shape[:2]
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    se = np.abs((xx - 333) / 168) ** 3.4 + np.abs((yy - 565) / 285) ** 3.4
    inner = np.clip((1 - se) * 40, 0, 1).astype(np.float32)
    # cut the window out of the scroll so the photo shows through
    scw = sc.copy(); scw[:, :, 3] *= (1 - inner)
    s = 0.76 * H / sc.shape[0]
    plates = []
    for cx in (0.25 * W, 0.75 * W):
        hm = resize(np.dstack([inner] * 4), s)[:, :, 0]
        top = 0.02 * H
        cv.window(hm, int(round(cx - hm.shape[1] / 2)), int(round(top)))
        x0, y0, w, h = cv.paste(scw, cx, top, s, shadow=0.3)
        plates.append(pct(cx, y0 + h + 0.03 * H))
    hang_diya(cv, 'diyaL', 0.42 * W, 0.0, 1.6, flames)
    hang_diya(cv, 'diyaR', 0.58 * W, 0.0, 1.6, flames)
    cv.save(os.path.join(A, 'scene4.png'))
    META['scene4'] = {'plates': plates, 'text': pct(0.5 * W, 0.52 * H), 'flames': flames}


# ---------------------------------------------------------------- scene 5: gallery wall
def marigold_stamps():
    """round crops of single marigold flowers from the toran (centres = distance-transform peaks)."""
    t = sheet_piece('toran')
    rgb8 = (t[:, :, :3] * 255).astype(np.uint8)
    hsv = cv2.cvtColor(rgb8, cv2.COLOR_RGB2HSV)
    m = ((hsv[..., 0] >= 5) & (hsv[..., 0] <= 28) & (hsv[..., 1] > 150) & (hsv[..., 2] > 170) & (t[:, :, 3] > 0.9)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    d = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    peaks = (d == cv2.dilate(d, np.ones((15, 15), np.uint8))) & (d >= 8) & (d <= 13)
    ys, xs = np.where(peaks)
    out, used = [], []
    r = 14
    for y, x in sorted(zip(ys, xs), key=lambda p: -d[p]):
        if any((x - u) ** 2 + (y - v) ** 2 < 16 ** 2 for u, v in used): continue
        if not (r <= x < t.shape[1] - r and r <= y < t.shape[0] - r): continue
        used.append((x, y))
        p = t[y - r:y + r, x - r:x + r].copy()
        yy, xx = np.mgrid[-r:r, -r:r]
        circ = np.clip((d[y, x] + 2 - np.sqrt(xx ** 2 + yy ** 2)) / 2, 0, 1)
        p[:, :, 3] = circ * np.clip(cv2.GaussianBlur(m[y - r:y + r, x - r:x + r].astype(np.float32), (0, 0), 0.8) * 1.5, 0, 1)
        out.append(p)
    return out


def scene5():
    cv = Canvas(wall(5))
    rng = np.random.default_rng(5)
    flowers = marigold_stamps()
    nails = [0.03 * W, 0.5 * W, 0.97 * W]; ny = 0.30 * H; sag = 0.075 * H

    def rope_y(x):
        if x < nails[1]:
            u = (x - nails[0]) / (nails[1] - nails[0])
        else:
            u = (x - nails[1]) / (nails[2] - nails[1])
        return ny + sag * 4 * u * (1 - u)
    # twine under the flowers
    tw = np.zeros((H, W), np.uint8)
    pts = np.array([[x, rope_y(x)] for x in np.linspace(nails[0], nails[2], 400)], np.int32)
    cv2.polylines(tw, [pts], False, 255, 5, cv2.LINE_AA)
    cv._blend_alpha(np.zeros((H, W, 3), np.float32) + np.array([0.55, 0.42, 0.25], np.float32), tw.astype(np.float32) / 255, 0, 0, 'normal')
    polys = [0.12, 0.27, 0.42, 0.58, 0.73, 0.88]
    angles = [-5, 3.5, -2.5, 4, -3.5, 2.5]
    # polaroids first (strings to the rope), then flowers on top
    pw, ph = int(0.112 * W), int(0.112 * W * 1.18)
    win = int(pw * 0.86)
    for i, (u, ang) in enumerate(zip(polys, angles)):
        cx = u * W; ry = rope_y(cx)
        top = ry + 0.055 * H
        # string
        st = np.zeros((H, W), np.uint8)
        cv2.line(st, (int(cx), int(ry)), (int(cx), int(top + 10)), 255, 2, cv2.LINE_AA)
        cv._blend_alpha(np.zeros((H, W, 3), np.float32) + np.array([0.5, 0.38, 0.22], np.float32), st.astype(np.float32) / 255, 0, 0, 'normal')
        card = np.zeros((ph, pw, 4), np.float32)
        card[:, :, :3] = np.array([0.985, 0.972, 0.94], np.float32) * (1 + 0.01 * noise((ph, pw), 12, rng))[..., None]
        card[:, :, 3] = 1
        mk = np.zeros((ph, pw), np.float32)
        m0 = (pw - win) // 2
        mk[m0:m0 + win, m0:pw - m0] = 1
        # clip (wooden peg) at the top
        peg = np.zeros((ph + 40, pw, 4), np.float32); peg[40:] = card
        pmk = np.zeros((ph + 40, pw), np.float32); pmk[40:] = mk
        px0 = pw // 2 - 9
        peg[22:62, px0:px0 + 18, :3] = np.array([0.72, 0.55, 0.35], np.float32); peg[22:62, px0:px0 + 18, 3] = 1
        peg[22:62, px0 + 8:px0 + 10, :3] *= 0.7
        Mr = cv2.getRotationMatrix2D((pw / 2, 0), ang, 1.0)
        ow, oh = pw + 120, ph + 120
        Mr[0, 2] += 60; Mr[1, 2] += 20
        rp = cv2.warpAffine(peg, Mr, (ow, oh), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        rm = cv2.warpAffine(pmk, Mr, (ow, oh), flags=cv2.INTER_LINEAR, borderValue=0)
        x0 = int(cx - ow / 2); y0 = int(top - 20)
        # shadow, card, then the window
        cv._blend_alpha(np.zeros((oh, ow, 3), np.float32) + np.array([0.3, 0.22, 0.14], np.float32), cv2.GaussianBlur(rp[:, :, 3], (0, 0), 10) * 0.35, x0 + 10, y0 + 16, 'normal')
        cv._blend_alpha(rp[:, :, :3], rp[:, :, 3], x0, y0, 'normal')
        cv.window(rm, x0, y0)
    # marigold flowers along the rope
    x = nails[0]
    k = 0
    while x <= nails[2]:
        f = flowers[k % len(flowers)]; k += 1
        s = rng.uniform(1.35, 1.65)
        fr = resize(f, s)
        rot = cv2.getRotationMatrix2D((fr.shape[1] / 2, fr.shape[0] / 2), rng.uniform(0, 360), 1)
        fr = cv2.warpAffine(fr, rot, (fr.shape[1], fr.shape[0]), borderValue=(0, 0, 0, 0))
        cv._blend_alpha(fr[:, :, :3], fr[:, :, 3], int(x - fr.shape[1] / 2), int(rope_y(x) - fr.shape[0] / 2), 'normal')
        x += fr.shape[1] * 0.55
    cv.save(os.path.join(A, 'scene5.png'))
    META['scene5'] = {'text': pct(0.5 * W, 0.13 * H)}


# ---------------------------------------------------------------- scene 6: events hall
def scene6():
    cv = Canvas(wall(6))
    flames = []
    arch = crop_alpha(load('arch'))
    s = 0.70 * H / arch.shape[0]
    ribbon = crop_alpha(sheet_piece('ribbon'))
    vign = [('haldi', None), ('baraat', None), ('pavilion', None), ('couple', None)]
    centers = [0.125, 0.375, 0.625, 0.875]
    alc, banners = [], []
    for (name, _), u in zip(vign, centers):
        cx = u * W; top = 0.035 * H
        aw = arch.shape[1] * s
        # vignette inside the arch opening (multiply: cream paper melts into the wall)
        if name == 'pavilion':
            v = crop_alpha(load('pavilion'))
            vs = 0.40 * aw / v.shape[1] * 1.15
            cv.paste(v, cx, top + 0.70 * H * 0.98 - v.shape[0] * vs, vs, shadow=0.2)
        else:
            v = load(name)
            rgb = v[:, :, :3]
            ys = {'haldi': 820, 'baraat': 640, 'couple': 600}[name]
            v = v[ys:, :]
            # fade the top edge of the vignette into the wall
            fade = np.clip(np.linspace(0, 1, v.shape[0]) / 0.18, 0, 1)[:, None]
            v[:, :, 3] = fade
            vs = 0.62 * aw / v.shape[1]
            cv.paste(v, cx, top + 0.70 * H * 0.985 - v.shape[0] * vs, vs, mode='multiply')
        x0, y0, w, h = cv.paste(arch, cx, top, s, shadow=0.3)
        alc.append(pct(cx, y0 + h * 0.55) + [round(100 * w / W, 2), round(100 * h / H, 2)])
        # the ribbon is not baked in: the page places ribbon.png here so it can unfurl
        bs = 0.21 * W / ribbon.shape[1]
        bw, bh = ribbon.shape[1] * bs, ribbon.shape[0] * bs
        banners.append([round(100 * (cx - bw / 2) / W, 2), round(100 * 0.745, 2), round(100 * bw / W, 2), round(100 * bh / H, 2)])
    cv.save(os.path.join(A, 'scene6.png'))
    Image.fromarray((np.clip(ribbon, 0, 1) * 255).astype(np.uint8), 'RGBA').save(os.path.join(A, 'ribbon.png'))
    META['scene6'] = {'alcoves': alc, 'banners': banners, 'flames': flames}


# ---------------------------------------------------------------- exit: archway to the terrace
def exit_scene():
    cv = Canvas(wall(7, warm=0.01))
    flames = []
    v = load('archview')
    h, w = v.shape[:2]
    sc_ = H / h
    vw = int(round(w * sc_))
    base = cv.rgb[:, int(0.5 * W - vw / 2) - 40:int(0.5 * W - vw / 2), :].mean(1)          # wall colour per row, left of the arch
    base2 = cv.rgb[:, int(0.5 * W + vw / 2):int(0.5 * W + vw / 2) + 40, :].mean(1)
    vr = cv2.resize(v[:, :, :3], (vw, H), interpolation=cv2.INTER_LANCZOS4)
    eL = vr[:, :30].mean(1); eR = vr[:, -30:].mean(1)
    gL = cv2.GaussianBlur((base / np.maximum(eL, 1e-3))[:, None, :], (0, 0), 25)[:, 0]
    gR = cv2.GaussianBlur((base2 / np.maximum(eR, 1e-3))[:, None, :], (0, 0), 25)[:, 0]
    u = np.linspace(0, 1, vw, dtype=np.float32)[None, :, None]
    gain = gL[:, None, :] * (1 - u) + gR[:, None, :] * u
    # only correct the outer wall part, keep the view's colours in the middle
    keep = np.clip(np.abs(u - 0.5) * 2 / 0.6 - 0.4, 0, 1) ** 1.5
    vr = vr * (1 + (gain - 1) * keep)
    xx = np.linspace(0, 1, vw, dtype=np.float32)[None, :]; yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    al = np.clip(np.minimum(xx, 1 - xx) / 0.16, 0, 1) ** 1.3 * np.clip(yy / 0.04, 0, 1)
    cv._blend_alpha(np.clip(vr, 0, 1), al, int(0.5 * W - vw / 2), 0, 'normal')
    # golden evening light inside the arch
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    g = np.exp(-(((xx - 0.5 * W) / (0.14 * W)) ** 2 + ((yy - 0.50 * H) / (0.30 * H)) ** 2))
    glow = np.array([1.0, 0.82, 0.48], np.float32)
    cv.rgb = 1 - (1 - cv.rgb) * (1 - 0.30 * g[..., None] * glow)
    hang_diya(cv, 'diyaLong', 0.20 * W, -0.02 * H, 1.6, flames)
    hang_diya(cv, 'diyaLong', 0.80 * W, -0.02 * H, 1.6, flames, flip=True)
    hang_diya(cv, 'diyaL', 0.31 * W, 0.0, 1.5, flames)
    hang_diya(cv, 'diyaR', 0.69 * W, 0.0, 1.5, flames)
    cv.save(os.path.join(A, 'exit.png'))
    META['exit'] = {'flames': flames}


# ---------------------------------------------------------------- mandap: lakeside panorama
def mandap():
    og = np.array(Image.open(os.path.join(A, SRC['openerG'])).convert('RGB')).astype(np.float32) / 255
    ob = np.array(Image.open(os.path.join(A, SRC['opener'])).convert('RGB')).astype(np.float32) / 255
    lk = np.array(Image.open(os.path.join(A, SRC['lake'])).convert('RGB')).astype(np.float32) / 255
    og = cv2.resize(og, (W, H), interpolation=cv2.INTER_LANCZOS4)
    ob = cv2.resize(ob, (W, H), interpolation=cv2.INTER_LANCZOS4)
    s = H / lk.shape[0]
    lk = cv2.resize(lk, (round(lk.shape[1] * s), H), interpolation=cv2.INTER_LANCZOS4)
    out = np.zeros((H, W, 3), np.float32)
    # left: Golden Bridge (groom opener x 0-0.40); right: Laxmi Vilas (bride opener x 0.04-0.52)
    Lw = int(0.40 * W); out[:, :Lw] = og[:, :Lw]
    Rsrc0 = int(0.04 * W); Rw = int(0.47 * W)
    out[:, W - Rw:] = ob[:, Rsrc0:Rsrc0 + Rw]
    # left half fades into the right half under the centre
    def put(src, x0, feather):
        w = src.shape[1]
        xx = np.arange(w, dtype=np.float32)
        a = np.clip(np.minimum(xx, w - 1 - xx) / feather, 0, 1)[None, :, None]
        X0, X1 = max(0, x0), min(W, x0 + w)
        out[:, X0:X1] = out[:, X0:X1] * (1 - a[:, X0 - x0:X1 - x0]) + src[:, X0 - x0:X1 - x0] * a[:, X0 - x0:X1 - x0]
    # fill the gap between the two halves with a stretched slice so nothing is empty
    gap0, gap1 = Lw, W - Rw
    if gap1 > gap0:
        out[:, gap0:gap1] = cv2.resize(og[:, int(0.40 * W):int(0.44 * W)], (gap1 - gap0, H))
    put(ob[:, Rsrc0:Rsrc0 + Rw], W - Rw, 140)
    # match the centre painting to its neighbours row by row (sky and water tones differ)
    lx0 = int(0.5 * W - lk.shape[1] / 2)
    nL = out[:, lx0 - 60:lx0].mean(1); nR = out[:, lx0 + lk.shape[1]:lx0 + lk.shape[1] + 60].mean(1)
    eL = lk[:, :60].mean(1); eR = lk[:, -60:].mean(1)
    gL = cv2.GaussianBlur((nL / np.maximum(eL, 1e-3))[:, None, :], (0, 0), 30)[:, 0]
    gR = cv2.GaussianBlur((nR / np.maximum(eR, 1e-3))[:, None, :], (0, 0), 30)[:, 0]
    u = np.linspace(0, 1, lk.shape[1], dtype=np.float32)[None, :, None]
    keep = np.clip(np.abs(u - 0.5) * 2, 0, 1) ** 1.2          # full correction at the edges only
    lk = np.clip(lk * (1 + ((gL[:, None, :] * (1 - u) + gR[:, None, :] * u) - 1) * keep), 0, 1)
    put(lk, lx0, 170)
    cv = Canvas(np.clip(out, 0, 1))
    # warm sunset grade
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    sun = np.array([1.0, 0.86, 0.70], np.float32)
    cv.rgb = cv.rgb * (1 - 0.18 * (1 - yy)) + cv.rgb * sun * 0.18 * (1 - yy)
    # guests seated from behind, both sides of the aisle
    g = load('guests')[905:, :].copy()
    xx = np.linspace(0, 1, g.shape[1], dtype=np.float32)[None, :]
    g[:, :, 3] *= np.clip(np.minimum(xx, 1 - xx) / 0.10, 0, 1)
    gs = 0.40 * H / g.shape[0]
    cv.paste(g, 0.5 * W, H - g.shape[0] * gs, gs)
    # small easel board on the right: the hanging scroll on a wooden stand
    board = crop_alpha(load('scroll'))
    bs = 0.30 * H / board.shape[0]
    bx = 0.84 * W; btop = 0.52 * H
    legs = np.zeros((H, W), np.uint8)
    bw = board.shape[1] * bs
    for (x1, y1, x2, y2) in [(bx - bw * 0.35, btop + 20, bx - bw * 0.62, H * 0.97), (bx + bw * 0.35, btop + 20, bx + bw * 0.62, H * 0.97), (bx, btop + 10, bx + 6, H * 0.93)]:
        cv2.line(legs, (int(x1), int(y1)), (int(x2), int(y2)), 255, 9, cv2.LINE_AA)
    cv._blend_alpha(np.zeros((H, W, 3), np.float32) + np.array([0.45, 0.30, 0.18], np.float32), legs.astype(np.float32) / 255, 0, 0, 'normal')
    x0, y0, w, h = cv.paste(board, bx, btop, bs, shadow=0.3)
    cv.save(os.path.join(A, 'mandap.png'))
    META['mandap'] = {'board': pct(bx, y0 + h * 0.48) + [round(100 * w * 0.55 / W, 2), round(100 * h * 0.62 / H, 2)]}


if __name__ == '__main__':
    import sys
    which = sys.argv[1:] or ['openers', 'scene2', 'scene3', 'scene4', 'scene5', 'scene6', 'exit_scene', 'mandap']
    for k in which:
        globals()[k](); print('built', k)
    mp = os.path.join(ROOT, 'tools', 'compose_meta.json')
    old = json.load(open(mp)) if os.path.exists(mp) else {}
    old.update(META)
    json.dump(old, open(mp, 'w'), indent=1)
