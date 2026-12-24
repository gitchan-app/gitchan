"""Nari, a mission control operator who watches the build pipeline."""

import numpy as np

from body import *  # noqa: F403

MINT = "#8fe3cf"
TEAL = "#2aa6a0"
WHITE = "#fbfdff"
NAVY = "#34406b"
GLOW = "#5cf2a5"
LINE = "#27365a"
STYLE.update({"eye": 1.03, "fang": 0.0})

for side, s in (("L", 1), ("R", -1)):
    SPRINGS[f"bob{side}"] = chain(
        f"bob{side}", "head",
        [(s * 0.15, 1.0, 0.03), (s * 0.158, 0.93, 0.035), (s * 0.135, 0.87, 0.045)],
    )


def paint_suit(draw, k, image):
    h = image.size[1]

    def shape(points, color, back=False):
        draw.polygon([cloth_at(h, x, y, back) for x, y in points], fill=color)

    def line(points, color, width):
        draw.line([cloth_at(h, x, y) for x, y in points], fill=color, width=int(width * h),
                  joint="curve")

    for back in (False, True):
        for s in (-1, 1):
            shape([(s * 0.066, 0.72), (s * 0.26, 0.72), (s * 0.26, 0.4), (s * 0.088, 0.4),
                   (s * 0.074, 0.58)], TEAL, back)
        shape([(-0.26, 0.775), (0.26, 0.775), (0.26, 0.9), (-0.26, 0.9)], NAVY, back)
    # Terminal screen with a prompt
    x0, y0 = cloth_at(h, -0.056, 0.738)
    x1, y1 = cloth_at(h, 0.056, 0.648)
    draw.rounded_rectangle([x0, y0, x1, y1], h * 0.02, fill=NAVY)
    for i, color in enumerate(("#ff7b8a", "#ffd166", GLOW)):
        x, y, r = x0 + h * (0.024 + i * 0.022), y0 + h * 0.02, h * 0.0065
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)
    line([(-0.036, 0.707), (-0.018, 0.689), (-0.036, 0.671)], GLOW, 0.013)
    line([(-0.006, 0.67), (0.026, 0.67)], GLOW, 0.013)
    # Pipeline lights under the screen
    for i in range(4):
        x, y = cloth_at(h, -0.036 + i * 0.024, 0.59)
        r = h * 0.0135
        draw.ellipse([x - r, y - r, x + r, y + r], fill=GLOW if i < 3 else "#ffd166")
    line([(-0.036, 0.545), (0.036, 0.545)], "#c9d6ea", 0.006)


def clothes(shirt_map, hair_map):
    return {
        "suit": vrm.material("Suit", shade="#bcc6e6", texture=shirt_map, outline=EDGE,
                             outline_color=LINE),
        "cloth": cloth("White", WHITE, "#bfcbe8", LINE, double=True),
        "teal": cloth("Teal", TEAL, "#1f7b8c", LINE, double=True),
        "navy": cloth("Navy", NAVY, "#262c52", "#161a33"),
        "hair": vrm.material("Hair", shade="#8fb9d8", texture=hair_map, outline=EDGE,
                             outline_color="#23606b", shift=0.0),
        "inner": cloth("HairInner", "#3d8fa8", "#2f6c90", "#1d4458"),
        "glow": vrm.material("Glow", GLOW, outline=EDGE, outline_color="#1a8a5c", shift=1),
        "amber": vrm.material("Amber", "#ffd166", outline=EDGE, outline_color="#a8752a", shift=1),
    }


materials(
    hair_painter([(0, "#4fc0bd"), (0.25, "#6bd2c4"), (0.45, MINT), (1, "#a9eedb")],
                 "#e4fff5", 0.22),
    eye_painter("#39296e", [(0.15, "#4b3a94"), (0.45, "#7d63dc"), (0.7, "#a99aff"),
                            (0.86, "#dcd8ff")], "#251a50", "#f0ecff"),
    (WHITE, paint_suit),
    clothes,
    lash="#2b2a4d",
    brow="#3f9a98",
)

head()
torso("suit")
sleeves("cloth")
hem("teal")
collar("teal", 0.0155, 0.012)
hands()
for s in (1, -1):
    cuff(s, "teal")
skirt(((0, 10, "cloth"), (10, 13, "teal")), drop=0.095, spread=0.07, folds=8)
trousers("navy", 0.005, 0.185)
boots("cloth", "teal", "teal", 0.2)

# Round bob that curls in under the jaw
cap()
for i, (a, b, y, w) in enumerate((
    (-48, -56, 0.985, 0.033), (-32, -36, 1.012, 0.034), (-16, -17, 1.016, 0.033),
    (0, 1, 1.018, 0.032), (16, 18, 1.016, 0.033), (32, 37, 1.012, 0.034), (48, 56, 0.985, 0.033),
)):
    points = [around(a * 0.5, 1.196, 0.008), around(a * 0.8, 1.165, 0.017),
              around(a, 1.105, 0.024), around((a + b) / 2, 1.055, 0.024), around(b, y, 0.014)]
    strand(points, w, 0.0145, shift=i * 0.25, start=0.5, peak=0.6, tip=(0.62, 2.6))
