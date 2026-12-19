"""Turn the named scene images in ./assets/ into the published WebP files and the layout data.

- scenes -> site/img/*.webp (quality 86); pure-green photo windows -> transparent
- photo windows: OpenCV green mask -> contours -> minAreaRect, as percent rects (WIN)
- door leaves: hand-traced polygon around the closed double door of each opener, cut into
  left/right transparent WebP halves, plus a soft glow image
- couple sprite: GrabCut on the bride opener guided by a hand-traced polygon
- flame glows: bright yellow-orange blobs, hand-picked per scene
- writes tools/layout.json and injects it into site/index.html between /*LAYOUT*/ markers
Verification overlays go to tools/check/ (not published).
Run:  python3 tools/prepare_web.py
"""
import json, os, re
import numpy as np, cv2
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'assets'); OUT = os.path.join(ROOT, 'site', 'img'); CHK = os.path.join(ROOT, 'tools', 'check')
os.makedirs(OUT, exist_ok=True); os.makedirs(CHK, exist_ok=True)
W, H = 2560, 1097
Q = 86
SX = W / 1493; SY = H / 640          # original opener px -> scene px

# Closed double door, traced on a gridded 2x crop of each original opener (1493x640 px).
DOORS = {
    'opener':       {'L': 1144, 'R': 1259, 'apex': 288, 'spring': 331, 'bottom': 480, 'split': 1201},
    'opener-groom': {'L': 1182, 'R': 1299, 'apex': 261, 'spring': 316, 'bottom': 475, 'split': 1240},
}


def door_poly(d, n=24):
    """pointed arch: two curves rising from the springing line to the apex at the split."""
    L, R, ap, sp, bt, c = d['L'], d['R'], d['apex'], d['spring'], d['bottom'], d['split']
    pts = [(L, bt), (L, sp)]
    for i in range(1, n + 1):
        t = i / n * np.pi / 2
        pts.append((c - (c - L) * np.cos(t), sp - (sp - ap) * np.sin(t) ** 1.5))
    for i in range(n - 1, -1, -1):
        t = i / n * np.pi / 2
        pts.append((c + (R - c) * np.cos(t), sp - (sp - ap) * np.sin(t) ** 1.5))
    pts += [(R, sp), (R, bt)]
    return [(x * SX, y * SY) for x, y in pts]


def save_webp(arr, name, alpha=False):
    im = Image.fromarray(arr, 'RGBA' if alpha else 'RGB')
    im.save(os.path.join(OUT, name), 'WEBP', quality=Q, method=6)


def pctr(v, total): return round(100 * v / total, 3)


LAYOUT = {'W': W, 'H': H, 'door': {}, 'win': {}, 'flames': {}, 'sprite': {}}


def doors():
    for key, d in DOORS.items():
        im = np.array(Image.open(os.path.join(A, key + '.jpg')).convert('RGB'))
        poly = door_poly(d)
        xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
        x0, y0, x1, y1 = int(np.floor(min(xs))), int(np.floor(min(ys))), int(np.ceil(max(xs))), int(np.ceil(max(ys)))
        # mask at 4x for smooth edges
        S = 4
        m = Image.new('L', ((x1 - x0) * S, (y1 - y0) * S), 0)
        ImageDraw.Draw(m).polygon([((x - x0) * S, (y - y0) * S) for x, y in poly], fill=255)
        m = np.array(m.resize((x1 - x0, y1 - y0), Image.LANCZOS))
        crop = im[y0:y1, x0:x1]
        cx = int(round(d['split'] * SX)) - x0
        left = np.dstack([crop, m]).copy(); left[:, cx:, 3] = 0
        right = np.dstack([crop, m]).copy(); right[:, :cx, 3] = 0
        save_webp(left[:, :cx + 1], f'{key}-leafL.webp', True)
        save_webp(right[:, cx - 1:], f'{key}-leafR.webp', True)
        # glow behind the leaves (cream centre to amber), slightly larger than the door
        gw, gh = int((x1 - x0) * 1.10), int((y1 - y0) * 1.06)
        yy, xx = np.mgrid[0:gh, 0:gw].astype(np.float32)
        r = np.sqrt(((xx / gw - 0.5) * 2) ** 2 + ((yy / gh - 0.62) * 1.6) ** 2)
        cream = np.array([255, 250, 236], np.float32); amber = np.array([240, 176, 96], np.float32)
        t = (np.clip(r, 0, 1) ** 2.2)[..., None]
        rgb = cream * (1 - t) + amber * t
        a = np.clip(1.25 - r * 0.45, 0, 1) * 255
        save_webp(np.dstack([rgb, a]).astype(np.uint8), f'{key}-glow.webp', True)
        LAYOUT['door'][key] = {
            'box': [pctr(x0, W), pctr(y0, H), pctr(x1 - x0, W), pctr(y1 - y0, H)],
            'split': round(cx / (x1 - x0), 4),
            'centre': [pctr((x0 + x1) / 2, W), pctr((y0 + y1) / 2, H)],
            'hFrac': round((y1 - y0) / H, 4),
            'clip': ','.join(f'{100 * (x - x0) / (x1 - x0):.2f}% {100 * (y - y0) / (y1 - y0):.2f}%' for x, y in poly),
        }
        # check overlay
        ov = Image.fromarray(im).convert('RGB')
        dr = ImageDraw.Draw(ov); dr.line(poly + [poly[0]], fill=(255, 0, 0), width=2)
        dr.line([(d['split'] * SX, y0), (d['split'] * SX, y1)], fill=(0, 0, 255), width=1)
        ov.crop((x0 - 120, y0 - 80, x1 + 120, y1 + 60)).resize(((x1 - x0 + 240) * 2, (y1 - y0 + 140) * 2)).save(os.path.join(CHK, f'door-{key}.jpg'), quality=88)


