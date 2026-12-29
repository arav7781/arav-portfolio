"""The mascot, part by part: a block of orange enamel with two eyes, on two short legs, in a Bulls 23 jersey, and at
Christmas in a beige stole and a red hat.

Every part is a `Part`: its points and quads as it stands with its arms down, the joint that it hangs on, and what it is made
of. scene.py makes objects of them for Blender, pack.py a file for the browser. Lengths and axes are in shape.py.
"""
import math
from dataclasses import dataclass, field

import numpy as np

from shape import TAU, arr, block, fill, kit, outline, smooth, taper

# ---- how it is put together ----
HIPS = 0.60  # from the ground to the joints of the legs
JOINTS = {
    "hips": (None, (0, HIPS, 0)),
    "torso": ("hips", (0, 0, 0)),
    "leg.L": ("hips", (0.43, 0, 0)),
    "leg.R": ("hips", (-0.43, 0, 0)),
    "arm.L": ("torso", (1.05, 0.73, 0.0)),
    "arm.R": ("torso", (-1.05, 0.73, 0.0)),
    "elbow.L": ("arm.L", (0, -0.42, 0)),
    "elbow.R": ("arm.R", (0, -0.42, 0)),
    "hat": ("torso", (0.12, 1.985, -0.03)),
}
BODY = arr((1.90, 2.06, 1.24))
MIDDLE = arr((0, 1.53, 0))
ROUND, FULL, NARROWS = 0.20, (0.035, 0.04, 0.05), 0.03


def at(joint):
    """where a joint is, from the ground under it"""
    p = arr((0, 0, 0))
    while joint:
        joint, q = JOINTS[joint]
        p = p + q
    return p


@dataclass
class Part:
    name: str
    joint: str
    mat: str
    v: np.ndarray
    f: np.ndarray
    uv: np.ndarray | None = None
    sharp: float | None = 50
    #: it hangs loose: the chain that it is on, and how far along that each of its points is, 0 to 1
    chain: str | None = None
    s: np.ndarray | None = None
    #: only at Christmas (True), only when it is not (False), or always
    winter: bool | None = None
    more: dict = field(default_factory=dict)


PARTS: list[Part] = []
#: for the browser everything is made with fewer points
LIGHT = [False]


def q(fine, light):
    return light if LIGHT[0] else fine


def part(name, joint, mat, v, f, **more):
    p = Part(name, joint, mat, arr(v), np.asarray(f, np.int64), **more)
    PARTS.append(p)
    return p


def both(name, joint, mat, v, f, **more):
    """one on each side; `v` is that of its left"""
    a = part(name + ".L", joint + ".L", mat, v, f, **more)
    w = arr(v) * (-1, 1, 1)
    b = part(name + ".R", joint + ".R", mat, w, np.asarray(f)[:, ::-1], **more)
    return a, b


# ---- the body ----


def full(p):
    """The warp that makes a plain block the body: for what lies on it."""
    q = arr(p) - MIDDLE
    return taper(fill(q, BODY / 2, FULL), BODY / 2, NARROWS) + MIDDLE


def on_face(x, y, lift=0.0):
    """A point on its face, and the way out of it there."""
    e = 1e-3
    f = lambda a, b: full([[a, b, BODY[2] / 2]])[0]
    p = f(x, y)
    n = np.cross(f(x + e, y) - p, f(x, y + e) - p)
    n /= np.linalg.norm(n)
    return p + n * lift, n


def body():
    v, f = block(BODY, ROUND, FULL, q((14, 16, 8), (9, 11, 5)), q(7, 4), NARROWS)
    part("body", "torso", "enamel", v + MIDDLE, f)


# ---- limbs ----


def lines(name, joint, size, r, crown, mid, ys, side=1):
    """Gold lines round a limb, as they are painted on the tank of the Bullet: (how high, how wide) each."""
    half = arr(size) / 2
    ring, nor, _ = outline(size[0], size[2], r, q(72, 36))
    vs, fs, base = [], [], 0
    for y, wide in ys:
        rows = []
        for h, e in ((-wide / 2, 0.0006), (-wide / 2 * 0.6, 0.0035), (wide / 2 * 0.6, 0.0035), (wide / 2, 0.0006)):
            p = np.stack([ring[:, 0], np.full(len(ring), y + h), ring[:, 1]], 1)
            p = fill(p, half, crown) + np.stack([nor[:, 0], 0 * nor[:, 0], nor[:, 1]], 1) * e
            rows.append(p)
        vs.append(np.vstack(rows))
        fs.append(kit.grid_faces(4, len(ring))[:, ::-1] + base)
        base += 4 * len(ring)
    both(name, joint, "gold", np.vstack(vs) + mid, np.vstack(fs))


