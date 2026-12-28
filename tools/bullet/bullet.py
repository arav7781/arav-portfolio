"""A Royal Enfield Bullet 350 Standard, the iron-engined one, part by part.

The measures were read off photographs of the real machine: 1370 mm between the axles, 19 inch wheels, 660 mm over the
tyres. Each component is a collection of its own (wheel.front, fork, bars, engine, chain, kick ...).
"""
import math

import numpy as np

import logo
from kit import *  # noqa: F401,F403
from kit import _part
from paint import M

R = 330.0
BASE = 1370.0
RAKE = math.radians(24)
UP = np.array([-math.sin(RAKE), 0, math.cos(RAKE)])  # along the fork
FWD = np.array([math.cos(RAKE), 0, math.sin(RAKE)])  # square to it
FOOT = np.array([1349.0, 0, 298.0])  # the foot of a fork leg, the axle is 32 mm in front of it


def leg(t, y=0.0, f=0.0):
    """A place on the fork: t up along the legs, y across, f forward of them."""
    return FOOT + UP * t + FWD * f + np.array([0, y, 0])


# ------------------------------------------------------------------ the wheels

SECTION = [(29, 247), (36, 251.5), (42.5, 264), (45.5, 283), (44.6, 300), (41, 313.5), (33.5, 322.5), (20, 327.6), (0, 330)]


