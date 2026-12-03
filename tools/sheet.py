# Puts screenshots side by side on one sheet, to look through many at once.
# python3 tools/sheet.py out.png cols in1.png in2.png …
import sys
from PIL import Image

out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert("RGB") for f in files]
w, h = max(i.width for i in ims), max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (w + 8), rows * (h + 8)), (255, 0, 255))
for n, im in enumerate(ims):
    sheet.paste(im, ((n % cols) * (w + 8), (n // cols) * (h + 8)))
if sheet.width > 3200:
    sheet = sheet.resize((3200, sheet.height * 3200 // sheet.width), Image.LANCZOS)
sheet.save(out)
