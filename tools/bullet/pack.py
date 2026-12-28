"""Packs the layers into the pictures that the page loads: python pack.py <layers> <shapes.json> <pictures> <map.ts>

One picture for each light and season, in two sizes, the smaller one exactly half the other. All have the same layout.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

import stage
from marks import spoke

FINE = 0.5  # pixels to a millimetre in the larger ones
UNIT = 0.14  # units of the page's drawing to a millimetre
GRID = 4
folder, shapes, public, table = sys.argv[1:5]
x0, x1, z0, z1 = stage.WINDOW


def read(name):
    return Image.open(f"{folder}/{name}.png").convert("RGBA")


def alpha(im):
    return np.asarray(im)[..., 3].astype(np.float32) / 255


def crop(im, box):
    """The smallest part of it with all that is on it, on a coarse grid."""
    a = alpha(im) > 0.012 if box is None else None
    if box is None:
        ys, xs = np.where(a)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    l, t, r, b = box
    l, t = (int(l) - 2) // GRID * GRID, (int(t) - 2) // GRID * GRID
    r, b = -(-(int(r) + 2) // GRID) * GRID, -(-(int(b) + 2) // GRID) * GRID
    return max(l, 0), max(t, 0), min(r, im.width), min(b, im.height)


def masked(behind, body):
    """What is behind is only kept where it is seen, and a little way under the edges of what is in front of it."""
    solid = Image.fromarray(((alpha(body) > 0.995) * 255).astype(np.uint8))
    core = np.asarray(solid.filter(ImageFilter.MinFilter(7))) > 0
    a = np.asarray(behind).copy()
    a[core, 3] = 0
    return Image.fromarray(a)


def shadow():
    im = read("day.christmas.shadow")
    a = alpha(im)
    a = np.clip((a - 0.10) / 0.80, 0, 1) ** 1.15
    # it dies away towards the edges of the picture
    h, w = a.shape
    e = np.minimum(np.arange(w), np.arange(w)[::-1]) / 60
    a *= np.clip(e, 0, 1)[None, :]
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 3] = np.round(a * 255)
    return Image.fromarray(out).filter(ImageFilter.GaussianBlur(1.2))


lights, seasons = ("day", "night"), ("christmas", "plain")
bodies = {(l, s): read(f"{l}.{s}.body") for l in lights for s in seasons}
pieces = {
    "body": {k: v for k, v in bodies.items()},
    "behind": {(l, s): masked(read(f"{l}.{s}.behind"), bodies[l, s]) for l in lights for s in seasons},
    "stand": {(l, s): read(f"{l}.{s}.stand") for l in lights for s in seasons},
    "snow": {(l, "christmas"): read(f"{l}.christmas.snow") for l in lights},
}
dark = shadow()


def union(ims):
    a = np.max([alpha(i) for i in ims], 0)
    ys, xs = np.where(a > 0.012)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


boxes = {n: crop(next(iter(p.values())), union(p.values())) for n, p in pieces.items()}
# what is seen through the two wheels is far apart: two pieces
l, t, r, b = boxes.pop("behind")
half = int((685 - x0) * FINE)
a = np.max([alpha(i) for i in pieces["behind"].values()], 0) > 0.012
for name, lo, hi in (("behind", 0, half), ("behind2", half, a.shape[1])):
    m = np.zeros_like(a)
    m[:, lo:hi] = a[:, lo:hi]
    ys, xs = np.where(m)
    boxes[name] = crop(bodies["day", "christmas"], (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    pieces[name] = pieces["behind"]
# the shadow is all softness: a quarter of the size will do
sb = crop(dark, union([dark]))
SOFT = 4
sb = (sb[0], sb[1], sb[0] + (sb[2] - sb[0]) // (GRID * SOFT) * GRID * SOFT, sb[1] + (sb[3] - sb[1]) // (GRID * SOFT) * GRID * SOFT)
soft = dark.crop(sb).resize(((sb[2] - sb[0]) // SOFT, (sb[3] - sb[1]) // SOFT), Image.LANCZOS)

# ---- where each of them goes on the sheet: under the machine, each in the first place where nothing is ----
bw, bh = boxes["body"][2] - boxes["body"][0], boxes["body"][3] - boxes["body"][1]
sheet_h = bh + 900
used = np.zeros((sheet_h // GRID, bw // GRID), bool)
used[: bh // GRID + 1] = True
place = {"body": (0, 0)}
sizes = {n: (b[2] - b[0], b[3] - b[1]) for n, b in boxes.items()}
sizes["shadow"] = soft.size
for n in sorted((k for k in sizes if k != "body"), key=lambda k: -sizes[k][0] * sizes[k][1]):
    w, h = (-(-v // GRID) + 1 for v in sizes[n])
    sums = np.pad(np.cumsum(np.cumsum(used, 0), 1), ((1, 0), (1, 0)))
    H, W = used.shape
    free = (sums[h:, w:] - sums[:-h, w:] - sums[h:, :-w] + sums[:-h, :-w]) == 0
    ys, xs = np.where(free)
    i = np.lexsort((xs, ys))[0]
    y, x = ys[i], xs[i]
    used[y : y + h, x : x + w] = True
    place[n] = (int(x) * GRID, int(y) * GRID)
W = bw
H = max(place[n][1] + sizes[n][1] for n in sizes)
H = -(-H // GRID) * GRID
print("sheet", W, H, place)

total = {}
for (light, season), body in bodies.items():
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for n, (x, y) in place.items():
        if n == "shadow":
            out.paste(soft, (x, y))
        elif (light, season) in pieces[n]:
            part = pieces[n][light, season].crop(boxes[n])
            m = np.asarray(part).copy()
            m[m[..., 3] < 3] = 0
            out.paste(Image.fromarray(m), (x, y))
    for size, im in (("", out), ("-small", out.resize((W // 2, H // 2), Image.LANCZOS))):
        f = f"{public}/{season}-{light}{size}.webp"
        im.save(f, quality=80 if size else 82, method=6, alpha_quality=88)
        total[os.path.basename(f)] = os.path.getsize(f)
print(total)


# ---- the colours of the spokes, by the way they point ----
def colours(light, season):
    im = np.asarray(read(f"{light}.{season}.spokes")).astype(np.float32)
    got = {-1: [], 1: []}
    for wheel in (0, 1):
        for side in (-1, 1):
            for j in range(20):
                p, q = spoke(wheel, side, j, 0.0)
                for f in np.linspace(0.3, 0.85, 40):
                    x, z = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f
                    u, v = (x - x0) * FINE - 0.5, (z1 - z) * FINE - 0.5
                    i, k = int(round(v)), int(round(u))
                    box = im[i - 1 : i + 2, k - 1 : k + 2].reshape(-1, 4)
                    best = box[np.argmax(box[:, 3])]
                    if best[3] > 150:
                        got[side].append((math.degrees(math.atan2(q[1] - p[1], q[0] - p[0])) % 360, *best[:3]))
    rows = []
    for side in (-1, 1):
        g = np.array(got[side])
        row = []
        for b_ in range(24):
            d = np.abs((g[:, 0] - b_ * 15 + 180) % 360 - 180)
            w = np.exp(-((d / 9.0) ** 2))
            c = (g[:, 1:] * w[:, None]).sum(0) / w.sum()
            row.append("%02x%02x%02x" % tuple(int(round(v)) for v in c))
        rows.append(row)
    return rows


unit = lambda x, z: (round((x) * UNIT, 2), round(-z * UNIT, 2))
place_of = lambda n, box, k=1: [*place[n], *sizes[n], *unit(x0 + box[0] / FINE, z1 - box[1] / FINE), round((box[2] - box[0]) / FINE * UNIT, 2), round((box[3] - box[1]) / FINE * UNIT, 2)]
rows = {n: place_of(n, boxes[n]) for n in ("body", "behind", "behind2", "stand", "snow")}
rows["shadow"] = place_of("shadow", sb)
shape = json.load(open(shapes))
lines = [
    "// Written by tools/bullet/pack.py. Do not edit it by hand.",
    "",
    "/** The pieces on the sheet: where each is on it in pixels (x, y, width, height), and where it goes in the units of the drawing. */",
    "export const PIECES = {",
    *[f"  {n}: {json.dumps(v)}," for n, v in rows.items()],
    "} as const",
    "",
    "/** The colour of a spoke by the way it points from the hub, every 15 degrees from forwards and up: the near ones, then the far ones. */",
    "export const SPOKES = {",
    *[f'  "{s}-{l}": {json.dumps(colours(l, s))},' for s in seasons for l in lights],
    "}",
    "",
    "/** What snow lies on: the seat, the tank and the plate, from the side. */",
    "export const LEDGES = [",
    *[f"  {json.dumps([round(v, 1) for x, z in s for v in unit(x, z)])}," for s in shape.values()],
    "]",
    "",
]
open(table, "w").write("\n".join(lines))
