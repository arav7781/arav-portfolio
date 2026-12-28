"""What the Bullet is modelled with.

Lengths are in millimetres. x goes forward from the back axle, y to the rider's left (so the side that is looked at is
y < 0), z up from the ground. Every surface is made of quads, laid out by a function: a turned part, a tube along a path,
a skin over sections, a plate with a rounded edge, or a casting, which is a sum of simple bodies that flow into each other.
"""
import math
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MM = 0.001
TAU = math.tau
_part = ["bike"]


# ------------------------------------------------------------------ objects


def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


@contextmanager
def part(name):
    """What is made in here belongs to one component of the machine."""
    _part.append(name)
    try:
        yield collection(name)
    finally:
        _part.pop()


def add(name, v, f, mat, sharp=38):
    """A mesh. `f` is an array of quads, or a list of faces of any size. Edges sharper than `sharp` degrees stay sharp."""
    v = np.asarray(v, dtype=np.float64).reshape(-1, 3) * MM
    me = bpy.data.meshes.new(name)
    if isinstance(f, np.ndarray) and f.ndim == 2:
        n, k = f.shape
        me.vertices.add(len(v))
        me.vertices.foreach_set("co", v.ravel())
        me.loops.add(n * k)
        me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
        me.polygons.add(n)
        me.polygons.foreach_set("loop_start", np.arange(0, n * k, k, dtype=np.int32))
        me.update(calc_edges=True)
        me.validate()
    else:
        me.from_pydata(v.tolist(), [], [list(map(int, x)) for x in f])
        me.update(calc_edges=True)
    me.shade_smooth()
    if not isinstance(f, np.ndarray):
        for q in me.polygons:
            if q.loop_total > 4:
                q.use_smooth = False
    if sharp is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    ob = bpy.data.objects.new(name, me)
    if mat is not None:
        me.materials.append(mat)
    collection(_part[-1]).objects.link(ob)
    return ob


def out(ob):
    """Its normals point outwards."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def tree_of(ob):
    me = ob.data
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    return BVHTree.FromPolygons((v.reshape(-1, 3) / MM).tolist(), [list(p.vertices) for p in me.polygons])


# ------------------------------------------------------------------ lines


def arr(p):
    return np.asarray(p, dtype=np.float64)


def spline(points, k=10, closed=False):
    """A smooth line through points (centripetal, so that it does not overshoot)."""
    p = arr(points)
    n = len(p)
    if closed:
        p = np.vstack([p[-1], p, p[0], p[1]])
    else:
        p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out_ = []
    segs = n if closed else n - 1
    for i in range(segs):
        a, b, c, d = p[i : i + 4]
        t0 = 0.0
        t1 = t0 + max(1e-6, np.linalg.norm(b - a) ** 0.5)
        t2 = t1 + max(1e-6, np.linalg.norm(c - b) ** 0.5)
        t3 = t2 + max(1e-6, np.linalg.norm(d - c) ** 0.5)
        t = np.linspace(t1, t2, k, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
        A2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
        A3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
        B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
        out_.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    line = np.vstack(out_)
    return line if closed else np.vstack([line, p[-2]])


def bend(points, r, k=9, closed=False):
    """Straight runs with a bend of radius r (one, or one for each corner) between them, as a pipe is bent."""
    p = arr(points)
    n = len(p)
    rs = [r] * n if np.isscalar(r) else list(r)
    out_ = []
    for i in range(n):
        if not closed and i in (0, n - 1):
            out_.append(p[i][None])
            continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        u, v = u / lu, v / lv
        ang = math.acos(np.clip(u @ v, -1, 1))
        if rs[i] < 1e-6 or ang > math.pi - 1e-4:
            out_.append(np.repeat(b[None], 1 if not closed else k, 0))
            continue
        d = min(rs[i] / math.tan(ang / 2), 0.499 * lu, 0.499 * lv)
        rr = d * math.tan(ang / 2)
        w = u + v
        w /= np.linalg.norm(w)
        m = b + w * (rr / math.sin(ang / 2))
        s, e = b + u * d - m, b + v * d - m
        sweep = math.pi - ang
        t = np.linspace(0, 1, k)[:, None]
        out_.append(m + (np.sin((1 - t) * sweep) * s + np.sin(t * sweep) * e) / math.sin(sweep))
    line = np.vstack(out_)
    keep = [0] + [i for i in range(1, len(line)) if np.linalg.norm(line[i] - line[i - 1]) > 1e-4 or closed]
    return line[keep]


def evenly(line, step, closed=False):
    """The same line with points at even distances."""
    p = arr(line)
    if closed:
        p = np.vstack([p, p[0]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    n = max(3, int(round(d[-1] / step)))
    t = np.linspace(0, d[-1], n + 1)
    q = np.stack([np.interp(t, d, p[:, k]) for k in range(p.shape[1])], 1)
    return q[:-1] if closed else q


def frames(p, up=None, closed=False):
    """A cross-section's two axes at each point of a line, without twist."""
    t = np.gradient(p, axis=0)
    if closed:
        t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    if up is not None:
        a = np.cross(t, np.broadcast_to(arr(up), t.shape))
        a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
        return a, np.cross(a, t), t
    ref = np.eye(3)[np.argmin(np.abs(t[0]))]
    a = np.empty_like(p)
    a0 = np.cross(t[0], ref)
    a[0] = a0 / np.linalg.norm(a0)
    for i in range(1, len(p)):
        v = a[i - 1] - t[i] * (a[i - 1] @ t[i])
        a[i] = v / np.linalg.norm(v)
    if closed:
        # what is left of a turn at the end is shared out over the whole of it
        v = a[-1] - t[0] * (a[-1] @ t[0])
        v /= np.linalg.norm(v)
        off = math.atan2(np.cross(v, a[0]) @ t[0], v @ a[0])
        w = np.linspace(0, off, len(p))[:, None]
        a = a * np.cos(w) + np.cross(t, a) * np.sin(w)
    return a, np.cross(t, a), t


