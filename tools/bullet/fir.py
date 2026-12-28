"""The tree that is going home on the back seat for Christmas: a small fir with real needles, tied down with a rope, with
a red bow in front. The snow on its branches is a component of its own, so that it can gather and be shaken off."""
import math

import numpy as np

from kit import *  # noqa: F401,F403
from paint import M

FOOT = np.array([30.0, 0.0, 846.0])
LEAN = -0.09
HIGH = 870.0


def _tree(p):
    """From the tree's own measures (forward, left, up the trunk) to the machine's."""
    p = np.asarray(p, float)
    c, s = math.cos(LEAN), math.sin(LEAN)
    return FOOT + np.stack([p[..., 0] * c + p[..., 2] * s, p[..., 1], -p[..., 0] * s + p[..., 2] * c], -1)


def _wide(h):
    u = np.clip((h - 40) / (HIGH - 40), 0, 1)
    return 268 * (1 - u) ** 0.86 * (1 - 0.25 * np.exp(-((h - 40) / 45) ** 2)) + 10


def _branches(rng):
    """Every branch as a line of points from the trunk to its tip."""
    out_, h, turn = [], 66.0, 0.0
    while h < HIGH - 42:
        u = h / HIGH
        n = int(round(10 - 4.5 * u))
        turn += 0.7
        for ring, count, far in ((0, n, 1.0), (1, max(3, n - 3), 0.74)):
            for i in range(count):
                a = turn + ring * 0.33 + TAU * (i + rng.uniform(-0.18, 0.18)) / count
                hh = h + ring * 26 * (1 - 0.4 * u) + rng.uniform(-9, 9)
                L = _wide(hh) * far * rng.uniform(0.88, 1.07)
                rise = math.tan(math.radians(8 + 34 * u + rng.uniform(-4, 4)))
                s = np.linspace(0, 1, 14)
                r = 6 + (L - 6) * s
                z = hh + L * (rise * s - 0.42 * (1 - 0.6 * u) * s**2 + 0.24 * s**3.4)
                wob = L * 0.03 * np.sin(s * 3 + rng.uniform(0, 6)) * s
                d, e = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
                xy = r[:, None] * d + wob[:, None] * e
                out_.append((np.column_stack([xy, z]), L, u))
        h += 62 - 24 * u
    return out_


def _twigs(branches, rng):
    """The twigs on both sides of each branch, and the branches themselves as far as they have needles."""
    lines = []
    for p, L, u in branches:
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        at = lambda s, q: np.array([np.interp(s * d[-1], d, q[:, k]) for k in range(3)])
        lines.append((np.array([at(s, p) for s in np.linspace(0.16, 1, 12)]), 1.0))
        s, side = max(0.14, 26 / L), 1
        while s < 0.95:
            o, v = at(s, p), at(s, t)
            w = np.cross([0, 0, 1.0], v)
            w /= np.linalg.norm(w)
            a = math.radians(rng.uniform(42, 56))
            g = v * math.cos(a) + w * side * math.sin(a) + np.array([0, 0, rng.uniform(-0.12, 0.05)])
            m = min(118, (0.46 * L * (1 - s) + 24)) * rng.uniform(0.82, 1.1)
            k = np.linspace(0, 1, 6)[:, None]
            q = o + g * m * k + np.array([0, 0, -0.12 * m]) * k**2 + v * (0.16 * m) * k**2
            lines.append((q, 0.9))
            if m > 58:
                for f, sg in ((0.35, 1), (0.55, -1), (0.75, 1)):
                    b = q[0] + (q[-1] - q[0]) * f
                    gg = g * 0.75 + np.cross([0, 0, 1.0], g) * 0.62 * sg
                    lines.append((b + gg * (m * 0.42 * (1.15 - f)) * np.linspace(0, 1, 4)[:, None], 0.85))
            side = -side
            s += 15.5 / L
    return lines


