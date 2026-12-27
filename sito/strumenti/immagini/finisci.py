# Tinta nel blu dello studio, leggera sfocatura da obiettivo, grana e vignettatura: da 2000x2400 a 1000x1200
import sys, numpy as np
from PIL import Image, ImageOps, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
i = Image.open(src).convert("L").resize((1000, 1200), Image.LANCZOS)
a = np.asarray(i, dtype=np.float32) / 255
rng = np.random.default_rng(11)
a = np.clip(a + rng.normal(0, 0.022, a.shape), 0, 1)                      # grana
y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
v = 1 - 0.22 * (((x - 500) / 700) ** 2 + ((y - 600) / 840) ** 2)            # vignettatura
a = np.clip(a * v, 0, 1) ** 1.06
i = Image.fromarray((a * 255).astype("uint8"))
o = ImageOps.colorize(i, black="#03132a", mid="#46699a", white="#f3f6fa", midpoint=118)
o.save(dst, quality=88, optimize=True, progressive=True)
print(dst, o.size)
