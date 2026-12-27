# Shrinks the raw pictures from build-trees.mjs, spreads colour out past the outlines (so mipmaps have no dark fringe) and packs the sheets.
import sys, json, numpy as np
from PIL import Image
tmp, out, rows, views, cell, ss = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7]); name = sys.argv[7] if len(sys.argv) > 7 else 'trees'
N = cell * ss
def spread(rgb, a):
    # fill the empty pixels from the nearest coarser level that has something in it
    levels = [(rgb * a[..., None], a)]
    while levels[-1][1].shape[0] > 3:
        c, w = levels[-1]; h = c.shape[0] // 2
        levels.append((c[:h*2, :h*2].reshape(h, 2, h, 2, 3).mean((1, 3)), w[:h*2, :h*2].reshape(h, 2, h, 2).mean((1, 3))))
    fill = None
    for c, w in reversed(levels):
        n = c.shape[0]; own = c / np.maximum(w, 1e-6)[..., None]
        if fill is None: fill = np.where((w > 0.001)[..., None], own, 0.3)
        else:
            up = fill.repeat(2, 0).repeat(2, 1); up = np.pad(up, ((0, max(0, n - up.shape[0])), (0, max(0, n - up.shape[1])), (0, 0)), mode='edge')[:n, :n]
            k = np.clip(w * 4, 0, 1)[..., None]; fill = own * k + up * (1 - k)
    return fill
col, nor = np.zeros((rows * cell, views * cell, 4)), np.zeros((rows * cell, views * cell, 3))
for r in range(rows):
    for v in range(views):
        c, n = (np.frombuffer(open(f'{tmp}/{r}_{k}_{v}.raw', 'rb').read(), np.uint8).reshape(N, N, 4)[::-1].astype(np.float64) / 255 for k in ('col', 'nor'))
        box = lambda x: x.reshape(cell, ss, cell, ss, -1).mean((1, 3))
        a = c[..., 3]; sa = box(a[..., None])[..., 0]
        y, x = slice(r * cell, (r + 1) * cell), slice(v * cell, (v + 1) * cell)
        edge = np.ones((cell, cell)); edge[:2] = edge[:, :2] = edge[:, -2:] = 0
        for full, dst in ((c, col), (n, nor)):
            m = box(full[..., :3] * a[..., None]) / np.maximum(sa, 1e-6)[..., None]
            dst[y, x, :3] = spread(m, sa)
        col[y, x, 3] = sa * edge
Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{name}_col.webp', quality=78, alpha_quality=80, method=6, exact=True)
im = Image.fromarray((np.clip(nor, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); im.save(f'{out}/{name}_nor.webp', quality=80, method=6)
json.dump({'views': views, 'trees': [json.load(open(f'{tmp}/{r}.json')) for r in range(rows)]}, open(f'{out}/{name}.json', 'w'))