def legs():
    size, r, crown = (0.56, 0.66, 0.60), 0.095, (0.012, 0.0, 0.015)
    mid = arr((0.43, 0.06 + 0.33, 0.0))
    v, f = block(size, r, crown, q((4, 5, 4), (2, 3, 2)), q(5, 3))
    both("leg", "leg", "enamel", v + mid, f)
    v, f = block((0.57, 0.11, 0.61), 0.045, (0, 0, 0), q((4, 1, 4), (2, 1, 2)), q(4, 2))
    both("sole", "leg", "rubber", v + (0.43, 0.055, 0.0), f)
    lines("leg lines", "leg", size, r, crown, mid, [(-0.135, 0.030), (-0.095, 0.011)])


def arms():
    p = at("arm.L")
    size, crown = (0.36, 0.78, 0.42), (0.012, 0.0, 0.015)
    v, f = block(size, 0.125, crown, q((3, 6, 3), (2, 4, 2)), q(6, 3))
    both("upper arm", "arm", "enamel", v + p + (0, 0.18 - 0.39, 0), f)
    p = at("elbow.L")
    size, crown = (0.375, 0.72, 0.435), (0.016, 0.0, 0.02)
    mid = p + (0, 0.17 - 0.36, 0)
    v, f = block(size, 0.105, crown, q((3, 6, 3), (2, 4, 2)), q(6, 3))
    both("forearm", "elbow", "enamel", v + mid, f)
    lines("arm lines", "elbow", size, 0.105, crown, mid, [(-0.045, 0.026), (-0.012, 0.010)])


# ---- the face ----


def pill(w, h, n=48, square=2.6):
    """the outline of an eye: a tall round shape, n points"""
    a = np.arange(n) / n * TAU
    c, s = np.cos(a), np.sin(a)
    return np.stack([np.sign(c) * np.abs(c) ** (2 / square) * w / 2, np.sign(s) * np.abs(s) ** (2 / 2.2) * h / 2], 1)


def frame(n):
    """right and up on a surface that faces n"""
    up = arr((0, 1, 0))
    r = np.cross(up, n)
    r /= np.linalg.norm(r)
    return r, np.cross(n, r)


EYE = (0.40, 2.075)


def eyes():
    line = pill(0.225, 0.445, q(48, 36), square=3.2)
    m = len(line)
    for side, name in ((1, "L"), (-1, "R")):
        p, n = on_face(side * EYE[0], EYE[1])
        r, u = frame(n)
        put = lambda q, h: p + q[:, :1] * r + q[:, 1:] * u + n * h
        # a dome of black glass …
        t = np.linspace(0, 1, q(12, 7))
        rows = [put(line * math.cos(a * math.pi / 2) ** 0.72 if a < 1 else line * 1e-3, -0.02 + 0.075 * math.sin(a * math.pi / 2)) for a in t]
        part(f"eye.{name}", "torso", "eye", np.vstack(rows), kit.grid_faces(len(rows), m), sharp=None, more={"eye": side})
        # … in a rim of chrome
        a = np.linspace(0, TAU, q(9, 8))[:-1]
        nor = line / np.linalg.norm(line, axis=1, keepdims=True)
        rows = [put(line + nor * (0.012 + 0.0135 * math.cos(b)), 0.004 + 0.0135 * math.sin(b)) for b in a]
        part(f"eye rim.{name}", "torso", "chrome", np.vstack(rows), kit.grid_faces(len(rows), m, loop=True), more={"eye": side})


MOUTH = 1.775


