"""A look at the machine, or at some parts of it: python look.py <out.png> [name=value ...]

  model=<file.blend>    as it was built before (or else its parts are made anew)
  parts=tank,seat       these alone; `fir` is the tree that is tied to it at Christmas
  light=day             or night, or studio
  win=x0,x1,z0,z1       what is in the picture, in millimetres from under the back axle
  eye=x,y,z             where it is seen from
  to=x,y,z lens=60      with these it is an ordinary camera, that looks there (and `win` is not used)
  wide=900 high=600     pixels; how high it is follows from `win` if there is that
  n=32 noise=0.05       how long it is looked at
  on=white              on white, with its shadow (or else on nothing)
"""
import os
import sys
import time

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy
import numpy as np
from PIL import Image

import bullet
import stage
from build import build


def main(out, model="", parts="", light="day", win="", eye="", to="", lens="60", wide="900", high="600", n="32", noise="0.05", on=""):
    t = time.time()
    names = (parts or bullet.ALL).split(",")
    stage.begin(model or None)
    if not model:
        build(names)
    for c in bpy.data.collections:
        c.hide_render = c.get("part") not in names
    numbers = lambda s: tuple(float(v) for v in s.split(","))
    eye = numbers(eye) if eye else stage.EYE

    def camera(k):
        if to:
            return stage.ordinary(eye, numbers(to), float(lens), int(wide) // k, int(high) // k)
        return stage.camera(numbers(win) if win else stage.WINDOW, int(wide) // k, eye)

    getattr(stage, light)()
    camera(1)
    stage.shoot(out, int(n), float(noise))
    if on == "white":
        stage.under()
        camera(4)
        for o in bpy.data.objects:
            if o.type == "MESH" and o.name != "ground":
                o.visible_camera = False
        stage.shoot(out + ".shadow.png", 128, 0.01)
        it = Image.open(out).convert("RGBA")
        dark = np.asarray(Image.open(out + ".shadow.png").convert("RGBA").resize(it.size, Image.BICUBIC), np.float32)[..., 3:] / 255
        os.remove(out + ".shadow.png")
        dark = np.clip((dark - 0.10) / 0.8, 0, 1) ** 1.3
        # it dies away towards the edges of the picture
        w = dark.shape[1]
        dark = dark * np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / (0.08 * w), 0, 1)[None, :, None]
        it = np.asarray(it, np.float32) / 255
        paper = 1 - 0.5 * dark
        a = it[..., 3:]
        rgb = it[..., :3] * a + paper * (1 - a)
        Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(out)
    print(f"{out}: {time.time() - t:.0f} s")


main(sys.argv[1], **dict(a.split("=", 1) for a in sys.argv[2:]))
