"""What its parts are made of. Everything is worked out by the renderer; there are no picture files."""
import bpy

_made = {}


def _new(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    return m, t, t.nodes["Principled BSDF"]


def _noise(t, scale, detail=3.0, rough=0.55, stretch=None, coords="Object"):
    tc = t.nodes.new("ShaderNodeTexCoord")
    n = t.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = rough
    out = tc.outputs[coords]
    if stretch:
        mp = t.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        t.links.new(out, mp.inputs["Vector"])
        out = mp.outputs["Vector"]
    t.links.new(out, n.inputs["Vector"])
    return n.outputs["Fac"]


def _range(t, value, a, b, lo=0.3, hi=0.7):
    r = t.nodes.new("ShaderNodeMapRange")
    r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = lo, hi
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = a, b
    t.links.new(value, r.inputs["Value"])
    return r.outputs["Result"]


def _bump(t, value, strength, distance, into):
    b = t.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = distance
    t.links.new(value, b.inputs["Height"])
    t.links.new(b.outputs["Normal"], into)


def make(name, colour, metal=0.0, rough=0.4, coat=0.0, coat_rough=0.03, grain=None, worn=None, **more):
    """`grain` = (how fine, how strong, how deep in metres) roughens the surface, `worn` = (how fine, from, to) its shine."""
    if name in _made:
        return _made[name]
    m, t, b = _new(name)
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    for k, v in more.items():
        b.inputs[k.replace("_", " ")].default_value = v
    if grain:
        _bump(t, _noise(t, grain[0], 4), grain[1], grain[2], b.inputs["Normal"])
    if worn:
        t.links.new(_range(t, _noise(t, worn[0], 5, 0.6), worn[1], worn[2]), b.inputs["Roughness"])
    _made[name] = m
    return m


def leather():
    if "vinyl" in _made:
        return _made["vinyl"]
    m, t, b = _new("vinyl")
    b.inputs["Base Color"].default_value = (0.014, 0.013, 0.014, 1)
    b.inputs["Roughness"].default_value = 0.42
    b.inputs["Specular IOR Level"].default_value = 0.42
    tc = t.nodes.new("ShaderNodeTexCoord")
    v = t.nodes.new("ShaderNodeTexVoronoi")
    v.inputs["Scale"].default_value = 420
    t.links.new(tc.outputs["Object"], v.inputs["Vector"])
    _bump(t, v.outputs["Distance"], 0.32, 0.0006, b.inputs["Normal"])
    t.links.new(_range(t, _noise(t, 14, 4), 0.34, 0.5), b.inputs["Roughness"])
    _made["vinyl"] = m
    return m


def glass(name, colour=(1, 1, 1), rough=0.0, ior=1.45, weight=1.0):
    if name in _made:
        return _made[name]
    m, t, b = _new(name)
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Transmission Weight"].default_value = weight
    b.inputs["Roughness"].default_value = rough
    b.inputs["IOR"].default_value = ior
    _made[name] = m
    return m


def glow(name, colour, strength):
    """something that can be lit: its strength is set by the stage"""
    if name in _made:
        return _made[name]
    m, t, b = _new(name)
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Emission Color"].default_value = (*colour, 1)
    b.inputs["Emission Strength"].default_value = strength
    b.inputs["Roughness"].default_value = 0.2
    _made[name] = m
    return m


class M:
    """The materials by what they are for."""


def load():
    M.black = make("enamel", (0.0045, 0.0045, 0.005), rough=0.22, coat=1.0, coat_rough=0.025, Coat_IOR=1.6)
    M.satin = make("frame black", (0.007, 0.007, 0.008), rough=0.42, Specular_IOR_Level=0.4)
    M.gold = make("gold line", (0.62, 0.37, 0.085), metal=0.35, rough=0.34, coat=1.0, coat_rough=0.03)
    M.chrome = make("chrome", (0.80, 0.81, 0.83), metal=1.0, rough=0.045, worn=(9, 0.03, 0.075))
    M.zinc = make("zinc", (0.52, 0.51, 0.48), metal=1.0, rough=0.28, worn=(60, 0.2, 0.36))
    M.spoke = make("spoke", (0.74, 0.74, 0.72), metal=1.0, rough=0.2)
    M.cast = make("cast alloy", (0.53, 0.53, 0.52), metal=1.0, rough=0.46, grain=(1500, 0.35, 0.0004), worn=(40, 0.4, 0.55))
    M.fins = make("alloy fins", (0.56, 0.56, 0.55), metal=1.0, rough=0.42, grain=(1300, 0.25, 0.0003), worn=(26, 0.36, 0.52))
    M.polished = make("polished alloy", (0.66, 0.66, 0.65), metal=1.0, rough=0.2, grain=(420, 0.06, 0.0003), worn=(16, 0.15, 0.29))
    M.brushed = make("brushed alloy", (0.62, 0.62, 0.61), metal=1.0, rough=0.28, grain=(500, 0.06, 0.0003), worn=(22, 0.22, 0.36))
    M.hub = make("lacquered alloy", (0.50, 0.51, 0.52), metal=0.85, rough=0.36, worn=(30, 0.3, 0.44))
    M.iron = make("iron", (0.017, 0.017, 0.018), metal=0.2, rough=0.55, grain=(1100, 0.4, 0.0004), worn=(24, 0.45, 0.65))
    M.rubber = make("rubber", (0.012, 0.012, 0.0125), rough=0.62, grain=(700, 0.2, 0.0003), worn=(16, 0.52, 0.74))
    M.tyre = make("tyre", (0.0135, 0.0135, 0.014), rough=0.7, grain=(600, 0.25, 0.0003), worn=(12, 0.58, 0.8))
    M.dark = make("dark", (0.004, 0.004, 0.004), rough=0.7)
    M.vinyl = leather()
    M.stitch = make("thread", (0.72, 0.70, 0.64), rough=0.7)
    M.piping = make("piping", (0.02, 0.02, 0.02), rough=0.3)
    M.badge = make("badge gold", (0.90, 0.62, 0.20), metal=1.0, rough=0.3, coat=0.4, coat_rough=0.08)
    M.red = make("red enamel", (0.50, 0.004, 0.008), rough=0.25, coat=0.6, coat_rough=0.05)
    M.silver = make("silver print", (0.78, 0.78, 0.77), metal=0.7, rough=0.3)
    M.plate = make("number plate", (0.82, 0.82, 0.80), rough=0.3, coat=0.4)
    M.ink = make("plate ink", (0.004, 0.004, 0.005), rough=0.35)
    M.lens = glass("lamp glass", (0.97, 0.99, 1.0), 0.0, 1.5)
    M.amber = glass("tiger eye", (1.0, 0.36, 0.02), 0.05, 1.5, 0.75)
    M.ruby = glass("tail lens", (0.75, 0.01, 0.012), 0.06, 1.5, 0.55)
    M.hose = glass("fuel hose", (0.72, 0.36, 0.09), 0.1, 1.45, 0.6)
    M.reflector = make("reflector", (0.92, 0.92, 0.92), metal=1.0, rough=0.06, Emission_Color=(1.0, 0.80, 0.50, 1))
    M.bulb = glow("bulb", (1.0, 0.82, 0.55), 0.0)
    M.pilot = glow("pilot", (1.0, 0.45, 0.06), 0.0)
    M.tail = glow("tail", (1.0, 0.03, 0.02), 0.0)
    M.mirror = make("mirror", (0.86, 0.88, 0.9), metal=1.0, rough=0.01)
    M.dial = make("dial", (0.02, 0.02, 0.022), rough=0.5)
    # the fir
    M.needle = make("needle", (0.020, 0.075, 0.022), rough=0.5, Specular_IOR_Level=0.35)
    M.needle2 = make("needle light", (0.045, 0.13, 0.035), rough=0.5, Specular_IOR_Level=0.35)
    M.bark = make("bark", (0.09, 0.05, 0.028), rough=0.85, grain=(180, 0.8, 0.002))
    M.rope = make("rope", (0.47, 0.32, 0.16), rough=0.85)
    M.satinred = make("ribbon", (0.50, 0.008, 0.016), rough=0.34, Sheen_Weight=0.5, Sheen_Roughness=0.35)
    M.snow = make("snow", (0.88, 0.92, 0.97), rough=0.55, grain=(260, 0.35, 0.0012), Subsurface_Weight=0.25, Subsurface_Scale=0.008)
    return M
