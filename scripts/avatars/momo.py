"""Momo, a cat eared avatar in a branch graph hoodie."""

import numpy as np

from body import *  # noqa: F403

# Palette, change these to restyle the avatar
HAIR = "#4a4560"
HAIR_LIGHT = "#8d84ad"
PINK = "#ff8fb0"
PINK_DEEP = "#e8628e"
CREAM = "#fffaf3"
CREAM_SHADE = "#d9cbe0"
CHARCOAL = "#454357"
CHARCOAL_SHADE = "#2c2a3c"
LINE = "#43293a"
GREENS = ["#9be9a8", "#40c463", "#30a14e", "#6fdc8c"]

for side, s in (("L", 1), ("R", -1)):
    SPRINGS[f"sideHair{side}"] = chain(
        f"sideHair{side}",
        "head",
        [
            (s * 0.142, 1.03, 0.055),
            (s * 0.146, 0.95, 0.068),
            (s * 0.146, 0.87, 0.078),
            (s * 0.138, 0.78, 0.084),
        ],
    )
    SPRINGS[f"backHair{side}"] = chain(
        f"backHair{side}",
        "head",
        [
            (s * 0.125, 1.0, -0.07),
            (s * 0.135, 0.92, -0.08),
            (s * 0.15, 0.83, -0.085),
        ],
    )
SPRINGS["backHairC"] = chain(
    "backHairC",
    "head",
    [(0, 1.0, -0.145), (0, 0.92, -0.155), (0, 0.82, -0.165)],
)
SPRINGS["ahoge"] = chain(
    "ahoge", "head", [(0, 1.21, 0.0), (0.015, 1.25, 0.01), (0.05, 1.275, 0.02)]
)
TAIL = [
    (0, 0.47, -0.085),
    (0.07, 0.435, -0.15),
    (0.16, 0.44, -0.185),
    (0.23, 0.5, -0.18),
    (0.255, 0.58, -0.165),
    (0.232, 0.65, -0.155),
    (0.24, 0.71, -0.15),
]
SPRINGS["tail"] = chain("tail", "hips", TAIL)


def paint_hoodie(draw, k, image):
    h = image.size[1]

    def at(x, y, back=False):
        return cloth_at(h, x, y, back)

    for back in (False, True):
        for s in (-1, 1):
            edge = [(0.035, 0.94), (0.05, 0.84), (0.083, 0.735), (0.107, 0.665)]
            shape = edge + [(0.107, 0.4), (0.26, 0.4), (0.26, 0.94)]
            draw.polygon([at(s * x, y, back) for x, y in shape], fill=PINK)
            draw.line(
                [at(s * x, y, back) for x, y in edge],
                fill=PINK_DEEP,
                width=int(h * 0.005),
            )
    pocket = [(-0.05, 0.575), (0.05, 0.575), (0.074, 0.53), (0.074, 0.475)]
    pocket += [(-0.074, 0.475), (-0.074, 0.53)]
    draw.polygon([at(*p) for p in pocket], fill="#f8e9ee")
    draw.line(
        [at(*p) for p in pocket + pocket[:1]], fill="#d9a9bd", width=int(h * 0.006)
    )

    def stroke(points, color, width):
        w = width / 0.52 * h
        curve = [at(*p) for p in points]
        draw.line(curve, fill=color, width=int(w), joint="curve")
        for x, y in (curve[0], curve[-1]):
            draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color)

    def node(x, y, color, r=0.0115):
        px, py = at(x, y)
        r = r / 0.52 * h
        draw.ellipse([px - r, py - r, px + r, py + r], fill=color)
        r *= 0.48
        draw.ellipse([px - r, py - r, px + r, py + r], fill=CREAM)

    stroke([(-0.02, 0.705), (-0.02, 0.625)], CHARCOAL, 0.0075)
    bend = spline([(-0.02, 0.642), (0.004, 0.655), (0.02, 0.67), (0.022, 0.69)], 40)
    stroke([tuple(p) for p in bend], CHARCOAL, 0.0075)
    node(-0.02, 0.706, PINK_DEEP)
    node(-0.02, 0.625, PINK_DEEP)
    node(0.022, 0.694, "#40c463")


HAIR_STOPS = [
    (0.0, PINK),
    (0.1, PINK),
    (0.25, "#b0688f"),
    (0.38, HAIR),
    (0.72, HAIR),
    (1.0, "#5a5474"),
]
IRIS = [(0.15, "#7c2a5e"), (0.45, "#d8467f"), (0.7, "#ff86ae"), (0.86, "#ffc6d6")]