def _needles(lines, rng, step=1.55):
    """Every needle is one slim quad; what comes back is their corners, and how far up each looks."""
    P, D, S = [], [], []
    for q, size in lines:
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        n = max(4, int(d[-1] / step))
        s = np.sort(rng.uniform(0, d[-1], n))
        o = np.stack([np.interp(s, d, q[:, k]) for k in range(3)], 1)
        t = q[-1] - q[0]
        t = t / np.linalg.norm(t)
        w = np.cross([0, 0, 1.0], t)
        w = w / np.linalg.norm(w) if np.linalg.norm(w) > 1e-3 else np.array([1.0, 0, 0])
        up = np.cross(t, w)
        # they stand out to both sides like a comb, and somewhat upwards
        a = np.where(rng.random(n) < 0.5, 0, math.pi) + rng.normal(0, 0.62, n)
        a = np.where(rng.random(n) < 0.24, rng.uniform(0.2, math.pi - 0.2, n), a)
        lead = rng.uniform(0.42, 0.8, n)[:, None]
        v = t * lead + (np.cos(a)[:, None] * w + (np.sin(a) * 0.9 + 0.12)[:, None] * up)
        # the last of them close the tip
        tip = np.clip((s - d[-1] + 7) / 7, 0, 1)[:, None]
        v = v * (1 - tip * 0.7) + t * tip * 1.2
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        long = size * rng.uniform(12.5, 18, n) * (1 - 0.3 * np.clip((s - d[-1] + 20) / 20, 0, 1))
        P.append(o), D.append(v), S.append(long)
    P, D, S = np.vstack(P), np.vstack(D), np.concatenate(S)
    r = rng.normal(size=P.shape)
    w = np.cross(D, r)
    w /= np.linalg.norm(w, axis=1, keepdims=True)
    a = P
    b = P + D * S[:, None] * 0.45 + w * 1.0
    c = P + D * S[:, None]
    e = P + D * S[:, None] * 0.45 - w * 1.0
    return np.stack([a, b, c, e], 1), D


def _quads(name, q, mat):
    v = _tree(q).reshape(-1, 3)
    return add(name, v, np.arange(len(v)).reshape(-1, 4), mat, None)


def fir():
    rng = np.random.default_rng(11)
    br = _branches(rng)
    with part("fir"):
        k = np.linspace(0, 1, 24)
        trunk = np.stack([2 * np.sin(k * 9), 2 * np.cos(k * 7), -14 + (HIGH + 2) * k], 1)
        tube("trunk", _tree(trunk), np.interp(k, [0, 0.1, 1], [21, 17, 1.8]), M.bark, 20)
        tw = _twigs(br, rng)
        top = np.array([[0, 0, z] for z in np.linspace(HIGH - 90, HIGH + 6, 10)])
        tw.append((top, 1.0))
        tw.append((top, 1.0))
        q, d = _needles(tw, rng)
        light = rng.random(len(q)) < 0.34
        _quads("needles", q[~light], M.needle)
        _quads("needles light", q[light], M.needle2)
        sticks = [tube("stick", _tree(p), np.linspace(4.4, 1.2, len(p)), M.bark, 6) for p, L, u in br]
        join("sticks", sticks)
        print("  needles:", len(q))
    with part("fir snow"):
        _snow(br, tw, q, d, rng)
    with part("rope"):
        _rope()
    with part("bow"):
        _bow()


