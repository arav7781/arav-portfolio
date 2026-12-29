"""How Blender shows a colour, as a table for the browser: python grade.py <grade.webp>

STEPS steps of red across, of green down and of blue from one square to the next, each a step in its logarithm. What is in
the table is what the pictures of the Bullet were taken with (stage.begin), to be shown as it is.
"""
import sys

import mascot  # (with it come the tools of the Bullet)
import bpy
import numpy as np
from PIL import Image

import stage

STEPS = 24
LOW, HIGH = -9.0, 4.0  # powers of two

if __name__ == "__main__":
    s = stage.begin()
    a = 2 ** (LOW + (HIGH - LOW) * np.arange(STEPS) / (STEPS - 1)) - 2**LOW
    b, g, r = np.meshgrid(a, a, a, indexing="ij")
    px = np.stack([r, g, b, 0 * r + 1], -1).transpose(1, 0, 2, 3).reshape(STEPS, STEPS * STEPS, 4)
    im = bpy.data.images.new("table", STEPS * STEPS, STEPS, float_buffer=True)
    im.colorspace_settings.name = "Linear Rec.709"
    im.pixels.foreach_set(px[::-1].astype(np.float32).ravel())
    f = s.render.image_settings
    f.file_format, f.color_mode, f.color_depth = "PNG", "RGB", "8"
    s.render.dither_intensity = 0
    im.save_render(sys.argv[1] + ".png", scene=s)
    Image.open(sys.argv[1] + ".png").save(sys.argv[1], lossless=True, method=6, exact=True)
    import os

    os.remove(sys.argv[1] + ".png")
