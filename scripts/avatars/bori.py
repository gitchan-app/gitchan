"""Bori, a lop eared bunny who approves pull requests."""

import numpy as np

from body import *  # noqa: F403

STYLE["fang"] = 0.0

HONEY = "#f3c677"
CREAM = "#fffaf0"
SAGE = "#8fb58c"
SAGE_DEEP = "#64906a"
BROWN = "#9a6748"
LINE = "#5a3d33"

for side, s in (("L", 1), ("R", -1)):
    SPRINGS[f"braid{side}"] = chain(
        f"braid{side}", "head",
        [(s * 0.128, 0.94, 0.045), (s * 0.142, 0.87, 0.07), (s * 0.142, 0.79, 0.083),
         (s * 0.135, 0.71, 0.088)],
    )
    SPRINGS[f"ear{side}"] = chain(
        f"ear{side}", "head",
        [(s * 0.1, 1.215, 0.0), (s * 0.165, 1.235, 0.0), (s * 0.2, 1.16, 0.005),
         (s * 0.205, 1.05, 0.01)],
    )


def paint_pinafore(draw, k, image):
    h = image.size[1]

    def shape(points, color, back):
        draw.polygon([cloth_at(h, x, y, back) for x, y in points], fill=color)

    for back in (False, True):
        shape([(-0.26, 0.4), (0.26, 0.4), (0.26, 0.6), (-0.26, 0.6)], SAGE, back)
        top = 0.7 if back else 0.735
        shape([(-0.062, top), (0.062, top), (0.085, 0.59), (-0.085, 0.59)], SAGE, back)
        for s in (-1, 1):
            shape([(s * 0.036, 0.7), (s * 0.06, 0.7), (s * 0.052, 0.9), (s * 0.03, 0.9)],
                  SAGE, back)
    for s in (-1, 1):
        x, y = cloth_at(h, s * 0.048, 0.722)
        r = h * 0.0115
        draw.ellipse([x - r, y - r, x + r, y + r], fill="#f0b84f")
    # Approved badge with a check mark
    x, y = cloth_at(h, 0, 0.668)
    r = h * 0.043
    draw.ellipse([x - r, y - r, x + r, y + r], fill=CREAM)
    r = h * 0.036
    draw.ellipse([x - r, y - r, x + r, y + r], fill="#2da44e")
    mark = [(x - r * 0.5, y + r * 0.02), (x - r * 0.12, y + r * 0.42), (x + r * 0.55, y - r * 0.38)]
    draw.line(mark, fill="#ffffff", width=int(h * 0.013), joint="curve")


def clothes(shirt_map, hair_map):
    return {
        "shirt": vrm.material("Pinafore", shade="#cfd0dc", texture=shirt_map, outline=EDGE,
                              outline_color=LINE),
        "cream": cloth("Cream", CREAM, "#dccfd6", LINE, double=True),
        "sage": cloth("Sage", SAGE, "#6a9280", LINE, double=True),
        "deep": cloth("SageDeep", SAGE_DEEP, "#4a7362", LINE),
        "brown": cloth("Leather", BROWN, "#74484a", "#40262a"),
        "gold": cloth("Gold", "#f6bd4b", "#d99243", LINE),
        "hair": vrm.material("Hair", shade="#e8b9a0", texture=hair_map, outline=EDGE,
                             outline_color="#7c4f35", shift=0.0),
        "fur": cloth("Fur", "#fff3e2", "#e3c9c6", "#8a6250"),
        "pink": cloth("EarInner", "#ffb9b4", "#e6959c", "#a35f60"),
    }


materials(
    hair_painter([(0, "#e9a765"), (0.3, "#efb96f"), (0.6, HONEY), (1, "#f7d391")],
                 "#fff0c4", 0.2),
    eye_painter("#33502f", [(0.15, "#3f6b3c"), (0.45, "#6fa653"), (0.7, "#a9d472"),
                            (0.86, "#e6f3b0")], "#28401f", "#fbffe0"),
    (CREAM, paint_pinafore),
    clothes,
    lash="#5a3528",
    brow="#a87447",
)

head()
torso("shirt")
sleeves("cream")
hem("deep")
collar("cream", 0.014, 0.004)
hands()
for s in (1, -1):
    cuff(s, "deep")
skirt(((0, 11, "sage"), (11, 13, "cream")), drop=0.19, spread=0.078, folds=14)
shorts("sage")
legs()
boots("brown", "cream", "cream", 0.155)

# Ribbon at the neck
for s in (1, -1):
    solid("Outfit", "brown",
          lambda p: smin(ellipsoid(p, (s * 0.024, 0.812, 0.071), (0.023, 0.014, 0.009)),
                         ellipsoid(p, (s * 0.012, 0.788, 0.075), (0.007, 0.022, 0.006)), 0.004),
          (s * 0.024 - 0.032, 0.755, 0.055), (s * 0.024 + 0.032, 0.835, 0.095), 0.0032,
          {"chest": 1.0})
solid("Outfit", "gold", lambda p: ellipsoid(p, (0, 0.812, 0.077), (0.009, 0.01, 0.009)),
      (-0.015, 0.795, 0.06), (0.015, 0.83, 0.095), 0.003, {"chest": 1.0})

# Pompom tail
solid("Tail", "fur",
      lambda p: ellipsoid(p, (0, 0.43, -0.135), (0.036, 0.034, 0.034))
      - 0.002 * np.sin(p[:, 0] * 260) * np.sin(p[:, 1] * 260) * np.sin(p[:, 2] * 260),
      (-0.05, 0.385, -0.185), (0.05, 0.48, -0.09), 0.0045, {"hips": 1.0})

