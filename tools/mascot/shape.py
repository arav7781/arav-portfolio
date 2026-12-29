"""The forms that the mascot is made of.

Lengths are in units of its own: it is about 2.6 of them tall without its hat, and one is UNIT millimetres. x goes to its
left, y up, z to where it faces, as in the browser (components/avatar/figure.ts). Blender has them as x, -z, y.
"""
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "bullet"), str(HERE)]
import numpy as np

import kit

UNIT = 370.0
TAU = math.tau


def arr(p):
    return np.asarray(p, dtype=np.float64)


def world(p):
    """from its own axes to those of the scene, in millimetres"""
    p = arr(p).reshape(-1, 3)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1) * UNIT


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ---- a block with round edges, whose faces are a little full: flat ones would look dead ----


def fill(p, half, crown):
    """Makes the faces of a block full: `crown` is how far their middles come out, along x, y and z."""
    q = np.clip(p / half, -1, 1)
    f = 1 - q**2
    out = p.copy()
    out[:, 0] += crown[0] * q[:, 0] * f[:, 1] * f[:, 2]
    out[:, 1] += crown[1] * q[:, 1] * f[:, 0] * f[:, 2]
    out[:, 2] += crown[2] * q[:, 2] * f[:, 0] * f[:, 1]
    return out


def taper(p, half, top, power=1.0):
    """narrower towards the top, by the part `top`"""
    k = 1 - top * np.clip((p[:, 1] + half[1]) / (2 * half[1]), 0, 1) ** power
    p = p.copy()
    p[:, 0] *= k
    p[:, 2] *= k
    return p


def block(size, r, crown=(0, 0, 0), n=(8, 8, 8), k=5, top=0.0):
    """The points and the quads of it, about its middle. `n` is how often its flat parts are divided, `k` its edges."""
    half = arr(size) / 2
    core = half - r
    vs, fs, base = [], [], 0
    for ax in range(3):
        a1, a2 = (ax + 1) % 3, (ax + 2) % 3

        def line(a):
            """where along an edge there is a row of points: (in the core, out of it)"""
            flat = np.linspace(-1, 1, n[a] + 1) * core[a]
            # (the corner is spread evenly over its angle)
            bend = np.tan(np.linspace(0, math.pi / 4, k + 1))[1:]
            inner = np.concatenate([np.full(k, -core[a]), flat, np.full(k, core[a])])
            outer = np.concatenate([-bend[::-1], np.zeros(n[a] + 1), bend])
            return inner, outer

        i1, o1 = line(a1)
        i2, o2 = line(a2)
        for sign in (-1, 1):
            c1, c2 = np.meshgrid(i1, i2, indexing="ij")
            e1, e2 = np.meshgrid(o1, o2, indexing="ij")
            d = np.zeros((*c1.shape, 3))
            d[..., ax], d[..., a1], d[..., a2] = sign, e1, e2
            d /= np.linalg.norm(d, axis=-1, keepdims=True)
            c = np.zeros_like(d)
            c[..., ax], c[..., a1], c[..., a2] = sign * core[ax], c1, c2
            vs.append((c + d * r).reshape(-1, 3))
            f = kit.grid_faces(*c1.shape, ring=False) + base
            fs.append(f if sign > 0 else f[:, ::-1])
            base += c1.size
    v, f = kit.weld(np.vstack(vs), np.vstack(fs), 1e-5)
    v = fill(v, half, crown)
    return (taper(v, half, top) if top else v), f


def outline(w, d, r, n=96):
    """A rectangle with round corners, as `n` points that are evenly far apart, from the middle of the front to its left."""
    hw, hd = w / 2 - r, d / 2 - r
    parts = [hw, r * math.pi / 2, 2 * hd, r * math.pi / 2, 2 * hw, r * math.pi / 2, 2 * hd, r * math.pi / 2, hw]
    at = np.concatenate([[0], np.cumsum(parts)])
    t = np.arange(n) / n * at[-1]
    out, nor = np.zeros((n, 2)), np.zeros((n, 2))
    corners = [(hw, hd, 0), (hw, -hd, 1), (-hw, -hd, 2), (-hw, hd, 3)]
    for i, s in enumerate(t):
        j = min(int(np.searchsorted(at, s, "right")) - 1, 8)
        u = s - at[j]
        if j % 2:  # round a corner
            cx, cz, q = corners[j // 2]
            a = math.pi / 2 - q * math.pi / 2 - u / r
            nor[i] = math.cos(a), math.sin(a)
            out[i] = cx + r * nor[i, 0], cz + r * nor[i, 1]
        else:
            out[i], nor[i] = {
                0: ((u, d / 2), (0, 1)), 2: ((w / 2, hd - u), (1, 0)), 4: ((hw - u, -d / 2), (0, -1)), 6: ((-w / 2, -hd + u), (-1, 0)), 8: ((-hw + u, d / 2), (0, 1)),
            }[j]
    return out, nor, at[-1]
