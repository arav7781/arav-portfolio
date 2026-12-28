"""The outlines from above of what snow lies on, as they are seen: python shapes.py <model.blend> <out.json>"""
import json
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy
import numpy as np

from marks import seen

bpy.ops.wm.open_mainfile(filepath=sys.argv[1], load_ui=False)


def top(names, lo, hi, step=6.0, deep=60.0):
    pts = []
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.split(".")[0] in names:
            v = np.empty(len(o.data.vertices) * 3)
            o.data.vertices.foreach_get("co", v)
            v = v.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation)
            v *= 1000
            x, z = seen(v[:, 0], v[:, 1], v[:, 2])
            pts.append(np.stack([x, z], 1))
    p = np.vstack(pts)
    xs = np.arange(max(lo, p[:, 0].min() + 1), min(hi, p[:, 0].max() - 1) + step / 2, step)
    line = []
    for x in xs:
        near = p[np.abs(p[:, 0] - x) < step * 0.75]
        if len(near):
            line.append((float(x), float(near[:, 1].max())))
    low = min(z for _, z in line) - deep
    return line + [(line[-1][0], low), (line[0][0], low)]


out = {
    "seat": top({"seat"}, 232, 512, deep=20),
    "tank": top({"tank"}, 512, 985, deep=10),
    "plate": top({"plate"}, 1200, 1700, step=8, deep=5),
}
json.dump(out, open(sys.argv[2], "w"))
print(", ".join(f"{k}: {len(v)} points" for k, v in out.items()))