SCENES = ['scene2', 'scene3', 'scene4', 'scene5', 'scene6', 'exit', 'mandap']

# hand-picked flame positions (x%, y%, size) for the scenes that were painted whole;
# composed scenes get theirs from compose_meta.json (found inside each lamp piece)
FLAMES_HAND = {
    'scene2': [[10.7, 13.6, 1], [14.4, 14.0, 1], [85.5, 14.1, 1], [89.3, 14.1, 1], [33.0, 30.3, 1], [66.8, 30.4, 1],
               [50.0, 24.6, 1], [35.0, 57.6, 0.8], [65.0, 57.4, 0.8]],
    'mandap': [[53.9, 68.4, 3.2], [42.4, 63.2, 0.8], [57.6, 63.4, 0.8], [63.5, 63.4, 0.8], [13.1, 86.0, 1], [20.0, 90.8, 1],
               [22.4, 89.6, 1], [25.2, 90.8, 1], [35.4, 82.5, 1], [67.5, 86.0, 1], [71.3, 87.2, 1], [76.9, 89.3, 1],
               [66.9, 94.9, 1], [83.4, 80.1, 1], [98.8, 70.0, 1]],
}


def scenes():
    meta = json.load(open(os.path.join(ROOT, 'tools', 'compose_meta.json')))
    for name in SCENES:
        im = np.array(Image.open(os.path.join(A, name + '.png')).convert('RGB')).astype(np.float32)
        r, g, b = im[..., 0], im[..., 1], im[..., 2]
        # green key: how far each pixel is toward pure (0,255,0)
        k = np.clip(((g - np.maximum(r, b)) - 40) / 170, 0, 1)
        hard = ((g > 200) & (r < 60) & (b < 60)).astype(np.uint8)
        wins = []
        if hard.sum() > 500:
            n, lab = cv2.connectedComponents(hard)
            for i in range(1, n):
                cmp = (lab == i).astype(np.uint8)
                if cmp.sum() < 2000: continue
                cnts, _ = cv2.findContours(cmp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                (cx, cy), (w, h), ang = cv2.minAreaRect(max(cnts, key=cv2.contourArea))
                if w < h and ang > 45: w, h, ang = h, w, ang - 90
                if ang > 45: ang -= 90
                if ang < -45: ang += 90; w, h = h, w
                wins.append([pctr(cx, W), pctr(cy, H), pctr(w, W), pctr(h, H), round(float(ang), 2)])
            wins.sort(key=lambda v: v[0])
            # de-spill the edges: remove the green share from partly keyed pixels
            fg = (im - k[..., None] * np.array([0, 255, 0], np.float32)) / np.maximum(1 - k[..., None], 1e-3)
            fg[..., 1] = np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) * 1.1 + 6)
            out = np.dstack([np.clip(fg, 0, 255), (1 - k) * 255]).astype(np.uint8)
            save_webp(out, name + '.webp', True)
            # check overlay: rects drawn on the keyed scene over a magenta backdrop
            bg = Image.new('RGB', (W, H), (255, 0, 255)); bg.paste(Image.fromarray(out, 'RGBA'), (0, 0), Image.fromarray(out, 'RGBA'))
            d = ImageDraw.Draw(bg)
            for cxp, cyp, wp, hp, a in wins:
                box = cv2.boxPoints(((cxp * W / 100, cyp * H / 100), (wp * W / 100, hp * H / 100), a))
                d.line([tuple(p) for p in box] + [tuple(box[0])], fill=(0, 0, 255), width=4)
            bg.resize((1280, 548)).save(os.path.join(CHK, f'win-{name}.jpg'), quality=85)
        else:
            save_webp(im.astype(np.uint8), name + '.webp')
        LAYOUT['win'][name] = wins
        fl = FLAMES_HAND.get(name) or meta.get(name if name != 'exit' else 'exit', {}).get('flames', [])
        LAYOUT['flames'][name] = fl
    LAYOUT['compose'] = meta
    for key in ('opener', 'opener-groom'):
        save_webp(np.array(Image.open(os.path.join(A, key + '.jpg')).convert('RGB')), key + '.webp')
    save_webp(np.array(Image.open(os.path.join(A, 'ribbon.png')).convert('RGBA')), 'ribbon.webp', True)
    # optional closing background and exit image (spec: used only if supplied)
    cl = os.path.join(A, 'closing.jpg')
    LAYOUT['closingImg'] = os.path.exists(cl)
    if LAYOUT['closingImg']:
        save_webp(np.array(Image.open(cl).convert('RGB')), 'closing.webp')
    # blurred cover backdrop (small)
    im = Image.open(os.path.join(A, 'opener.jpg')).convert('RGB').resize((960, 411), Image.LANCZOS)
    im.save(os.path.join(OUT, 'cover.webp'), 'WEBP', quality=70)


