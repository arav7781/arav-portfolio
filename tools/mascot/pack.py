"""Packs the light version of the mascot for the browser: python pack.py <jersey.npz> <mascot.bin.gz>

Every point keeps how much of the sky it sees (its shade), so that the browser has soft shadows in every corner for
nothing. The file is a line of JSON, which says what is where, and then the numbers. components/avatar/model.ts reads it.
"""
import gzip
import json
import math
import sys
import time

import numpy as np

import mascot  # (with it comes Blender, and with that mathutils)
import pose
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from shape import arr


def normals(v, f):
    n = np.zeros_like(v)
    p = v[f]
    for i in range(4):
        a, b, c = p[:, i], p[:, (i + 1) % 4], p[:, i - 1]
        u, w = b - a, c - a
        lu, lw = np.linalg.norm(u, axis=1), np.linalg.norm(w, axis=1)
        x = np.cross(u, w)
        ang = np.arctan2(np.linalg.norm(x, axis=1), (u * w).sum(1))
        x /= np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12)
        ok = (lu > 1e-9) & (lw > 1e-9)
        np.add.at(n, f[ok, i], (x * ang[:, None])[ok])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def outwards(v, f):
    """Its quads all the way round, seen from outside: turned over if what they enclose is less than nothing."""
    p = v[f] - v.mean(0)
    vol = sum(np.einsum("ij,ij->i", p[:, 0], np.cross(p[:, a], p[:, b])).sum() for a, b in ((1, 2), (2, 3)))
    return f if vol > 0 else f[:, ::-1]


def seam(v, n, f, uv, *more):
    """Where the picture on it closes, its points are doubled, and go on over the edge of that."""
    f = f.copy()
    have = {}
    v, n, uv, more = list(v), list(n), list(map(tuple, uv)), [list(m) for m in more]
    for q in f:
        c = arr([uv[i] for i in q])
        for a in (0, 1):
            if np.ptp(c[:, a]) > 0.5:
                c[c[:, a] < 0.5, a] += 1
        for k in range(4):
            i, t = int(q[k]), tuple(np.round(c[k], 6))
            if t != tuple(np.round(uv[i], 6)):
                key = (i, t)
                if key not in have:
                    have[key] = len(v)
                    v.append(v[i])
                    n.append(n[i])
                    uv.append(tuple(c[k]))
                    for m in more:
                        m.append(m[i])
                q[k] = have[key]
    return arr(v), arr(n), f, arr(uv), *[arr(m) for m in more]


def light_jersey(cloth):
    """The jersey with fewer points, each where the cloth lies there."""
    v, f, uv, _ = mascot.jersey_cut(104, 20)
    big, bf, buv = cloth["v"], cloth["f"].astype(int), cloth["uv"]
    bn = normals(big, bf)
    # the cloth laid out flat; once more on either side, as it goes round
    tris = np.vstack([bf[:, [0, 1, 2]], bf[:, [0, 2, 3]]])
    c = buv[tris].copy()
    wide = np.ptp(c[..., 0], axis=1) > 0.5
    c[wide, :, 0] = np.where(c[wide, :, 0] < 0.5, c[wide, :, 0] + 1, c[wide, :, 0])
    flat, back = [], []
    for k in (-1, 0, 1):
        q = np.concatenate([c + (k, 0), np.zeros((*c.shape[:2], 1))], -1)
        flat.append(q)
        back.append(np.arange(len(tris)))
    flat, back = np.concatenate(flat), np.concatenate(back)
    # (a unit along it is five times a unit up it)
    flat[..., 0] *= 5
    tree = BVHTree.FromPolygons(flat.reshape(-1, 3).tolist(), np.arange(len(flat) * 3).reshape(-1, 3).tolist())
    out, nor = np.zeros_like(v), np.zeros_like(v)
    for i, (a, b) in enumerate(uv):
        hit, _, t, _ = tree.find_nearest(Vector((a * 5, b, 0)))
        A, B, C = flat[t]
        m = np.linalg.lstsq(np.array([[A[0], B[0], C[0]], [A[1], B[1], C[1]], [1, 1, 1]]), np.array([hit.x, hit.y, 1]), rcond=None)[0]
        ids = tris[back[t]]
        out[i] = m @ big[ids]
        nor[i] = m @ bn[ids]
    nor /= np.linalg.norm(nor, axis=1, keepdims=True)
    return out, f, uv, nor