def _tyre():
    """A tyre with square blocks: grooves are cut into a turned body, as deep as a function of the place says."""
    half = spline(SECTION, 12)
    prof = evenly(np.vstack([half * [-1, 1], (half * [1, 1])[::-1][1:]]), 1.7)  # from the near side over the crown
    y, r = prof[:, 0], prof[:, 1]
    t = np.gradient(prof, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n2 = np.stack([-t[:, 1], t[:, 0]], 1)
    n2 *= np.sign((n2 * np.stack([y, r - 290], 1)).sum(1, keepdims=True))
    N = 1440
    a = np.arange(N) * TAU / N
    pitch = TAU / 60
    # along the profile, from the crown
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    s -= s[len(s) // 2]
    q = np.abs(s)
    step = lambda x, w=0.9: np.clip(x / w + 0.5, 0, 1)
    band = lambda lo, hi: step(q - lo) * step(hi - q)
    round_ = np.maximum(band(7.6, 11.4), band(23.6, 27.2))  # grooves that run round it
    depth = np.zeros((N, len(s)))
    mm = a[:, None] * R
    for lo, hi, shift, slant, wide in ((-1, 9.5, 0.0, 0.35, 5.4), (9.5, 25.4, 0.5, -0.45, 6.0), (25.4, 45.0, 0.0, 0.25, 7.4)):
        x = (mm + shift * pitch * R + slant * s[None, :] * np.sign(s)[None, :]) % (pitch * R)
        cross = step(wide / 2 - np.abs(x - pitch * R / 2), 1.1)
        depth = np.maximum(depth, cross * (band(lo, hi) if lo > 0 else step(hi - q))[None, :])
    depth = np.maximum(depth, round_[None, :]) * 5.2 * np.clip((47 - q) / 5, 0, 1)[None, :]
    # the ribs that run round its side
    for at, h in ((62, 0.8), (66, 0.8), (80, 1.1), (84, 0.7)):
        depth -= h * np.exp(-(((q - at) / 0.9) ** 2))[None, :]
    yy = y[None, :] - n2[None, :, 0] * depth
    rr = r[None, :] - n2[None, :, 1] * depth
    v = np.stack([np.cos(a)[:, None] * rr, yy, np.sin(a)[:, None] * rr], -1)
    return skin("tyre", v, M.tyre, ring=False, loop=True, sharp=None)


RIM = [(33.4, 256.6), (35, 254.2), (34.4, 250.8), (31.2, 247.6), (29.6, 244.2), (25, 240.6), (18.5, 238.6), (12.5, 232.6), (7, 229.4), (0, 228.6)]


def _wheel(hub, r_hub, y_hub):
    obs = [_tyre()]
    half = soft(RIM, [0, 2, 2, 3, 3, 3, 3, 3, 3, 0], 4)
    rim = np.vstack([half * [-1, 1], (half * [1, 1])[::-1][1:]])
    o = (0, 0, 0)
    obs.append(turned("rim", rim, o, (0, 1, 0), M.chrome, 240, closed=False))
    turned("bead", [(-29.5, 243), (29.5, 243)], o, (0, 1, 0), M.dark, 120)
    # forty spokes, twenty to a side, each crossing its neighbours: the pattern comes round ten times
    spokes, nipples, heads = [], [], []
    for side in (-1, 1):
        for j in range(20):
            a = math.radians(18 * j + (9 if side > 0 else 0))
            b = a + math.radians(36 if j % 2 == 0 else -36)
            yh = side * (y_hub + (2.6 if j % 2 == 0 else -2.6))
            p = np.array([math.cos(a) * r_hub, yh, math.sin(a) * r_hub])
            e = np.array([math.cos(b) * 229.5, side * 6.5, math.sin(b) * 229.5])
            d = (e - p) / np.linalg.norm(e - p)
            spokes.append(tube("spoke", np.array([p, p + d * 6, e]), 1.75, M.spoke, 8))
            m = e - d * 15
            nipples.append(tube("nipple", np.array([m, m + d * 1.2, e - d * 3.2, e - d * 3, e + d * 2]), [2.6, 3.3, 3.3, 4.6, 4.8], M.zinc, 10))
            if j % 2 == 0:
                w = np.array([0, side, 0.0])
                heads.append(turned("head", [(0, 3.2), (1.4, 3.0), (2.4, 1.8), (2.7, 0.01)], p + w * 0.6, w, M.spoke, 12))
    obs += [join("spokes", spokes), join("nipples", nipples), join("spoke heads", heads)]
    hub()
    return obs


def _hub_front():
    p = [(-47, 0.01), (-47, 70), (-46.6, 108), (-45, 112), (-40.5, 112), (-38.5, 107), (-35, 99), (-30, 97), (-24, 97), (-23, 101), (-20, 101), (-19, 97), (-3, 97), (-2, 101), (2, 101), (3, 97), (19, 97), (20, 101), (23, 101), (24, 97), (30, 97), (35, 99), (38.5, 107), (40.5, 112), (45, 112), (46.6, 110), (46.8, 95), (47.4, 92), (50.6, 90), (52, 87), (52.4, 76), (50.8, 73), (50.8, 70.5), (53, 67.5), (56, 60), (57.4, 46), (57.8, 32), (61, 29), (62, 25), (62, 0.01)]
    turned("hub", soft(p, 1.1, 3), (0, 0, 0), (0, -1, 0), M.hub, 128)
    # the notches at the edge of the flange, where the spokes go in
    obs = []
    for side in (-1, 1):
        for j in range(20):
            a = math.radians(18 * j + (9 if side > 0 else 0) + 9)
            obs.append(turned("notch", [(0, 3.6), (0.25, 3.3), (0.3, 0.01)], (math.cos(a) * 104, side * 46.8, math.sin(a) * 104), (0, side, 0), M.dark, 14))
    join("notches", obs)


def _hub_rear():
    p = [(-47, 0.01), (-47, 60), (-46.6, 101), (-45, 104), (-40, 104), (-38, 98), (-34, 91), (-20, 90), (20, 90), (34, 91), (38, 98), (40, 104), (45, 104), (46.6, 102), (46.8, 86), (48, 82), (51.5, 79), (52, 64), (50.5, 61), (50.5, 57), (54, 54), (56, 47), (56.4, 34), (58, 30), (58, 0.01)]
    turned("hub", soft(p, 1.1, 3), (0, 0, 0), (0, -1, 0), M.hub, 128)
    # the sprocket on the far side
    n = 38
    t = np.arange(n * 8) * TAU / (n * 8)
    r = 82 + 3.6 * np.clip(np.cos(t * n) * 1.6, -1, 1)
    plate("sprocket", np.stack([np.cos(t) * r, np.sin(t) * r], 1), 52, 57.5, M.zinc, 0.6)


def wheels():
    with part("wheel.rear") as c:
        _wheel(_hub_rear, 98, 42)
        _place(c, (0, 0, R))
    with part("wheel.front") as c:
        _wheel(_hub_front, 105, 43)
        _place(c, (BASE, 0, R))


def _place(c, at):
    """What was made round the origin hangs on an axle, so that it can be turned."""
    e = bpy.data.objects.new(c.name + " axle", None)
    e.location = [v * MM for v in at]
    c.objects.link(e)
    for o in c.objects:
        if o is not e:
            o.parent = e


# ------------------------------------------------------------------ the fork and the lamp


def _rod(name, a, b, r, mat, n=24, **k):
    return tube(name, np.array([a, b]), r, mat, n, **k)


def fork():
    with part("fork"):
        for s in (-1, 1):
            y = 95 * s
            # the slider, with the lug that holds the axle in front of its foot
            c = Cast((1270, y - 34, 268), (1412, y + 34, 420), 1.25)
            f = c.barrel(leg(-14, y), leg(130, y), 21.5, 5)
            ax = np.array([BASE, 0, R])
            f = c.join(f, c.barrel(ax + [0, y - 19, 0], ax + [0, y + 19, 0], 19.5, 3), 14)
            f = c.join(f, c.barrel(leg(4, y - 5, 4), leg(4, y - 27, 4), 7.5, 1.5), 6)
            f = c.cut(f, c.block(np.array([BASE + 7, y - 40, R - 1.2]), np.array([BASE + 40, y + 40, R + 1.2]), 0.2), 0.5)
            c.mesh("slider foot", f, M.brushed)
            tube("slider", np.linspace(leg(122, y), leg(330, y), 12), 21.5, M.brushed, 48, caps=False)
            # what covers the springs, and the lip at the end of it
            prof = [(0, 25), (0, 29.6), (1.5, 31), (7, 31), (9, 29.4), (300, 29.4)]
            turned("shroud", prof, leg(318, y), UP, M.black, 64)
            turned("dust seal", [(-9, 22), (-9, 26), (-6, 27.5), (0, 27.5)], leg(318, y), UP, M.rubber, 48)
            turned("collar", [(0, 29), (0, 32.4), (2, 33.4), (10, 33.4), (12, 32.4), (12, 29)], leg(596, y), UP, M.black, 64)
            # the axle's nut
            if s < 0:
                turned("spindle", [(0, 12.5), (3, 12.5), (3.6, 12)], ax + [0, y - 19, 0], (0, -1, 0), M.zinc, 32)
                bolt(ax + [0, y - 22, 0], (0, -1, 0), M.zinc, 24, 10, False)
                bolt(leg(4, y - 27, 4), (0, -1, 0), M.zinc, 10, 5, True)
        # the lower yoke
        c = Cast((940, -135, 690), (1200, 135, 850), 2.0)
        f = c.barrel(leg(515, -95), leg(552, -95), 38, 5)
        f = c.join(f, c.barrel(leg(515, 95), leg(552, 95), 38, 5), 2)
        f = c.join(f, c.barrel(leg(515, 0, -60), leg(552, 0, -60), 40, 5), 2)
        f = c.join(f, c.bar(leg(533, -95), leg(533, 0, -56), 17), 24)
        f = c.join(f, c.bar(leg(533, 95), leg(533, 0, -56), 17), 24)
        c.mesh("yoke", f, M.black)


def nacelle():
    """The one-piece housing of the lamp, the dials and the tops of the fork, with a pilot lamp on either side."""
    with part("nacelle"):
        c = Cast((945, -150, 822), (1168, 150, 1082), 2.0)
        lamp = np.array([1148.0, 0, 932.0])
        d = np.sqrt(((c.x - lamp[0]) / 128) ** 2 + (c.y / 94) ** 2 + ((c.z - lamp[2]) / 94) ** 2)
        f = (d - 1) * 94 / np.maximum(1, 1 + 0 * d)
        for s in (-1, 1):
            f = c.join(f, c.barrel(leg(604, 95 * s), leg(762, 95 * s, 1), 33.5, 9), 46)
        n = np.array([-math.sin(math.radians(20)), 0, math.cos(math.radians(20))])
        t = np.array([n[2], 0, -n[0]])
        mid = np.array([1050.0, 0, 1026.0])
        # the deck: a thick plate that leans towards the rider, rounded off in front
        dx = (c.x - mid[0]) * t[0] + (c.z - mid[2]) * t[2]
        dz = (c.x - mid[0]) * n[0] + (c.z - mid[2]) * n[2]
        w = 112 - 0.0055 * np.maximum(dx + 6, 0) ** 2
        side = np.maximum(np.abs(c.y) - w, np.abs(dx) - 62)
        deck = c._slab(side, np.abs(dz + 24) - 24, 15)
        f = c.join(f, deck, 42)
        for s in (-1, 1):
            e, a = np.array([1108.0, 104 * s, 1019]), np.array([0.66, 0.70 * s, 0.27])
            f = c.join(f, c.barrel(e - a * 40, e, 16.5, 2.5), 22)
        f = np.maximum(f, c.x - lamp[0])
        c.mesh("casquette", f, M.black, sharp=50)
        # the lamp: a wide rim in two steps, the glass with its flutes, the mirror and the bulb behind it
        o, w = lamp, (1, 0, 0)
        turned("lamp ring", soft([(-7, 93), (-7, 95.2), (-5, 96.6), (12, 96.6), (15, 95.6), (16, 93)], 1, 3), o, w, M.chrome, 128)
        turned("lamp rim", soft([(15, 90), (16.4, 95.4), (19, 97), (30, 95.6), (42, 91.4), (50, 85.5), (53.5, 80.4), (53, 77.8), (49, 77)], 2.5, 4), o, w, M.chrome, 128)
        m = 192
        rr = np.concatenate([np.linspace(78, 6, 46), [0.01]])
        aa = np.linspace(0, TAU, m, endpoint=False)
        py, pz = rr[:, None] * np.cos(aa), rr[:, None] * np.sin(aa)
        dome = 13 * np.sqrt(np.maximum(0, 1 - (rr / 84) ** 2))[:, None] - 13 * math.sqrt(1 - (78 / 84) ** 2)
        front = np.stack([o[0] + 50 + dome + 0 * py, py, o[2] + pz], -1)
        flute = 0.9 * np.abs(np.sin(py / 9.0 * math.pi)) * (np.abs(pz) < 58)
        back = np.stack([o[0] + 47 + dome - flute, py * 0.995, o[2] + pz * 0.995], -1)
        out(skin("lamp glass", np.vstack([front, back[::-1]]), M.lens, sharp=30))
        x = np.linspace(0, 1, 26)
        turned("lamp mirror", np.stack([-34 + 82 * x, 9 + 68 * np.sqrt(x)], 1), o, w, M.reflector, 96)
        turned("bulb", [(-36, 5), (-10, 6), (-4, 9), (4, 11), (12, 9), (17, 4), (18, 0.01)], o, w, M.bulb, 32)
        # the pilot lamps: the tiger's eyes
        for s in (-1, 1):
            a = np.array([0.66, 0.70 * s, 0.27])
            e = np.array([1108.0, 104 * s, 1019]) + a * 1.0
            turned("eye ring", soft([(-2, 14), (-2, 17), (0, 18), (6, 17.4), (9, 15), (9.4, 13), (8, 12.6)], 1, 3), e, a, M.chrome, 48)
            turned("eye", [(7.4, 13), (10, 12.4), (13.6, 9.6), (15.4, 5.4), (15.9, 0.01)], e, a, M.amber, 40, caps=True)
            turned("eye light", [(3, 0.01), (3, 9), (5, 8), (8, 4), (8.4, 0.01)], e, a, M.pilot, 24)
        # the dials
        dial = mid + t * 4 + n * 0.5
        turned("speedometer", soft([(-4, 50), (4, 50), (7, 48.6), (8.4, 45.5), (7.6, 43.4), (3, 42.6)], 1, 3), dial, n, M.chrome, 96)
        turned("face", [(3, 43), (3, 0.01)], dial, n, M.dial, 64)
        for y in (-64, 64):
            e = mid - t * 34 + n * 0.5 + [0, y, 0]
            turned("small dial", soft([(-4, 21), (3, 21), (5, 19.6), (5.4, 17.4), (2, 17)], 1, 3), e, n, M.chrome, 48)
            turned("face", [(2, 17.4), (2, 0.01)], e, n, M.dial, 40)
        for s in (-1, 1):
            turned("fork cap", soft([(0, 17), (6, 17), (8, 15), (9, 6), (9, 0.01)], 1.2, 3), leg(761, 95 * s, 1), UP, M.chrome, 36)


# ------------------------------------------------------------------ the bars


def bars():
    with part("bars"):
        half = [(1002, 0, 1050), (1002, -78, 1050), (966, -150, 1108), (936, -236, 1122), (872, -380, 1112)]
        near = bend(half, [0, 48, 60, 90, 0], 12)
        line = np.vstack([near[::-1], (near * [1, -1, 1])[1:]])
        tube("handlebar", line, 11, M.chrome, 32)
        for s in (-1, 1):
            c = Cast((972, 48 * s - 16, 1022), (1032, 48 * s + 16, 1076), 1.25)
            f = c.join(c.rod(1002, 1050, 18.5, 48 * s - 12, 48 * s + 12, 2.5), c.block((984, 48 * s - 12, 1024), (1020, 48 * s + 12, 1046), 3), 6)
            c.mesh("clamp", f, M.polished)
            for x in (988, 1016):
                bolt((x, 48 * s, 1068), (0, 0, 1), M.chrome, 9, 5, False)
            a, b = np.array([936, 236 * s, 1122.0]), np.array([872, 380 * s, 1112.0])
            d = (b - a) / np.linalg.norm(b - a)
            u = np.cross(d, [0, 0, 1.0])
            u /= np.linalg.norm(u)
            fwd = u if u[0] > 0 else -u
            # the grip, ribbed along its length
            L = 128
            m, k = 60, 72
            t = np.linspace(0, L, m)
            ang = np.linspace(0, TAU, k, endpoint=False)
            r = 16.2 + 0.9 * np.clip(np.sin(ang * 18) * 2.2, -1, 1)[None, :] * np.clip(np.minimum(t - 8, L - 12 - t) / 2, 0, 1)[:, None]
            r = r + np.where((t < 5) | (t > L - 9), 2.6, 0)[:, None] + np.interp(t, [0, 40, 80, L], [0, 0.6, 0.6, 0])[:, None]
            r[-1] *= 0.93
            up = np.cross(fwd, d)
            o = b - d * (L - 5)
            out(skin("grip", o + t[:, None, None] * d + r[..., None] * (np.cos(ang)[None, :, None] * fwd + np.sin(ang)[None, :, None] * up), M.rubber, (False, True)))
            # the twist grip's housing with its switches
            h = o - d * 17
            c = Cast(h - 40, h + 40, 1.25)
            f = c.barrel(h - d * 14, h + d * 14, 22.5, 4)
            f = c.join(f, c.barrel(h - d * 6 - up * 10, h - d * 6 - up * 27 + fwd * 4, 12, 3), 8)
            c.mesh("switches", f, M.satin)
            # the perch and the lever, whose end is a ball
            p = h - d * 30 + fwd * 14
            c = Cast(p - 46, p + 46, 1.25)
            f = c.barrel(h - d * 38, h - d * 20, 16.5, 2.5)
            f = c.join(f, c.bar(h - d * 29 + fwd * 10, h - d * 24 + fwd * 36 - up * 3, 8.5), 9)
            c.mesh("perch", f, M.polished)
            q = [h - d * 24 + fwd * 36 - up * 3, h + d * 14 + fwd * 47 - up * 5, h + d * 62 + fwd * 50 - up * 8, h + d * 108 + fwd * 48 - up * 10, h + d * 138 + fwd * 52 - up * 10]
            q = spline(q, 10)
            w = np.interp(np.linspace(0, 1, len(q)), [0, 0.2, 0.6, 0.9, 1], [8, 7.4, 7.6, 5.6, 5])
            tube("lever", q, np.stack([w, w * 0.62], 1), M.polished, 20, up=up)
            turned("lever ball", [(-9.4, 0.01), (-8.6, 4), (-6.4, 7), (-3, 9), (0, 9.6), (3, 9), (6.4, 7), (8.6, 4), (9.4, 0.01)], q[-1], d, M.polished, 32)
            # the mirror on its stem
            foot = h - d * 31 + up * 14
            stem = bend([foot, foot + [2, 4 * s, 62], foot + [-6, 26 * s, 176], foot + [-34, 32 * s, 196]], [0, 40, 24, 0], 10)
            tube("mirror stem", stem, 4.6, M.chrome, 16)
            turned("stem nut", soft([(0, 9), (12, 9), (14, 7), (15, 5)], 1, 3), foot, stem[1] - stem[0], M.chrome, 24)
            face = np.array([-0.955, -0.20 * s, 0.215])
            e = stem[-1] + face * 3
            turned("mirror shell", soft([(-19, 0.01), (-18.6, 12), (-14, 34), (-7, 49), (0, 54), (4, 54.6), (6, 53.6), (5, 51.6)], 3, 4), e, face, M.chrome, 80)
            turned("mirror", [(3.4, 52), (3.4, 0.01)], e, face, M.mirror, 80)
            # its cable
            a0 = q[0] - d * 6
            if s < 0:
                cab = [a0, a0 + [40, 22, -4], (1078, -150, 1076), (1118, -124, 960), (1122, -118, 840), (1140, -116, 700), (1196, -114, 520), (1262, -100, 420), (1322, -76, 380)]
            else:
                cab = [a0, a0 + [44, -24, -6], (1066, 150, 1070), (1062, 110, 960), (1036, 74, 850), (980, 52, 770), (900, 40, 735)]
            tube("cable", spline(cab, 14), 3.1, M.rubber, 12)
            if s < 0:
                thr = [h - up * 20 + fwd * 4, h - up * 50 + fwd * 14 + [0, 26, 0], (1000, -130, 1030), (1018, -78, 975), (1010, -44, 880), (960, -30, 790), (880, -26, 740)]
                tube("throttle cable", spline(thr, 14), 2.8, M.rubber, 12)


# ------------------------------------------------------------------ the tank

TANK_TOP = [(505, 768), (516, 803), (543, 832), (585, 860), (650, 890), (730, 912), (812, 921), (878, 917), (934, 900), (972, 873), (991, 838), (996, 802)]
TANK_LOW = [(505, 768), (511, 750), (532, 737), (585, 730), (700, 727), (850, 729), (925, 735), (966, 751), (988, 774), (996, 802)]
TANK_WIDE = [(505, 0), (509, 30), (520, 49), (545, 64), (590, 77), (660, 92), (740, 106), (820, 116), (890, 118), (938, 111), (970, 94), (988, 66), (994, 38), (996, 0)]


def tank():
    with part("tank"):
        N, K = 150, 128
        x = 505 + 491 * (1 - np.cos(np.linspace(0, math.pi, N))) / 2
        x[0] += 0.02
        x[-1] -= 0.02
        f = lambda pts: np.interp(x, *np.array(spline(pts, 40)).T)
        zt, zb, w = f(TANK_TOP), f(TANK_LOW), f(TANK_WIDE)
        a = np.linspace(0, TAU, K, endpoint=False)
        c, s = np.cos(a), np.sin(a)
        zm = zb + 0.40 * (zt - zb)
        e = np.where(s > 0, 0.90, 0.52)  # rounder over its shoulders, fuller below
        ex = np.where(s > 0, 0.94, 0.60)
        rings = np.stack([
            np.repeat(x[:, None], K, 1),
            w[:, None] * np.sign(c) * np.abs(c) ** ex,
            zm[:, None] + np.where(s > 0, (zt - zm)[:, None], (zm - zb)[:, None]) * np.sign(s) * np.abs(s) ** e,
        ], -1)
        body = out(skin("tank", rings, M.black, (True, True), sharp=60))
        t = tree_of(body)
        # the seam along its lower edge
        for sd in (-1, 1):
            j = int(round(K * (0.5 + 0.118 if sd < 0 else 1 - 0.118))) % K
            seam = rings[6:-6, j] + [0, 1.5 * sd, -1.5]
            tube("seam", seam, 2.7, M.black, 12)
        # the two gold lines, the outer one broad
        for sd in (-1, 1):
            for d, wide in ((0, 6.6), (12.5, 2.5)):
                line = inset(evenly(spline(LOOP, 14, True), 5, True), d)
                ribbon("gold line", t, line, wide, M.gold, 0.18, sd)
            badge(t, sd)
        # the cap
        n = np.array([-0.035, 0, 1.0])
        o = np.array([818.0, 0, 919.5])
        turned("filler", soft([(0, 37), (3, 37), (5, 35), (5, 30)], 1.4, 4), o, n, M.chrome, 64)
        m = 96
        ang = np.arange(m * 2) * TAU / (m * 2)
        rk = 31.5 + 0.7 * np.cos(ang * 48)
        u, v, ww = axes(n)
        rows = [(5, 0.97), (7, 1.0), (16, 1.0), (18, 0.975)]
        rr = [o + ww * h + (np.cos(ang) * rk * k)[:, None] * u + (np.sin(ang) * rk * k)[:, None] * v for h, k in rows]
        skin("cap", rr, M.chrome)
        turned("cap top", soft([(18, 31), (19.4, 29.6), (20, 24), (23.4, 19), (24, 10), (24, 0.01)], 1.6, 4), o, n, M.chrome, 64)
        # the tap under it, and its hose
        turned("tap", soft([(0, 9), (10, 9), (12, 7), (22, 7), (24, 10), (40, 10), (42, 8), (46, 4), (46, 0.01)], 1, 3), (604, -58, 736), (0, -0.1, -1), M.cast, 24)
        tube("tap lever", bend([(604, -66, 714), (604, -80, 713), (588, -84, 712)], [0, 5, 0]), 3.0, M.chrome, 12)
        return t


#: the gold line on the side of the tank, looked at from the side
LOOP = [(549, 798), (560, 826), (598, 849), (665, 873), (745, 890), (825, 896), (890, 889), (936, 868), (957, 834), (957, 797), (936, 768), (893, 755), (800, 751), (700, 751), (610, 754), (566, 767)]


# ------------------------------------------------------------------ the badge


def _bar(name, x0, x1, z, wide, high, mat, tip=True, x1tip=False, lean=0.0):
    """A feather: half a round bar, lying flat, its end rounded off. In the drawing's (x, h, z)."""
    n = 26
    t = np.linspace(0, math.pi, 13)
    xs = np.linspace(0, 1, n)
    xs = x0 + (x1 - x0) * (1 - np.cos(xs * math.pi)) / 2
    rows = []
    for x in xs:
        k = 1.0
        for e, on in ((x - x0, tip), (x1 - x, x1tip)):
            if on:
                q = min(1, abs(e) / (wide * 0.55))
                k *= math.sqrt(max(0.0, 1 - (1 - q) ** 2))
        k = max(k, 0.03)
        zc = z + lean * (x - x1)
        rows.append(np.stack([np.full(13, x), np.sin(t) * high * k ** 0.6, zc - np.cos(t) * wide / 2 * k], 1))
    return skin(name, rows, mat, ring=False)


BADGE = (832.0, 818.0)  # where the middle of its plate is on the tank
BIG = 0.98  # how large it is: at 1 the plate is 150 mm wide


def badge(tree, side):
    """The badge of the Bullet Standard: a gold plate with the maker's name, on chrome feathers with red between them."""
    k = BIG
    P = np.array([(-75, -1), (-59, 32), (-26, 32), (-15.5, 51), (15.5, 51), (26, 32), (59, 32), (75, -1), (57, -35), (-57, -35)], float)
    made = []
    flip = 1 if side < 0 else -1  # on the far side it is the other way about, but the words are not
    at = lambda p: np.stack([BADGE[0] + p[:, 0] * k, p[:, 1], BADGE[1] + p[:, 2] * k], 1)
    lay = onto(tree, side)

    def done(ob, turn=False):
        remap(ob, lambda p: lay(at(p * [flip if not turn else 1, 1, 1])))
        out(ob)
        made.append(ob)

    # the red ground of it all
    ground = [(-70, 40), (-216, 32.5), (-211, 9), (-164, 7.6), (-162, -6.4), (-152, -7.6), (-149, -19), (-110, -20.5), (-107, -32), (-99, -33.5), (-94, -46), (-66, -47.5), (-60, -59.5), (36, -59.5), (42, -48), (66, -47.5)]
    arc_ = [(66 + 45 * math.sin(a), -2.8 - 44.6 * math.cos(a)) for a in np.linspace(0.1, math.pi - 0.1, 24)]
    ground += arc_ + [(66, 41.5), (48, 42), (45, 57), (-46, 57), (-50, 41)]
    ground = np.array(ground)
    done(sheet("badge ground", evenly(rounded(ground, 2.2, 4), 3.0, True), 2.0, M.red))
    # the feathers
    H = 3.6
    feathers = [(-218, -56, 27.0, 9.4), (-212, -64, 13.6, 9.0), (-165, -70, 0.4, 8.6), (-154, -70, -12.8, 8.6), (-112, -62, -26.0, 8.6), (-100, 62, -41.0, 8.6), (-64, 38, -53.6, 8.6), (-48, 47, 50.6, 8.6), (24, 66, 36.6, 8.0), (-70, -22, 36.8, 7.0)]
    for x0, x1, z, w in feathers:
        done(_bar("feather", x0, x1, z, w, H, M.chrome, True, x1 in (38, 47)))
    # the round end, with its three short bars
    a = np.linspace(-0.12, math.pi + 0.12, 40)
    p = np.stack([66 + 39.6 * np.sin(a), np.full(40, 2.2), -2.2 - 39.0 * np.cos(a)], 1)
    done(tube("rim of the badge", p, np.stack([np.full(40, 4.3), np.full(40, 3.2)], 1), M.chrome, 14, up=(0, 1, 0)))
    for z, x1 in ((17, 93), (-2, 98), (-21, 92)):
        done(_bar("short bar", 70, x1, z, 8.6, H, M.chrome, False, True))
    # the plate
    q = evenly(rounded(P, 3.0, 5), 3.0, True)
    done(sheet("badge plate", q, 6.1, M.badge))
    outer, inner = inset(q, 0.3), inset(q, 4.4)
    ridge = []
    for t in np.linspace(0, math.pi, 9):
        c = (1 - math.cos(t)) / 2
        ridge.append(np.stack([(outer + (inner - outer) * c)[:, 0], np.full(len(q), 6.0 + 2.2 * math.sin(t)), (outer + (inner - outer) * c)[:, 1]], 1))
    done(skin("badge edge", ridge, M.badge))
    # little pyramids all over its ground
    inside = inset(q, 6.0)
    pts = []
    for i, z in enumerate(np.arange(-32, 50, 3.1)):
        for x in np.arange(-72 + (i % 2) * 1.55, 74, 3.1):
            if _in(inside, x, z):
                pts.append((x, z))
    v, f = [], []
    for x, z in pts:
        b = len(v)
        v += [(x - 1.5, 6.15, z), (x, 6.15, z - 1.5), (x + 1.5, 6.15, z), (x, 6.15, z + 1.5), (x, 7.0, z)]
        f += [[b, b + 1, b + 4], [b + 1, b + 2, b + 4], [b + 2, b + 3, b + 4], [b + 3, b, b + 4]]
    done(add("studs", v, f, M.badge, 10))
    # ROYAL ENFIELD, in red with a gold edge, and the little red wheel over it
    for loops in logo.lines(121, (3.6, -2.6)):
        loops = [evenly(np.array(l), 0.8, True).tolist() for l in loops]
        done(drawing("letter", loops, 5.6, 8.8, M.red, 0.3), True)
        for l in loops:
            l = np.array(l)
            done(tube("letter edge", np.stack([l[:, 0], np.full(len(l), 7.0), l[:, 1]], 1), 0.62, M.badge, 6, closed=True), True)
    o = np.array([0, 0, 40.4])
    done(turned("wheel sign", [(6, 6.6), (8.4, 6.6), (8.8, 6.2), (8.8, 0.01)], o, (0, 1, 0), M.red, 32))
    done(turned("wheel rim", soft([(6, 6.4), (9.2, 6.4), (9.8, 7.4), (9.2, 8.2), (6, 8.2)], 0.4, 3), o, (0, 1, 0), M.badge, 40))
    for j in range(6):
        b = j * TAU / 6 + 0.2
        done(tube("wheel spoke", np.array([o + [0, 8.8, 0], o + [math.cos(b) * 6.6, 8.8, math.sin(b) * 6.6]]), 0.6, M.badge, 6))


def _in(line, x, z):
    p, q = line, np.roll(line, -1, 0)
    c = (p[:, 1] <= z) != (q[:, 1] <= z)
    if not c.any():
        return False
    xi = p[c, 0] + (z - p[c, 1]) * (q[c, 0] - p[c, 0]) / (q[c, 1] - p[c, 1])
    return bool((xi > x).sum() % 2)


# ------------------------------------------------------------------ the seat

SEAT_TOP = [(-176, 800), (-172, 834), (-150, 853), (-110, 858), (0, 857), (90, 853), (140, 843), (190, 818), (240, 797), (300, 788), (380, 789), (460, 797), (520, 803), (540, 800), (548, 789)]
SEAT_LOW = [(-176, 800), (-172, 764), (-155, 748), (-100, 744), (-20, 744), (60, 740), (120, 724), (165, 698), (205, 676), (250, 668), (320, 676), (400, 698), (470, 724), (520, 748), (541, 770), (548, 789)]
SEAT_WIDE = [(-176, 0), (-175, 60), (-168, 88), (-145, 104), (-60, 114), (60, 120), (170, 126), (280, 126), (370, 114), (450, 94), (510, 78), (538, 62), (546, 38), (548, 0)]


def seat():
    with part("seat"):
        N, K = 520, 112
        x = np.concatenate([-176 + 40 * (1 - np.cos(np.linspace(0, math.pi / 2, 30))) , np.linspace(-134, 510, N - 60), 548 - 36 * (1 - np.cos(np.linspace(math.pi / 2, 0, 30)))])
        x = np.unique(np.round(x, 3))
        N = len(x)
        x[0] += 0.05
        x[-1] -= 0.05
        f = lambda pts: np.interp(x, *np.array(spline(pts, 40)).T)
        zt, zb, w = f(SEAT_TOP), f(SEAT_LOW), f(SEAT_WIDE)
        a = np.linspace(0, TAU, K, endpoint=False) + TAU / K / 2
        c, s = np.cos(a), np.sin(a)
        zm = zb + 0.5 * (zt - zb)
        h = (zt - zb) / 2
        # a cushion: nearly flat on top, its edges rounded, its sides upright
        ey, ez = np.where(s > 0, 0.42, 0.30), np.where(s > 0, 0.40, 0.42)
        yy = w[:, None] * np.sign(c) * np.abs(c) ** ey
        zz = zm[:, None] + h[:, None] * np.sign(s) * np.abs(s) ** ez
        zz -= np.where(s > 0, 1, 0) * (np.abs(yy) / 126) ** 2 * 5  # a slight crown
        P = np.stack([np.repeat(x[:, None], K, 1), yy, zz], -1)
        # the pleats of the rider's part run over the top and down the sides, those behind only over the top
        dx = np.gradient(P, axis=0)
        da = np.roll(P, -1, 1) - np.roll(P, 1, 1)
        nrm = np.cross(dx, da)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-9)
        nrm *= np.sign((nrm * (P - P.mean(1, keepdims=True))).sum(-1, keepdims=True))
        drop = np.clip((zt[:, None] - P[..., 2]), 0, None)
        q = P[..., 0] + 0.30 * drop + 0.0012 * drop**2
        pitch = 45.0
        ph = np.abs((q - 128) / pitch - np.round((q - 128) / pitch)) * pitch
        groove = -5.2 * np.exp(-((ph / 2.6) ** 2)) + 3.0 * (np.minimum(ph / (pitch / 2), 1) ** 0.7) - 1.4
        seam = SEAM_AT(P[..., 2], zt[:, None])
        front = np.clip((P[..., 0] - seam) / 3, 0, 1) * np.clip((528 - P[..., 0]) / 12, 0, 1)
        top = np.clip((s[None, :] - 0.55) / 0.1, 0, 1) * np.clip((P[..., 0] + 140) / 10, 0, 1) * (1 - np.clip((P[..., 0] - seam) / 3, 0, 1))
        under = np.clip((s[None, :] + 0.93) / 0.12, 0, 1)
        d = groove * np.maximum(front, top * 0.75) * under
        # the seams: round the side panel, and along the lower edge
        d -= 2.4 * np.exp(-(((P[..., 0] - seam) / 2.4) ** 2)) * under
        P = P + nrm * d[..., None]
        body = out(skin("seat", P, M.vinyl, (True, True), sharp=None))
        t = tree_of(body)
        # white thread along the side panel, stitch by stitch
        for sd in (-1, 1):
            line = [(-128, 834), (-60, 839), (20, 838), (84, 833), (118, 818), (138, 792), (150, 762), (163, 730), (178, 704)]
            pts = evenly(spline(line, 20), 9.0)
            on = drape(t, pts, 0.5, sd)
            st = []
            for p, r in zip(on[:-1], on[1:]):
                e = (r - p) * 0.56
                st.append(tube("stitch", np.array([p, p + e]), 0.95, M.stitch, 6))
            join("stitches", st)
            pts = evenly(spline([(x_, z_ + 9) for x_, z_ in SEAT_LOW[3:-3]], 20), 8)
            tube("welt", drape(t, pts, 0.4, sd), 2.1, M.piping, 10)
        # the rail that whoever sits behind holds on to
        half = [(-30, -121, 762), (-112, -120, 763), (-158, -112, 782), (-186, -98, 838), (-176, -78, 900), (-140, -40, 930), (-134, 0, 933)]
        near = spline(half, 12)
        tube("grab rail", np.vstack([near, (near * [1, -1, 1])[::-1][1:]]), 9.4, M.satin, 24)
        for x_ in (-44, -92):
            for sd in (-1, 1):
                bolt((x_, 129 * sd, 762.4), (0, sd, 0), M.zinc, 11, 4, False, dome=True)


def SEAM_AT(z, zt):
    """Where the side panel of the seat ends, at a height."""
    d = np.clip(zt - z, 0, None)
    return np.interp(d, [0, 12, 30, 60, 100, 140], [96, 112, 128, 146, 164, 186])


# ------------------------------------------------------------------ the guards

GUARD = [(0, 0), (20, -1), (36, -4.4), (50, -11), (60, -21.5), (65.6, -35), (68, -52), (68.6, -70), (68.6, -100)]


def _guard(name, centre, R_, a0, a1, deep, line=None):
    """A mudguard: a deep section, swept round the wheel, its corners rounded off and its edge rolled."""
    g = np.array(spline(GUARD, 12))
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))])
    full = np.interp(deep, -g[:, 1], L)
    a = np.radians(np.linspace(a0, a1, int((a1 - a0) * 1.3)))
    d = np.minimum(a - a[0], a[-1] - a) * R_
    rc = 40.0
    q = 1 - np.clip(d / rc, 0, 1)
    ends = full - rc * (1 - np.sqrt(1 - q**2)) * 0.96
    c = np.array([centre[0], 0, centre[1]])

    def at(s, i, lift=0.0):
        s = np.asarray(s, float)
        k = np.abs(s)
        y, r = np.interp(k, L, g[:, 0]), np.interp(k, L, g[:, 1])
        dy, dr = np.interp(k + 0.6, L, g[:, 0]) - np.interp(k - 0.6, L, g[:, 0]), np.interp(k + 0.6, L, g[:, 1]) - np.interp(k - 0.6, L, g[:, 1])
        n = np.hypot(dy, dr)
        ny, nr = -dr / n, dy / n
        sg = np.where(s < 0, -1.0, 1.0)
        y, r = (y + ny * lift) * sg, r + nr * lift
        rr = R_ + r
        return c + np.stack([np.cos(a[i]) * rr, y, np.sin(a[i]) * rr], -1)

    rows = []
    for i in range(len(a)):
        s = np.linspace(-ends[i], ends[i], 61)
        rows.append(np.vstack([at(s, i), at(s[::-1], i, -1.8)]))
    out(skin(name, rows, M.black, sharp=50))
    near = np.array([at(-ends[i], i) for i in range(len(a))])
    far = near * [1, -1, 1]
    edge = np.vstack([near, at(np.linspace(-ends[-1], ends[-1], 40), -1)[1:-1], far[::-1], at(np.linspace(ends[0], -ends[0], 40), 0)[1:-1]])
    tube(name + " edge", evenly(edge, 6, True), 2.7, M.black, 10, closed=True)
    for sd in (-1, 1):
        for lo, wide in line or ():
            idx = [i for i in range(len(a)) if ends[i] > full - lo + 6]
            rows = [at(np.array([full - lo - wide / 2, full - lo, full - lo + wide / 2]) * sd, i, 0.3) for i in idx]
            skin(name + " line", rows, M.gold, ring=False)
    return at, a, full


