#!/usr/bin/env python3
"""Makes the land of the campaign map out of real geography, in the map's own projection (see px() in src/campaign/data.js):
heights and sea depths from NOAA's ETOPO1, coasts, lakes and rivers from Natural Earth (both in the public domain).

  python3 -I tools/build-land.py            needs numpy, scipy and Pillow, and in assets-src/geo:
     etopo/t.nc                             ETOPO1, 31-58.4 N, 13.2 W-36.2 E (coastwatch.pfeg.noaa.gov/erddap, dataset etopo180)
     ne/*.geojson                           Natural Earth 1:10m land, minor_islands, lakes, lakes_europe, rivers_lake_centerlines, rivers_europe

Writes src/assets/land_height.png  heights, 16 bits in red and green (see HEIGHT in src/campaign/land.js), distance from the coast in blue
       src/assets/land_ground.webp what the ground looks like from far off
       src/assets/land_lakes.webp  the shores of the lakes
       src/assets/land_masks.webp  red: forest, green: tilled land, blue: dry ground
       src/assets/land_relief.webp how the ground slopes, for the light: eastward in the upper half, southward in the lower (see SLOPE in src/campaign/land.js)
       src/campaign/rivers.js      the rivers as lines
       assets-src/geo/land.png     land (255), lake (128) and sea (0), for tools/build-provinces.mjs
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.io import netcdf_file

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEO, OUT = ROOT + '/assets-src/geo/', ROOT + '/src/assets/'
W, H, K = 1100, 800, 2                      # the map, and how many cells of the ground picture to a unit of it
GW, GH = W * K, H * K
rng = np.random.default_rng(280)
to_map = lambda lon, lat: ((lon + 13) * 22.5, (58 - lat) * 30)

# ---------- coast and lakes ----------
S = 2                                       # drawn at twice the size of the ground picture, then brought down
def rings(name, keep=lambda p: True):
    for f in json.load(open(GEO + 'ne/' + name + '.geojson'))['features']:
        if not f['geometry'] or not keep(f['properties']): continue
        g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for poly in polys:
            out = []
            for ring in poly:
                a = np.asarray(ring, float)[:, :2]
                if a[:, 0].max() < -14 or a[:, 0].min() > 37 or a[:, 1].max() < 30 or a[:, 1].min() > 59: out.append(None); continue
                x, y = to_map(a[:, 0], a[:, 1]); out.append(list(zip(x * K * S, y * K * S)))
            if out[0]: yield out
def draw(names, keep=lambda p: True):
    im = Image.new('L', (GW * S, GH * S), 0); d = ImageDraw.Draw(im)
    for n in names:
        for poly in rings(n, keep):
            d.polygon(poly[0], fill=255)
            for hole in poly[1:]:
                if hole: d.polygon(hole, fill=0)
    return np.asarray(im.resize((GW, GH), Image.BOX), float) / 255
land = draw(['ne_10m_land', 'ne_10m_minor_islands'])
natural = lambda p: p.get('featurecla') == 'Lake' and p.get('name') not in ('IJsselmeer', 'Markermeer')
lake = draw(['ne_10m_lakes', 'ne_10m_lakes_europe'], natural)
lake = np.minimum(lake, land)
lab, n = nd.label(lake > 0.4); size = nd.sum(lake > 0.4, lab, range(1, n + 1)); lake *= np.isin(lab, 1 + np.flatnonzero(size > 34))   # puddles
lake[int((58 - 44) * 30 * K):int((58 - 36) * 30 * K), 0:int((13 + 1) * 22.5 * K)] = 0                                            # the reservoirs of Spain
solid = land > 0.5
# specks of sea shut in by land are not worth drawing, nor are rocks
lab, n = nd.label(~solid); size = nd.sum(~solid, lab, range(1, n + 1)); solid |= np.isin(lab, 1 + np.flatnonzero(size < 60))
lab, n = nd.label(solid); size = nd.sum(solid, lab, range(1, n + 1)); solid &= ~np.isin(lab, 1 + np.flatnonzero(size < 14))
sdf = np.where(solid, nd.distance_transform_edt(solid) - 0.5, 0.5 - nd.distance_transform_edt(~solid)) / K   # in units of the map
sdf = nd.gaussian_filter(sdf, 0.8)
ldf = np.where(lake > 0.5, nd.distance_transform_edt(lake > 0.5), -nd.distance_transform_edt(lake <= 0.5)) / K

# ---------- heights ----------
nc = netcdf_file(GEO + 'etopo/t.nc', 'r', mmap=False)
alt, la, lo = nc.variables['altitude'][:].astype(float), nc.variables['latitude'][:].copy(), nc.variables['longitude'][:].copy()
gx, gy = np.meshgrid((np.arange(GW) + 0.5) / K, (np.arange(GH) + 0.5) / K)
LON, LAT = gx / 22.5 - 13, 58 - gy / 30
at = lambda a: nd.map_coordinates(a, [(LAT - la[0]) / (la[1] - la[0]), (LON - lo[0]) / (lo[1] - lo[0])], order=3, mode='nearest')
raw = at(alt)
low = nd.gaussian_filter(raw, 14)
metres = np.where(solid, np.maximum(raw, 1), np.minimum(raw, -1))
# the shape of the land on the map: hills are raised more than mountains, or only the Alps would show
up = lambda m: 0.55 * (np.clip(m, 0, None) / 100) ** 0.92
crag = nd.gaussian_filter(np.clip(raw, 0, None), 1.1); crag = crag + 1.1 * (crag - nd.gaussian_filter(crag, 3.5))     # ridges made sharper
hland = up(np.clip(crag, 0, None)) * np.clip(sdf / 5, 0, 1) ** 0.8
hsea = -0.55 * np.clip(-metres / 100, 0, None) ** 0.6
shore = np.clip(sdf * 0.32, -1.2, 0.42)
height = np.where(solid, shore + hland, np.maximum(-9, shore + np.clip(-sdf / 6, 0, 1) * hsea))
# lakes lie flat, a little under their banks
lab, n = nd.label(lake > 0.5)
for i in range(1, n + 1):
    m = lab == i
    if m.sum() < 6: continue
    lv = np.percentile(height[m], 15); near = nd.binary_dilation(m, iterations=5); d = np.clip(-ldf[near] / 2.2, 0, 1); height[near] = lv + (height[near] - lv) * d
h = nd.zoom(height, 1 / K, order=1, grid_mode=True, mode='nearest')
s = nd.zoom(sdf, 1 / K, order=1, grid_mode=True, mode='nearest')
q = np.clip((h + 12) / 48 * 65535, 0, 65535).astype(np.uint16)
Image.fromarray(np.dstack([(q >> 8).astype(np.uint8), (q & 255).astype(np.uint8), np.clip(128 + s * 8, 0, 255).astype(np.uint8)])).save(OUT + 'land_height.png', optimize=True)

# the slopes at the full fineness of the survey; small ones are given more of the scale than great ones
fine = nd.gaussian_filter(np.maximum(height, -0.4), 0.55); sy, sx = np.gradient(fine); both = np.vstack([sx, sy]) * K
Image.fromarray(np.clip(127.5 + 127.5 * np.sign(both) * np.sqrt(np.clip(np.abs(both) / 4, 0, 1)), 0, 255).astype(np.uint8)).save(OUT + 'land_relief.webp', quality=72, method=6)

# ---------- what grows where ----------
def noise(scale, oct=5, seed=0):
    r = np.random.default_rng(seed); out = np.zeros((GH, GW)); amp = 1; tot = 0
    for o in range(oct):
        c = max(2, scale / 2 ** o); a = r.random((int(GH / c) + 4, int(GW / c) + 4))
        yy, xx = np.mgrid[0:GH, 0:GW]; out += amp * nd.map_coordinates(a, [yy / c + 1, xx / c + 1], order=3, mode='nearest'); tot += amp; amp *= 0.55
    out /= tot; return np.clip((out - out.mean()) / (out.std() * 5) + 0.5, 0, 1)
n1, n2, n3, n4 = noise(170, 6, 1), noise(60, 5, 2), noise(26, 4, 3), noise(9, 3, 4)
blob = lambda lon, lat, rx, ry: np.exp(-(((LON - lon) / rx) ** 2 + ((LAT - lat) / ry) ** 2))
m = np.clip(metres, 0, None); msm = nd.gaussian_filter(m, 3)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# how dry it is: from nothing in the north to desert in the south, with the plateaux and the lee sides drier, the wet coasts and hills greener
dry = step(47, 34.5, LAT) * 0.72
dry += 0.30 * blob(-4, 40.2, 3.6, 2.4) + 0.22 * blob(33, 38.8, 3.2, 1.8) + 0.16 * blob(35, 47.3, 7, 1.9) + 0.10 * blob(20, 46.6, 2.2, 1.2)
dry += 0.75 * step(34.7, 32.6, LAT + 0.9 * (n1 - 0.5) - 1.3 * blob(-8, 33, 4, 3) + 1.0 * blob(8, 36, 6, 1))
dry -= 0.45 * blob(-8, 43, 3.6, 1.3) + 0.30 * blob(8, 36.9, 5, 0.7) + 0.32 * blob(33, 41.8, 7, 0.75) + 0.22 * blob(12, 43.8, 2.4, 1.6) + 0.12 * blob(20, 41.5, 2, 2)
dry -= 0.22 * step(500, 1500, msm) * step(34, 37, LAT)
dry = np.clip(dry + (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.2, 0, 1)
# forest: the north is full of it; in the south it keeps to the hills
wood = 0.62 * step(43, 49.5, LAT) + 0.5 * step(250, 1000, msm) * step(0.95, 0.5, dry) + 0.18 * step(0.75, 0.3, dry)
wood -= 0.55 * blob(33, 47.6, 8, 1.7) + 0.35 * blob(20, 46.8, 2, 1.1) + 0.25 * blob(10.5, 45.1, 2.6, 0.5) + 0.2 * blob(1.5, 48.3, 2.2, 1) + 0.35 * blob(-8, 53.3, 3, 2.2) * 0.6
wood += 0.35 * blob(8.2, 48.4, 0.9, 1.1) + 0.3 * blob(10.5, 51.4, 3, 1) + 0.3 * blob(24, 47.4, 3, 1.4) + 0.25 * blob(13.2, 49, 1.4, 0.6) + 0.2 * blob(5.4, 50.2, 1.2, 0.6)
wood = np.clip(wood + (n2 - 0.5) * 1.25 + (n3 - 0.5) * 0.85 + (n4 - 0.5) * 0.3 - 0.2, 0, 1)
tree = 1950 - 45 * (LAT - 42); wood *= step(tree + 150, tree - 250, msm)            # nothing much grows above the tree line
wood *= step(0.9, 0.6, dry) * step(0.8, 2.2, sdf) * (ldf < -0.6)
T = json.loads(os.popen('node "' + ROOT + '/tools/land/towns.mjs"').read())
near = np.zeros((GH, GW)); core = np.zeros((GH, GW))
for x, y, big in T:
    d = np.hypot(gx - x, gy - y); r = 19 if big else 13
    near = np.maximum(near, step(r * 1.25, r * 0.45, d + (n3 - 0.5) * 16)); core = np.maximum(core, step(11 if big else 8, 6 if big else 4.5, d))
slope = np.hypot(*np.gradient(nd.gaussian_filter(height, 1.2))) * K
farm = np.clip(near * 1.1 + step(0.70, 0.86, n2) * 0.6 * step(0.7, 0.3, dry) * step(700, 250, msm), 0, 1) * step(0.55, 0.2, slope) * step(1.0, 2.5, sdf) * (ldf < -0.6)
wood = np.clip(wood * (1 - core) - near * 0.55 - farm * 0.25, 0, 1)

# ---------- the picture ----------
C = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
mix = lambda a, b, t: a + (b - a) * t[..., None]
lush, meadow, olive, straw, sand, dune = C('4f6330'), C('6c7a3c'), C('857d45'), C('a78f58'), C('c4a36c'), C('d4b680')
def ramp(t, stops):
    out = np.zeros((GH, GW, 3)) + stops[0][1]
    for (a, c), (b, e) in zip(stops, stops[1:]): out = np.where((t >= a)[..., None], mix(np.zeros((GH, GW, 3)) + c, e, np.clip((t - a) / (b - a), 0, 1)), out)
    return out
col = ramp(np.clip(dry + (n3 - 0.5) * 0.12, 0, 1), [(0, lush), (0.2, meadow), (0.45, olive), (0.66, straw), (0.85, sand), (1, dune)])
steppe = np.clip(blob(33, 47.4, 7, 1.7) + 0.6 * blob(20, 46.8, 2, 1), 0, 1); col = mix(col, C('8c8648'), steppe * 0.7)
moor = np.clip(blob(-4, 57, 3, 2) + blob(-3.4, 54.7, 1, 0.8) + 0.5 * blob(-9, 53.5, 1.4, 2), 0, 1); col = mix(col, C('6b6140'), moor * 0.45 * step(100, 400, msm) + moor * 0.15)
# bare rock and high pasture
rock = step(900, 2100, msm + (n3 - 0.5) * 900) * 0.8 + step(0.7, 1.7, slope) * 0.55; rock = np.clip(rock, 0, 1)
col = mix(col, mix(np.zeros((GH, GW, 3)) + C('8d8168'), C('a48e6c'), dry), rock * 0.85)
col = mix(col, C('39492a'), np.clip(wood * 1.1, 0, 0.72))                           # the floor of the woods
# strips of field about the towns, each patch with its own crop and its own lie
P = 11; cy, cx = np.mgrid[0:GH // P + 3, 0:GW // P + 3]; jx, jy = rng.random(cx.shape), rng.random(cx.shape); kind, turn = rng.random(cx.shape), rng.random(cx.shape) * np.pi
by, bx = (np.arange(GH) // P), (np.arange(GW) // P); yy, xx = np.mgrid[0:GH, 0:GW]; best = np.full((GH, GW), 1e9); second = best.copy(); who = np.zeros((GH, GW, 2), int)
for v in (-1, 0, 1):
    for u in (-1, 0, 1):
        iy, ix = np.clip(yy // P + v, 0, cy.shape[0] - 1), np.clip(xx // P + u, 0, cx.shape[1] - 1)
        d = np.abs(xx - (ix + jx[iy, ix]) * P) + np.abs(yy - (iy + jy[iy, ix]) * P); nearer = d < best
        second = np.where(nearer, best, np.minimum(second, d)); who[nearer] = np.dstack([iy, ix])[nearer]; best = np.where(nearer, d, best)
kd, tn = kind[who[..., 0], who[..., 1]], turn[who[..., 0], who[..., 1]]
crop = ramp(kd, [(0, C('8b8a3d')), (0.25, C('b19a4f')), (0.5, C('c3a45a')), (0.72, C('7a6a42')), (0.86, C('6f7f3a')), (1, C('9b9246'))])
crop *= (1 + 0.10 * np.sign(np.sin((xx * np.cos(tn) + yy * np.sin(tn)) * 2.4)))[..., None]; crop = mix(crop, C('66643a'), np.where(second - best < 1.8, 0.45, 0))
col = mix(col, crop, farm * 0.62 * (kd > 0.12))
# beach, river mouths, and a little unevenness everywhere
col = mix(col, C('c9b384'), step(1.5, 0.3, sdf) * 0.75)
col = mix(col, C('8d9450'), step(0.52, 0.85, n2) * (1 - wood) * step(0.6, 0.2, dry) * 0.38)                        # open pasture, paler than the woods
col *= (0.93 + 0.20 * n4 + 0.16 * (n3 - 0.5) + 0.16 * (n2 - 0.5))[..., None]
# a little of the shade of hollows and slopes is in the picture itself; the rest is up to the light on the map
g = nd.gaussian_filter(height, 0.7); gyv, gxv = np.gradient(g); lit = np.clip(1 - (gxv * 0.55 + gyv * 0.55) * 0.05, 0.93, 1.06)
hollow = np.clip(1 + (g - nd.gaussian_filter(g, 7)) * 0.05, 0.8, 1.1); col *= (lit * hollow)[..., None]
Image.fromarray(np.clip(ldf * 32 + 128, 0, 255).astype(np.uint8)).save(OUT + 'land_lakes.webp', quality=92, method=6)   # how far within (over 128) or outside a lake, in 32nds of a unit
col = mix(col, C('8f9a6a'), step(-1.5, 0, ldf) * 0.5)
col = np.where((sdf < -0.4)[..., None], mix(np.zeros((GH, GW, 3)) + C('b9a878'), C('3d5a58'), np.clip(-sdf / 6, 0, 1)), col)  # the sea bed
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(OUT + 'land_ground.webp', quality=86, method=6)
masks = np.dstack([wood, farm, dry]); masks = np.dstack([nd.zoom(masks[..., i], 1 / K, order=1, grid_mode=True, mode='nearest') for i in range(3)])
Image.fromarray(np.clip(masks * 255, 0, 255).astype(np.uint8)).save(OUT + 'land_masks.webp', quality=88, method=6)
small = solid[::K, ::K]; Image.fromarray(np.where(small, np.where(lake[::K, ::K] > 0.5, 128, 255), 0).astype(np.uint8)).save(GEO + 'land.png')

# ---------- rivers ----------
WANT = lambda p: p.get('featurecla') in ('River', 'Lake Centerline', 'River (Intermittent)') and (p.get('scalerank', 12) <= 8) and 'anal' not in (p.get('name') or '') and 'satorna' not in (p.get('name') or '')
lines = []
for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'):
    for f in json.load(open(GEO + 'ne/' + name + '.geojson'))['features']:
        p, gm = f['properties'], f['geometry']
        if not gm or not WANT(p): continue
        for part in ([gm['coordinates']] if gm['type'] == 'LineString' else gm['coordinates']):
            a = np.asarray(part, float)[:, :2]; x, y = to_map(a[:, 0], a[:, 1])
            if x.max() < 0 or y.max() < 0 or x.min() > W or y.min() > H: continue
            keep = [0]
            for i in range(1, len(x)):
                if np.hypot(x[i] - x[keep[-1]], y[i] - y[keep[-1]]) > 1.6 or i == len(x) - 1: keep.append(i)
            pts = [(round(float(x[i]), 1), round(float(y[i]), 1)) for i in keep if -5 < x[i] < W + 5 and -5 < y[i] < H + 5]
            pts = [q for q in pts if sdf[min(GH - 1, max(0, int(q[1] * K))), min(GW - 1, max(0, int(q[0] * K)))] > -1.5]
            if len(pts) > 3 and not (name.endswith('europe') and p.get('scalerank', 12) > 7): lines.append((p.get('scalerank', 8), p.get('name') or '', pts))
lines.sort(key=lambda l: l[0])
with open(ROOT + '/src/campaign/rivers.js', 'w') as f:
    f.write('// Written by tools/build-land.py from Natural Earth: do not edit. Rivers as [width, points].\nexport const RIVERS = [\n')
    for r, nm, pts in lines: f.write(f"  [{round(max(0.5, 1.9 - 0.17 * r), 2)}, '{' '.join(f'{x:g} {y:g}' for x, y in pts)}'],\n")
    f.write('];\n')
print(len(lines), 'rivers;', sorted({nm for _, nm, _ in lines})[:80])
for f in ('land_height.png', 'land_ground.webp', 'land_masks.webp', 'land_relief.webp', 'land_lakes.webp'): print(f, os.path.getsize(OUT + f) // 1024, 'KB')
