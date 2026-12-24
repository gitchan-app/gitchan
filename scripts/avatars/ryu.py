"""Ryu, a young dragon in a bomber jacket."""

import numpy as np

from body import *  # noqa: F403

RED = "#c9384a"
ORANGE = "#ff9a3d"
WHITE = "#fbfaf7"
BLACK = "#3b3d4a"
LINE = "#1f1c28"
STYLE.update({"eye": 0.88, "lash": 0.72, "brow": 1.7})

TAIL = [(0, 0.46, -0.08), (-0.07, 0.4, -0.16), (-0.165, 0.36, -0.2), (-0.245, 0.4, -0.19),
        (-0.295, 0.47, -0.17), (-0.3, 0.55, -0.155), (-0.27, 0.62, -0.15)]
SPRINGS["tail"] = chain("tail", "hips", TAIL)


def paint_jacket(draw, k, image):
    h = image.size[1]

    def shape(points, color, back=False):
        draw.polygon([cloth_at(h, x, y, back) for x, y in points], fill=color)

    def line(points, color, width):
        draw.line([cloth_at(h, x, y) for x, y in points], fill=color, width=int(width * h),
                  joint="curve")

    # White shirt showing in the open front
    shape([(-0.045, 0.9), (0.045, 0.9), (0.024, 0.62), (0.03, 0.4), (-0.03, 0.4), (-0.024, 0.62)],
          WHITE)
    for s in (-1, 1):
        edge = [(s * 0.045, 0.9), (s * 0.024, 0.62), (s * 0.03, 0.4)]
        line(edge, ORANGE, 0.014)
        line([(s * 0.05, 0.545), (s * 0.078, 0.575)], ORANGE, 0.011)
    # Merge mark on the chest
    a, b, c = (0.043, 0.727), (0.043, 0.675), (0.062, 0.688)
    line([a, b], WHITE, 0.008)
    line([a, (0.046, 0.703), c], WHITE, 0.008)
    for point, color in ((a, ORANGE), (b, ORANGE), (c, "#a371f7")):
        x, y = cloth_at(h, *point)
        r = h * 0.0125
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)
    # Flame on the back
    flame = spline([(0, 0.76), (0.03, 0.7), (0.044, 0.645), (0.026, 0.6), (0, 0.59), (-0.026, 0.6),
                    (-0.044, 0.645), (-0.024, 0.675), (-0.012, 0.715), (0, 0.76)], 60)
    shape([tuple(p) for p in flame], ORANGE, True)
    shape([tuple(p * [0.5, 0.55] + [0, 0.272]) for p in flame], "#ffd76a", True)


def clothes(shirt_map, hair_map):
    return {
        "jacket": vrm.material("Jacket", shade="#a9a0c4", texture=shirt_map, outline=EDGE,
                               outline_color=LINE),
        "black": cloth("Black", BLACK, "#282838", LINE),
        "pants": cloth("Pants", "#5b6078", "#41435c", LINE),
        "orange": cloth("Orange", ORANGE, "#d96a3c", "#7a3320"),
        "shoe": cloth("Shoe", WHITE, "#d3cee0", LINE),
        "hair": vrm.material("Hair", shade="#c08a9e", texture=hair_map, outline=EDGE,
                             outline_color="#4d1424", shift=0.0),
        "horn": cloth("Horn", "#fff0cf", "#d9b79c", "#6b4634"),
        "scale": cloth("Scale", RED, "#93273f", "#4d1424"),
    }


materials(
    hair_painter([(0, ORANGE), (0.36, ORANGE), (0.52, "#e25a42"), (0.68, RED), (1, "#d9465a")],
                 "#ff8f7d"),
    eye_painter("#6b2a12", [(0.15, "#a3421a"), (0.45, "#ee8a22"), (0.7, "#ffc24a"),
                            (0.86, "#fff0a8")], "#431608", "#fff6d0", 0.05),
    (BLACK, paint_jacket),
    clothes,
    lash="#35171f",
    brow="#8f2436",
)

head()
torso("jacket")
sleeves("black")
hem("orange")
collar("orange", 0.015, 0.004)
hands()
for s in (1, -1):
    cuff(s, "orange")
sneaker_legs("shoe", "orange", "black", "shoe", "orange", "orange", "orange")
trousers("pants", 0.0115, 0.1)

# Swept spiky hair
cap()
for i, (a, b, y, w) in enumerate((
    (-52, -66, 0.985, 0.032), (-36, -52, 1.02, 0.036), (-18, -38, 1.012, 0.036),
    (0, -16, 0.998, 0.036), (17, 8, 1.03, 0.033), (34, 36, 1.022, 0.036), (52, 62, 0.985, 0.032),
)):
    points = [around(a * 0.5 + 8, 1.198, 0.01), around(a * 0.8 + 5, 1.17, 0.026),
              around(a, 1.11, 0.034), around((a + b) / 2, 1.055, 0.03), around(b, y, 0.022)]
    strand(points, w, 0.017, shift=i * 0.25, start=0.5, peak=0.45, tip=(1.15, 1.4))