FRONT = (1370.0, 332.0, 367.0)


def _stay(name, a, b, r=6.0, mat=None, flat=True):
    """A stay: a tube whose ends are pressed flat, with a bolt through each."""
    mat = mat or M.black
    a, b = np.array(a, float), np.array(b, float)
    t = np.array([0, 0.03, 0.055, 0.1, 0.9, 0.945, 0.97, 1.0])
    p = a + (b - a) * t[:, None]
    ra = np.array([r * 1.35, r * 1.4, r * 1.3, r, r, r * 1.3, r * 1.4, r * 1.35])
    rb = np.array([2.2, 2.2, 2.6, r, r, 2.6, 2.2, 2.2])
    tube(name, spline(p, 5), np.stack([np.interp(np.linspace(0, 1, 36), t, ra), np.interp(np.linspace(0, 1, 36), t, rb)], 1), mat, 20, up=(0, 1, 0))
    for e in (a, b):
        s = -1 if e[1] < 0 else 1
        bolt(e + [0, s * 2.2, 0], (0, s, 0), M.zinc, 11, 5, True, dome=True)


def guards():
    with part("guard.front"):
        _guard("front guard", FRONT[:2], FRONT[2], 58, 207, 60, [(17, 2.4)])
        for s in (-1, 1):
            _stay("front stay", (1499, 71 * s, 655), (1392, 112 * s, 352), 6.4, M.chrome)
            _stay("rear stay", (1050, 71 * s, 290), (1303, 112 * s, 304), 5.6, M.chrome)
            _stay("middle stay", (1150, 71 * s, 588), (1262, 112 * s, 397), 5.0, M.chrome)
    with part("guard.rear"):
        _guard("rear guard", (10, 390), 362, 25, 173, 88, [(26, 2.4)])
        for s in (-1, 1):
            _stay("guard stay", (-226, 73 * s, 588), (207, 112 * s, 368), 7.5, M.black)
            bolt((-120, 69 * s, 690), (0, s, 0), M.zinc, 12, 5, True, dome=True)