def rays(count):
    """ways into the half of the sky over z, more of them towards the middle, as light counts"""
    i = np.arange(count) + 0.5
    r, a = np.sqrt(i / count), i * math.pi * (3 - math.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def shade(v, n, tree, far=1.1, count=160, lift=0.012):
    """How much of the sky each point sees, 0 to 1; what is far away takes less of it."""
    d = rays(count)
    out = np.ones(len(v))
    for i, (p, m) in enumerate(zip(v, n)):
        t = np.cross(m, (0, 1, 0) if abs(m[1]) < 0.9 else (1, 0, 0))
        t /= np.linalg.norm(t)
        b = np.cross(m, t)
        w = d[:, :1] * t + d[:, 1:2] * b + d[:, 2:] * m
        o = Vector(p + m * lift)
        lost = 0.0
        for q in w:
            hit = tree.ray_cast(o, Vector(q), far)
            if hit[0] is not None:
                lost += 1 - (hit[3] / far) ** 2
        out[i] = 1 - lost / count
    return out


def main(cloth, out):
    t0 = time.time()
    parts = mascot.build(light=True)
    v, f, uv, n = light_jersey(np.load(cloth))
    parts.append(mascot.Part("jersey", "torso", "jersey", v, f, uv=uv, more={"normals": n}))
    # its right arm and leg are its left ones in a mirror
    parts = [p for p in parts if not (p.name.endswith(".R") and p.joint[-2:] == ".R")]
    for p in parts:
        # (what is open, like the jersey or a pane, is laid out the right way round as it is)
        if p.name not in ("jersey", "mouth", "tongue"):
            p.f = outwards(p.v, p.f)
        p.more["n"] = p.more.pop("normals", None)
        if p.more["n"] is None:
            p.more["n"] = normals(p.v, p.f)
        if p.name in ("jersey", "mouth", "tongue"):
            towards = p.more["n"][:, 2] * np.sign(p.v[:, 2]) if p.name == "jersey" else p.more["n"][:, 2]
            if np.mean(towards[np.abs(p.v[:, 2]) > 0.4]) < 0:
                raise SystemExit(f"{p.name} is inside out")

    # what stands in the light of what: the body with its clothes on, and each limb by itself
    whole = lambda ps: BVHTree.FromPolygons(np.vstack([q[0] for q in ps]).tolist(), [list(map(int, f)) for f in np.vstack([q[1] + o for q, o in zip(ps, np.cumsum([0] + [len(q[0]) for q in ps[:-1]]))])])
    lies = lambda p: pose.loose(p) if p.chain else p.v
    dressed = [(lies(p), p.f) for p in parts if p.joint in ("torso", "hat") and "eye" not in p.more and "mouth" not in p.more and p.name not in ("fringe",)]
    ground = (arr([[-6, 0, -6], [-6, 0, 6], [6, 0, 6], [6, 0, -6]]), arr([[0, 1, 2, 3]]).astype(int))
    plain = [(p.v, p.f) for p in parts if p.name in ("body", "jersey")]
    trees = {"dressed": whole(dressed + [ground]), "plain": whole(plain + [ground])}

    head, blobs, off = {"joints": {}, "parts": []}, [], 0
    for name, (up, at) in mascot.JOINTS.items():
        head["joints"][name] = [up, list(at)]
    head["stole"] = {"at": [round(float(c), 4) for c in arr(mascot.STOLE_AT) - mascot.at("torso")], "long": mascot.STOLE_LONG}
    head["hat"] = {"long": mascot.HAT_LONG}
    total = 0
    for p in parts:
        stands = lies(p)
        nn = normals(stands, p.f) if p.chain else p.more["n"]
        ao = np.ones(len(p.v)) if "eye" in p.more or "mouth" in p.more else shade(stands, nn, trees["dressed"])
        own = [ao]
        if p.name in ("body", "jersey"):
            own.append(shade(stands, nn, trees["plain"]))  # out of season
        uv = p.uv if p.uv is not None and p.mat in ("jersey", "stole", "felt") else None
        base = 0 if p.chain else mascot.at(p.joint)
        s = p.s if p.chain else None
        v, n, f = p.v - base, p.more["n"], p.f
        if uv is not None:
            extra = own + ([s] if s is not None else [])
            v, n, f, uv, *extra = seam(v, n, f, uv, *extra)
            own, s = extra[: len(own)], (extra[-1] if s is not None else None)
            if p.name == "jersey":
                uv = uv + (0.5, 0)
        tri = np.vstack([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]
        tri = tri[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        reach = float(np.abs(v).max()) * 1.0001
        it = {"name": p.name, "joint": p.joint, "mat": p.mat, "points": len(v), "faces": len(tri) * 3, "reach": round(reach, 6)}
        for k in ("eye", "mouth", "wide", "fur", "ball"):
            if k in p.more:
                it[k] = p.more[k]
        if p.winter:
            it["winter"] = True
        if p.chain:
            it["chain"] = p.chain
        data = {"at": np.round(v / reach * 32767).astype("<i2"), "face": tri.astype("<u2"), "way": np.round(n * 127).astype("i1"), "shade": np.round(np.stack(own, 1) * 255).clip(0, 255).astype("u1")}
        if uv is not None:
            top = float(uv.max()) * 1.0001
            it["uv"] = round(top, 6)
            data["uv"] = np.round(uv / top * 65535).clip(0, 65535).astype("<u2")
        if s is not None:
            it["along"] = round(float(s.max()) * 1.0001, 6)
            data["s"] = np.round(s / it["along"] * 65535).astype("<u2")
        it["data"] = {}
        for k, d in data.items():
            # neighbours are alike: the differences from one to the next pack much better
            raw = d.astype(d.dtype)
            flat = raw.reshape(len(raw), -1) if k != "face" else raw.reshape(-1, 1)
            diff = np.diff(flat, axis=0, prepend=np.zeros((1, flat.shape[1]), flat.dtype)).astype(d.dtype)
            b_ = diff.T.tobytes()
            pad = -off % 2
            blobs.append(b"\0" * pad + b_)
            off += pad
            it["data"][k] = off
            off += len(b_)
        total += len(v)
        head["parts"].append(it)
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    raw = len(text).to_bytes(4, "little") + text + b"".join(blobs)
    open(out, "wb").write(gzip.compress(raw, 9, mtime=0))
    print("%d parts, %d points, %d kB, %.0f kB packed, %.0f s" % (len(parts), total, len(raw) / 1000, len(open(out, "rb").read()) / 1000, time.time() - t0))


if __name__ == "__main__":
    main(*sys.argv[1:])
