"""The light that it stands in, for the browser: python light.py <folder>

For each of the four (Christmas or not, day or night) a picture of everything around it, and what of that is not to be seen
in a picture: the light that the sky throws on a side of it (nine numbers for each colour), and the one lamp that its shadow comes from.
The lamps are those of the Bullet (tools/bullet/stage.py), so the two stand in the same light.
"""
import json
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np

from shape import arr
import stage
from PIL import Image

WIDE = 384
MOST = 63.0  # the brightest that is kept
EYE = (0.35, 0.0, 0.55)  # where it stands, in metres
KEY = "sky light"


def look(path, samples):
    s = bpy.context.scene
    c = bpy.data.objects.get("round") or bpy.data.objects.new("round", bpy.data.cameras.new("round"))
    if c.name not in s.collection.objects:
        s.collection.objects.link(c)
    c.data.type = "PANO"
    c.data.panorama_type = "EQUIRECTANGULAR"
    c.location = EYE
    c.rotation_euler = (math.pi / 2, 0, 0)
    s.camera = c
    s.render.resolution_x, s.render.resolution_y = WIDE, WIDE // 2
    s.render.resolution_percentage = 100
    s.render.film_transparent = False
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "32"
    s.cycles.samples = samples
    s.cycles.sample_clamp_indirect = 0
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(path))
    px = np.empty(WIDE * (WIDE // 2) * 4, np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(WIDE // 2, WIDE, 4)[::-1, :, :3].astype(np.float64)


def ways():
    """Which way each pixel looks, in the axes of the browser. The camera looks along +y of the scene, away from the reader: -z there."""
    h, w = WIDE // 2, WIDE
    up = (0.5 - (np.arange(h) + 0.5) / h) * math.pi
    a = ((np.arange(w) + 0.5) / w - 0.5) * 2 * math.pi
    U, A = np.meshgrid(up, a, indexing="ij")
    d = np.stack([np.cos(U) * np.sin(A), np.sin(U), -np.cos(U) * np.cos(A)], -1)
    return d, np.cos(U) * (math.pi / h) * (2 * math.pi / w)


def harmonics(px):
    d, area = ways()
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    b = [0.282095 + 0 * x, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]
    return [[float((px[..., c] * k * area).sum()) for c in range(3)] for k in b]


def lamp(o):
    """What a lamp gives to what faces it from where the mascot stands, and where it is from there."""
    n = 24
    m = np.array(o.matrix_world)
    l = o.data
    g = (np.arange(n) + 0.5) / n - 0.5
    X, Y = np.meshgrid(g * l.size, g * l.size_y, indexing="ij")
    p = np.stack([X, Y, 0 * X, 0 * X + 1], -1).reshape(-1, 4) @ m.T
    d = p[:, :3] - EYE
    r2 = (d**2).sum(1)
    way = d / np.sqrt(r2)[:, None]
    face = -m[:3, 2]
    radiance = l.energy / (math.pi * l.size * l.size_y)
    e = radiance * np.maximum(-(way @ face), 0) / r2 * (l.size * l.size_y / n**2)
    mid = (way * e[:, None]).sum(0)
    total = float(np.linalg.norm(mid))
    mid /= total
    return [round(float(v), 4) for v in (mid[0], mid[2], -mid[1])], [round(total * c, 4) for c in l.color]


def main(folder):
    folder = Path(folder)
    out = {}
    for light in ("day", "night"):
        for season in ("christmas", "plain"):
            t = time.time()
            stage.begin()
            getattr(stage, light)(season == "christmas")
            lights = [o for o in bpy.data.objects if o.type == "LIGHT"]
            for o in lights:
                o.visible_camera = True
            bpy.data.objects["ground"].visible_camera = True
            bpy.context.view_layer.update()
            key = bpy.data.objects[KEY]
            way, colour = lamp(key)
            all_ = look(folder / "round.exr", 96)
            # without the lamp to be seen, what is left is what falls on it from everywhere else
            key.visible_camera = False
            rest = look(folder / "round.exr", 96)
            v = np.log2(1 + np.clip(all_, 0, MOST)) / math.log2(1 + MOST)
            Image.fromarray(np.round(v * 255).astype(np.uint8)).save(folder / f"light-{season}-{light}.webp", quality=96, method=6)
            out[f"{season}-{light}"] = {"key": way, "lamp": colour, "sky": [[round(c, 4) for c in k] for k in harmonics(rest)]}
            print("%s %s: the lamp gives %s from %s, the brightest is %.1f, the sky %.2f, %.0f s" % (season, light, colour, way, all_.max(), rest.mean(), time.time() - t))
    (folder / "round.exr").unlink()
    (folder / "light.json").write_text(json.dumps(out))


if __name__ == "__main__":
    main(sys.argv[1])