def number():
    """The plate on the crest of the front guard, along the wheel, as they used to be: UP 14."""
    with part("number plate"):
        mid, r0 = math.radians(76.5), FRONT[2] + 9
        rm, W, H = r0 + 44, 236.0, 88.0
        o = np.array([FRONT[0], 0, FRONT[1]])

        def lay(p, side=-1):
            a = mid + side * p[:, 0] / rm
            r = r0 + p[:, 2]
            return o + np.stack([np.cos(a) * r, side * (1.3 + p[:, 1]), np.sin(a) * r], 1)

        line = evenly(rounded([(-W / 2, 0), (W / 2, 0), (W / 2, H), (-W / 2, H)], 9, 7), 4, True)
        xz = lay(np.stack([line[:, 0], 0 * line[:, 0], line[:, 1]], 1))[:, [0, 2]]
        plate("plate", xz, 1.3, -1.3, M.plate, 0.6)
        font = "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf"
        loops = glyphs("UP 14", font, 1.0)
        pts = np.vstack([np.array(l) for l in loops])
        lo, hi = pts.min(0), pts.max(0)
        k = 60.0 / (hi[1] - lo[1])
        kx = min(k * 1.04, 196.0 / (hi[0] - lo[0]))
        for side in (-1, 1):
            rows = [lay(np.stack([q[:, 0], np.full(len(q), 0.12), q[:, 1]], 1), side) for q in (inset(line, 5.2), inset(line, 8.2))]
            skin("border", np.stack(rows, 1), M.ink, ring=False, loop=True)
            sc = [[((x - (lo[0] + hi[0]) / 2) * kx, (z - lo[1]) * k + 14) for x, z in l] for l in loops]
            ob = drawing("UP 14", sc, 0.0, 0.7, M.ink, 0.2)
            remap(ob, lambda p, side=side: lay(p, side))
        # what it stands on
        for u in (-78, 78):
            a = mid - u / rm
            c = o + np.array([math.cos(a) * (FRONT[2] + 2), 0, math.sin(a) * (FRONT[2] + 2)])
            e = np.array([math.cos(a), 0, math.sin(a)])
            tube("foot", np.array([c, c + e * 12]), 5.0, M.zinc, 16)
            bolt(o + e * (r0 + 7) + [0, -1.3, 0], (0, -1, 0), M.zinc, 8, 3, False, dome=True)