# Curtain bangs with a center part
cap()
for s in (1, -1):
    for i, (a, b, y, w) in enumerate(((8, 24, 1.026, 0.026), (22, 42, 1.008, 0.034),
                                     (42, 64, 0.965, 0.034))):
        points = [around(s * 3, 1.197, 0.008), around(s * a * 0.8, 1.165, 0.017),
                  around(s * a, 1.11, 0.022), around(s * (a + b) / 2, 1.06, 0.024),
                  around(s * b, y, 0.02)]
        strand(points, w, 0.0145, shift=i * 0.25, start=0.5, peak=0.55, tip=(1.0, 1.7))
    points = [around(s * 60, 1.175, 0.008), around(s * 72, 1.11, 0.019),
              around(s * 76, 1.03, 0.02), around(s * 78, 0.95, 0.016), around(s * 74, 0.9, 0.004)]
    strand(points, 0.034, 0.014, shift=0.25, start=0.6, peak=0.5)
    # Back hair gathers toward the braids
    for i, phi in enumerate((98, 120, 142, 165)):
        points = [around(s * phi, 1.185, 0.006), around(s * phi, 1.11, 0.018),
                  around(s * phi, 1.02, 0.02), around(s * (phi - 8), 0.95, 0.012),
                  around(s * (phi - 22), 0.9, -0.012)]
        strand(points, 0.043, 0.015, shift=i * 0.25, start=0.6, peak=0.5, tip=(0.5, 3))

    # Braids
    path = spline([(s * 0.122, 0.93, 0.045), (s * 0.144, 0.87, 0.07), (s * 0.144, 0.8, 0.083),
                   (s * 0.138, 0.75, 0.087)], 6)

    def braid(p):
        d = 9.0
        for i, c in enumerate(path):
            size = 0.027 - 0.0016 * i
            for t in (-1, 1):
                lobe = ellipsoid(p, c + [t * 0.009, t * 0.005, 0], (size * 0.8, size * 0.74, size * 0.8))
                d = smin(d, lobe, 0.003)
        return d

    names = SPRINGS[f"braid{'L' if s > 0 else 'R'}"]

    def braid_weights(v):
        return chain_weights(names[:-1], v[:, 1], [0.955, 0.87, 0.79, 0.72], "head")

    lo, hi = path.min(0) - 0.045, path.max(0) + 0.045
    solid("Hair", "hair", braid, lo, hi, 0.0038, braid_weights,
          lambda v, n: shade_uv(v, 0.52))
    end = path[-1]
    solid("Hair", "deep",
          lambda p: ellipsoid(p, end + [0, -0.021, 0], (0.0165, 0.008, 0.0165)),
          end - 0.035, end + [0.03, 0.01, 0.03], 0.003, braid_weights)
    for t in (-1, 0, 1):
        strand([end + [0, -0.02, 0], end + [t * 0.012, -0.045, 0.003], end + [t * 0.017, -0.075, 0]],
               0.012, 0.009, f"braid{'L' if s > 0 else 'R'}", start=0.6, peak=0.4)

    # Lop ears
    curve = np.array([(s * 0.066, 1.165, -0.005), (s * 0.1, 1.23, -0.003), (s * 0.158, 1.24, 0.0),
                      (s * 0.197, 1.17, 0.006), (s * 0.207, 1.07, 0.012), (s * 0.2, 1.0, 0.014)])
    facing = unit([s * 0.3, 0.1, 1.0])

    def lop(size, a=0.5):
        return lambda t: size * (a + (1 - a) * smoothstep(0, 0.6, t)) * np.sqrt(
            np.clip(1 - np.clip((t - 0.72) / 0.28, 0, 1) ** 2, 0, 1))

    ears = SPRINGS[f"ear{'L' if s > 0 else 'R'}"]
    for material, grow, depth, step in (("fur", 0.038, 0.013, 0), ("pink", 0.023, 0.005, 0.0105)):
        v, f, n, _, along = lock(curve + facing * step, lop(grow), lop(depth), facing, 30, 16, 1.0)
        add("Hair", material, v, f, n,
            chain_weights(ears[:-1], along, [0.12, 0.4, 0.68, 0.95], "head"))

strand([around(180, 1.185, 0.006), around(180, 1.11, 0.019), around(180, 1.02, 0.021),
        around(180, 0.95, 0.014), around(180, 0.885, 0.002)],
       0.046, 0.016, shift=0.5, start=0.6, peak=0.5, tip=(0.6, 2.6))

# Daisy clip
at = around(-44, 1.092, 0.041)
normal = outward(at[None].copy())[0]
right = unit(np.cross([0, 1, 0], normal))
frame = np.stack([right, np.cross(normal, right), normal], 1)


def petals(p):
    q = (p - at) @ frame
    d = 9.0
    for i in range(6):
        a = i * np.pi / 3
        c, z = np.cos(a), np.sin(a)
        turned = np.column_stack([q[:, 0] * c + q[:, 1] * z, q[:, 1] * c - q[:, 0] * z, q[:, 2]])
        d = np.minimum(d, ellipsoid(turned, (0.015, 0, 0), (0.0115, 0.0068, 0.004)))
    return d


solid("Hair", "cream", petals, at - 0.034, at + 0.034, 0.0028, {"head": 1.0})
solid("Hair", "gold", lambda p: ellipsoid((p - at) @ frame, (0, 0, 0.002), (0.0085, 0.0085, 0.0055)),
      at - 0.015, at + 0.015, 0.0026, {"head": 1.0})

finish("Bori", [
    ("braidL", 1.0, 0.35, 0.012, [0]), ("braidR", 1.0, 0.35, 0.012, [0]),
    ("earL", 0.8, 0.3, 0.0, []), ("earR", 0.8, 0.3, 0.0, []),
])
