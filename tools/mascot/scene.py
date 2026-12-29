"""The mascot in Blender: its materials, its joints as empties, and what hangs loose where it hangs. And a picture of it:

  python scene.py <out.png or .webp> [name=value ...]

  cloth=<file.npz>      the jersey as cloth.py has hung it (or else it has none on)
  winter=0              without its hat and its stole
  yaw=0.4               which way it faces, in radians: + to its left
  turns=arm.R:0,0,-1;…  how far joints are turned, about x (its left), y (up) and z (where it faces)
  light=day             or night, or studio
  win=x0,x1,z0,z1       what is in the picture, in millimetres from between its feet
  eye=x,y,z             where it is seen from
  to=x,y,z lens=70      with these it is an ordinary camera, that looks there (and `win` is not used)
  wide=900 high=900     pixels; how high it is follows from `win` if there is that
  n=48 noise=0.05       how long it is looked at
  on=white              on white, with its shadow (or else on nothing)
  bullet=<file.blend>   beside the Bullet, as that was built (tools/bullet/build.py); then lengths are from under its back axle
  at=1640,-120          and it stands there
  save=<file.blend>     keeps all of it as a Blender file, before the picture is taken
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from PIL import Image

import mascot
import pose
from shape import HERE, TAU, UNIT, arr, kit, world

import paint
import stage
from paint import _bump, _new, _noise, _range, make

ORANGE = (0.82, 0.128, 0.006)


def _cloth(name, colour, sheen, weave, deep, rough=0.85, image=None, tint=(1, 1, 1)):
    """Cloth: `weave` is how many threads go along and across the picture that its UVs are, `deep` how deep they are."""
    m, t, b = _new(name)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.25
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Sheen Roughness"].default_value = 0.45
    b.inputs["Sheen Tint"].default_value = (*tint, 1)
    uv = t.nodes.new("ShaderNodeUVMap")
    mp = t.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (weave[0], weave[1], 1)
    t.links.new(uv.outputs[0], mp.inputs["Vector"])
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(mp.outputs[0], sep.inputs[0])

    def wave(a):
        n = t.nodes.new("ShaderNodeMath")
        n.operation = "SINE"
        k = t.nodes.new("ShaderNodeMath")
        k.operation = "MULTIPLY"
        k.inputs[1].default_value = TAU
        t.links.new(a, k.inputs[0])
        t.links.new(k.outputs[0], n.inputs[0])
        return n.outputs[0]

    def op(kind, a, c):
        n = t.nodes.new("ShaderNodeMath")
        n.operation = kind
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                t.links.new(v, n.inputs[i])
        return n.outputs[0]

    return m, t, b, sep, wave, op


def materials():
    M = paint.load()
    m = {}
    m["enamel"] = make("orange enamel", ORANGE, rough=0.24, coat=1.0, coat_rough=0.022, Coat_IOR=1.55, worn=(7, 0.20, 0.30))
    m["gold"], m["rubber"], m["chrome"] = M.gold, M.rubber, M.chrome
    m["eye"] = make("eye glass", (0.0035, 0.0035, 0.005), rough=0.05, coat=1.0, coat_rough=0.01, Coat_IOR=1.7)
    m["ink"] = make("smile", (0.012, 0.004, 0.003), rough=0.35, coat=0.5)
    m["hollow"] = make("mouth", (0.030, 0.004, 0.005), rough=0.5)
    m["tongue"] = make("tongue", (0.50, 0.06, 0.06), rough=0.4)

    # the stole: soft beige wool, woven aslant
    q, t, b, sep, wave, op = _cloth("stole", None, 0.5, (150, 60), 0.4, 0.92, tint=(1.0, 0.93, 0.85))
    n = _noise(t, 34, 5, 0.6)
    ramp = t.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.55, 0.40, 0.285, 1)
    ramp.color_ramp.elements[1].color = (0.71, 0.555, 0.42, 1)
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
    t.links.new(n, ramp.inputs[0])
    t.links.new(ramp.outputs[0], b.inputs["Base Color"])
    twill = op("ADD", wave(op("ADD", sep.outputs[0], sep.outputs[1])), op("MULTIPLY", wave(sep.outputs[1]), 0.6))
    fuzz = op("MULTIPLY", _noise(t, 420, 3, 0.7), 2.2)
    _bump(t, op("ADD", twill, fuzz), 0.55, 0.0011, b.inputs["Normal"])
    m["stole"] = q

    # the hat: red felt with a nap
    q, t, b, sep, wave, op = _cloth("red felt", None, 0.9, (1, 1), 0, 0.9, tint=(1.0, 0.35, 0.35))
    n = _noise(t, 26, 6, 0.65)
    ramp = t.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.27, 0.004, 0.010, 1)
    ramp.color_ramp.elements[1].color = (0.46, 0.010, 0.022, 1)
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
    t.links.new(n, ramp.inputs[0])
    t.links.new(ramp.outputs[0], b.inputs["Base Color"])
    _bump(t, _noise(t, 520, 4, 0.7), 0.6, 0.0012, b.inputs["Normal"])
    m["felt"] = q

    q, t, b = _new("fur")
    b.inputs["Base Color"].default_value = (0.86, 0.86, 0.84, 1)
    b.inputs["Roughness"].default_value = 0.7
    b.inputs["Sheen Weight"].default_value = 0.6
    b.inputs["Subsurface Weight"].default_value = 0.2
    b.inputs["Subsurface Scale"].default_value = 0.01
    m["fur"] = q

    # the jersey: its print, on a cloth with small holes in it
    q, t, b, sep, wave, op = _cloth("jersey", None, 0.12, (300, 62), 0.5, 0.62, tint=(1.0, 0.9, 0.9))
    import jersey

    im = jersey.draw()
    img = bpy.data.images.new("jersey print", *im.size)
    px = np.asarray(im.convert("RGBA").transpose(1), np.float32) / 255
    img.pixels.foreach_set(px.ravel())
    img.pack()
    tex = t.nodes.new("ShaderNodeTexImage")
    tex.image = img
    t.links.new(t.nodes["UV Map"].outputs[0], tex.inputs[0])
    t.links.new(tex.outputs[0], b.inputs["Base Color"])
    holes = op("MULTIPLY", wave(sep.outputs[0]), wave(sep.outputs[1]))
    _bump(t, holes, 0.35, 0.0008, b.inputs["Normal"])
    b.inputs["Specular IOR Level"].default_value = 0.35
    m["jersey"] = q
    return m


def hairs(name, v, f, long, mat, parent, count, seed=1, r=0.0022):
    """Fur on a surface: hairs that lean over a little, each its own way."""
    rng = np.random.default_rng(seed)
    tri = np.vstack([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]
    n = np.cross(b - a, c - a)
    size = np.linalg.norm(n, axis=1)
    i = rng.choice(len(tri), count, p=size / size.sum())
    u, w = rng.random((2, count, 1))
    u, w = np.where(u + w > 1, 1 - u, u), np.where(u + w > 1, 1 - w, w)
    p = a[i] + (b - a)[i] * u + (c - a)[i] * w
    n = n[i] / size[i, None]
    # they stand in tufts: hairs near each other lean the same way
    lean = np.stack([np.sin(p @ (31, 17, 23) + 1), np.sin(p @ (-19, 29, 27) + 2), np.sin(p @ (23, -31, 19) + 3)], 1) * 0.55 + rng.normal(0, 0.32, (count, 3))
    # each is a thin blade of three sides, that tapers and bends (the renderer has no use for hair curves on this Mac)
    k = 4
    t = np.linspace(0, 1, k)[None, :, None]
    L = long * (0.65 + 0.5 * rng.random((count, 1, 1)))
    way = n[:, None] * t + (lean[:, None] + arr((0, -0.35, 0))) * t**2 * 0.55
    mid = p[:, None] + way * L
    side = np.cross(n, rng.normal(size=(count, 3)))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    other = np.cross(n, side)
    thick = r * (1 - 0.9 * t)
    ring = [side * math.cos(b) + other * math.sin(b) for b in (0, TAU / 3, 2 * TAU / 3)]
    pts = np.stack([mid + q[:, None] * thick for q in ring], 2)  # hair, along it, round it
    one = kit.grid_faces(k, 3)
    faces = (one[None] + np.arange(count)[:, None, None] * 3 * k).reshape(-1, 4)
    with kit.part("mascot"):
        o = kit.add(name, world(pts.reshape(-1, 3)), faces.astype(np.int32), mat, None)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def assemble(cloth=None, winter=True, hat=None, stole=None, fur=1.0):
    """All of it, as objects on their joints. `cloth`: the jersey as cloth.py has hung it."""
    parts = mascot.build()
    if cloth is not None:
        parts.append(mascot.Part("jersey", "torso", "jersey", cloth["v"], cloth["f"], uv=cloth["uv"], sharp=None))
    m = materials()
    joints = {}
    c = kit.collection("mascot")
    for name in mascot.JOINTS:
        e = bpy.data.objects.new("joint " + name, None)
        e.empty_display_size = 0.04
        up = mascot.JOINTS[name][0]
        e.location = world(mascot.at(name) - (mascot.at(up) if up else 0))[0] * 0.001
        if up:
            e.parent = joints[up]
        c.objects.link(e)
        joints[name] = e
    bpy.context.view_layer.update()
    made = {}
    for p in parts:
        if p.winter is not None and p.winter != winter:
            continue
        if p.more.get("mouth") == "open":
            continue
        v = pose.loose(p, hat, stole) if p.chain else p.v
        with kit.part("mascot"):
            ob = kit.add(p.name, world(v), p.f.astype(np.int32), m[p.mat], p.sharp)
        kit.out(ob)
        if p.uv is not None:
            layer = ob.data.uv_layers.new(name="UVMap")
            idx = np.empty(len(ob.data.loops), np.int32)
            ob.data.loops.foreach_get("vertex_index", idx)
            q = p.uv[idx].copy()
            # where it closes, the last column goes on over the edge of the picture
            first = np.arange(len(idx)) // 4 * 4
            for a in (0, 1):
                near = q[first, a]
                q[:, a] += np.round(near - q[:, a]) if p.mat == "jersey" and a == 0 else (np.round(near - q[:, a]) if p.mat != "jersey" else 0)
            if p.mat == "jersey":
                q[:, 0] += 0.5
            layer.data.foreach_set("uv", q.astype(np.float32).ravel())
        j = joints[p.joint]
        ob.parent = j
        ob.matrix_parent_inverse = j.matrix_world.inverted()
        made[p.name] = ob
        if p.more.get("fur") and fur:
            hairs(p.name + " hairs", v, p.f, p.more["fur"], m["fur"], j, int((30000 if p.name == "brim" else 13000) * fur), seed=len(p.name))
    return joints, made


def turn(joint, x=0.0, y=0.0, z=0.0):
    """Turns a joint, by angles about its own axes (its left, up, and where it faces), in the order of the browser."""
    from mathutils import Matrix

    # in its own axes, and those are x, -z, y of the scene
    rx, ry, rz = Matrix.Rotation(x, 3, "X"), Matrix.Rotation(y, 3, "Y"), Matrix.Rotation(z, 3, "Z")
    r = rx @ ry @ rz
    s = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    joint.rotation_euler = (s @ r @ s.transposed()).to_euler()


def main(out, cloth="", light="day", win="-720,720,-80,1420", eye="0,-4300,1100", to="", lens="70", wide="900", high="900", n="48", noise="0.05", winter="1", fur="1", yaw="0", turns="", on="", bullet="", at="0,0", save=""):
    t = time.time()
    stage.begin(bullet or None)
    c = np.load(cloth) if cloth else None
    joints, made = assemble(c, winter == "1", fur=float(fur))
    turn(joints["hips"], y=float(yaw))
    for side, s in (("L", 1), ("R", -1)):
        turn(joints["arm." + side], z=0.26 * s, x=-0.06)
        turn(joints["elbow." + side], x=-0.22, z=-0.16 * s)
    for w in filter(None, turns.split(";")):
        j, v = w.split(":")
        turn(joints[j], *map(float, v.split(",")))
    getattr(stage, light)()
    numbers = lambda s: tuple(float(v) for v in s.split(","))
    # (the tree on the Bullet is for Christmas)
    for c in bpy.data.collections:
        if c.get("part") == "fir":
            c.hide_render = c.hide_viewport = winter != "1"
    x, y = numbers(at)
    joints["hips"].location.x += x * 0.001
    joints["hips"].location.y += y * 0.001

    def camera(k=1):
        if to:
            return stage.ordinary(numbers(eye), numbers(to), float(lens), int(wide) // k, int(high) // k)
        return stage.camera(numbers(win), int(wide) // k, numbers(eye))

    camera()
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=save, compress=True)
    shot = out if out.endswith(".png") else out + ".png"
    stage.shoot(shot, int(n), float(noise))
    if on == "white":
        stage.on_white(shot, lambda: camera(4))
    if shot != out:
        Image.open(shot).save(out, quality=90, method=6)
        os.remove(shot)
    print(f"{out}: {time.time() - t:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1], **dict(a.split("=", 1) for a in sys.argv[2:]))