# ------------------------------------------------------------------ the boxes under the seat

BOX = [(97, 526), (106, 560), (138, 583), (212, 611), (288, 636), (320, 639), (343, 621), (354, 575), (354, 500), (345, 446), (318, 409), (282, 397), (250, 411), (180, 460), (116, 500)]


def _winged(at, y, k=1.0):
    """BULLET 350: the winged transfer on the toolbox."""
    lay = lambda p: np.stack([at[0] + p[:, 0] * k, y - p[:, 1], at[1] + p[:, 2] * k], 1)

    def flat(name, pts, h0, h1, mat, bevel=0.25):
        remap(drawing(name, [pts], h0, h1, mat, bevel), lay)

    hexa = [(-14, 19), (0, 25), (14, 19), (33, 12), (33, -10), (14, -17), (0, -23), (-14, -17), (-20, -9), (-20, 12)]
    for x0, x1, z in ((-74, -16, 14.5), (-62, -16, 6.2), (-48, -16, -2.1), (-36, -16, -10.4)):
        flat("wing", [(x0, z + 2.8), (x1, z + 2.8), (x1, z - 2.8), (x0 + 8, z - 2.8)], 0, 1.0, M.badge)
    for x0, x1, z in ((30, 72, -5.8), (30, 60, -13.6)):
        flat("wing", [(x0, z + 2.8), (x1 - 6, z + 2.8), (x1, z - 2.8), (x0, z - 2.8)], 0, 1.0, M.badge)
    flat("shield", hexa, 0, 1.3, M.badge)
    flat("shield ground", [tuple(p) for p in inset(np.array(hexa, float), 2.0)], 1.2, 1.6, M.plate, 0.1)
    font = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"
    for text, h, x, z, wide in (("BULLET", 13.5, -4, 1.5, 66), ("350", 10.5, 9, -14.0, 25)):
        loops = glyphs(text, font, 1.0)
        pts = np.vstack([np.array(l) for l in loops])
        lo, hi = pts.min(0), pts.max(0)
        kz, kx = h / (hi[1] - lo[1]), wide / (hi[0] - lo[0])
        sc = [[((a - (lo[0] + hi[0]) / 2) * kx + x, (b - lo[1]) * kz + z) for a, b in l] for l in loops]
        remap(drawing(text, sc, 1.4, 2.3, M.red, 0.15), lay)


def boxes():
    with part("toolbox"):
        line = evenly(spline(BOX, 14, True), 4, True)
        t = np.linspace(0, math.pi / 2, 9)
        for s in (-1, 1):
            prof = [(3, 40), (0, 43), (0, 99), (1.4, 100), (1.4, 102), (0, 103), (0, 111)]
            prof += [(20 - 20 * math.cos(a), 112 + 20 * math.sin(a)) for a in t[1:]]
            plate("toolbox", line, s * 40, s * 133, M.black, profile=[(d, s * y) for d, y in prof])
            turned("knob", soft([(0, 19), (2, 19), (3.4, 16.4), (10, 15.6), (12, 14), (12, 6), (9.5, 5), (9.5, 0.01)], 1, 3), (300, 131.5 * s, 600), (0, s, 0), M.chrome, 40)
            gold = [(119, 528), (134, 551), (176, 570), (236, 591), (256, 591), (266, 580), (276, 571), (291, 566), (312, 563), (333, 552), (337, 520), (334, 472), (322, 434), (300, 417), (274, 417), (240, 434), (180, 477), (131, 508)]
            g = evenly(spline(gold, 14, True), 4, True)
            rows = [np.stack([q[:, 0], np.full(len(q), s * 132.35), q[:, 1]], 1) for q in (inset(g, -1.2), inset(g, 1.2))]
            skin("gold line", np.stack(rows, 1), M.gold, ring=False, loop=True)
        _winged((226, 511), -132.0)
    with part("battery box"):
        box("battery", (368, -118, 508), (494, 30, 664), M.black, 11, 6)
        box("tray", (346, -96, 470), (500, 60, 509), M.satin, 5)
        box("behind", (352, -34, 480), (500, 70, 690), M.satin, 6)
        box("front of the battery", (488, -108, 520), (497, 24, 646), M.satin, 3)
        box("lid", (364, -121, 648), (498, 34, 672), M.black, 8, 5)
        tube("strap", bend([(431, -118.5, 652), (431, -121.5, 640), (431, -121.5, 520), (431, -117, 508)], [0, 6, 6, 0]), np.array([9.0, 1.8]), M.rubber, 12, up=(0, 1, 0))
        box("airbox", (484, -64, 588), (524, 60, 672), M.satin, 9)


# ------------------------------------------------------------------ the engine


