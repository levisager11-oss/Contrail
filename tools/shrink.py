# Makes the pictures for Toki small: few colours are plenty for flat map art.
# python3 tools/shrink.py public/toki/*.png
import os, sys
from PIL import Image
for path in sys.argv[1:]:
    im = Image.open(path).convert("RGB")
    for colors in (256, 128, 80, 48):
        q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        q.save(path, optimize=True)
        if os.path.getsize(path) < 900_000:
            break
    print(path, colors, os.path.getsize(path) // 1024, "KB")
