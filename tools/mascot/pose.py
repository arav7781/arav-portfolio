"""How what hangs loose lies, and how the mascot stands: the same sums as in the browser (components/avatar/figure.ts)."""
import math

import numpy as np

import mascot
from shape import arr, smooth


def lay(chain, long, s, p):
    """Moves points that are given about a straight chain to where that lies. `chain(s)` is its place and its three axes there."""
    ks = np.linspace(0, long * 1.25, 81)
    fr = [chain(k) for k in ks]
    o = arr([f[0] for f in fr])
    x = arr([f[1] for f in fr])
    y = arr([f[2] for f in fr])
    z = arr([f[3] for f in fr])
    pick = lambda q: np.stack([np.interp(s, ks, q[:, i]) for i in range(3)], 1)
    return pick(o), pick(x), pick(y), pick(z)


def hat_chain(angle=2.25, towards=0.25, long=None):
    """bent over by an angle, towards a point of the compass (0: its left, a quarter turn: the front)"""
    long = long or mascot.HAT_LONG
    n = 200
    ca, sa = math.cos(towards), math.sin(towards)
    pts, frames = [arr((0.0, 0, 0))], []
    for i in range(n + 1):
        t = i / n * 1.25
        lean = angle * smooth((min(t, 1) - 0.16) / 0.62)
        way = arr((math.sin(lean) * ca, math.cos(lean), math.sin(lean) * sa))
        frames.append((lean, way))
        pts.append(pts[-1] + way * long * 1.25 / n)

    def at(s):
        i = min(n, int(round(s / long / 1.25 * n)))
        lean, way = frames[i]
        # turned by the lean about the level axis across the way that it goes
        k = arr((sa, 0, -ca))
        c, q = math.cos(lean), math.sin(lean)
        rot = lambda v: v * c + np.cross(k, v) * q + k * (k @ v) * (1 - c)
        return pts[i], rot(arr((1.0, 0, 0))), way, rot(arr((0, 0, 1.0)))

    return at


def stole_chain(lift=0.0, swing=0.0, aside=0.0):
    long = mascot.STOLE_LONG
    n = 200
    p, frames = arr(mascot.STOLE_AT), []
    for i in range(n + 1):
        t = i / n * 1.25
        pitch = 0.62 * (1 - float(smooth(t / 0.17))) - 0.035 * float(smooth(t / 0.3)) + swing * t + (lift + swing) * float(smooth((t - 0.45) / 0.35))
        roll = 0.02 + aside * t * (1 + t)
        way = arr((math.sin(roll), -math.cos(roll) * math.cos(pitch), math.sin(pitch)))
        way /= np.linalg.norm(way)
        out = arr((0, math.sin(pitch), math.cos(pitch)))
        out -= way * (out @ way)
        out /= np.linalg.norm(out)
        frames.append((p.copy(), np.cross(-way, out), -way, out))
        p = p + way * long * 1.25 / n

    return lambda s: frames[min(n, int(round(s / long / 1.25 * n)))]


def loose(part, hat=None, stole=None):
    """the points of a part that hangs on a chain, about the joint of the hat, or as they stand"""
    if part.chain == "hat":
        chain, long, base = hat or hat_chain(), mascot.HAT_LONG, mascot.at("hat")
        s = part.s
        q = part.v - np.stack([0 * s, s, 0 * s], 1) if not part.more.get("ball") else part.v
    else:
        chain, long, base = stole or stole_chain(), mascot.STOLE_LONG, 0
        s = part.s
        q = part.v + np.stack([0 * s, s, 0 * s], 1)
    o, x, y, z = lay(chain, long, s, q)
    return o + x * q[:, :1] + y * q[:, 1:2] + z * q[:, 2:] + base