def _snow(br, tw, q, d, rng):
    """It lies along the branches, thick where they are flat, and has dusted the needles round it."""
    h = 3.4
    lo, hi = np.array([-330.0, -330, 30]), np.array([330.0, 330, HIGH + 60])
    n = np.ceil((hi - lo) / h).astype(int) + 1
    F = np.full(n, 40.0, np.float32)
    g = [lo[k] + np.arange(n[k]) * h for k in range(3)]

    def lay(a, b, r0, r1):
        m = max(r0, r1) + 22
        i0 = np.maximum(((np.minimum(a, b) - m - lo) / h).astype(int), 0)
        i1 = np.minimum(((np.maximum(a, b) + m - lo) / h).astype(int) + 2, n)
        if (i1 <= i0).any():
            return
        x, y, z = (g[k][i0[k] : i1[k]].astype(np.float32) for k in range(3))
        x, y, z = x[:, None, None] - a[0], y[None, :, None] - a[1], (z[None, None, :] - a[2])
        e = b - a
        t = np.clip((x * e[0] + y * e[1] + z * e[2]) / float(e @ e), 0, 1)
        dist = np.sqrt((x - t * e[0]) ** 2 + (y - t * e[1]) ** 2 + (1.35 * (z - t * e[2])) ** 2) - (r0 + (r1 - r0) * t)
        sl = tuple(slice(i0[k], i1[k]) for k in range(3))
        F[sl] = Cast.join(F[sl], dist, 9)

    for p, L, u in br:
        s = np.linspace(0.34, 1.0, 9)
        d_ = np.linspace(0, 1, len(p))
        pts = np.stack([np.interp(s, d_, p[:, k]) for k in range(3)], 1)
        r = (8.0 + 7.5 * (L / 270)) * np.sin(np.linspace(0.5, math.pi - 0.45, 9)) ** 0.6 * rng.uniform(0.72, 1.2, 9)
        pts[:, 2] += 6 + r * 0.35
        for i in range(8):
            if rng.random() < 0.94:
                lay(pts[i], pts[i + 1], r[i], r[i + 1])
    for p, size in tw:
        a, b = p[0], p[-1]
        m = np.linalg.norm(b - a)
        if size == 0.9 and m > 34 and rng.random() < 0.72:
            r = 5.0 + m * 0.035
            f0, f1 = rng.uniform(0.15, 0.35), rng.uniform(0.75, 0.98)
            c, e = a + (b - a) * f0, a + (b - a) * f1
            c, e = c + [0, 0, 6 + r * 0.3], e + [0, 0, 4 + r * 0.3]
            lay(c, e, r, r * 0.72)
    lay(np.array([0, 0, HIGH - 26.0]), np.array([0, 0, HIGH + 10.0]), 11, 7)
    c = Cast(lo, hi, h)
    c.shape = F.shape
    ob = c.mesh("snow on the branches", F, M.snow, polish=1)
    remap(ob, _tree)
    # the needles that look up have caught some too
    up = np.clip(d[:, 2] + 0.25, 0, 1) * 0.42
    keep = rng.random(len(q)) < up
    w = q[keep] + np.array([0, 0, 1.4])
    m = w.mean(1, keepdims=True)
    _quads("dusted needles", m + (w - m) * np.array([1.12, 1.12, 1.0]), M.snow)


def twisted(name, path, r, mat, pitch=5.2):
    """A rope of three strands."""
    p = evenly(path, 2.2)
    a, b, _ = frames(p)
    s = np.arange(len(p)) * 2.2
    obs = []
    for k in range(3):
        t = s / (r * pitch) * TAU + k * TAU / 3
        c = p + (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b) * r * 0.5
        obs.append(tube("strand", c, r * 0.56, mat, 8))
    return join(name, obs)


def _belt(h, tilt, r, turn=0.0, wob=0.03):
    """once round the tree"""
    t = np.linspace(0, TAU, 60) + turn
    rr = r * (1 + wob * np.sin(5 * t + h))
    return np.stack([np.cos(t) * rr, np.sin(t) * rr, h + tilt * np.cos(t + 0.4) + 4 * np.sin(3 * t)], 1)