def clothes(shirt_map, hair_map):
    return {
        "hoodie": vrm.material(
            "Hoodie", shade="#d6c0dc", texture=shirt_map, outline=EDGE, outline_color=LINE
        ),
        "pink": vrm.material("Pink", PINK, "#dd6c9b", outline=EDGE, outline_color="#7a2f52"),
        "deep": vrm.material(
            "PinkDeep", PINK_DEEP, "#bf4679", outline=EDGE, outline_color="#7a2f52"
        ),
        "cream": vrm.material("Cream", CREAM, CREAM_SHADE, outline=EDGE, outline_color=LINE),
        "charcoal": vrm.material(
            "Charcoal", CHARCOAL, CHARCOAL_SHADE, outline=EDGE, outline_color="#1d1b28",
            double=True,
        ),
        "hair": vrm.material(
            "Hair", shade="#a493c4", texture=hair_map, outline=EDGE,
            outline_color="#221d31", shift=0.0,
        ),
        "inner": vrm.material(
            "HairInner", PINK, "#d9699a", outline=EDGE, outline_color="#7a2f52"
        ),
    }


materials(
    hair_painter(HAIR_STOPS, HAIR_LIGHT),
    eye_painter("#5b1f49", IRIS, "#4a1638", "#ffe6ee"),
    (CREAM, paint_hoodie),
    clothes,
)
for i, green in enumerate(GREENS[:3]):
    M[f"green{i}"] = vrm.material(
        f"Grass{i}", green, "#1f8a45", outline=EDGE, outline_color="#14532d"
    )

head()
torso()
sleeves("pink")
hem("deep")
hood("pink")
for s in (1, -1):
    drawstring(s, "cream", "deep")
    cuff(s, "deep")
hands()
skirt(((0, 10, "charcoal"), (10, 11, "pink"), (11, 13, "charcoal")))
shorts("charcoal")
sneaker_legs("cream", "pink", "pink", "cream", "cream", "charcoal", "green1")
cap()

# Bangs from the crown, given as start angle, tip angle, tip height, half width
for i, (a, b, y, w) in enumerate([
    (-50, -63, 0.96, 0.034), (-34, -47, 1.008, 0.037), (-18, -28, 1.022, 0.034),
    (-3, -7, 0.988, 0.033), (12, 14, 1.018, 0.033), (30, 37, 1.02, 0.037), (50, 61, 0.957, 0.035),
]):
    points = [around(a * 0.5, 1.196, 0.008), around(a * 0.8, 1.165, 0.017),
              around(a, 1.105, 0.022), around((a + b) / 2, 1.05, 0.022),
              around(b, y, 0.017)]
    strand(points, w, 0.0125 + 0.004 * (i % 2), shift=i * 0.25, start=0.5, peak=0.55, tip=(1.05, 1.6))

for s, side in ((1, "L"), (-1, "R")):
    # Face framing locks with pink tips
    for phi, tip, y, w, off, k in (
        (66, 0.128, 0.782, 0.026, 0.02, 0.1), (80, 0.156, 0.815, 0.027, 0.018, 0.4),
    ):
        points = [around(s * phi * 0.8, 1.175, 0.008), around(s * phi, 1.11, 0.019),
                  around(s * phi, 1.03, off), (s * (tip + 0.012), 0.93, 0.066 - k * 0.09),
                  (s * (tip + 0.014), 0.86, 0.08 - k * 0.09), (s * tip, y, 0.088 - k * 0.09)]
        strand(points, w, 0.013, f"sideHair{side}", shift=0.25, start=0.55, peak=0.4)
    # Pink inner layer
    for phi, y in ((88, 0.79), (106, 0.77), (126, 0.765), (148, 0.76)):
        points = [around(s * phi, 1.06, 0.0), around(s * phi, 0.98, 0.0, 0.05),
                  around(s * phi, 0.89, 0.0, 0.1), around(s * (phi - 3), y, 0.0, 0.17)]
        strand(points, 0.036, 0.01, f"backHair{side}", "inner", start=0.8, peak=0.4)
    # Outer back layer
    for i, (phi, y, flare) in enumerate((
        (96, 0.832, 0.2), (114, 0.8, 0.23), (133, 0.815, 0.2), (152, 0.79, 0.18),
    )):
        points = [around(s * phi, 1.185, 0.006), around(s * phi, 1.12, 0.018),
                  around(s * phi, 1.03, 0.022), around(s * phi, 0.93, 0.02, 0.08),
                  around(s * (phi - 4), y, 0.022, flare)]
        strand(points, 0.042, 0.016, f"backHair{side}", shift=i * 0.25, start=0.6, peak=0.5)
