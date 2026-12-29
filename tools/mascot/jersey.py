"""What is printed on the jersey, unrolled: from the middle of the back over its left side, the front and its right side to
the middle of the back again. (The front is in the middle of the picture, and nothing of it lies on the seam.)"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import mascot
from shape import outline

RED, BLACK, WHITE = (186, 8, 34), (20, 18, 24), (250, 247, 240)

# block letters, each on a cell 1 wide and 1.4 tall, as the lines that a broad pen would take
BLOCK = {
    "2": [[(0, 0.24), (0, 0.16), (0.16, 0), (0.84, 0), (1, 0.16), (1, 0.54), (0.84, 0.7), (0.16, 0.7), (0, 0.86), (0, 1.4), (1, 1.4)]],
    "3": [[(0, 0.22), (0, 0.16), (0.16, 0), (0.84, 0), (1, 0.16), (1, 0.56), (0.86, 0.7), (1, 0.84), (1, 1.24), (0.84, 1.4), (0.16, 1.4), (0, 1.24), (0, 1.18)], [(0.4, 0.7), (0.86, 0.7)]],
    "A": [[(0, 1.4), (0, 0.2), (0.2, 0), (0.8, 0), (1, 0.2), (1, 1.4)], [(0, 0.82), (1, 0.82)]],
    "B": [[(0, 0.7), (0, 0), (0.82, 0), (1, 0.16), (1, 0.54), (0.84, 0.7), (1, 0.86), (1, 1.24), (0.82, 1.4), (0, 1.4), (0, 0.7), (0.84, 0.7)]],
    "E": [[(1, 0), (0, 0), (0, 1.4), (1, 1.4)], [(0, 0.7), (0.8, 0.7)]],
    "L": [[(0, 0), (0, 1.4), (1, 1.4)]],
    "N": [[(0, 1.4), (0, 0), (1, 1.4), (1, 0)]],
    "S": [[(1, 0), (0.16, 0), (0, 0.16), (0, 0.54), (0.16, 0.7), (0.84, 0.7), (1, 0.86), (1, 1.24), (0.84, 1.4), (0, 1.4)]],
    "U": [[(0, 0), (0, 1.22), (0.18, 1.4), (0.82, 1.4), (1, 1.22), (1, 0)]],
    "X": [[(0, 0), (1, 1.4)], [(1, 0), (0, 1.4)]],
}


def stroke(g, line, width, colour):
    """a line with square ends and sharp corners"""
    p = [np.array(q, float) for q in line]
    h = width / 2
    for i, (a, b) in enumerate(zip(p, p[1:])):
        d = (b - a) / np.linalg.norm(b - a)
        n = np.array([-d[1], d[0]]) * h
        a2 = a - d * h if i == 0 else a
        b2 = b + d * h if i == len(p) - 2 else b
        g.polygon([tuple(a2 + n), tuple(b2 + n), tuple(b2 - n), tuple(a2 - n)], fill=colour)
    for a, b, c in zip(p, p[1:], p[2:]):
        d, e = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n, m = np.array([-d[1], d[0]]), np.array([-e[1], e[0]])
        s = -1 if d[0] * e[1] - d[1] * e[0] > 0 else 1
        t = n + m
        k = t @ n
        t = t / k if k > 0.35 else t / np.linalg.norm(t)
        g.polygon([tuple(b), tuple(b + n * h * s), tuple(b + t * h * s), tuple(b + m * h * s)], fill=colour)


def word(g, text, x, y, w, h, pen, gap, edge, fill, rim, arch=0.0):
    """A word, centred on x with its top at y: `pen` is the stroke, `edge` the line round it, `arch` how far its middle rises."""
    step = w + pen + gap
    start = x - (len(text) - 1) * step / 2
    for colour, width in ((rim, pen + edge * 2), (fill, pen)):
        for i, ch in enumerate(text):
            t = (i / (len(text) - 1)) * 2 - 1 if len(text) > 1 else 0
            left, top = start + i * step - w / 2, y + pen / 2 + arch * t * t
            for line in BLOCK[ch]:
                stroke(g, [(left + u * w, top + v / 1.4 * h) for u, v in line], width, colour)


def draw(wide=2048):
    """The picture. It is drawn four times as large, and made smaller."""
    _, _, round_ = outline(mascot.BODY[0], mascot.BODY[2], mascot.ROUND)
    tall = mascot.NECK - mascot.HEM
    K = 4
    W = wide * K
    U = W / round_  # pixels to a unit
    H = int(round(tall * U / K / 4)) * 4 * K
    im = Image.new("RGB", (W, H), RED)
    g = ImageDraw.Draw(im)
    y = lambda h: H - (h - mascot.HEM) / tall * H
    front, back = W / 2, 0
    # the arms come through in the middle of its sides, with a trim round them that goes with the hole
    cy, cz, a, b = mascot.ARMHOLE
    quarter = W / 4
    side = (mascot.BODY[0] / 2 + mascot.BODY[2] / 2 - 0.43 * mascot.ROUND) * U
    for x in (front + side, front - side):
        for colour, more in ((WHITE, 0.120), (BLACK, 0.092), (WHITE, 0.040)):
            g.ellipse([x - (a + more) * U, y(cy + b + more), x + (a + more) * U, y(cy - b - more)], fill=colour)
        # down its sides a black panel between white lines
        for colour, half in ((WHITE, 0.135), (BLACK, 0.105)):
            g.rectangle([x - half * U, y(cy - b - 0.05), x + half * U, H], fill=colour)
    # the front: low enough to be seen under the stole, and a little to the side of the end of that
    c = front - 0.13 * U
    word(g, "BULLS", c, y(1.165), 0.112 * U, 0.130 * U, 0.038 * U, 0.036 * U, 0.015 * U, WHITE, BLACK, 0.018 * U)
    word(g, "23", c, y(0.955), 0.205 * U, 0.300 * U, 0.080 * U, 0.075 * U, 0.022 * U, WHITE, BLACK)
    for x in (0, W):
        word(g, "SAXENA", x, y(1.225), 0.108 * U, 0.125 * U, 0.036 * U, 0.036 * U, 0.013 * U, WHITE, BLACK, 0.018 * U)
        word(g, "23", x, y(1.015), 0.220 * U, 0.330 * U, 0.084 * U, 0.078 * U, 0.022 * U, WHITE, BLACK)
    # the band at the neck, which the stole hides at Christmas
    top = mascot.NECK
    for colour, t in ((WHITE, 0.108), (BLACK, 0.084), (WHITE, 0.030)):
        g.rectangle([0, 0, W, y(top - t)], fill=colour)
    for colour, h, t in ((WHITE, 0.517, 0.024), (BLACK, 0.493, 0.022), (WHITE, 0.471, 0.024)):
        g.rectangle([0, y(h), W, y(h - t)], fill=colour)
    return im.resize((W // K, H // K), Image.LANCZOS)


if __name__ == "__main__":
    import sys

    im = draw(1600)
    im.save(sys.argv[1], quality=88, method=6)
    print("the print: %d by %d" % im.size)