def _rope():
    twisted("rope", _tree(_belt(236, 26, 172)), 5.6, M.rope)
    twisted("rope", _tree(_belt(256, -22, 168)), 5.6, M.rope)
    # and down to the rail behind the seat and to its sides
    for s in (-1, 1):
        a = _tree(np.array([[120, 122 * s, 236]]))[0]
        twisted("rope", spline([a, a + [34, 14 * s, -96], (190, 137 * s, 800), (208, 136 * s, 730), (214, 124 * s, 664), (216, 100 * s, 640)], 14), 5.2, M.rope)
        b = _tree(np.array([[-126, 116 * s, 250]]))[0]
        twisted("rope", spline([b, b + [-26, 4 * s, -80], (-168, 112 * s, 846), (-184, 100 * s, 826)], 14), 5.2, M.rope)
    loop = [np.array([-184, 100 * s, 826]) for s in (-1,)]
    for s in (-1, 1):
        for k in range(3):
            t = np.linspace(0, TAU, 20)
            c = np.array([-184.0, 101 * s, 816 + k * 8])
            tube("turn", c + np.stack([np.cos(t) * 13.4, np.sin(t) * 13.4, t * 0.6], 1), 3.8, M.rope, 10)


def _ribbon(name, mid, half, mat, thick=0.7):
    """A strip of ribbon: `mid` is the line of its middle, `half` goes from there to its edge at each point."""
    s = np.linspace(-1, 1, 15)
    rows = mid[:, None] + half[:, None] * s[None, :, None]
    ob = skin(name, rows, mat, ring=False, sharp=None)
    m = ob.modifiers.new("thick", "SOLIDIFY")
    m.thickness = thick * MM
    m.offset = 0
    return ob


def _bow():
    """Two loops, two tails and a knot of red satin, on the front of the tree."""
    o = _tree(np.array([[44.0, -210, 214]]))[0] + [0, -14, 0]
    for sx in (-1, 1):
        t = np.linspace(0, 1, 60)
        # out in front, round, and back behind
        a = t * math.pi
        x = sx * 124 * np.sin(a) ** 0.72 * np.where(t < 0.5, 1.0, 0.97)
        y = -30 * np.cos(a) * np.sin(a) ** 0.5 - 6 * np.cos(a)
        z = 30 * np.sin(a) ** 1.4
        mid = o + np.stack([x, y, z], 1)
        far = np.sin(a) ** 0.8
        w = 11 + 33 * far
        half = np.stack([sx * -0.14 * w, 0 * w, w], 1)
        ob = _ribbon("loop", mid, half, M.satinred)
        # folds that start at the knot and die away
        def fold(p, sx=sx, o=o):
            q = p - o
            r = np.abs(q[:, 0]) / 124
            k = np.arctan2(q[:, 2] - 12 * r, np.abs(q[:, 0]) + 18)
            q[:, 1] += 7 * np.sin(k * 16) * np.exp(-r * 2.4) * np.clip(r * 6, 0, 1)
            return q + o
        remap(ob, fold)
    for sx, dx, dz in ((-1, -56, -150), (1, 48, -138)):
        t = np.linspace(0, 1, 50)
        x = dx * t**0.8 + 7 * np.sin(t * 5 + sx) * t
        y = -4 - 22 * np.sin(t * 2.6) + 10 * np.sin(t * 7 + sx) * t
        z = -6 + dz * t
        mid = o + np.stack([x, y, z], 1)
        w = 9 + 14 * np.clip(t * 3, 0, 1)
        half = np.stack([w, 5 * np.sin(t * 6 + sx) * t, -0.25 * sx * w], 1)
        s = np.linspace(-1, 1, 15)
        rows = mid[:, None] + half[:, None] * s[None, :, None]
        # its end is cut to a swallow's tail
        cut = 24 * (1 - np.abs(s))
        k = np.clip((t - 0.72) / 0.28, 0, 1)[:, None]
        rows[..., 2] += k * cut[None, :]
        ob = skin("tail", rows, M.satinred, ring=False, sharp=None)
        m = ob.modifiers.new("thick", "SOLIDIFY")
        m.thickness, m.offset = 0.7 * MM, 0
    c = Cast(o - 40, o + 40, 1.4)
    f = c.block(o + [-14, -20, -17], o + [14, 2, 17], 9)
    for k in (-0.5, 0.35):
        f = c.cut(f, c.bar(o + [k * 16 - 2, -24, -22], o + [k * 16 + 3, -24, 22], 4.2), 4)
    c.mesh("knot", f, M.satinred)
