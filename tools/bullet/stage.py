"""Where it is looked at from, what light falls on it, and how the pictures are taken.

The camera looks straight at the side of the machine, and what it takes is moved into the picture by shifting the lens, as
one photographs a building: so the wheels are true circles and can be turned, and still the tops of the tank and of the
seat, the face of the lamp and both ends of the bars are seen.
"""
import math
import os

import bpy
import numpy as np

MM = 0.001
#: what the pictures show, in millimetres on the plane through the wheels
WINDOW = (-560.0, 1800.0, -160.0, 1960.0)
EYE = (1650.0, -4300.0, 1560.0)


def begin(model=None):
    """An empty stage, or a model that was saved before."""
    if model:
        bpy.ops.wm.open_mainfile(filepath=str(model), load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "METAL"
    s.cycles.device = "GPU"
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 10
    s.cycles.glossy_bounces = 6
    s.cycles.transmission_bounces = 8
    s.cycles.sample_clamp_indirect = 8
    s.cycles.blur_glossy = 0.4
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.render.use_persistent_data = True
    return s


def camera(window=WINDOW, wide=1400, eye=EYE):
    x0, x1, z0, z1 = window
    s = bpy.context.scene
    c = bpy.data.objects.get("the camera")
    if not c:
        c = bpy.data.objects.new("the camera", bpy.data.cameras.new("the camera"))
        s.collection.objects.link(c)
    c.location = [v * MM for v in eye]
    c.rotation_euler = (math.pi / 2, 0, 0)
    d = c.data
    d.sensor_fit = "HORIZONTAL"
    d.sensor_width = 36
    d.lens = 36 * -eye[1] / (x1 - x0)
    d.shift_x = ((x0 + x1) / 2 - eye[0]) / (x1 - x0)
    d.shift_y = ((z0 + z1) / 2 - eye[2]) / (x1 - x0)
    d.clip_start, d.clip_end = 0.05, 60
    s.camera = c
    s.render.resolution_x = int(wide)
    s.render.resolution_y = int(round(wide * (z1 - z0) / (x1 - x0)))
    s.render.resolution_percentage = 100
    return c


def ordinary(eye, to, lens, wide, high):
    """A camera that looks from one place to another, for pictures of it by itself."""
    from mathutils import Vector

    c = camera(wide=wide)
    c.location = [v * MM for v in eye]
    c.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    c.data.lens, c.data.shift_x, c.data.shift_y = lens, 0, 0
    bpy.context.scene.render.resolution_y = int(high)
    return c


def _area(name, at, to, size, power, colour=(1, 1, 1), shape="RECTANGLE"):
    from mathutils import Vector

    l = bpy.data.lights.new(name, "AREA")
    l.shape = shape
    l.size, l.size_y = size
    l.energy = power
    l.color = colour
    o = bpy.data.objects.new(name, l)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)
    return o