def _rect(x0, x1, y0, y1, r):
    return rounded([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r, 8)


def _fin(name, line, z, thick, mat):
    e = min(1.3, thick * 0.42)
    prof = [(e, z), (e * 0.3, z + e * 0.3), (0, z + e), (0, z + thick - e), (e * 0.3, z + thick - e * 0.3), (e, z + thick)]
    return plate(name, line, z, z + thick, mat, plane="xy", profile=prof, sharp=60)


def _notched(x0, x1, y, r, at, deep, w=6.0):
    """The outline of a fin, with a slot in the near side for the oil pipe."""
    p = [(x0, -y), (at - w, -y), (at - w, -y + deep), (at + w, -y + deep), (at + w, -y), (x1, -y), (x1, y), (x0, y)]
    return bend(p, [r, 3, 3, 3, 3, r, r, r], 7, closed=True)


GEAR = [(380, 374), (391, 406), (411, 434), (440, 451), (480, 459), (524, 458), (556, 445), (573, 418), (575, 356), (568, 298), (550, 271), (500, 260), (442, 255), (416, 271), (398, 309), (383, 346)]
CASE = [(590, 440), (596, 300), (592, 262), (610, 246), (800, 246), (835, 262), (858, 300), (872, 345), (868, 400), (850, 440), (838, 470), (830, 508), (684, 508), (676, 480), (640, 455)]


def gearbox():
    with part("gearbox"):
        c = Cast((362, -134, 240), (590, -34, 474), 1.25)
        line = evenly(spline(GEAR, 12, True), 3, True)
        d = c.shape2(line)
        f = c._slab(d, np.abs(c.y + 84) - 34, 11)
        f = c.join(f, c._slab(d - 2.4, np.abs(c.y + 84) - 5, 1.5), 2)  # the joint of its cover
        # what swells out of the cover
        f = c.join(f, c.rod(493, 295, 23, -128, -80, 5), 16)
        f = c.join(f, c.rod(418, 379, 20.5, -123, -80, 4), 9)
        f = c.join(f, c.rod(506, 352, 27, -122, -80, 5), 12)
        f = c.join(f, c.bar((493, -106, 300), (506, -106, 350), 20), 12)
        f = c.join(f, c.rod(455, 385, 9, -124, -80, 2), 8)
        f = c.cut(f, c.rod(506, 352, 20.5, -140, -119, 1), 1.5)
        f = c.join(f, c.rod(421, 419, 14, -122, -80, 3), 6)
        f = c.join(f, c.slab([(362, 356), (394, 350), (396, 372), (366, 378)], -96, -84, 5), 4)
        body = c.mesh("gearbox cover", f, M.polished)
        t = tree_of(body)
        n = (0, -1, 0)
        put = lambda x, z: drape(t, [(x, z)])[0]
        turned("gear disc", soft([(0, 19), (3, 19), (4.4, 17), (4.4, 5), (3, 4), (3, 0.01)], 0.8, 3), put(506, 352) + [0, 0.5, 0], n, M.chrome, 48)
        bolt(put(418, 379), n, M.zinc, 25, 9, True)
        turned("filler", soft([(0, 13.5), (5, 13.5), (7, 11), (7, 4), (5, 3), (5, 0.01)], 0.8, 3), put(421, 419), n, M.zinc, 32)
        for x, z in ((398, 398), (545, 414), (549, 330), (406, 312), (468, 268), (524, 280), (478, 445)):
            screw(put(x, z), n, M.zinc, 9.5, 3.6, True, M.dark, x * 0.7)
        bolt((534, -86, 457), (0, 0, 1), M.chrome, 12, 6, True, dome=True)
        # the neutral finder: a little curved lever over the disc
        p = put(455, 385) + [0, -2, 0]
        turned("finder boss", soft([(-2, 9), (5, 9), (7, 7), (7, 0.01)], 0.8, 3), p, n, M.chrome, 32)
        q = spline([p + [0, -4, 0], p + [22, -7, 5], p + [44, -8, -2], p + [58, -8, -14]], 10)
        tube("finder", q, np.stack([np.linspace(5.4, 4, len(q)), np.full(len(q), 2.4)], 1), M.chrome, 16, up=(0, 1, 0))
        ball = q[-1]
        turned("finder knob", soft([(-9, 0.01), (-9, 4), (-7, 5.6), (7, 5.6), (9, 4), (9, 0.01)], 0.8, 3), ball, (0.9, 0, -0.45), M.chrome, 24)


def crank():
    with part("crankcase"):
        c = Cast((572, -100, 232), (888, 76, 522), 1.6)
        line = evenly(rounded(CASE, 9, 5), 4, True)
        d = c.shape2(line)
        f = c._slab(d, np.abs(c.y + 8) - 78, 5)
        f = c.join(f, c._slab(d - 6, np.abs(c.y + 6) - 4.5, 1.5), 3)  # where its halves meet
        f = c.join(f, c._slab(d - 3.5, np.abs(c.y + 80) - 5, 1.5), 2)
        for k in range(5):
            z = 250 + k * 11.5
            f = c.join(f, c.block((597, -99, z), (694, -78, z + 4.4), 1.6), 2.5)
        for z in range(5):
            f = c.join(f, c.block((845, -82, 292 + z * 14), (884, 66, 296 + z * 14), 1.6), 2.5)
        f = c.join(f, c.rod(767, 508, 1, 0, 1), 0)
        c.mesh("crankcase", f, M.cast)
        for x, z in ((602, 366), (600, 305), (604, 428), (846, 452), (862, 388)):
            bolt((x, -87.5, z), (0, -1, 0), M.zinc, 11, 6, True)
        turned("drain plug", [(0, 12), (6, 12), (7, 11), (7, 0.01)], (716, -30, 247), (0, 0, -1), M.zinc, 24)
        # the case of the primary chain on the far side
        c = Cast((500, 60, 226), (900, 150, 470), 2.2)
        far = evenly(rounded([(530, 300), (540, 420), (600, 452), (820, 452), (878, 400), (878, 300), (830, 246), (590, 246)], 40, 8), 5, True)
        c.mesh("primary cover", c.slab(far, 66, 142, 20), M.polished)


def timing():
    """The polished cover over the timing gears, with the maker's name on it in red."""
    with part("timing cover"):
        c = Cast((584, -136, 244), (856, -76, 550), 1.0)
        X, Z = c.x, c.z
        bulb = np.hypot(X - 637, Z - 494) - 41.5
        arm = c.shape2([(612, 470), (664, 512), (690, 470), (712, 446), (742, 438), (790, 432), (752, 330), (700, 352), (668, 400), (640, 446)])
        main = np.hypot(X - 763, Z - 376) - 63
        a2 = c.join(c.join(arm, main, 30), bulb, 14)
        band = np.maximum(np.abs(X - 743) - 95, np.abs(Z - 331) - 28)
        base = np.minimum(c.join(a2, band, 8) - 5, np.maximum(np.abs(X - 752) - 62, np.abs(Z - 283) - 26))
        f = c._slab(base, np.abs(c.y + 88) - 7, 1.6)
        # its bodies, each rounder than the last
        f = c.join(f, c._slab(c.join(arm, main, 34) + 3, np.abs(c.y + 90) - 25.5, 19), 7)
        f = c.join(f, c._slab(np.hypot(X - 763, Z - 376) - 58, np.abs(c.y + 90) - 33, 25), 20)
        dome = np.sqrt((X - 637) ** 2 + (Z - 494) ** 2 + ((c.y + 88) * 1.18) ** 2) - 41.5
        f = c.join(f, np.maximum(dome, -(c.y + 80) * -1 - 60), 6)
        f = c.join(f, c.barrel((650, -92, 331), (838, -92, 331), 27.5, 4), 7)
        f = c.join(f, c.barrel((694, -92, 281), (815, -92, 281), 25, 7), 4)
        f = c.join(f, c.barrel((684, -92, 281), (700, -92, 281), 11, 4), 4)
        f = np.maximum(f, c.y + 80)
        body = c.mesh("timing cover", f, M.polished)
        t = tree_of(body)
        put = lambda x, z: drape(t, [(x, z)])[0]
        n = (0, -1, 0)
        for x, z in ((612, 522), (650, 446), (703, 472), (727, 441), (784, 440), (826, 384), (697, 352), (668, 404), (663, 331), (830, 336), (738, 306), (788, 306)):
            screw(put(x, z), n, M.zinc, 10, 4, True, M.dark, x * 1.3)
        bolt(put(754, 333), n, M.zinc, 19, 6, True)
        turned("filter cap", soft([(0, 20), (5, 20), (7, 18), (7, 6), (10, 5), (10, 0.01)], 1, 3), (815, -92, 281), (1, 0, 0), M.zinc, 32)
        bolt((839, -92, 331), (1, 0, 0), M.zinc, 20, 6, True)
        lay = onto(t)
        for loops in logo.lines(82, (764, 383)):
            loops = [evenly(np.array(l), 0.7, True).tolist() for l in loops]
            remap(drawing("letter", loops, -0.3, 1.3, M.red, 0.25), lay)
        # the distributor behind it
        turned("distributor", soft([(-28, 34), (46, 34), (48, 37.5), (54, 37.5), (56, 34.5), (72, 33), (78, 28), (80, 12), (80, 0.01)], 2.5, 4), (676, 0, 518), (0, -1, 0), M.rubber, 72)


def cylinder():
    with part("cylinder"):
        turned("barrel core", [(0, 55), (92, 55)], (767, 0, 500), (0, 0, 1), M.iron, 72)
        box("tunnel", (712, -62, 500), (812, -20, 590), M.iron, 10)
        n = 8
        for k in range(n):
            z = 508 + k * 10.4
            u = k / (n - 1)
            x0, x1, y = 688 - 7 * u, 826 + 46 * u, 72 + 16 * u
            _fin("iron fin", _notched(x0, x1, y, 30, 765, 9), z, 3.4, M.iron)
        box("base", (700, -74, 498), (840, 74, 508), M.iron, 3)
        # the cover over the tappets
        c = Cast((706, -112, 444), (802, -58, 520), 1.0)
        f = c.block((713, -99, 450), (795, -60, 513), 6)
        rib = 2.6 * np.abs(np.sin((c.z - 450) / 6.3 * math.pi)) ** 0.7
        f = f + np.where(c.y < -84, 2.4 - rib, 0.0) * (np.maximum(np.abs(c.x - 754) - 34, np.abs(c.z - 481.5) - 25) < 0)
        f = c.join(f, c.rod(754, 481, 10, -103, -80, 2), 2)
        c.mesh("tappet cover", f, M.iron)
        bolt((754, -102.5, 481), (0, -1, 0), M.chrome, 13, 6, True, dome=True)
    with part("head"):
        core = Cast((660, -74, 578), (890, 74, 690), 2.0)
        f = core.block((690, -58, 584), (850, 58, 672), 12)
        f = core.join(f, core.barrel((640, -30, 626), (700, -20, 626), 24, 2), 8)
        f = core.join(f, core.barrel((840, -30, 640), (872, -44, 626), 28, 2), 8)
        core.mesh("head", f, M.fins)
        n = 9
        for k in range(n):
            z = 591 + k * 9.6
            u = k / (n - 1)
            x0, x1 = 678 - 18 * u, 868 + 18 * u
            y = 90 + 2 * u
            if k < 3:
                _fin("alloy fin", _notched(x0, x1, y, 32, 765, 12 + 8 * k, 6 + 1.5 * k), z, 3.2, M.fins)
            else:
                g = 8 + 1.6 * (k - 3)
                _fin("alloy fin", _rect(x0, 762 - g, -y, y, 24), z, 3.2, M.fins)
                _fin("alloy fin", _rect(766 + g, x1, -y, y, 24), z, 3.2, M.fins)
        for x0, x1 in ((656, 740), (788, 872)):
            c = Cast((x0 - 8, -72, 666), (x1 + 8, 72, 740), 1.5)
            f = c.block((x0, -64, 672), (x1, 64, 731), 14)
            f = c.join(f, c.block((x0 - 4, -68, 684), (x1 + 4, 68, 689), 1.6), 2)
            f = c.join(f, c.rod((x0 + x1) / 2, 704, 13, -70, 70, 3), 6)
            c.mesh("rocker cover", f, M.polished)
            for x in (x0 + 12, x1 - 12):
                bolt((x, -66.5, 697), (0, -1, 0), M.chrome, 9, 5, True, dome=True)
            bolt(((x0 + x1) / 2, -70, 704), (0, -1, 0), M.zinc, 15, 5, True)
        # the oil goes up to the rockers in thin pipes
        y = -101.0
        pipe = lambda pts, r=2.6: tube("oil pipe", spline(pts, 12), r, M.chrome, 12)
        pipe([(765, y, 548), (766, y, 534), (780, y - 3, 522), (806, y - 5, 512), (822, y - 5, 494), (824, y - 3, 444), (829, y, 388), (841, y + 3, 330), (835, y + 5, 298), (819, y + 8, 290)])
        pipe([(765, y, 566), (763, y, 602), (758, y, 632), (742, y + 2, 654), (718, y + 6, 664), (700, y + 22, 668)])
        pipe([(765, y, 566), (767, y, 602), (773, y, 634), (790, y + 2, 656), (812, y + 6, 666), (828, y + 22, 670)])
        turned("union", soft([(-12, 3), (-9, 5.4), (6, 5.4), (10, 4.4), (14, 3)], 1, 3), (765, y, 556), (0, 0, 1), M.chrome, 20)
        for x in (700, 828):
            bolt((x, -84, 669), (0, -1, 0), M.chrome, 11, 5, False, dome=True)


def carburettor():
    with part("carburettor"):
        y = -34.0
        c = Cast((506, y - 46, 552), (606, y + 40, 716), 1.25)
        f = c.barrel((516, y, 628), (592, y, 628), 21, 2)
        f = c.join(f, c.post(553, y, 19.5, 604, 690, 2), 6)
        f = c.join(f, c.post(553, y, 22, 680, 688, 1.5), 2)
        f = c.join(f, c.block((527, y - 25, 600), (579, y + 25, 607), 2), 3)
        f = c.join(f, c.block((523, y - 28, 594), (583, y + 28, 600), 2), 2)
        f = c.join(f, c.bar((553, y, 592), (553, y, 580), 23, 17), 5)
        f = c.join(f, c.post(553, y, 8, 560, 580, 2), 4)
        f = c.join(f, c.rod(538, 640, 7, y - 30, y, 2), 5)
        f = c.join(f, c.rod(571, 640, 6, y - 28, y, 2), 5)
        f = c.join(f, c.rod(556, 660, 8, y - 27, y, 2), 5)
        c.mesh("carburettor", f, M.cast)
        turned("top", soft([(0, 20), (0, 22.5), (12, 22.5), (15, 20), (17, 10), (22, 5), (30, 4), (30, 0.01)], 1.2, 3), (553, y, 689), (0, 0, 1), M.rubber, 40)
        for x, z, m in ((538, 640, M.chrome), (571, 640, M.zinc), (556, 660, M.zinc)):
            screw((x, y - 29, z), (0, -1, 0), m, 8, 4, True, M.dark, x)
        bolt((553, y, 560), (0, 0, -1), M.zinc, 11, 6, False)
        for x in (529, 577):
            screw((x, y - 28, 597), (0, -1, 0), M.zinc, 5, 2, False)
        # the rubbers before and behind it, with their clips
        hose = [(588, 23), (592, 24.5), (612, 24.5), (618, 22.5), (636, 22.5), (640, 25), (660, 25)]
        turned("manifold", [(x - 588, r) for x, r in hose], (588, y, 628), (1, 0, 0), M.rubber, 48)
        for x in (598, 646):
            turned("clip", soft([(0, 25), (0, 26.2), (9, 26.2), (9, 25)], 0.4, 2), (x, y, 628), (1, 0, 0), M.zinc, 48)
            box("clip screw", (x, y - 31, 622), (x + 9, y - 22, 632), M.zinc, 1.5)
        x = np.linspace(0, 34, 60)
        turned("air hose", np.stack([x, 25 + 1.8 * np.sin(x / 34 * TAU * 4)], 1), (484, y, 628), (1, 0, 0), M.rubber, 48)
        turned("clip", soft([(0, 25), (0, 26.6), (8, 26.6), (8, 25)], 0.4, 2), (510, y, 628), (1, 0, 0), M.zinc, 48)
        # the petrol runs down in a clear amber hose
        tube("fuel hose", spline([(604, -63, 692), (606, -66, 672), (598, -68, 655), (584, -62, 644), (574, -52, 641)], 12), 3.6, M.hose, 14)
        tube("overflow", spline([(556, y - 6, 560), (560, y - 14, 540), (588, -60, 528), (640, -66, 530), (668, -58, 552), (672, -40, 590)], 14), 2.4, M.hose, 12)


def horn():
    with part("horn"):
        o, w = np.array([905.0, -56, 404]), np.array([0.93, -0.36, 0.02])
        turned("horn", soft([(-26, 0.01), (-26, 16), (-14, 20), (-10, 38), (0, 43), (5, 43), (8, 40), (8, 34)], 2, 4), o, w, M.black, 64)
        turned("horn rim", soft([(4, 44), (9, 44), (11, 41), (11, 35), (9, 34)], 1.2, 3), o, w, M.chrome, 64)
        for r in (30, 24, 18, 12):
            turned("grille", soft([(9, r - 1.6), (10.4, r), (9, r + 1.6)], 0.5, 2), o, w, M.chrome, 48)
        turned("horn cap", [(8, 9), (11, 8), (12, 4), (12.2, 0.01)], o, w, M.chrome, 32)
        turned("horn back", [(8, 34), (8, 0.01)], o, w, M.dark, 32)
        _rod("horn bracket", (880, -46, 404), (872, -20, 440), 5, M.black)


# ------------------------------------------------------------------ exhaust


def exhaust():
    with part("exhaust"):
        path = [(866, -46, 622), (905, -55, 634), (972, -85, 620), (1010, -105, 571), (1023, -118, 506), (1011, -126, 430), (975, -132, 352), (914, -136, 286), (838, -140, 236), (761, -143, 210), (637, -148, 203), (416, -156, 214), (250, -163, 240)]
        p = evenly(spline(path, 16), 6)
        tube("exhaust pipe", p, 20.5, M.chrome, 56, caps=False)
        d = p[1] - p[0]
        turned("exhaust flange", soft([(-6, 21), (-6, 31), (-2, 33), (6, 33), (9, 30), (9, 21)], 1.5, 4), p[1], d, M.chrome, 64)
        a, b = np.array([250.0, -163, 240]), np.array([-330.0, -170, 298])
        L = np.linalg.norm(b - a)
        w = (b - a) / L
        prof = [(-10, 21), (-8, 23), (0, 23.6), (12, 23.6), (24, 24.5), (44, 29.5), (64, 36.5), (84, 41), (104, 42.6), (140, 43), (372, 43), (392, 42), (406, 38), (418, 30), (426, 24), (434, 21.8), (440, 21.6), (L - 2, 21.6), (L, 21.2), (L, 19.6), (L - 3, 19.4), (L - 120, 19.4)]
        turned("silencer", spline(prof, 6), a, w, M.chrome, 96, sharp=60)
        turned("silencer end", [(L - 120, 19.4), (L - 121, 0.01)], a, w, M.dark, 32)
        for t in (112, 366):
            turned("seam", soft([(t - 2, 42), (t - 1.4, 43.9), (t + 1.4, 43.9), (t + 2, 42)], 0.6, 3), a, w, M.chrome, 96)
        o = a + w * 6
        turned("clamp", soft([(-7, 23), (-7, 26), (7, 26), (7, 23)], 1.0, 3), o, w, M.chrome, 64)
        bolt(o + [0, -10, -27], (0, -0.4, -1), M.zinc, 11, 6, True)
        _rod("hanger", a + w * 96 + [0, 24, 30], (150, -118, 318), 6, M.satin)


# ------------------------------------------------------------------ what it is sprung with


def shocks():
    with part("shocks"):
        for s in (-1, 1):
            a, b = np.array([95.0, 125 * s, 648]), np.array([5.0, 125 * s, 370])
            L = np.linalg.norm(b - a)
            w = (b - a) / L
            for e, r in ((a, 15), (b, 14)):
                c = Cast(e - 30, e + 30, 1.25)
                c.mesh("shock eye", c.join(c.barrel(e - [0, 13, 0], e + [0, 13, 0], r, 2), c.bar(e, e + (w if e is a else -w) * 26, 9), 8), M.black)
                bolt(e + [0, 13 * s, 0], (0, s, 0), M.chrome, 15, 7, True, dome=True)
            turned("shroud", soft([(20, 9), (22, 26), (27, 30.4), (36, 31), (128, 31), (130, 30.4), (130, 28)], 2, 5), a, w, M.chrome, 72)
            turned("shroud inside", [(128, 28), (60, 28), (60, 0.01)], a, w, M.dark, 40)
            turned("damper", [(60, 15.5), (244, 15.5)], a, w, M.black, 40)
            coil("spring", a + w * 112, a + w * 240, 24, 4.6, 8, M.chrome, 14)
            turned("spring seat", soft([(238, 15), (238, 27), (240, 29.6), (246, 29.6), (250, 25), (258, 18), (272, 14)], 1.5, 4), a, w, M.black, 56)


def frame():
    with part("frame"):
        _rod("down tube", (1036, 0, 800), (882, 0, 322), 17.5, M.black, 40)
        _rod("top tube", (1028, 0, 850), (560, 0, 772), 17, M.black, 32)
        _rod("seat tube", (520, 0, 772), (404, 0, 330), 16, M.black, 32)
        # the steering head behind the lamp's housing
        turned("steering head", soft([(480, 26), (480, 31), (492, 31), (494, 27.5), (690, 27.5), (692, 31), (704, 31), (704, 26)], 1.4, 3), leg(0, 0, -60), UP, M.black, 56)
        for s in (-1, 1):
            neck = rounded([(948, 742), (978, 880), (1024, 908), (1052, 890), (1062, 812), (1036, 736), (990, 726)], 12, 6)
            plate("neck", neck, 16 * s, 27 * s, M.black, 4)
            bolt((1022, 27 * s, 858), (0, s, 0), M.zinc, 16, 6, True)
            # what the seat rests on, and the rails that run down from it
            rail = bend([(556, 54 * s, 742), (430, 78 * s, 700), (330, 92 * s, 664), (225, 100 * s, 636), (112, 104 * s, 650), (84, 104 * s, 654)], [0, 90, 120, 120, 20, 0], 8)
            tube("seat rail", rail, 12.5, M.black, 24)
            low = bend([(80, 96 * s, 640), (72, 97 * s, 560), (110, 92 * s, 470), (300, 78 * s, 372), (470, 74 * s, 246)], [0, 60, 90, 200, 0], 10)
            tube("lower rail", low, 12.5, M.black, 24)
            plate("shock mount", rounded([(70, 628), (76, 668), (108, 672), (150, 648), (140, 622)], 9, 5), 98 * s, 106 * s, M.black, 2)
            rear = rounded([(388, 470), (420, 500), (505, 514), (604, 520), (612, 470), (604, 300), (566, 238), (470, 236), (398, 262), (356, 318), (344, 372), (366, 430)], 10, 5)
            plate("gearbox plate", rear, 60 * s, 70 * s, M.satin, 1.5)
            bolt((500, 70 * s, 498), (0, s, 0), M.chrome, 17, 8, True, dome=True)
            bolt((470, 87 * s, 246), (0, s, 0), M.zinc, 15, 7, True)
            front = rounded([(846, 424), (872, 446), (908, 436), (930, 336), (896, 246), (846, 252), (832, 300)], 9, 5)
            plate("engine plate", front, 58 * s, 65 * s, M.satin, 1.5)
            for x, z in ((900, 404), (906, 330), (878, 268)):
                bolt((x, 65 * s, z), (0, s, 0), M.zinc, 13, 6, True)
            _rod("side stay", (1000, 24 * s, 738), (872, 40 * s, 440), 9, M.black)
        # the swinging arm
        tube("pivot", np.array([(368, -92, 368), (368, 92, 368)]), 22, M.black, 40)
        for s in (-1, 1):
            tube("swinging arm", np.array([(368, 86 * s, 368), (200, 92 * s, 352), (30, 92 * s, 334)]), 17, M.black, 32)
            bolt((368, 92 * s, 368), (0, s, 0), M.zinc, 24, 8, True)
            end = rounded([(-34, 314), (-34, 346), (50, 356), (60, 352), (60, 318), (40, 312)], 8, 5)
            plate("arm end", end, 86 * s, 98 * s, M.black, 2)
            turned("snail", soft([(0, 26), (4, 26), (5, 24), (5, 0.01)], 0.8, 3), (0, 98 * s, 330), (0, s, 0), M.zinc, 40)
            bolt((0, 103 * s, 330), (0, s, 0), M.zinc, 27, 11, True)
        # the pillion's feet
        for s in (-1, 1):
            _rod("peg arm", (150, 98 * s, 300), (205, 98 * s, 352), 9, M.black)
            c = Cast((120, (150 if s > 0 else 170) * s - 40, 270), (180, (150 if s > 0 else 170) * s + 40, 330), 1.5)
            y = 158 * s
            c.mesh("peg knuckle", c.join(c.barrel((148, 98 * s, 299), (148, y, 299), 9, 2), c.block((136, y - 11, 288), (160, y + 11, 316), 3), 5), M.black)
            pz = np.linspace(0, 100, 70)
            r = 13.4 + 1.3 * np.clip(np.sin(pz * TAU / 6.2) * 2, -1, 1) * (pz > 5) * (pz < 93)
            r[0], r[-1] = 9, 9
            turned("pillion rubber", np.stack([pz, r], 1), (146, y, 314), (-0.11, 0, 1), M.rubber, 40, caps=True)


def controls():
    with part("kick starter"):
        c = Cast((410, -176, 268), (520, -116, 492), 1.25)
        top, low = np.array([432.0, -156, 464]), np.array([493.0, -140, 295])
        f = c.join(c.rod(493, 295, 15.5, -149, -127, 3), c.bar(low + [0, 2, 0], top + [2, 0, -6], 8.6, 6.6), 12)
        f = c.join(f, c.ball(*top, 13.5), 10)
        f = c.join(f, c.barrel(top + [0, -13, 0], top + [0, 13, 0], 11.5, 3), 4)
        c.mesh("kick lever", f, M.polished)
        bolt((493, -149, 295), (0, -1, 0), M.zinc, 13, 3, True)
        d = np.array([0.88, 0.16, 0.36])
        d /= np.linalg.norm(d)
        t = np.linspace(0, 62, 64)
        r = 11.6 + 1.0 * np.clip(np.sin(t * TAU / 5.4) * 2, -1, 1) * (t > 4) * (t < 57)
        r[0], r[-1] = 8, 8
        _rod("kick pin", top, top + d * 20, 6.5, M.polished)
        turned("kick rubber", np.stack([t, r], 1), top + d * 13, d, M.rubber, 36, caps=True)
    with part("gear lever"):
        o = np.array([506.0, -124, 352])
        turned("lever boss", soft([(-2, 11.5), (12, 11.5), (14, 10), (14, 0.01)], 1, 3), o, (0, -1, 0), M.chrome, 32)
        q = bend([o + [0, -8, 0], o + [30, -16, -14], (640, -158, 312), (696, -164, 296)], [0, 30, 60, 0], 9)
        tube("gear lever", q, 6.2, M.chrome, 20)
        t = np.linspace(0, 52, 60)
        r = 9.4 + 0.9 * np.clip(np.sin(t * TAU / 5.2) * 2, -1, 1) * (t > 3) * (t < 48)
        r[0], r[-1] = 6, 6
        turned("gear rubber", np.stack([t, r], 1), q[-1] + [-1, 4, 0], (0, -1, 0), M.rubber, 32, caps=True)
    with part("footrests"):
        for s in (-1, 1):
            _rod("footrest bar", (606, 60 * s, 250), (606, 168 * s, 256), 10, M.black)
            t = np.linspace(0, 104, 120)
            r = 22.0 + 1.0 * np.clip(np.sin(t * TAU / 5.8) * 2, -1, 1) * (t > 4) * (t < 90)
            r = np.where(t > 92, 24.4, r)
            r[0], r[-1], r[-2] = 14, 21, 23.6
            turned("footrest rubber", np.stack([t, r], 1), (606, 160 * s, 256), (0, s, 0.02), M.rubber, 48, caps=True)
        # the brake pedal is on the other side
        q = bend([(600, 128, 236), (690, 150, 226), (780, 160, 262)], [0, 60, 0], 8)
        tube("brake pedal", q, 7, M.chrome, 20)
        box("brake pad", (764, 140, 264), (806, 196, 276), M.rubber, 4)


def chain():
    """The roller chain and its two sprockets, on the far side."""
    with part("chain"):
        y0 = 64.0
        a, ra = np.array([0.0, 330.0]), 85.0
        b, rb = np.array([470.0, 330.0]), 40.0
        L = np.linalg.norm(b - a)
        off = math.asin((ra - rb) / L)
        up, dn = math.pi / 2 - off, -(math.pi / 2 - off)
        arc_a = [a + ra * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(up, up + 2 * (math.pi - up), 60)]
        arc_b = [b + rb * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(dn, up, 40)]
        line = np.vstack([arc_a, arc_b])
        n = int(round(np.linalg.norm(np.diff(np.vstack([line, line[:1]]), axis=0), axis=1).sum() / 15.875 / 2)) * 2
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([line, line[:1]]), axis=0), axis=1))])
        pins = evenly(line, d[-1] / n, True)[:n]
        k = 7
        links, rollers = [], []
        for i in range(len(pins)):
            p, q = pins[i], pins[(i + 1) % len(pins)]
            u = (q - p) / np.linalg.norm(q - p)
            v = np.array([-u[1], u[0]])
            t = np.linspace(-math.pi / 2, math.pi / 2, k)
            out_ = [q + 6.6 * (np.cos(x) * u + np.sin(x) * v) for x in t] + [(p + q) / 2 + 4.6 * v] + [p + 6.6 * (-np.cos(x) * u - np.sin(x) * v) for x in t] + [(p + q) / 2 - 4.6 * v]
            for y in ((7.6, 9.2) if i % 2 else (5.2, 6.8)):
                for s in (-1, 1):
                    links.append(plate("link", np.array(out_), y0 + s * (y - 1.4), y0 + s * y, M.zinc, 0.4, k=2))
                break
            rollers.append(turned("roller", [(-10, 0.01), (-10, 2.4), (-5, 2.4), (-5, 5), (5, 5), (5, 2.4), (10, 2.4), (10, 0.01)], (p[0], y0, p[1]), (0, 1, 0), M.zinc, 12))
        join("chain links", links)
        join("chain rollers", rollers)
        n = 18
        t = np.arange(n * 8) * TAU / (n * 8)
        r = 37 + 3.6 * np.clip(np.cos(t * n) * 1.6, -1, 1)
        plate("engine sprocket", np.stack([470 + np.cos(t) * r, 330 + np.sin(t) * r], 1), y0 - 2.6, y0 + 2.6, M.zinc, 0.6)
        guard = np.array([(-96, 352), (-80, 398), (-40, 432), (30, 440), (420, 396), (420, 380), (40, 420), (-34, 414), (-66, 388), (-80, 350)], float)
        plate("chain guard", rounded(guard, 6, 4), y0 - 16, y0 + 18, M.black, 5)


