# Re-pixelate the dialog portraits: assets/portraits_src/<id>.png (128 px masters) -> assets/portraits/<id>.png
# 80 x 80 pixels, 32 colours, no dithering: chunky and sharp, like a hand-pixelled portrait.
#   python tools_pixelate_portraits.py [size] [colours]
import sys, glob, os
from PIL import Image, ImageEnhance
SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 80
COLS = int(sys.argv[2]) if len(sys.argv) > 2 else 32
for f in sorted(glob.glob('assets/portraits_src/*.png')):
    im = Image.open(f).convert('RGB')
    im = ImageEnhance.Contrast(im).enhance(1.08)
    im = ImageEnhance.Color(im).enhance(1.12)
    im = im.resize((SIZE, SIZE), Image.BOX)
    im = im.quantize(COLS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    im.save('assets/portraits/' + os.path.basename(f), optimize=True)
    print(os.path.basename(f), im.size)
