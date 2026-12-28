"""Takes the picture apart into what the page moves: python layers.py <model.blend> <out folder> [word ...]

A layer is called `light.season.layer`. All of them are taken, or those with all the words in their names:
  body     all of it but the spokes and what is seen through the wheels
  behind   what is seen through the wheels: the far leg of the fork, the far shock absorber, the chain
  stand    what it stands on, which folds
  spokes   the spokes by themselves: the page draws them as lines, and this is where their colours come from
  snow     the snow on the fir
  shadow   what it throws on the snow under it
"""
import sys
import time

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy
from mathutils import Vector

import stage

#: pixels to a millimetre
FINE = 0.5
FAR = {"fork", "shocks", "guard.front", "guard.rear", "chain", "frame", "footrests", "wheel.rear"}
SPOKES = ("spokes", "nipples", "spoke heads", "notches")
TREE = {"fir", "rope", "bow", "fir snow"}
JOBS = [f"{l}.{s}.{n}" for s in ("christmas", "plain") for l in ("day", "night") for n in ("body", "behind", "stand", "spokes")]
JOBS += ["day.christmas.snow", "night.christmas.snow", "day.christmas.shadow"]


def main(model, out, jobs):
    s = stage.begin(model)
    home = {o: c.name for c in bpy.data.collections for o in c.objects if o.type == "MESH"}

    def near(o):
        return min((o.matrix_world @ Vector(v)).y for v in o.bound_box) * 1000

    kind = {}
    for o, c in home.items():
        n = o.name.split(".")[0]
        if c.startswith("wheel") and n in SPOKES:
            kind[o] = "spokes" if n != "notches" else "none"
        elif c == "stand":
            kind[o] = "stand"
        elif c in TREE:
            kind[o] = "snow" if c == "fir snow" else "tree"
        elif c in FAR and near(o) > 15:
            kind[o] = "behind"
        else:
            kind[o] = "body"
    lit = None
    for job in jobs:
        t = time.time()
        light, season, layer = job.split(".")
        fir = season == "christmas"
        want = "under" if layer == "shadow" else light, fir
        if want != lit:
            stage.under() if layer == "shadow" else getattr(stage, light)(snow=fir)
            lit = want
        for o, k in kind.items():
            tree = k in ("tree", "snow")
            o.hide_render = k == "none" or (tree and not fir) or (k == "snow" and layer != "snow")
            o.is_holdout = layer == "snow" and k != "snow"
            shown = {"body": k in ("body", "tree"), "snow": True, "shadow": False}.get(layer, k == layer)
            o.visible_camera = shown
        stage.camera(stage.WINDOW, round((stage.WINDOW[1] - stage.WINDOW[0]) * FINE))
        s.view_settings.view_transform = "AgX"
        stage.shoot(f"{out}/{job}.png", 96 if layer in ("spokes", "shadow") else 220, 0.012)
        print(f"{job}: {time.time() - t:.1f} s", flush=True)


main(sys.argv[1], sys.argv[2], [j for j in JOBS if all(w in j for w in sys.argv[3:])])