for i, (phi, y) in enumerate(((170, 0.8), (190, 0.785))):
    points = [around(phi, 1.185, 0.006), around(phi, 1.12, 0.018), around(phi, 1.03, 0.022),
              around(phi, 0.93, 0.02, 0.08), around(phi, y, 0.02, 0.17)]
    strand(points, 0.044, 0.016, "backHairC", shift=i * 0.25, start=0.6, peak=0.5)
strand([around(180, 1.05, 0), around(180, 0.93, 0, 0.05), around(180, 0.765, 0, 0.13)],
       0.05, 0.01, "backHairC", "inner", start=0.8, peak=0.4)

# Ahoge
v, f, n, across, along = lock(
    [(0, 1.195, 0.0), (-0.006, 1.235, 0.006), (0.016, 1.262, 0.014), (0.05, 1.256, 0.022)],
    taper(0.0095, 0.6, 0.45), taper(0.006, 0.7, 0.45), np.array([0, 0, 1.0]), 18, 8, 1)
add("Hair", "hair", v, f, n,
    chain_weights(SPRINGS["ahoge"][:-1], along, [0.05, 0.4, 0.8], "head"),
    hair_uv(v * [1, 0, 1] + [0, 1.17, 0], across * 0.2))

# Cat ears
for s in (1, -1):
    base, tip = np.array([s * 0.078, 1.142, 0.0]), np.array([s * 0.121, 1.282, 0.012])
    middle = (base + tip) / 2 + [s * 0.007, 0, 0]
    face = unit([s * 0.22, 0, 1.0])

    def ear(t, size):
        return size * (1 - np.clip(t, 0, 1) ** 1.7) ** 0.85

    v, f, n, *_ = lock([base, middle, tip], lambda t: ear(t, 0.052), lambda t: ear(t, 0.021),
                       face, 26, 20, 1.0)
    add("Hair", "hair", v, f, n, {"head": 1.0},
        np.column_stack([np.full(len(v), 0.1), np.full(len(v), 0.35)]))
    inner = np.array([base, middle, tip]) * 0.86 + 0.14 * (base * 0.6 + tip * 0.4)
    v, f, n, *_ = lock(inner + face * 0.0145, lambda t: ear(t, 0.034), lambda t: ear(t, 0.0085),
                       face, 22, 16, 1.0)
    add("Hair", "inner", v, f, n, {"head": 1.0})

# Contribution graph hair clip on the right side of the bangs
for i, (dx, dy) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1), (2, 1))):
    at = around(-47 + dx * 9.5, 1.105 - dy * 0.0225, 0.0375)
    normal = outward(at[None].copy())[0]
    right = unit(np.cross([0, 1, 0], normal))
    up = np.cross(normal, right)
    frame = np.stack([right, up, normal], 1)
    solid("Hair", f"green{(i * 2 + 1) % 3}",
          lambda p: rounded_box((p - at) @ frame, (0, 0, 0), (0.0095, 0.0095, 0.004), 0.003),
          at - 0.017, at + 0.017, 0.0026, {"head": 1.0})

# Tail


def tail_size(t):
    end = np.sqrt(np.clip(1 - np.clip((t - 0.9) / 0.1, 0, 1) ** 2, 0, 1))
    return (0.016 + 0.008 * np.sin(np.pi * np.clip(t, 0, 1))) * end


v, f, n, across, along = lock(
    TAIL + [(0.268, 0.75, -0.145)],
    tail_size,
    tail_size,
    np.array([0, 0, 1.0]), 44, 14, 1)
weights = chain_weights(SPRINGS["tail"][:-1], along, list(np.arange(7) / 7), "hips")
tail_uv = np.column_stack([np.full(len(v), 0.1), np.where(along > 0.8, 0.99, 0.45)])
tip = along[f].min(1) > 0.79
add("Tail", "hair", v, f[~tip], n, weights, tail_uv)
add("Tail", "inner", v, f[tip], n, weights)

finish(
    "Momo",
    [
        ("sideHairL", 1.1, 0.35, 0.01, [0]),
        ("sideHairR", 1.1, 0.35, 0.01, [0]),
        ("backHairL", 1.3, 0.4, 0.01, [0]),
        ("backHairR", 1.3, 0.4, 0.01, [0]),
        ("backHairC", 1.3, 0.4, 0.01, [0]),
        ("ahoge", 1.5, 0.25, 0.0, []),
        ("tail", 0.9, 0.3, 0.0, []),
    ],
)