def mouth():
    # shut: a smile, as a line in the enamel
    N = q(25, 15)
    xs = np.linspace(-0.12, 0.12, N)
    path = [on_face(x, MOUTH - 0.055 * (1 - (x / 0.12) ** 2), 0.002)[0] for x in xs]
    a = np.linspace(0, TAU, q(11, 7))[:-1]
    p = arr(path)
    way = np.gradient(p, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    n = arr([on_face(x, MOUTH)[1] for x in xs])
    up = np.cross(n, way)
    thick = 0.0155 * np.sqrt(np.clip(1 - np.linspace(-1, 1, N) ** 6, 0.02, 1))
    rows = [q + (up[i][None] * np.cos(a)[:, None] + n[i][None] * np.sin(a)[:, None] * 0.7) * thick[i] for i, q in enumerate(p)]
    part("smile", "torso", "ink", np.vstack(rows), kit.grid_faces(len(rows), len(a))[:, ::-1], more={"mouth": "shut"})
    # open: a hollow, and a tongue in it
    c, n = on_face(0, MOUTH - 0.045)
    r, u = frame(n)
    line = pill(0.27, 0.21, 40, 2.4)
    rows = [c + (line * k)[:, :1] * r + (line * k)[:, 1:] * u + n * h for k, h in ((1.0, 0.0), (0.985, 0.006), (0.93, 0.007), (0.55, 0.004), (0.001, 0.003))]
    part("mouth", "torso", "hollow", np.vstack(rows), kit.grid_faces(len(rows), len(line)), more={"mouth": "open"})
    t = pill(0.155, 0.10, 24, 2.0) + (0, -0.05)
    rows = [c + ((t - (0, -0.05)) * k + (0, -0.05))[:, :1] * r + ((t - (0, -0.05)) * k + (0, -0.05))[:, 1:] * u + n * h for k, h in ((1.0, 0.004), (0.85, 0.013), (0.5, 0.018), (0.001, 0.019))]
    part("tongue", "torso", "tongue", np.vstack(rows), kit.grid_faces(len(rows), len(t)), more={"mouth": "open"})


# ---- the jersey: cut here, and hung on it by cloth.py ----

HEM, NECK = 0.44, 1.50
ARMHOLE = (1.275, 0.0, 0.285, 0.30)  # y, z of its middle, half as deep and half as high


def jersey_cut(cols=200, rows=38, ease=0.13):
    """The cloth before it hangs: a tube round the body, that is `ease` too wide, with the holes for the arms.

    What comes back: its points, its quads, how far round it (0 to 1, from the middle of the front to its left) and up it
    each point is, and which are held (0 to 1)."""
    line, nor, round_ = outline(BODY[0], BODY[2], ROUND, cols)
    ys = np.linspace(HEM, NECK, rows)
    loose = 0.03 + ease * smooth((NECK - ys) / 0.25)
    v, uv, held = [], [], []
    for y, e in zip(ys, loose):
        p = np.stack([line[:, 0], np.full(cols, y), line[:, 1]], 1)
        p = full(p)
        p[:, 0] += nor[:, 0] * e
        p[:, 2] += nor[:, 1] * e
        v.append(p)
        uv.append(np.stack([np.arange(cols) / cols, np.full(cols, (y - HEM) / (NECK - HEM))], 1))
        held.append(np.full(cols, 1.0 if y > NECK - 0.05 else 0.0))
    v, uv, held = np.vstack(v), np.vstack(uv), np.concatenate(held)
    f = kit.grid_faces(rows, cols)
    # the armholes: what lies in them goes, and what lies at them is moved onto their edge
    cy, cz, a, b = ARMHOLE
    aside = np.abs(v[:, 0]) > BODY[0] / 2 - 0.25
    d = np.where(aside, np.hypot((v[:, 2] - cz) / a, (v[:, 1] - cy) / b), 9)
    f = f[(d[f] >= 0.94).all(1)]
    sides = np.sort(np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2), 1)
    rim, times = np.unique(sides, axis=0, return_counts=True)
    near = np.unique(rim[times == 1])
    near = near[d[near] < 1.7]
    k = 1 / d[near]
    was = v[near, 2].copy()
    v[near, 2] = cz + (v[near, 2] - cz) * k
    v[near, 1] = cy + (v[near, 1] - cy) * k
    uv[near, 1] = (v[near, 1] - HEM) / (NECK - HEM)
    uv[near, 0] -= np.sign(v[near, 0]) * (v[near, 2] - was) / round_
    used = np.unique(f)
    back = np.full(len(v), -1)
    back[used] = np.arange(len(used))
    return v[used], back[f], uv[used], held[used]


# ---- the stole ----


def cloth_ring(half, thick, m, pleats, turn=0.0):
    """A section of a folded cloth: a flat soft roll with pleats in it."""
    a = np.arange(m) / m * TAU
    sq = lambda q, k: np.sign(q) * np.abs(q) ** k
    x, y = half * sq(np.cos(a), 0.88), thick * sq(np.sin(a), 0.62)
    for k, deep, phase in pleats:
        y = y * (1 + deep * np.cos(k * x / half * math.pi + phase + turn))
    return np.stack([x, y], 1)


