"""Builds the whole of it and keeps it as a Blender file: python build.py <out.blend>"""
import sys
import time

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy

import bullet
import fir
import paint
import stage


def build(names):
    """Makes these parts. Each collection of what they are made of knows which part it belongs to."""
    paint.load()
    for n in names:
        had = set(bpy.data.collections)
        fir.fir() if n == "fir" else getattr(bullet, n)()
        for c in set(bpy.data.collections) - had:
            c["part"] = n


if __name__ == "__main__":
    t = time.time()
    stage.begin()
    build([*bullet.ALL.split(","), "fir"])
    for m in bpy.data.materials:
        m.use_fake_user = True
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1], compress=False)
    print("%d objects, %d faces" % (len(bpy.data.objects), sum(len(m.polygons) for m in bpy.data.meshes)))