# ------------------------------------------------------------------ skins


def grid_faces(n, m, ring=True, loop=False):
    """The quads between n rings of m points."""
    i = np.arange(n if loop else n - 1)[:, None]
    j = np.arange(m if ring else m - 1)[None, :]
    a, b = i * m, ((i + 1) % n) * m
    k = (j + 1) % m
    return np.stack([a + j, a + k, b + k, b + j], -1).reshape(-1, 4)


def skin(name, rings, mat, caps=(False, False), ring=True, loop=False, sharp=38):
    """A skin over sections that have the same number of points."""
    r = arr(rings)
    n, m, _ = r.shape
    v = r.reshape(-1, 3)
    f = grid_faces(n, m, ring, loop)
    if any(caps):
        f = f.tolist()
        # a cap has a narrow rim of its own, so that the light on it is even
        extra = []
        base = len(v)
        for end, want in ((0, caps[0]), (n - 1, caps[1])):
            if not want:
                continue
            c = r[end].mean(0)
            inner = c + (r[end] - c) * 0.97
            o = end * m
            extra.append(inner)
            for j in range(m):
                q = [o + j, o + (j + 1) % m, base + (j + 1) % m, base + j]
                f.append(q if end else q[::-1])
            loop_ = [base + j for j in range(m)]
            f.append(loop_ if end else loop_[::-1])
            base += m
        v = np.vstack([v] + extra)
    return add(name, v, f, mat, sharp)


def tube(name, path, r, mat, n=20, caps=True, closed=False, up=None, sharp=38):
    """A round bar or a pipe along a line; r may change along it, and may be a pair for an oval one."""
    p = arr(path)
    a, b, _ = frames(p, up, closed)
    t = np.linspace(0, TAU, n, endpoint=False)
    r = arr(r)
    if r.ndim == 0:
        ra = rb = np.full(len(p), float(r))
    elif r.shape == (2,) and len(p) != 2:
        ra, rb = np.full(len(p), r[0]), np.full(len(p), r[1])
    elif r.ndim == 2:
        ra, rb = r[:, 0], r[:, 1]
    else:
        ra = rb = r
    rings = p[:, None] + a[:, None] * (np.cos(t)[None, :, None] * ra[:, None, None]) + b[:, None] * (np.sin(t)[None, :, None] * rb[:, None, None])
    return skin(name, rings, mat, (caps and not closed, caps and not closed), True, closed, sharp)