def stole():
    rng = np.random.default_rng(23)
    m, n = q((44, 132), (30, 80))

    def turn(name, off, half, thick, back, front, aside, phase, tilt):
        """once round it, lowest in front"""
        line, nor, _ = outline(BODY[0] + 2 * off - 0.06, BODY[2] + 2 * off, ROUND + off + 0.10, n)
        a = np.arange(n) / n * TAU
        low = smooth((1 + np.cos(a - aside)) / 2)
        y = back + (front - back) * low + 0.010 * np.sin(5 * a + phase) + 0.007 * np.sin(9 * a + 2 * phase)
        p = np.stack([line[:, 0], y, line[:, 1]], 1)
        way = np.roll(p, -1, 0) - np.roll(p, 1, 0)
        way /= np.linalg.norm(way, axis=1, keepdims=True)
        out = np.stack([nor[:, 0], np.full(n, tilt), nor[:, 1]], 1)
        out -= way * (out * way).sum(1, keepdims=True)
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        up = np.cross(out, way)
        rows, uv = [], []
        for i in range(n):
            k = 1 + 0.10 * math.sin(3 * a[i] + phase) + 0.05 * math.sin(7 * a[i] + 1.7 * phase)
            ring = cloth_ring(half * k, thick * (1 + 0.16 * math.sin(4 * a[i] + 2.1 * phase)), m, [(2, 0.34, 0.9), (3.1, 0.24, 2.0)], 1.1 * math.sin(2 * a[i] + phase))
            rows.append(p[i] + ring[:, :1] * up[i] + ring[:, 1:] * out[i])
            uv.append(np.stack([np.full(m, i / n), np.arange(m) / m], 1))
        v = np.vstack(rows)
        part(name, "torso", "stole", v, kit.grid_faces(n, m, loop=True), uv=np.vstack(uv), sharp=None, winter=True, more={"wide": (6.3, 2 * half * 2.2)})

    turn("stole inner", 0.075, 0.115, 0.058, 1.53, 1.50, 0.0, 0.4, 0.25)
    turn("stole outer", 0.140, 0.130, 0.064, 1.48, 1.325, 0.35, 2.3, 0.45)

    # the end that hangs down in front, on its left, and its fringe; straight here, and laid by its chain
    LONG, half, thick, rings = 0.98, 0.185, 0.030, q(40, 18)
    rows, uv, s = [], [], []
    for i in range(rings + 1):
        t = i / rings
        k = 0.80 + 0.20 * smooth(t / 0.3) + 0.03 * math.sin(7 * t)
        ring = cloth_ring(half * k, thick * (0.6 + 0.4 * smooth(t / 0.3)), m, [(2.0, 0.55 * (1 - 0.4 * t) * smooth(t / 0.3), 0.6), (3.3, 0.35 * smooth(t / 0.3), 1.7)], 0.8 * math.sin(3 * t))
        # (its folds are deeper than it is thick: they wave)
        wave = 0.022 * (1 - 0.3 * t) * smooth(t / 0.3) * np.cos(ring[:, 0] / half * 2.3 * math.pi + 0.9 * math.sin(2.4 * t))
        rows.append(np.stack([ring[:, 0], np.full(m, -t * LONG), ring[:, 1] + wave], 1))
        uv.append(np.stack([np.full(m, t), np.arange(m) / m], 1))
        s.append(np.full(m, t * LONG))
    v = np.vstack(rows)
    part("stole end", "torso", "stole", v, kit.grid_faces(rings + 1, m), uv=np.vstack(uv), sharp=None, winter=True, chain="stole", s=np.concatenate(s), more={"wide": (0.98, 0.82)})
    vs, fs, ss, base = [], [], [], 0
    count, R, K = 17, q(7, 5), q(6, 4)
    for j in range(count):
        x = (j / (count - 1) * 2 - 1) * half * 0.93
        z = 0.022 * 0.7 * math.cos(x / half * 2.3 * math.pi + 0.9 * math.sin(2.4))
        long = 0.15 + 0.03 * rng.random()
        aside = 0.02 * (rng.random() - 0.5)
        for i in range(R):
            t = i / (R - 1)
            r = 0.0115 * (1 + 0.35 * math.sin(t * 9 + j)) * (1.15 if i < R - 1 else 0.6)
            a = np.arange(K) / K * TAU + 1.3 * t * 3
            y = -LONG + 0.012 - t * long
            vs.append(np.stack([x + aside * t + r * np.cos(a), np.full(K, y), z + r * np.sin(a)], 1))
            ss.append(np.full(K, -y))
        fs.append(kit.grid_faces(R, K) + base)
        base += R * K
    v = np.vstack(vs)
    part("fringe", "torso", "stole", v, np.vstack(fs), uv=np.stack([v[:, 1], v[:, 0]], 1), sharp=None, winter=True, chain="stole", s=np.concatenate(ss), more={"wide": (1, 1)})