def tail():
    with part("tail lamp"):
        o, w = np.array([-196.0, 0, 676]), np.array([-1, 0, 0.02])
        turned("lamp body", soft([(0, 20), (10, 27), (30, 28.5), (150, 29.5), (156, 29.5)], 3, 4), o, w, M.black, 64)
        turned("lamp ring", soft([(154, 28), (154, 32), (157, 33.4), (164, 33.4), (167, 31.4), (167, 28)], 1, 3), o, w, M.chrome, 64)
        turned("tail lens", soft([(162, 0.01), (162, 29.5), (184, 29), (193, 25), (197, 14), (198, 0.01)], [0, 1, 4, 6, 6, 0], 4), o, w, M.ruby, 64)
        turned("tail bulb", [(160, 0.01), (160, 9), (176, 8), (182, 4), (183, 0.01)], o, w, M.tail, 24)
        # the plate behind
        c, u, n = np.array([-392.0, 0, 566]), np.array([0.30, 0, 1.0]), np.array([-1.0, 0, 0.30])
        u, n = u / np.linalg.norm(u), n / np.linalg.norm(n)
        line = _rect(-100, 100, -62, 62, 8)
        plate("rear plate", line, 0, 2.6, M.plate, 0.6, plane=(c, np.array([0, 1.0, 0]), u, n))
        plate("plate back", _rect(-104, 104, -66, 66, 9), -3, 0, M.dark, 0.8, plane=(c, np.array([0, 1.0, 0]), u, n))
        font = "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf"
        loops = glyphs("UP 14", font, 1.0)
        pts = np.vstack([np.array(l) for l in loops])
        lo, hi = pts.min(0), pts.max(0)
        k = 170 / (hi[0] - lo[0])
        sc = [[((x - (lo[0] + hi[0]) / 2) * k, (z - (lo[1] + hi[1]) / 2) * k) for x, z in l] for l in loops]
        remap(drawing("UP 14", sc, 0.0, 0.7, M.ink, 0.2), lambda p: c + n * (2.6 + p[:, 1:2]) + np.array([0, -1.0, 0]) * p[:, :1] + u * p[:, 2:3])
        for s in (-1, 1):
            q = bend([(-250, 30 * s, 650), (-318, 34 * s, 628), (-372, 34 * s, 620), (-384, 34 * s, 590)], [0, 20, 14, 0], 6)
            tube("plate bracket", q, np.array([9.0, 2.0]), M.black, 12, up=(0, 1, 0))
        # what it is all bolted to
        c = Cast((-300, -50, 600), (-170, 50, 730), 2.0)
        f = c.block((-262, -34, 632), (-196, 34, 702), 12)
        c.mesh("lamp mount", f, M.black)


