"""What the page draws by itself, and therefore has to know: where the spokes are."""
import math

EYE = (1650.0, -4300.0, 1560.0)
#: for each wheel: where its axle is, and the radius and half the breadth of the circle that its spokes start from
HUBS = [(0.0, 98.0, 42.0), (1370.0, 105.0, 43.0)]


def seen(x, y, z):
    """Where something is in the picture, in millimetres on the plane through the wheels."""
    k = -EYE[1] / (y - EYE[1])
    return EYE[0] + (x - EYE[0]) * k, EYE[2] + (z - EYE[2]) * k


def spoke(wheel, side, j, turn):
    """The two ends of a spoke in the picture; `side` is -1 for the near ones."""
    cx, r, y = HUBS[wheel]
    a = math.radians(18 * j + (9 if side > 0 else 0)) + turn
    b = a + math.radians(36 if j % 2 == 0 else -36)
    h = side * (y + (2.6 if j % 2 == 0 else -2.6))
    p = seen(cx + math.cos(a) * r, h, 330 + math.sin(a) * r)
    q = seen(cx + math.cos(b) * 229.5, side * 6.5, 330 + math.sin(b) * 229.5)
    return p, q