for i, (phi, y, off, w) in enumerate((
    (68, 0.955, 0.03, 0.03), (84, 0.935, 0.045, 0.033), (104, 0.925, 0.045, 0.036),
    (126, 0.915, 0.04, 0.038), (149, 0.905, 0.04, 0.038), (172, 0.9, 0.04, 0.038),
)):
    for s in (1, -1):
        points = [around(s * phi, 1.185, 0.008), around(s * phi, 1.12, 0.024),
                  around(s * phi, 1.03, 0.027), around(s * (phi - 3), y + 0.03, 0.024),
                  around(s * (phi - 7), y, off, 0.12)]
        strand(points, w, 0.017, shift=i * 0.25, start=0.6, peak=0.45, tip=(1.05, 1.5))
# Loose spikes that break the round silhouette
for i, (phi, y, lift, reach) in enumerate((
    (70, 1.13, 0.012, 0.075), (110, 1.12, 0.02, 0.08), (150, 1.14, 0.02, 0.07),
    (-70, 1.13, 0.012, 0.075), (-110, 1.12, 0.02, 0.08), (-150, 1.14, 0.02, 0.07),
    (25, 1.185, 0.03, 0.035), (-60, 1.18, 0.028, 0.045), (180, 1.175, 0.03, 0.055),
)):
    base = around(phi, y, -0.005)
    away = unit(base - SKULL)
    tip = base + away * reach + [0, lift, 0]
    middle = (base + tip) / 2 + [0, 0.012, 0]
    side = np.cross(away, [0, 1, 0])
    v, f, n, across, _ = lock([base, middle, tip], taper(0.03, 0.9, 0.15, 1.1, 1.4),
                              taper(0.014, 0.9, 0.15), np.cross(side, tip - base), 16, 10, 0.8)
    add("Hair", "hair", v, f, n, {"head": 1.0}, shade_uv(v, 0.72))

# Horns with bands
for s in (1, -1):
    curve = [(s * 0.062, 1.17, 0.03), (s * 0.092, 1.225, 0.02), (s * 0.128, 1.262, -0.005),
             (s * 0.136, 1.305, -0.02)]
    size = taper(0.0215, 1, 0.05, 0.9, 1.3)
    v, f, n, *_ = lock(curve, lambda t: size(t) * (1 + 0.03 * np.sin(t * 40)),
                       lambda t: size(t) * (1 + 0.03 * np.sin(t * 40)), np.array([0, 0, 1.0]), 36, 14, 1)
    add("Hair", "horn", v, f, n, {"head": 1.0})

# Dragon tail with back spikes and a leaf shaped tip
def tail_size(t):
    return 0.034 - 0.025 * np.clip(t, 0, 1) ** 0.9


v, f, n, across, along = lock(TAIL, tail_size, tail_size, np.array([0, 0, 1.0]), 44, 16, 1)
stops = list(np.arange(7) / 7)
add("Tail", "scale", v, f, n, chain_weights(SPRINGS["tail"][:-1], along, stops, "hips"))
curve = spline(TAIL, 60)
for i in range(8, 56, 6):
    t = i / 59
    ahead = unit(curve[i + 1] - curve[i - 1])
    # Spikes follow the outer side of the bend
    out = unit(np.cross([0, 0, 1.0], ahead))
    root = curve[i] + out * tail_size(t) * 0.7
    tip = root + out * (0.034 - 0.018 * t) + ahead * 0.012
    v, f, n, *_ = lock([root - ahead * 0.002, (root + tip) / 2, tip], taper(0.012, 1, 0.05, 1, 1.2),
                       taper(0.007, 1, 0.05, 1, 1.2), np.array([0, 0, 1.0]), 8, 8, 1)
    add("Tail", "orange", v, f, n,
        chain_weights(SPRINGS["tail"][:-1], np.full(len(v), t), stops, "hips"))
end = np.array(TAIL[-1])
v, f, n, *_ = lock([end + [-0.012, -0.014, 0], end + [0.018, 0.026, 0], end + [0.05, 0.075, 0]],
                   lambda t: 0.034 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.62) ** 1.1,
                   lambda t: 0.011 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.62),
                   np.array([0, 0, 1.0]), 22, 12, 1)
add("Tail", "orange", v, f, n, {SPRINGS["tail"][-2]: 1.0})

finish("Ryu", [("tail", 0.9, 0.3, 0.0, [])])