for s, side in ((1, "L"), (-1, "R")):
    for i, (phi, y) in enumerate(((66, 0.89), (84, 0.872), (104, 0.868), (125, 0.866),
                                  (147, 0.866), (169, 0.866))):
        points = [around(s * phi * 0.97, 1.183, 0.006), around(s * phi, 1.12, 0.019),
                  around(s * phi, 1.03, 0.026), around(s * phi, 0.95, 0.032),
                  around(s * phi, 0.9, 0.024), around(s * (phi - 3), y, -0.006)]
        strand(points, 0.039, 0.017, f"bob{side}" if phi < 110 else "head", shift=i * 0.25,
               start=0.6, peak=0.55, tip=(0.55, 2.8))
        points = [around(s * phi, 1.03, -0.002), around(s * phi, 0.95, 0.006),
                  around(s * (phi - 2), y - 0.004, -0.018)]
        strand(points, 0.038, 0.01, "head", "inner", start=0.9, peak=0.5, tip=(0.5, 3))

    # Headset cups with a status light
    hub = np.array([s * 0.172, 1.045, 0.0])
    solid("Hair", "cloth",
          lambda p: smax(np.hypot(p[:, 1] - hub[1], p[:, 2] - hub[2]) - 0.042,
                         np.abs(p[:, 0] - hub[0]) - 0.0145, 0.008),
          hub - 0.055, hub + 0.055, 0.0045, {"head": 1.0})
    solid("Hair", "glow",
          lambda p: smax(np.abs(np.hypot(p[:, 1] - hub[1], p[:, 2] - hub[2]) - 0.026) - 0.0055,
                         np.abs(p[:, 0] - hub[0] - s * 0.013) - 0.005, 0.003),
          hub - 0.045, hub + 0.045, 0.0034, {"head": 1.0})
    # Antenna fins
    fin = np.array([(s * 0.176, 1.075, -0.006), (s * 0.196, 1.14, -0.01), (s * 0.214, 1.215, -0.016)])
    v, f, n, *_ = lock(fin, lambda t: 0.017 * (1 - 0.72 * t) * (t < 0.999) + 0.0004,
                       lambda t: 0.009 * (1 - 0.6 * t) * (t < 0.999) + 0.0004,
                       unit([s * 0.3, 0, 1.0]), 16, 12, 1)
    add("Hair", "teal", v, f, n, {"head": 1.0})
    solid("Hair", "glow", lambda p: ellipsoid(p, fin[-1], (0.0095, 0.0095, 0.0095)),
          fin[-1] - 0.014, fin[-1] + 0.014, 0.003, {"head": 1.0})

# Headband
a = np.linspace(-1.42, 1.42, 26)
arch = np.column_stack([0.17 * np.sin(a), 1.045 + 0.174 * np.cos(a), np.zeros(26)])
v, f, n, *_ = lock(arch, lambda t: 0 * t + 0.0125, lambda t: 0 * t + 0.007,
                   lambda c: unit(c - [0, 1.045, 0]), 40, 10, 1)
add("Hair", "cloth", v, f, n, {"head": 1.0})

# Microphone
v, f, n, *_ = lock([(-0.17, 1.015, 0.02), (-0.158, 0.955, 0.075), (-0.105, 0.922, 0.125)],
                   lambda t: 0 * t + 0.0042, lambda t: 0 * t + 0.0042, np.array([0, 1.0, 0.2]),
                   20, 8, 1)
add("Hair", "navy", v, f, n, {"head": 1.0})
mic = np.array([-0.1, 0.92, 0.128])
solid("Hair", "teal", lambda p: ellipsoid(p, mic, (0.013, 0.0095, 0.0095)), mic - 0.018, mic + 0.018,
      0.003, {"head": 1.0})

# Pipeline halo, one segment still running
for i in range(6):
    start, stop = i * np.pi / 3 + 0.09, (i + 1) * np.pi / 3 - 0.09
    a = np.linspace(start, stop, 9)
    ring = np.column_stack([0.088 * np.sin(a), 1.278 + 0.026 * np.cos(a), -0.02 - 0.084 * np.cos(a)])
    v, f, n, *_ = lock(ring, lambda t: 0 * t + 0.0068, lambda t: 0 * t + 0.0068,
                       np.array([0, 1.0, 0.3]), 14, 10, 1)
    add("Hair", "amber" if i == 2 else "glow", v, f, n, {"head": 1.0})

finish("Nari", [("bobL", 1.4, 0.4, 0.01, [0]), ("bobR", 1.4, 0.4, 0.01, [0])])