def _world(ramp, strength, trees, tree_colour, warp=0.05):
    """The sky over a dark line of trees: `ramp` is its colour from the horizon up."""
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = t.nodes["Background"]
    tc = t.nodes.new("ShaderNodeTexCoord")
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(tc.outputs["Generated"], sep.inputs[0])
    n = t.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 7
    n.inputs["Detail"].default_value = 6
    t.links.new(tc.outputs["Generated"], n.inputs["Vector"])
    # how high over the line of the trees
    m = t.nodes.new("ShaderNodeMath")
    m.operation = "MULTIPLY_ADD"
    t.links.new(n.outputs["Fac"], m.inputs[0])
    m.inputs[1].default_value = -warp * 4
    m.inputs[2].default_value = warp * 2 - trees
    a = t.nodes.new("ShaderNodeMath")
    t.links.new(sep.outputs["Z"], a.inputs[0])
    t.links.new(m.outputs[0], a.inputs[1])
    r = t.nodes.new("ShaderNodeValToRGB")
    r.color_ramp.interpolation = "EASE"
    e = r.color_ramp.elements
    for i, (at, col) in enumerate(ramp):
        q = e[i] if i < 2 else e.new(at)
        q.position = at
        q.color = (*col, 1)
    t.links.new(sep.outputs["Z"], r.inputs[0])
    edge = t.nodes.new("ShaderNodeMapRange")
    edge.inputs["From Min"].default_value, edge.inputs["From Max"].default_value = -0.012, 0.012
    t.links.new(a.outputs[0], edge.inputs["Value"])
    mix = t.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    t.links.new(edge.outputs["Result"], mix.inputs[0])
    mix.inputs[6].default_value = (*tree_colour, 1)
    t.links.new(r.outputs["Color"], mix.inputs[7])
    t.links.new(mix.outputs[2], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


def _ground(colour, half=5.0):
    m = bpy.data.materials.new("ground")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = 0.9
    me = bpy.data.meshes.new("ground")
    me.from_pydata([(-half, -half, 0), (half + 1, -half, 0), (half + 1, half, 0), (-half, half, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(m)
    o = bpy.data.objects.new("ground", me)
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)
    return o


def _clear():
    for o in list(bpy.data.objects):
        if o.type == "LIGHT" or o.name.startswith("ground"):
            bpy.data.objects.remove(o)


def _emit(name, strength):
    m = bpy.data.materials.get(name)
    if m:
        m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = strength


def day(snow=True):
    """A bright winter day: a low sun behind it on the left, a wide soft sky, and snow on the ground, or out of season sand."""
    _clear()
    _world([(0.0, (0.95, 0.90, 0.88)), (0.22, (0.70, 0.76, 0.86)), (1.0, (0.40, 0.50, 0.66))], 0.62, 0.10, (0.055, 0.045, 0.055))
    _ground((0.80, 0.84, 0.90) if snow else (0.90, 0.84, 0.70))
    _area("sky light", (0.2, -3.2, 3.6), (0.7, 0, 0.6), (3.2, 1.5), 150, (1.0, 0.985, 0.96))
    _area("strip", (3.9, -2.6, 1.5), (0.9, 0, 0.6), (0.5, 2.4), 45, (0.96, 0.98, 1.0))
    _area("low sun", (-2.4, 3.2, 2.7), (0.6, 0, 0.7), (1.2, 1.2), 190, (1.0, 0.86, 0.70))
    _area("back", (2.6, 3.0, 2.2), (0.9, 0, 0.8), (1.6, 0.8), 60, (0.86, 0.93, 1.0))
    _emit("bulb", 1.2)
    _emit("pilot", 0.5)
    _emit("tail", 0.15)
    _emit("reflector", 0)
    bpy.context.scene.view_settings.exposure = 0.0


def night(snow=True):
    """The moon behind it, the warm letters of the name over there on the left, and its own lamps lit.

    The light is as blue as that night is at Christmas, and out of season as green."""
    _clear()
    if snow:
        sky, trees, ground = [(0.176, 0.231, 0.528), (0.0825, 0.11, 0.308), (0.033, 0.0495, 0.154)], (0.0066, 0.0088, 0.0264), (0.20, 0.26, 0.50)
        moon, high, strip, bright = (0.60, 0.73, 1.0), (0.56, 0.68, 1.0), (0.60, 0.72, 1.0), 840
    else:
        sky, trees, ground = [(0.16, 0.36, 0.28), (0.07, 0.19, 0.14), (0.03, 0.09, 0.065)], (0.005, 0.016, 0.011), (0.17, 0.30, 0.24)
        moon, high, strip, bright = (0.70, 1.0, 0.86), (0.72, 0.98, 0.87), (0.74, 1.0, 0.90), 640
    _world(list(zip((0.0, 0.25, 1.0), sky)), 1.5, 0.10, trees)
    _ground(ground)
    _area("moon", (0.8, 2.7, 2.9), (0.7, 0, 0.75), (4.2, 1.1), bright, moon)
    _area("name", (-1.9, 2.0, 1.5), (0.3, 0, 0.75), (2.4, 0.7), 304, (1.0, 0.60, 0.20))
    _area("sky light", (0.4, -3.2, 3.5), (0.7, 0, 0.6), (3.4, 1.5), 117, high)
    _area("strip", (3.7, -2.6, 1.4), (0.9, 0, 0.6), (0.4, 2.2), 51, strip)
    _emit("bulb", 60)
    _emit("pilot", 9)
    _emit("tail", 5)
    _emit("reflector", 3.2)
    bpy.context.scene.view_settings.exposure = 0.0


def studio():
    """White paper under it and behind it, wide soft lights, and the dark of the room that gives the chrome its lines."""
    _clear()
    _world([(0.0, (0.80, 0.80, 0.80)), (0.35, (0.42, 0.42, 0.42)), (1.0, (0.80, 0.80, 0.80))], 0.52, 0.09, (0.012, 0.012, 0.012), 0)
    _ground((0.84, 0.84, 0.84))
    _area("above", (0.6, -0.8, 3.4), (0.7, 0, 0.5), (3.6, 1.2), 190)
    _area("front", (-0.4, -3.6, 2.8), (0.7, 0, 0.6), (2.2, 0.9), 70)
    _area("strip", (3.9, -2.4, 1.4), (0.9, 0, 0.6), (0.5, 2.4), 60)
    _area("back", (0.6, 3.2, 2.4), (0.7, 0, 0.7), (3.4, 0.9), 150)
    _emit("bulb", 0.4)
    _emit("pilot", 0.4)
    _emit("tail", 0.1)
    _emit("reflector", 0)
    bpy.context.scene.view_settings.exposure = 0.0


def under():
    """Nothing but a wide soft light from above, for the shadow that it stands in."""
    _clear()
    w = bpy.data.worlds.new("white")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (1, 1, 1, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.55
    g = _ground((0.8, 0.8, 0.8))
    g.visible_camera = True
    g.is_shadow_catcher = True
    _area("above", (0.7, 0.5, 4.2), (0.7, 0, 0), (3.4, 1.6), 260)


def on_white(path, camera):
    """Lays a picture that was taken on nothing on white paper, with its shadow; `camera` sets up one for that."""
    from PIL import Image

    under()
    camera()
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name != "ground":
            o.visible_camera = False
    shoot(path + ".shadow.png", 128, 0.01)
    it = Image.open(path).convert("RGBA")
    dark = np.asarray(Image.open(path + ".shadow.png").convert("RGBA").resize(it.size, Image.BICUBIC), np.float32)[..., 3:] / 255
    os.remove(path + ".shadow.png")
    dark = np.clip((dark - 0.10) / 0.8, 0, 1) ** 1.3
    # it dies away towards the edges of the picture
    w = dark.shape[1]
    dark = dark * np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / (0.08 * w), 0, 1)[None, :, None]
    it = np.asarray(it, np.float32) / 255
    paper = 1 - 0.5 * dark
    a = it[..., 3:]
    rgb = it[..., :3] * a + paper * (1 - a)
    Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(path)


def shoot(path, samples=64, noise=0.02):
    s = bpy.context.scene
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = noise
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