#: where the end of the stole begins, which way it goes down from there, and how long it is with its fringe
STOLE_AT = (0.58, 1.40, 0.70)
STOLE_LONG = 1.15


# ---- the hat ----

HAT_LONG = 1.26
BRIM = (0.60, 0.47, 0.115)


def hat():
    # the cone, straight up here, and bent over by its chain
    m, rings = q((64, 56), (32, 34))
    o = at("hat")
    a = np.arange(m) / m * TAU
    rows, uv, s = [], [], []
    for i in range(rings + 1):
        t = i / rings
        r = 0.055 + 0.945 * (1 - smooth(t) * 0.35 - 0.65 * t ** 0.8) if t < 1 else 0.05
        r = max(r, 0.055)
        full_ = 1 + 0.07 * math.sin(math.pi * min(1, t * 2.4))
        # soft creases, that go round it aslant where it bends
        crease = 0.030 * math.exp(-(((t - 0.30) / 0.16) ** 2)) * np.sin(2 * a + 26 * t) + 0.022 * math.exp(-(((t - 0.55) / 0.2) ** 2)) * np.sin(3 * a - 30 * t + 1)
        rx, rz = BRIM[0] * 0.98 * r * full_ + crease * (0.4 + 0.6 * r), BRIM[1] * 0.98 * (r ** 0.92) * full_ + crease * (0.4 + 0.6 * r)
        rows.append(np.stack([rx * np.cos(a), np.full(m, t * HAT_LONG), rz * np.sin(a)], 1))
        uv.append(np.stack([np.arange(m) / m, np.full(m, t)], 1))
        s.append(np.full(m, t * HAT_LONG))
    part("hat", "hat", "felt", np.vstack(rows), kit.grid_faces(rings + 1, m)[:, ::-1], uv=np.vstack(uv), sharp=None, winter=True, chain="hat", s=np.concatenate(s), more={"wide": (3.6, 1.34)})
    # its brim of white fur, which lies on the round top of the body
    n, k = q((72, 20), (48, 10))
    a, b = np.arange(n) / n * TAU, np.arange(k) / k * TAU
    A, B = np.meshgrid(a, b, indexing="ij")
    t = BRIM[2] * (1 + 0.06 * np.sin(5 * A + 1) + 0.04 * np.sin(8 * A + 2 * B))
    x = (BRIM[0] + t * np.cos(B)) * np.cos(A)
    z = (BRIM[1] + t * np.cos(B)) * np.sin(A)
    droop = 0.02 * np.cos(A) ** 2 + 0.03 * np.sin(A) ** 2
    y = t * 1.05 * np.sin(B) - droop + 0.02
    part("brim", "hat", "fur", np.stack([x, y, z], -1).reshape(-1, 3) + o, kit.grid_faces(n, k, loop=True), uv=np.stack([A / TAU, B / TAU], -1).reshape(-1, 2), sharp=None, winter=True, more={"fur": 0.055})
    v, f = ball(0.165, *q((28, 18), (18, 11)))
    part("pom", "hat", "fur", v, f, uv=np.stack([np.arctan2(v[:, 2], v[:, 0]) / TAU + 0.5, v[:, 1] / 0.33 + 0.5], 1), sharp=None, winter=True, chain="hat", s=np.full(len(v), HAT_LONG), more={"fur": 0.075, "ball": True})


def ball(r, n=24, k=16):
    a = np.arange(n) / n * TAU
    b = np.linspace(0.02, math.pi - 0.02, k)
    A, B = np.meshgrid(a, b, indexing="ij")
    v = np.stack([r * np.sin(B) * np.cos(A), r * np.cos(B), r * np.sin(B) * np.sin(A)], -1).reshape(-1, 3)
    return v, kit.grid_faces(n, k, ring=False, loop=True)[:, ::-1]


def build(light=False):
    """All of it but the jersey, which has to hang first. `light`: as the browser gets it."""
    PARTS.clear()
    LIGHT[0] = light
    body()
    legs()
    arms()
    eyes()
    mouth()
    stole()
    hat()
    return PARTS