# couple on the bride opener, hand-traced around the two figures (scene px, 2560x1097)
COUPLE_POLY = [(1640, 645), (1665, 665), (1662, 705), (1682, 728), (1700, 790), (1705, 830), (1720, 830), (1735, 745), (1755, 730), (1755, 688), (1775, 669), (1802, 678), (1806, 708), (1800, 722), (1822, 735), (1832, 780), (1834, 815), (1850, 890), (1872, 1005), (1800, 1042), (1710, 1042), (1686, 1012), (1698, 900), (1685, 925), (1672, 980), (1660, 1025), (1622, 1025), (1608, 930), (1590, 925), (1575, 908), (1560, 880), (1580, 730), (1610, 715), (1614, 670)]


def sprite():
    im = np.array(Image.open(os.path.join(A, 'opener.jpg')).convert('RGB'))
    poly = np.array(COUPLE_POLY, np.int32)
    x, y, w, h = cv2.boundingRect(poly)
    pad = 30
    x0, y0, x1, y1 = max(0, x - pad), max(0, y - pad), min(W, x + w + pad), min(H, y + h + pad)
    crop = np.ascontiguousarray(im[y0:y1, x0:x1][:, :, ::-1])
    mask = np.full(crop.shape[:2], cv2.GC_BGD, np.uint8)
    pm = np.zeros(crop.shape[:2], np.uint8); cv2.fillPoly(pm, [poly - [x0, y0]], 1)
    mask[pm == 1] = cv2.GC_PR_FGD
    mask[cv2.erode(pm, np.ones((31, 31), np.uint8)) == 1] = cv2.GC_FGD
    bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(crop, mask, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    a = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(a)
    k = 1 + int(np.argmax(st[1:, 4])); a = np.where(lab == k, 255, 0).astype(np.uint8)
    a = cv2.GaussianBlur(a, (0, 0), 1.0)
    ys, xs = np.where(a > 10)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    rgba = np.dstack([crop[:, :, ::-1], a])[by0:by1, bx0:bx1]
    save_webp(rgba, 'couple.webp', True)
    LAYOUT['sprite'] = {'ar': round((bx1 - bx0) / (by1 - by0), 4)}
    bg = Image.new('RGB', (rgba.shape[1], rgba.shape[0]), (40, 160, 60)); sp = Image.fromarray(rgba, 'RGBA'); bg.paste(sp, (0, 0), sp)
    bg.resize((bg.width * 2, bg.height * 2)).save(os.path.join(CHK, 'couple.jpg'), quality=88)


def inject():
    html = os.path.join(ROOT, 'site', 'index.html')
    if not os.path.exists(html): return
    s = open(html, encoding='utf-8').read()
    data = json.dumps(LAYOUT, separators=(',', ':'))
    s2 = re.sub(r'/\*LAYOUT\*/.*?/\*END\*/', lambda m: '/*LAYOUT*/' + data + '/*END*/', s, flags=re.S)
    open(html, 'w', encoding='utf-8').write(s2)
    print('layout injected', len(data), 'bytes')


if __name__ == '__main__':
    import sys
    steps = sys.argv[1:] or ['doors', 'scenes', 'sprite', 'inject']
    for s in steps: globals()[s]()
    json.dump(LAYOUT, open(os.path.join(ROOT, 'tools', 'layout.partial.json'), 'w'), indent=1)