def stand():
    """What it stands on: it hangs on a pivot under the gearbox and folds back."""
    with part("stand"):
        p = np.array([486.0, 0, 250])
        tube("stand tube", np.array([p + [0, -84, 0], p + [0, 84, 0]]), 13, M.black, 32)
        for s in (-1, 1):
            foot = p + [-30, 122 * s, -243]
            line = bend([p + [0, 74 * s, -4], p + [-7, 90 * s, -78], foot + [0, 0, 6]], [0, 90, 0], 9)
            tube("stand leg", line, np.linspace(14.5, 12.5, len(line)), M.black, 28)
            # its foot is a piece of tube, rolled like a runner
            q = spline([foot + [-34, 0, 9], foot + [-24, 0, 1], foot + [0, 0, -2], foot + [22, 0, 1], foot + [31, 0, 10]], 8)
            tube("stand foot", q, np.stack([np.full(len(q), 15.0), np.full(len(q), 5.5)], 1), M.black, 20, up=(0, 1, 0))
            turned("stand pivot", soft([(-4, 19), (8, 19), (10, 17), (10, 0.01)], 1, 3), p + [0, 82 * s, 0], (0, s, 0), M.black, 32)
            bolt(p + [0, 92 * s, 0], (0, s, 0), M.zinc, 15, 6, True)
        _rod("stand bar", p + [-13, -101, -124], p + [-13, 101, -124], 10, M.black)
        q = bend([p + [-16, -106, -146], p + [-34, -138, -168], p + [-78, -150, -164]], [0, 26, 0], 8)
        tube("stand tang", q, np.linspace(9, 8, len(q)), M.black, 18)
        coil("stand spring", p + [-6, -58, -96], p + [-96, -58, 6], 6.5, 1.5, 15, M.zinc, 8)


ALL = "wheels,fork,nacelle,bars,tank,seat,guards,number,boxes,gearbox,crank,timing,cylinder,carburettor,horn,exhaust,shocks,frame,controls,chain,tail,stand"
