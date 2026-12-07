# Shrinks the screenshot PNGs (256-colour palette, which is plenty for flat UI) so the design PR stays small.
import sys, pathlib
from PIL import Image
for d in sys.argv[1:]:
    for p in pathlib.Path(d).glob("*.png"):
        im = Image.open(p).convert("RGB")
        im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(p, optimize=True)
