"""Paints the old, jagged borders out of the campaign map picture (python3, with numpy, scipy and opencv).

  python3 tools/clean-map.py <map in> <map out>

They were drawn into the painting itself, one stitch to each 2.4 pixels, always at the same phase: so they stand out
from trees and hills when the picture is compared with a wave of that length. Each stretch is then covered with
whatever ground beside it matches its surroundings best.
"""
import os
import re
import sys
import cv2
import numpy as np
from scipy import ndimage as nd

img = cv2.imread(sys.argv[1]); H, W = img.shape[:2]
L = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
hp = L - cv2.GaussianBlur(L, (0, 0), 2.2); hp /= np.sqrt(cv2.GaussianBlur(hp * hp, (0, 0), 5)) + 5
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
S = np.zeros_like(L)
for c in (x, y):
    A, B = (cv2.GaussianBlur(hp * f(2 * np.pi * c / 2.4), (0, 0), 3) for f in (np.cos, np.sin))
    M = np.hypot(A, B); top = M > np.quantile(M, 0.99); ph = np.angle((A[top] + 1j * B[top]).sum())
    S += np.maximum(A * np.cos(ph) + B * np.sin(ph), 0)
lab, n = nd.label(S > 0.17, structure=np.ones((3, 3)))
size, peak = nd.sum(np.ones_like(S), lab, np.arange(1, n + 1)), nd.maximum(S, lab, np.arange(1, n + 1))
keep = np.isin(lab, 1 + np.where((size > 150) & (peak > 0.42))[0])
mask = cv2.dilate(keep.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
# the roads were painted over the borders and are whole: keep clear of them (as traced by trace-roads.mjs)
roads = np.zeros((H, W), np.uint8)
for line in re.findall(r'\[([-\d., ]+)\]', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/campaign/roads.js')).read()):
    p = np.array([float(v) for v in line.replace(' ', '').split(',') if v]).reshape(-1, 2) * W / 1100
    cv2.polylines(roads, [np.round(p * 16).astype(np.int32)], False, 1, 7, cv2.LINE_8, 4)
b, g, r = (cv2.medianBlur(img, 3)[..., i].astype(int) for i in range(3)) # (and by their cream colour, where a trace is a little out)
cream = ((r > 200) & (g > 160) & (r - b > 40)).astype(np.uint8); cream[cv2.morphologyEx(cream, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)) > 0] = 0
lab, n = nd.label(cream, structure=np.ones((3, 3))); long = nd.sum(cream, lab, np.arange(1, n + 1)) > 700
long = np.isin(lab, 1 + np.where(long)[0]).astype(np.uint8); long = cv2.morphologyEx(long, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)) & (r - b > 34) # (over the spots where a stitch dulls it)
roads |= cv2.dilate(long.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
mask[roads > 0] = 0
print('covering', int(mask.sum()), 'pixels in', int(nd.label(mask)[1]), 'lines')

R, src = 13, img.astype(np.float32); acc, wt = np.zeros_like(src), np.zeros((H, W, 1), np.float32)
shifts = [(dy, dx) for r in (15, 19, 24, 30, 38) for a in np.arange(0, 2 * np.pi, np.pi / 8) for dy, dx in [(int(round(r * np.sin(a))), int(round(r * np.cos(a))))]]
win = np.outer(np.hanning(2 * R + 3)[1:-1], np.hanning(2 * R + 3)[1:-1])[..., None].astype(np.float32)
keepoff = mask | roads # ground to copy from: neither border nor road
for cy, cx in [(cy, cx) for cy in range(R, H - R, 7) for cx in range(R, W - R, 7)]:
    box = (slice(cy - R, cy + R + 1), slice(cx - R, cx + R + 1)); m = mask[box]
    if not m[R - 5:R + 6, R - 5:R + 6].any(): continue
    ring, best = (keepoff[box] == 0), None
    for dy, dx in shifts:
        a, b = cy + dy - R, cx + dx - R
        if a < 0 or b < 0 or a + 2 * R + 1 > H or b + 2 * R + 1 > W: continue
        s = src[a:a + 2 * R + 1, b:b + 2 * R + 1]; ms = keepoff[a:a + 2 * R + 1, b:b + 2 * R + 1]
        if (ms & m).any(): continue
        d = (s - src[box])[ring]; off = d.mean(0); e = ((d - off * 0.8) ** 2).mean() + 0.3 * (off ** 2).mean()
        if best is None or e < best[0]: best = (e, s - off)
    if best is None: continue
    acc[box] += best[1] * win; wt[box] += win
fill = np.where(wt > 1e-3, acc / np.maximum(wt, 1e-3), src)
soft = np.clip(cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.0) * 1.7, 0, 1)[..., None]; soft[mask > 0] = 1; soft[roads > 0] = 0
out = src * (1 - soft) + fill * soft
cv2.imwrite(sys.argv[2], np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