def soft(profile, r, k=6, closed=False):
    """A profile whose corners are rounded with radius r (one, or one for each corner)."""
    return bend(profile, r, k, closed)


def axes(axis):
    w = arr(axis) / np.linalg.norm(axis)
    ref = np.array([0.0, 0, 1]) if abs(w[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(ref, w)
    u /= np.linalg.norm(u)
    return u, np.cross(w, u), w


def turned(name, profile, at, axis, mat, n=64, closed=False, sharp=38, start=0.0, caps=False):
    """A turned part: its profile as (how far along the axis, radius). Its ends are open unless there are to be caps."""
    p = arr(profile)
    u, v, w = axes(axis)
    t = np.linspace(0, TAU, n, endpoint=False) + start
    d = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
    rings = arr(at) + p[:, None, :1] * w + p[:, None, 1:2] * d[None]
    # a profile that ends on the axis is closed with a small ring there
    rings = rings.copy()
    return out(skin(name, rings, mat, (caps and p[0, 1] > 0.02, caps and p[-1, 1] > 0.02), True, closed, sharp))


def disc_y(r, n=64):
    t = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([np.cos(t) * r, np.sin(t) * r], 1)


def area(line):
    x, y = line[:, 0], line[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def inset(line, d):
    """A closed line, moved inwards by d along its normals."""
    p = arr(line)
    s = 1 if area(p) > 0 else -1
    a = p - np.roll(p, 1, 0)
    b = np.roll(p, -1, 0) - p
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
    na, nb = np.stack([-a[:, 1], a[:, 0]], 1) * s, np.stack([-b[:, 1], b[:, 0]], 1) * s
    m = na + nb
    m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
    c = np.maximum((m * na).sum(1, keepdims=True), 0.35)
    return p + m * d / c


def rounded(points, r, k=8):
    """A closed outline with rounded corners."""
    return bend(points, r, k, closed=True)


def plate(name, line, y0, y1, mat, r=1.5, plane="xz", k=5, back=True, sharp=38, profile=None):
    """A plate or a lid with the outline `line`, from y0 (at the back) to y1 (the face), the edge of its face rounded by r.
    `profile` gives the edge by itself, as (how far in, how high)."""
    p = arr(line)
    if area(p) < 0:
        p = p[::-1]
    s = 1 if y1 > y0 else -1
    if profile is None:
        r = min(r, abs(y1 - y0) * 0.999)
        t = np.linspace(0, math.pi / 2, k)
        profile = [(0, y0)] + [(r - r * math.cos(a), y1 - s * r + s * r * math.sin(a)) for a in t]
    rings = []
    for d, y in profile:
        q = inset(p, d) if d else p
        rings.append((q, y))
    q = inset(rings[-1][0], 0.7)
    rings.append((q, rings[-1][1]))
    m = len(p)
    if plane == "xz":
        vs = [np.stack([q[:, 0], np.full(m, y), q[:, 1]], 1) for q, y in rings]
    elif plane == "xy":
        vs = [np.stack([q[:, 0], q[:, 1], np.full(m, y)], 1) for q, y in rings]
    else:
        o, eu, ev, en = plane
        vs = [arr(o) + q[:, :1] * arr(eu) + q[:, 1:2] * arr(ev) + y * arr(en) for q, y in rings]
    f = grid_faces(len(vs), m).tolist()
    f.append([(len(vs) - 1) * m + j for j in range(m)])
    if back:
        f.append([j for j in range(m)][::-1])
    return out(add(name, np.vstack(vs), f, mat, sharp))


def box(name, lo, hi, mat, r=3.0, k=4):
    """A box with rounded edges and corners."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float)
    r = min(r, 0.49 * (hi - lo).min())
    c, h = (lo + hi) / 2, (hi - lo) / 2 - r
    # a cube's faces as a grid, pushed out to a rounded box
    t = np.concatenate([-1 - np.linspace(1, 0, k + 1), 1 + np.linspace(0, 1, k + 1)])
    n = len(t)
    vs, fs, base = [], [], 0
    for ax in range(3):
        for sgn in (-1, 1):
            a, b = np.meshgrid(t, t, indexing="ij")
            q = np.zeros((n, n, 3))
            q[..., ax] = 2 * sgn
            q[..., (ax + 1) % 3] = a
            q[..., (ax + 2) % 3] = b
            core = np.clip(q, -1, 1)
            d = q - core
            d /= np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-9)
            vs.append((c + core * h + d * r).reshape(-1, 3))
            fs.append(grid_faces(n, n, ring=False) + base)
            base += n * n
    v, f = weld(np.vstack(vs), np.vstack(fs))
    return out(add(name, v, f, mat))


def weld(v, f, eps=1e-3):
    key = np.round(v / eps).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]
    good = np.array([len(set(q)) == len(q) for q in f.tolist()])
    return v[first], f[good]


# ------------------------------------------------------------------ castings


class Cast:
    """A casting as a field on a grid: how far a place is from its surface, less than nothing inside."""

    def __init__(self, lo, hi, h):
        self.lo, self.h = arr(lo), h
        n = np.ceil((arr(hi) - self.lo) / h).astype(int) + 1
        g = [self.lo[k] + np.arange(n[k]) * h for k in range(3)]
        self.x = g[0].astype(np.float32)[:, None, None]
        self.y = g[1].astype(np.float32)[None, :, None]
        self.z = g[2].astype(np.float32)[None, None, :]
        self.shape = tuple(n)

    # -- bodies --
    @staticmethod
    def _slab(d, e, r):
        a, b = d + r, e + r
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r

    def rod(self, x, z, r, y0, y1, e=2.0):
        """a cylinder across the machine"""
        d = np.hypot(self.x - x, self.z - z) - r
        return self._slab(d, np.abs(self.y - (y0 + y1) / 2) - abs(y1 - y0) / 2, e)

    def post(self, x, y, r, z0, z1, e=2.0):
        d = np.hypot(self.x - x, self.y - y) - r
        return self._slab(d, np.abs(self.z - (z0 + z1) / 2) - abs(z1 - z0) / 2, e)

    def bar(self, a, b, r, r2=None):
        """a round bar from a to b with round ends, which may taper"""
        a, b = arr(a).astype(np.float32), arr(b).astype(np.float32)
        d = b - a
        px, py, pz = self.x - a[0], self.y - a[1], self.z - a[2]
        t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / float(d @ d), 0, 1)
        q = np.sqrt((px - t * d[0]) ** 2 + (py - t * d[1]) ** 2 + (pz - t * d[2]) ** 2)
        return q - (r if r2 is None else r + (r2 - r) * t)

    def barrel(self, a, b, r, e=1.5):
        """a cylinder from a to b with flat ends"""
        a, b = arr(a).astype(np.float32), arr(b).astype(np.float32)
        d = b - a
        L = float(np.linalg.norm(d))
        d = d / L
        px, py, pz = self.x - a[0], self.y - a[1], self.z - a[2]
        t = px * d[0] + py * d[1] + pz * d[2]
        q = np.sqrt(np.maximum((px - t * d[0]) ** 2 + (py - t * d[1]) ** 2 + (pz - t * d[2]) ** 2, 0)) - r
        return self._slab(q, np.abs(t - L / 2) - L / 2, e)

    def ball(self, x, y, z, r, sy=1.0):
        return np.sqrt((self.x - x) ** 2 + ((self.y - y) / sy) ** 2 + (self.z - z) ** 2) - r

    def block(self, lo, hi, e=3.0):
        lo, hi = arr(lo), arr(hi)
        c, h = (lo + hi) / 2, np.abs(hi - lo) / 2 - e
        q = [np.abs(g - c[k]) - h[k] for k, g in enumerate((self.x, self.y, self.z))]
        o = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
        return o + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - e

    def shape2(self, line):
        """how far places are from a closed outline, looked at from the side"""
        p = arr(line).astype(np.float32)
        X, Z = np.broadcast_arrays(self.x[:, 0, :], self.z[0, :, :])
        best = np.full(X.shape, 1e9, np.float32)
        inside = np.zeros(X.shape, bool)
        for a, b in zip(p, np.roll(p, -1, 0)):
            e = b - a
            wx, wz = X - a[0], Z - a[1]
            t = np.clip((wx * e[0] + wz * e[1]) / max(float(e @ e), 1e-9), 0, 1)
            best = np.minimum(best, (wx - t * e[0]) ** 2 + (wz - t * e[1]) ** 2)
            c = (a[1] <= Z) != (b[1] <= Z)
            if c.any():
                with np.errstate(divide="ignore", invalid="ignore"):
                    xi = a[0] + (Z - a[1]) * e[0] / (e[1] if e[1] else 1e-9)
                inside ^= c & (X < xi)
        d = np.sqrt(best)
        return np.where(inside, -d, d)[:, None, :]

    def slab(self, line, y0, y1, e=3.0, d=None):
        """a plate with that outline"""
        d = self.shape2(line) if d is None else d
        return self._slab(d, np.abs(self.y - (y0 + y1) / 2) - abs(y1 - y0) / 2, e)

    # -- how they go together --
    @staticmethod
    def join(a, b, k=4.0):
        """both, with a fillet between them"""
        if k <= 0:
            return np.minimum(a, b)
        h = np.maximum(k - np.abs(a - b), 0) / k
        return np.minimum(a, b) - h * h * k / 4

    @staticmethod
    def cut(a, b, k=1.5):
        """a without b"""
        b = -b
        if k <= 0:
            return np.maximum(a, b)
        h = np.maximum(k - np.abs(a - b), 0) / k
        return np.maximum(a, b) + h * h * k / 4

    @staticmethod
    def common(a, b, k=1.5):
        return Cast.cut(a, -b, k)

    def mesh(self, name, F, mat, sharp=None, polish=2):
        """its surface, in quads (surface nets), pulled on to the field"""
        F = np.broadcast_to(F, self.shape).astype(np.float32)
        nx, ny, nz = F.shape
        s = F < 0
        cells = (nx - 1, ny - 1, nz - 1)
        edges = []
        active = np.zeros(cells, bool)
        for ax in range(3):
            a = [slice(None)] * 3
            b = [slice(None)] * 3
            a[ax], b[ax] = slice(0, -1), slice(1, None)
            E = s[tuple(a)] != s[tuple(b)]
            o1, o2 = (ax + 1) % 3, (ax + 2) % 3
            # only the edges with four cells round them
            inner = [slice(None)] * 3
            inner[o1] = inner[o2] = slice(1, -1)
            idx = np.stack(np.nonzero(E[tuple(inner)]), 1)
            idx[:, o1] += 1
            idx[:, o2] += 1
            edges.append(idx)
            for d1 in (0, 1):
                for d2 in (0, 1):
                    c = idx.copy()
                    c[:, o1] -= d1
                    c[:, o2] -= d2
                    active[c[:, 0], c[:, 1], c[:, 2]] = True
        ids = np.full(cells, -1, np.int32)
        n = int(active.sum())
        ids[active] = np.arange(n, dtype=np.int32)
        acc, cnt, quads = np.zeros((n, 3)), np.zeros(n), []
        for ax, idx in enumerate(edges):
            if not len(idx):
                continue
            o1, o2 = (ax + 1) % 3, (ax + 2) % 3
            j = idx.copy()
            j[:, ax] += 1
            f0, f1 = F[idx[:, 0], idx[:, 1], idx[:, 2]], F[j[:, 0], j[:, 1], j[:, 2]]
            p = idx.astype(np.float64)
            p[:, ax] += f0 / (f0 - f1)
            corner = []
            for d1, d2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
                c = idx.copy()
                c[:, o1] -= d1
                c[:, o2] -= d2
                k = ids[c[:, 0], c[:, 1], c[:, 2]]
                corner.append(k)
                for t in range(3):
                    acc[:, t] += np.bincount(k, p[:, t], n)
                cnt += np.bincount(k, minlength=n)
            q = np.stack(corner, 1)
            flip = f0 > 0
            q[flip] = q[flip][:, ::-1]
            quads.append(q)
        v = acc / cnt[:, None]
        q = np.vstack(quads)
        for _ in range(polish):
            # each point goes to the middle of its neighbours, and from there back on to the surface
            m = np.zeros_like(v)
            c = np.zeros(n)
            for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
                for i, k in ((a, b), (b, a)):
                    for t in range(3):
                        m[:, t] += np.bincount(q[:, i], v[q[:, k], t], n)
                    c += np.bincount(q[:, i], minlength=n)
            v = 0.5 * v + 0.5 * m / c[:, None]
            for _ in range(2):
                f, g = self._sample(F, v)
                v = v - g * (f / np.maximum((g * g).sum(1), 0.05))[:, None]
        return add(name, self.lo + v * self.h, q, mat, sharp)

    @staticmethod
    def _sample(F, v):
        n = arr(F.shape)
        v = np.clip(v, 0, n - 1.001)
        i = v.astype(int)
        t = v - i
        c = [[[F[i[:, 0] + a, i[:, 1] + b, i[:, 2] + d].astype(np.float64) for d in (0, 1)] for b in (0, 1)] for a in (0, 1)]
        x, y, z = t.T
        l = lambda a, b, s: a + (b - a) * s
        c00, c01, c10, c11 = l(c[0][0][0], c[1][0][0], x), l(c[0][0][1], c[1][0][1], x), l(c[0][1][0], c[1][1][0], x), l(c[0][1][1], c[1][1][1], x)
        c0, c1 = l(c00, c10, y), l(c01, c11, y)
        f = l(c0, c1, z)
        gz = c1 - c0
        gy = l(c10 - c00, c11 - c01, z)
        gx = l(l(c[1][0][0] - c[0][0][0], c[1][1][0] - c[0][1][0], y), l(c[1][0][1] - c[0][0][1], c[1][1][1] - c[0][1][1], y), z)
        return f, np.stack([gx, gy, gz], 1)


# ------------------------------------------------------------------ small things


def bolt(at, axis, mat, af=13.0, h=6.0, washer=True, dome=False, turn=0.3):
    """The head of a bolt with its washer, sitting on a surface at `at` that looks along `axis`."""
    u, v, w = axes(axis)
    at = arr(at)
    obs = []
    z = 0.0
    if washer:
        R = af * 0.98
        obs.append(turned("washer", [(-0.5, R * 0.45), (-0.5, R - 0.4), (0, R), (1.1, R), (1.6, R - 0.5), (1.6, R * 0.45)], at, w, mat, 28))
        z = 1.6
    rr = af / math.sqrt(3)
    t = np.arange(6) * TAU / 6 + turn
    # six flats; the corners are taken off by a cone
    m = 36
    a = np.linspace(0, TAU, m, endpoint=False) + turn
    k = (a - turn) % (TAU / 6) - TAU / 12
    hexr = (af / 2) / np.cos(k)
    rings = []
    for d, sc in ((0, 1), (h * 0.8, 1), (h * 0.93, None), (h, 0)):
        r = hexr if sc == 1 else np.minimum(hexr, af / 2 * (1.09 if sc is None else 0.97))
        rings.append(at + w * (z + d) + (np.cos(a) * r)[:, None] * u + (np.sin(a) * r)[:, None] * v)
    obs.append(out(skin("bolt", rings, mat, (False, True), sharp=25)))
    if dome:
        obs.append(turned("nut", [(z + h, af * 0.42), (z + h + 2, af * 0.41), (z + h + 4.6, af * 0.3), (z + h + 6, af * 0.12), (z + h + 6.2, 0.01)], at, w, mat, 24))
    return obs


def screw(at, axis, mat, d=9.0, h=3.4, slot=True, dark=None, turn=0.6):
    """A cheese-head screw with its slot."""
    u, v, w = axes(axis)
    at = arr(at)
    r = d / 2
    turned("screw", [(-0.4, r), (h * 0.6, r), (h * 0.9, r * 0.9), (h, r * 0.72), (h, 0.01)], at, w, mat, 24)
    if slot and dark is not None:
        c, s = math.cos(turn), math.sin(turn)
        e = c * u + s * v
        g = -s * u + c * v
        o = at + w * (h + 0.05)
        q = [o + e * r * 0.88 + g * r * 0.13, o - e * r * 0.88 + g * r * 0.13, o - e * r * 0.88 - g * r * 0.13, o + e * r * 0.88 - g * r * 0.13]
        add("slot", q, [[0, 1, 2, 3]], dark)


def coil(name, a, b, r, wire, turns, mat, n=12, flat=0.6):
    """A spring from a to b, its last turns lying flat."""
    u, v, w = axes(arr(b) - arr(a))
    L = np.linalg.norm(arr(b) - arr(a))
    N = int(turns * 40)
    t = np.linspace(0, 1, N + 1)
    ang = t * turns * TAU
    # near its ends it does not climb
    e = flat / turns
    c = np.clip((t - e) / (1 - 2 * e), 0, 1)
    p = arr(a) + w * (wire + c[:, None] * (L - 2 * wire)) + (np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v) * r
    return tube(name, p, wire, mat, n)


def drape(ob_tree, xz, lift=0.0, side=-1, far=600.0):
    """Points of a drawing (x, z), laid on what the tree has, `lift` over it, as seen from the side."""
    out_ = []
    for x, z in arr(xz):
        hit, nor, _, _ = ob_tree.ray_cast(Vector((x, side * far, z)), Vector((0, -side, 0)))
        if hit is None:
            hit, nor, _, _ = ob_tree.find_nearest(Vector((x, side * 60, z)))
        n = arr(nor)
        if n[1] * side < 0:
            n = -n
        out_.append(arr(hit) + n * lift)
    return arr(out_)


def ribbon(name, ob_tree, line, wide, mat, lift=0.15, side=-1, closed=True, across=3):
    """A painted line on a surface."""
    p = arr(line)
    t = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    rows = [drape(ob_tree, p + nrm * wide * s, lift, side) for s in np.linspace(-0.5, 0.5, across)]
    return skin(name, np.stack(rows, 1), mat, ring=False, loop=closed)


# ------------------------------------------------------------------ putting things together


def join(name, obs):
    """Several meshes of one material as one."""
    vs, faces, base = [], [], 0
    flat = []
    for o in obs:
        if isinstance(o, (list, tuple)):
            flat += o
        else:
            flat.append(o)
    mat = flat[0].data.materials[0]
    home = flat[0].users_collection[0]
    for o in flat:
        me = o.data
        v = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get("co", v)
        vs.append(v.reshape(-1, 3) / MM)
        faces += [[base + i for i in p.vertices] for p in me.polygons]
        base += len(me.vertices)
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    _part.append(home.name)
    ob = add(name, np.vstack(vs), faces, mat)
    _part.pop()
    return ob


def remap(ob, fn):
    """Move every point of a mesh: fn takes and gives an array of points in millimetres."""
    me = ob.data
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    me.vertices.foreach_set("co", (arr(fn(v.reshape(-1, 3) / MM)) * MM).ravel())
    me.update()
    return ob


def onto(tree, side=-1, far=600.0, smooth=0.0):
    """Bends something flat on to a surface: a point (x, h, z) goes to where (x, z) is on it, and h out from there."""

    def fn(p):
        base = drape(tree, p[:, [0, 2]], 0.0, side, far)
        out_ = drape(tree, p[:, [0, 2]], 1.0, side, far)
        n = out_ - base
        return base + n * p[:, 1:2]

    return fn


def drawing(name, loops, h0, h1, mat, bevel=0.6, res=2):
    """A flat drawing with holes, cut out of a sheet from h0 to h1, its edges bevelled. It lies in (x, h, z)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    for line in loops:
        sp = cu.splines.new("POLY")
        sp.points.add(len(line) - 1)
        for q, (a, b) in zip(sp.points, line):
            q.co = (a, b, 0, 1)
        sp.use_cyclic_u = True
    h = (h1 - h0) / 2
    cu.bevel_depth = min(bevel, h * 0.98)
    cu.bevel_resolution = res
    cu.extrude = h - cu.bevel_depth
    cu.offset = -cu.bevel_depth
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    faces = [list(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    w = np.stack([v[:, 0], v[:, 2] + (h0 + h1) / 2, v[:, 1]], 1)
    # x, y, z of the drawing become x, z, h, which turns its faces round
    return add(name, w, [f[::-1] for f in faces], mat, 30)


def sheet(name, line, h, mat, step=3.0, wall=True):
    """A flat piece with that outline as a net of small triangles, `h` high, its sides going down to nothing. In (x, h, z)."""
    from mathutils.geometry import delaunay_2d_cdt

    p = arr(line)
    if area(p) < 0:
        p = p[::-1]
    n = len(p)
    x, z = np.meshgrid(np.arange(p[:, 0].min(), p[:, 0].max(), step), np.arange(p[:, 1].min(), p[:, 1].max(), step), indexing="ij")
    g = np.stack([x.ravel(), z.ravel()], 1)
    keep = np.zeros(len(g), bool)
    near = np.full(len(g), 1e9)
    for a, b in zip(p, np.roll(p, -1, 0)):
        c = (a[1] <= g[:, 1]) != (b[1] <= g[:, 1])
        xi = a[0] + (g[:, 1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1] if b[1] != a[1] else 1e-9)
        keep ^= c & (g[:, 0] < xi)
        near = np.minimum(near, np.hypot(*(g - a).T))
    g = g[keep & (near > step * 0.5)]
    pts = np.vstack([p, g])
    v, _, f, *_ = delaunay_2d_cdt([Vector(q) for q in pts], [], [list(range(n))], 1, 1e-5)
    v = arr([tuple(q) for q in v])
    top = np.stack([v[:, 0], np.full(len(v), h), v[:, 1]], 1)
    faces = [list(q)[::-1] for q in f]
    if wall:
        b = len(top)
        foot = np.stack([p[:, 0], np.full(n, -0.6), p[:, 1]], 1)
        rim = np.stack([p[:, 0], np.full(n, h), p[:, 1]], 1)
        top = np.vstack([top, foot, rim])
        faces += [[b + j, b + n + j, b + n + (j + 1) % n, b + (j + 1) % n] for j in range(n)]
    return add(name, top, faces, mat, 30)


def glyphs(text, font, size, extrude=None):
    """The outlines of a line of text in a typeface of this computer, as closed lines; its width."""
    cu = bpy.data.curves.new("text", "FONT")
    cu.body = text
    cu.font = bpy.data.fonts.load(font, check_existing=True)
    cu.size = size
    cu.fill_mode = "NONE"
    cu.resolution_u = 6
    ob = bpy.data.objects.new("text", cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    v = [tuple(p.co[:2]) for p in me.vertices]
    nxt = {}
    for e in me.edges:
        a, b = e.vertices
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    loops, seen = [], set()
    for a in nxt:
        if a in seen:
            continue
        line, prev, cur = [], None, a
        while cur not in seen:
            seen.add(cur)
            line.append(v[cur])
            step = [b for b in nxt[cur] if b != prev and b not in seen]
            prev = cur
            if not step:
                break
            cur = step[0]
        loops.append(line)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    return loops
