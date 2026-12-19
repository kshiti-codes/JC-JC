# contact sheet of screenshots: python3 tools/sheet.py out.jpg cols width files...
import sys
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fs = sys.argv[4:]
ims = [Image.open(f) for f in fs]; h = max(int(w * i.height / i.width) for i in ims)
rows = (len(ims) + cols - 1) // cols
s = Image.new('RGB', (cols * (w + 4), rows * (h + 4)), 'white')
for k, (f, i) in enumerate(zip(fs, ims)):
    i = i.resize((w, int(w * i.height / i.width))); x, y = (k % cols) * (w + 4), (k // cols) * (h + 4)
    s.paste(i, (x, y)); d = ImageDraw.Draw(s); n = f.split('/')[-1][:-4]; d.rectangle((x, y, x + 7 * len(n), y + 13), fill='white'); d.text((x + 2, y + 1), n, fill='red')
s.save(out, quality=80)
