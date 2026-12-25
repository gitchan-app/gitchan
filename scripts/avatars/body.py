"""Shared body, face, garment and export code for the GitChan 3D avatars.

Each character module imports this one, adds its own hair, outfit and accents,
then calls finish. Units are meters and avatars face positive Z.
"""

import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from vrmkit import (
    Vrm,
    capsule,
    ellipsoid,
    gradient,
    lock,
    polygonize,
    profile_tube,
    rounded_box,
    smax,
    smin,
    smoothstep,
    spline,
    unit,
    vertex_normals,
)

SKIN = "#ffe9dc"
SKIN_SHADE = "#f7bfae"

ARM = 1.19
# Larger values make a lighter mesh
DETAIL = 1.3
HEAD_SCALE, HEAD_DROP = 1.13, 0.027
vrm = Vrm()

# Some numpy builds report false floating point warnings for matmul
np.seterr(all="ignore")


def unseat(y):
    return (y + HEAD_DROP - 0.9) / HEAD_SCALE + 0.9


def on_head(p):
    """Head, face and hair are modelled at unit size, then scaled and seated."""
    pivot = np.array([0, 0.9, 0])
    return (np.asarray(p, float) - pivot) * HEAD_SCALE + pivot - [0, HEAD_DROP, 0]


# Skeleton

for name, parent, at in [
    ("hips", None, (0, 0.5, 0)),
    ("spine", "hips", (0, 0.57, 0)),
    ("chest", "spine", (0, 0.67, 0)),
    ("neck", "chest", (0, 0.85, -0.005)),
    ("head", "neck", (0, 0.89, 0)),
]:
    vrm.bone(name, parent, at)
for side, s in (("left", 1), ("right", -1)):
    vrm.bone(f"{side}Shoulder", "chest", (s * 0.03, 0.795, 0))
    vrm.bone(f"{side}UpperArm", f"{side}Shoulder", (s * 0.08, 0.795, 0))
    vrm.bone(f"{side}LowerArm", f"{side}UpperArm", (s * 0.195, 0.795, 0))
    vrm.bone(f"{side}Hand", f"{side}LowerArm", (s * 0.295, 0.795, 0.02))
    vrm.bone(f"{side}UpperLeg", "hips", (s * 0.052, 0.47, 0))
    vrm.bone(f"{side}LowerLeg", f"{side}UpperLeg", (s * 0.054, 0.255, 0.004))
    vrm.bone(f"{side}Foot", f"{side}LowerLeg", (s * 0.056, 0.065, -0.004))
    vrm.bone(f"{side}Toes", f"{side}Foot", (s * 0.058, 0.02, 0.05))


def chain(prefix, parent, points):
    names = [f"{prefix}{i}" for i in range(len(points))]
    on = False
    for name, at in zip(names, points):
        vrm.bone(name, parent, on_head(at) if parent == "head" or on else at)
        on = on or parent == "head"
        parent = name
    return names


SPRINGS = {}


# Skinning. Shapes are modelled with arms lowered and stored as a T pose.


def rotation(angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def lowered(name, point):
    s = 1 if name.startswith("left") else -1
    root = vrm.position[f"{'left' if s > 0 else 'right'}UpperArm"]
    return (np.asarray(point, float) - root) @ rotation(-s * ARM).T + root


def to_t_pose(v, n, weights):
    m = np.zeros((len(v), 3, 3))
    t = np.zeros((len(v), 3))
    for bone, w in weights.items():
        w = np.broadcast_to(w, len(v))
        r, move = np.eye(3), np.zeros(3)
        if "Arm" in bone or "Hand" in bone:
            s = 1 if bone.startswith("left") else -1
            root = vrm.position[f"{'left' if s > 0 else 'right'}UpperArm"]
            r = rotation(-s * ARM)
            move = root - r @ root
        m += w[:, None, None] * r
        t += w[:, None] * move
    solved = np.linalg.solve(m, (v - t)[..., None])[..., 0]
    return solved, unit(np.einsum("nij,ni->nj", m, n))


def chain_weights(names, value, stops, base):
    """Blends from the base bone down a chain. Stops decrease along it."""
    out = {}
    rest = np.ones_like(value)
    previous = base
    for name, (a, b) in zip(names, zip(stops, stops[1:])):
        k = smoothstep(a, b, value)
        out[previous] = out.get(previous, 0) + rest * (1 - k)
        rest = rest * k
        previous = name
    out[previous] = out.get(previous, 0) + rest
    return out


def torso_weights(v):
    y = v[:, 1]
    a, b = smoothstep(0.5, 0.6, y), smoothstep(0.6, 0.72, y)
    c, d = smoothstep(0.815, 0.86, y), smoothstep(0.87, 0.905, y)
    return {
        "hips": 1 - a,
        "spine": a * (1 - b),
        "chest": b * (1 - c),
        "neck": c * (1 - d),
        "head": d,
    }


def leg_weights(v):
    s = "left" if v[:, 0].mean() > 0 else "right"
    y = v[:, 1]
    a, b = smoothstep(0.3, 0.215, y), smoothstep(0.1, 0.06, y)
    c = smoothstep(0.035, 0.06, v[:, 2]) * b
    return {
        f"{s}UpperLeg": 1 - a,
        f"{s}LowerLeg": a * (1 - b),
        f"{s}Foot": b - c,
        f"{s}Toes": c,
    }


# Materials and painted textures


def paint(size, color, draw, scale=2, blur=0):
    image = Image.new("RGB", (size[0] * scale, size[1] * scale), color)
    draw(ImageDraw.Draw(image), scale, image)
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur * scale))
    return image.resize(size, Image.LANCZOS)


FACE_BOX = (-0.15, 0.87, 0.3)


def paint_face(draw, k, image):
    size = image.size[0]

    def at(x, y):
        return (
            (x - FACE_BOX[0]) / FACE_BOX[2] * size,
            (1 - (y - FACE_BOX[1]) / FACE_BOX[2]) * size,
        )

    glow = Image.new("L", image.size, 0)
    pen = ImageDraw.Draw(glow)
    for s in (-1, 1):
        x, y = at(s * 0.073, 0.948)
        pen.ellipse(
            [x - 0.02 * size / 0.3, y - 0.0085 * size / 0.3]
            + [x + 0.02 * size / 0.3, y + 0.0085 * size / 0.3],
            fill=165,
        )
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.014))
    image.paste(Image.new("RGB", image.size, "#ff9a9f"), (0, 0), glow)
    for s in (-1, 1):
        for i in (-1, 0, 1):
            x, y = at(s * 0.074 + i * 0.0075, 0.9475)
            r = size * 0.0085
            draw.line(
                [x + r * 0.45, y - r, x - r * 0.45, y + r],
                fill="#f98593",
                width=max(1, int(size * 0.0032)),
            )
    x, y = at(0.0015, 0.9545)
    r = size * 0.0055
    draw.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill="#f0a093")


HOODIE_BOX = (-0.26, 0.42, 0.52)


def cloth_at(size, x, y, back=False):
    """Pixel of a torso point. The left half is the front, the right the back."""
    px = (x - HOODIE_BOX[0]) / HOODIE_BOX[2] * size
    return (px + (size if back else 0), (1 - (y - HOODIE_BOX[1]) / 0.52) * size)


def hair_painter(stops, light, dark=0.33):
    """Vertical gradient, a jagged highlight ring and dark strand edges."""

    def draw_hair(draw, k, image):
        w, h = image.size
        ys = np.linspace(1, 0, h)
        rgb = [
            np.interp(
                ys,
                [s[0] for s in stops],
                [int(s[1][i : i + 2], 16) for s in stops],
            )
            for i in (1, 3, 5)
        ]
        column = np.stack(rgb, 1)[:, None].repeat(w, 1)
        image.paste(Image.fromarray(column.astype("uint8")))
        xs = np.arange(w)
        # Jagged highlight ring around the crown
        phase = xs / w * 2 * np.pi
        top = 0.842 + 0.012 * np.abs(np.sin(phase * 3)) + 0.006 * np.sin(phase * 7)
        low = 0.812 - 0.02 * np.abs(np.sin(phase * 3 + 0.6)) ** 2
        points = [(x, (1 - t) * h) for x, t in zip(xs, top)]
        points += [(x, (1 - t) * h) for x, t in zip(xs[::-1], low[::-1])]
        draw.polygon(points, fill=light)
        # Each strand spans a quarter of the width, so mark its edges
        pixels = np.asarray(image).astype(float)
        edge = np.abs((xs / w * 4) % 1 - 0.5) * 2
        shadow = 1 - dark * smoothstep(0.62, 0.95, edge)
        image.paste(Image.fromarray((pixels * shadow[None, :, None]).astype("uint8")))

    return draw_hair


HAIR_LOW, HAIR_SPAN = 0.76, 0.46


def eye_painter(rim, colors, pupil, glow, slit=0.092):
    def draw_eye(draw, k, image):
        w, h = image.size
        draw.rectangle([0, 0, w, h], fill="#fffdfd")
        draw.rectangle([0, 0, w, h * 0.27], fill="#d8cfe4")

        def disc(cx, cy, rx, ry, fill):
            draw.ellipse(
                [(cx - rx) * w, (cy - ry) * h, (cx + rx) * w, (cy + ry) * h], fill=fill
            )

        disc(0.5, 0.5, 0.262, 0.345, rim)
        ys = np.linspace(0, 1, h)
        rgb = np.stack(
            [
                np.interp(
                    ys, [c[0] for c in colors], [int(c[1][i : i + 2], 16) for c in colors]
                )
                for i in (1, 3, 5)
            ],
            1,
        )
        iris = Image.fromarray(rgb[:, None].repeat(w, 1).astype("uint8"))
        mask = Image.new("L", image.size, 0)
        ImageDraw.Draw(mask).ellipse(
            [(0.5 - 0.235) * w, (0.5 - 0.315) * h, (0.5 + 0.235) * w, (0.5 + 0.315) * h],
            fill=255,
        )
        image.paste(iris, (0, 0), mask)
        disc(0.5, 0.48, slit, 0.145, pupil)
        # Small paw like lights in the lower iris
        for x, y, r in ((0.41, 0.7, 0.022), (0.5, 0.735, 0.026), (0.59, 0.7, 0.022)):
            disc(x, y, r, r * 0.95, glow)
        disc(0.405, 0.345, 0.088, 0.085, "#ffffff")
        disc(0.61, 0.59, 0.042, 0.042, "#ffffff")

    return draw_eye


def paint_mouth(draw, k, image):
    w, h = image.size
    draw.rectangle([0, 0, w, h], fill="#a83a52")
    draw.ellipse([w * 0.12, h * 0.52, w * 0.88, h * 1.5], fill="#ff8d96")


EDGE = 0.0016
M = {}


def cloth(name, color, shade, line, **options):
    return vrm.material(name, color, shade, outline=EDGE, outline_color=line, **options)


def materials(hair, eye, shirt, custom, lash="#3a2338", brow="#574a68"):
    """Creates every texture and material. Custom maps the cloth and hair maps."""
    face_map = vrm.texture(paint((1024, 1024), SKIN, paint_face))
    shirt_map = vrm.texture(paint((2048, 1024), shirt[0], shirt[1]))
    hair_map = vrm.texture(paint((256, 1024), "#000000", hair))
    eye_map = vrm.texture(paint((512, 512), "#ffffff", eye))
    mouth_map = vrm.texture(paint((128, 128), "#ffffff", paint_mouth))
    M["face"] = vrm.material(
        "Face", shade="#fbd3c6", texture=face_map, outline=EDGE,
        outline_color="#9c5a55", shift=0.25, toony=0.95,
    )
    M["skin"] = vrm.material(
        "Skin", SKIN, SKIN_SHADE, outline=EDGE, outline_color="#9c5a55"
    )
    M.update(custom(shirt_map, hair_map))
    M["eye"] = vrm.material("Eye", texture=eye_map, shift=1)
    M["mouth"] = vrm.material("Mouth", texture=mouth_map, shift=1)
    M["ink"] = vrm.material("Lash", lash, shift=1)
    M["brow"] = vrm.material("Brow", brow, shift=1)
    M["fold"] = vrm.material("Fold", "#d58f86", shift=1)
    M["white"] = vrm.material("Fang", "#ffffff", shift=1)


parts = {}


def add(group, material, v, f, n, weights, uv=None):
    if group in ("Face", "Hair"):
        v = on_head(v)
    v, n = to_t_pose(v, n, weights)
    parts.setdefault((group, material), []).append((v, f, n, weights, uv))


def solid(group, material, sdf, lo, hi, step, weights, uv=None):
    v, f, n = polygonize(sdf, lo, hi, step * DETAIL)
    w = weights(v) if callable(weights) else weights
    add(group, material, v, f, n, w, uv(v, n) if uv else None)


# Head


def head_sdf(p):
    skull = ellipsoid(p, (0, 1.066, -0.008), (0.133, 0.129, 0.135))
    cheek = ellipsoid(p, (0, 0.973, 0.022), (0.1, 0.07, 0.098))
    d = smin(skull, cheek, 0.06)
    chin = ellipsoid(p, (0, 0.913, 0.072), (0.022, 0.018, 0.028))
    d = smin(d, chin, 0.05)
    nose = ellipsoid(p, (0, 0.958, 0.122), (0.006, 0.006, 0.009))
    return smin(d, nose, 0.012)


def face_z(xy):
    """Front surface depth of the face at each point."""
    p = np.column_stack([xy, np.zeros(len(xy))])
    near, far = np.zeros(len(xy)), np.full(len(xy), 0.2)
    for _ in range(40):
        middle = (near + far) / 2
        p[:, 2] = middle
        hit = head_sdf(p) < 0
        near, far = np.where(hit, middle, near), np.where(hit, far, middle)
    return near


def face_uv(v, n):
    x = np.where(n[:, 2] > -0.1, v[:, 0], 0.14)
    return np.column_stack(
        [(x - FACE_BOX[0]) / 0.3, 1 - (v[:, 1] - FACE_BOX[1]) / 0.3]
    )


def head():
    solid("Face", "face", head_sdf, (-0.15, 0.87, -0.16), (0.15, 1.22, 0.16), 0.005,
          {"head": 1.0}, face_uv)
    solid(
        "Body", "skin",
        lambda p: capsule(p, (0, 0.8, -0.012), (0, 0.94, -0.004), 0.036, 0.034),
        (-0.05, 0.75, -0.06), (0.05, 0.985, 0.05), 0.005, torso_weights,
    )


# Top

TORSO = [
    (0.455, 0.112, 0.092, 0.0),
    (0.52, 0.113, 0.094, 0.0),
    (0.62, 0.096, 0.08, 0.0),
    (0.72, 0.086, 0.07, 0.0),
    (0.79, 0.073, 0.058, -0.003),
    (0.845, 0.05, 0.045, -0.005),
]


def torso_sdf(p):
    return profile_tube(p, TORSO, 0.012)


def arm_points(s):
    side = "left" if s > 0 else "right"
    return [
        lowered(side, vrm.position[f"{side}{part}"])
        for part in ("UpperArm", "LowerArm", "Hand")
    ]


def sleeve_sdf(p, s):
    shoulder, elbow, wrist = arm_points(s)
    upper = capsule(p, shoulder + [-s * 0.012, -0.004, 0], elbow, 0.036, 0.039)
    cuff = elbow + (wrist - elbow) * 0.74
    return smin(upper, capsule(p, elbow, cuff, 0.039, 0.046), 0.012)


def sleeve_weights(v, s):
    side = "left" if s > 0 else "right"
    shoulder, elbow, _ = arm_points(s)
    along = (v - shoulder) @ unit(elbow - shoulder)
    seat = smoothstep(-0.035, 0.015, along)
    bend = smoothstep(0.085, 0.145, along)
    return {
        "chest": 1 - seat,
        f"{side}UpperArm": seat * (1 - bend),
        f"{side}LowerArm": seat * bend,
    }


def torso(material="hoodie"):
    v, f, n = polygonize(torso_sdf, (-0.14, 0.43, -0.12), (0.14, 0.87, 0.13), 0.0055 * DETAIL)
    w = torso_weights(v)
    front = n[f].mean(1)[:, 2] > 0
    x = np.where(v[:, 1] < 0.7, np.clip(v[:, 0], -0.1, 0.1), v[:, 0])
    for keep, offset in ((front, 0.0), (~front, 0.5)):
        used, faces = np.unique(f[keep], return_inverse=True)
        u = (x[used] - HOODIE_BOX[0]) / 0.52 * 0.5 + offset
        t = 1 - (v[used, 1] - HOODIE_BOX[1]) / 0.52
        add("Outfit", material, v[used], faces.reshape(-1, 3), n[used],
            {k: a[used] for k, a in w.items()}, np.column_stack([u, t]))


def sleeves(material):
    for s in (1, -1):
        ends = np.array(arm_points(s))
        solid("Outfit", material, lambda p: sleeve_sdf(p, s), ends.min(0) - 0.07, ends.max(0) + 0.07,
              0.005, lambda v: sleeve_weights(v, s))


def hem(material):
    solid(
        "Outfit", material,
        lambda p: profile_tube(
            p, [(0.444, 0.108, 0.089, 0), (0.46, 0.116, 0.097, 0), (0.476, 0.1185, 0.0995, 0)],
            0.006,
        ),
        (-0.13, 0.435, -0.11), (0.13, 0.485, 0.11), 0.005, torso_weights,
    )


def hood_sdf(p, minor=0.0, lift=0.0):
    y = 0.836 + lift - 0.3 * (p[:, 2] + 0.01)
    ring = np.hypot(p[:, 0] / 0.074, (p[:, 2] + 0.012) / 0.066) - 1
    thick = 0.021 + 0.016 * smoothstep(0.03, -0.07, p[:, 2]) + minor
    collar = np.hypot(ring * 0.07, p[:, 1] - y) - thick
    bag = ellipsoid(p, (0, 0.79, -0.084), (0.076 + minor, 0.062, 0.036 + minor))
    return smin(collar, bag, 0.03)


def hood(material):
    solid("Outfit", material, hood_sdf, (-0.13, 0.7, -0.15), (0.13, 0.91, 0.1), 0.0055,
          {"chest": 1.0})


def collar(material, thick=0.013, lift=0.0):
    def sdf(p):
        y = 0.838 + lift - 0.3 * (p[:, 2] + 0.01)
        ring = np.hypot(p[:, 0] / 0.056, (p[:, 2] + 0.01) / 0.053) - 1
        return np.hypot(ring * 0.055, (p[:, 1] - y) * 0.6) - thick

    solid("Outfit", material, sdf, (-0.1, 0.77, -0.1), (0.1, 0.92, 0.1), 0.0045,
          {"chest": 1.0})


def drawstring(s, cord, tip):
    string = spline(
        [(s * 0.026, 0.812, 0.071), (s * 0.03, 0.775, 0.081), (s * 0.031, 0.735, 0.0835)],
        12,
    )
    v, f, n, *_ = lock(string, lambda t: 0 * t + 0.0042, lambda t: 0 * t + 0.0042,
                       np.array([0, 0, 1.0]), 12, 8, 1)
    add("Outfit", cord, v, f, n, {"chest": 1.0})
    solid(
        "Outfit", tip,
        lambda p: capsule(p, (s * 0.031, 0.735, 0.084), (s * 0.031, 0.722, 0.085), 0.0068),
        (s * 0.031 - 0.012, 0.708, 0.07), (s * 0.031 + 0.012, 0.75, 0.097), 0.003,
        {"chest": 1.0},
    )


def cuff(s, material):
    side = "left" if s > 0 else "right"
    shoulder, elbow, wrist = arm_points(s)
    d = unit(wrist - elbow)
    a, b = elbow + (wrist - elbow) * 0.95, elbow + (wrist - elbow) * 1.14
    solid(
        "Outfit", material,
        lambda p: smax(
            capsule(p, a - d * 0.03, b + d * 0.03, 0.0365, 0.0335),
            np.abs((p - (a + b) / 2) @ d) - 0.0115, 0.006,
        ),
        np.minimum(a, b) - 0.05, np.maximum(a, b) + 0.05, 0.004,
        {f"{side}LowerArm": 1.0},
    )


# Hands, modelled directly in the lowered pose from T pose coordinates


def hand_sdf(p, s):
    side = "left" if s > 0 else "right"
    root = vrm.position[f"{side}UpperArm"]
    q = (p - root) @ rotation(-s * ARM) + root
    q = (q - vrm.position[f"{side}Hand"]) * [s, 1, 1]
    d = capsule(q, (-0.02, 0, 0), (0.01, 0, 0), 0.019, 0.02)
    d = smin(d, ellipsoid(q, (0.03, -0.001, 0.0), (0.027, 0.014, 0.025)), 0.015)
    fingers = 9.0
    for z, length in ((0.017, 0.066), (0.006, 0.072), (-0.0055, 0.069), (-0.0165, 0.06)):
        middle = (length - 0.012, -0.004, z)
        one = np.minimum(
            capsule(q, (0.035, 0, z * 0.95), middle, 0.0078, 0.0074),
            capsule(q, middle, (length + 0.004, -0.012, z), 0.0074, 0.0066),
        )
        fingers = smin(fingers, one, 0.0025)
    thumb = capsule(q, (0.014, -0.003, 0.018), (0.04, -0.008, 0.036), 0.0092, 0.0076)
    return smin(smin(d, fingers, 0.006), thumb, 0.01)


def hands():
    for s, side in ((1, "left"), (-1, "right")):
        center = lowered(side, vrm.position[f"{side}Hand"] + [s * 0.03, 0, 0])
        solid("Body", "skin", lambda p: hand_sdf(p, s), center - 0.075, center + 0.075,
              0.0032, {f"{side}Hand": 1.0})


# Skirt and legs


def skirt(bands, drop=0.118, spread=0.062, folds=20):
    around, down = 240, 14
    angle = np.arange(around) / around * 2 * np.pi
    t = np.linspace(0, 1, down)
    saw = (angle * folds / (2 * np.pi)) % 1
    pleat = np.where(saw < 0.72, saw / 0.72, (1 - saw) / 0.28) - 0.5
    a = 0.086 + spread * t[:, None] + pleat * (0.004 + 0.012 * t[:, None])
    b = a - 0.018
    y = np.repeat((0.475 - drop * t)[:, None], around, 1)
    v = np.stack([a * np.sin(angle), y, b * np.cos(angle)], -1).reshape(-1, 3)
    for low, high, material in bands:
        f = []
        for i in range(low, high):
            for j in range(around):
                k = (j + 1) % around
                p, q, r, w = (
                    i * around + j, i * around + k,
                    (i + 1) * around + k, (i + 1) * around + j,
                )
                f += [[p, w, r], [p, r, q]]
        f = np.array(f)
        add("Outfit", material, v, f, vertex_normals(v, f), {"hips": 1.0})


def shorts(material):
    solid(
        "Outfit", material,
        lambda p: smin(
            profile_tube(p, [(0.41, 0.09, 0.066, 0), (0.44, 0.095, 0.07, 0), (0.48, 0.094, 0.07, 0)], 0.02),
            np.minimum(
                capsule(p, (0.05, 0.43, 0), (0.053, 0.375, 0.001), 0.05, 0.05),
                capsule(p, (-0.05, 0.43, 0), (-0.053, 0.375, 0.001), 0.05, 0.05),
            ),
            0.01,
        ),
        (-0.12, 0.31, -0.1), (0.12, 0.5, 0.1), 0.006, {"hips": 1.0},
    )


def leg_sdf(p, s, grow=0.0):
    hip, knee = (s * 0.052, 0.45, 0), (s * 0.054, 0.255, 0.006)
    ankle = (s * 0.056, 0.06, -0.006)
    d = smin(capsule(p, hip, knee, 0.044 + grow, 0.0325 + grow),
             capsule(p, knee, ankle, 0.0325 + grow, 0.025 + grow), 0.02)
    return smin(d, ellipsoid(p, (s * 0.055, 0.185, -0.008), (0.031 + grow, 0.06, 0.032 + grow)), 0.02)


def band(p, y, half):
    return np.abs(p[:, 1] - y) - half


def trousers(material, grow=0.0105, low=0.085):
    shorts(material)
    for s in (1, -1):
        x = s * 0.055
        solid("Outfit", material,
              lambda p: smax(leg_sdf(p, s, grow), low - p[:, 1], 0.004),
              (x - 0.07, low - 0.015, -0.08), (x + 0.07, 0.52, 0.08), 0.005, leg_weights)


def boots(main, sole, top, height=0.17):
    for s in (1, -1):
        x = s * 0.059

        def shoe(p):
            d = ellipsoid(p, (x, 0.036, 0.026), (0.039, 0.044, 0.064))
            shaft = capsule(p, (s * 0.057, 0.05, -0.01), (s * 0.055, height, -0.006),
                            0.035, 0.042)
            return smax(smin(d, shaft, 0.022), 0.022 - p[:, 1], 0.004)

        low, high = np.array([x - 0.06, -0.01, -0.075]), np.array([x + 0.06, height + 0.05, 0.11])
        solid("Outfit", main, lambda p: smax(shoe(p), p[:, 1] - height, 0.006),
              low, high, 0.005, leg_weights)
        solid("Outfit", top,
              lambda p: smax(shoe(p) - 0.004, np.abs(p[:, 1] - height + 0.008) - 0.011, 0.004),
              low + [0, height - 0.04, 0], high, 0.0045, leg_weights)
        solid("Outfit", sole,
              lambda p: rounded_box(p, (x, 0.016, 0.022), (0.041, 0.016, 0.071), 0.0155),
              low, high - [0, height - 0.02, 0], 0.005, leg_weights)


def legs():
    for s in (1, -1):
        x = s * 0.055
        solid("Body", "skin", lambda p: smax(leg_sdf(p, s), 0.1 - p[:, 1], 0.003),
              (x - 0.06, 0.08, -0.07), (x + 0.06, 0.42, 0.07), 0.005, leg_weights)


def sneaker_legs(sock, stripe, main, sole_color, lace, collar, heel):
    for s in (1, -1):
        lo = np.array([min(s * 0.055 - 0.06, s * 0.055 + 0.06), 0.0, -0.07])
        hi = np.array([max(s * 0.055 - 0.06, s * 0.055 + 0.06), 0.42, 0.11])
        solid("Body", "skin", lambda p: smax(leg_sdf(p, s), 0.17 - p[:, 1], 0.003),
              lo + [0, 0.15, 0], hi, 0.005, leg_weights)
        # Slouchy socks with stripes
        solid("Outfit", sock,
              lambda p: smax(leg_sdf(p, s, 0.0045), band(p, 0.125, 0.08), 0.004),
              lo + [0, 0.03, 0], hi - [0, 0.19, 0], 0.005, leg_weights)
        for y in (0.186, 0.168):
            solid("Outfit", stripe,
                  lambda p: smax(leg_sdf(p, s, 0.0072), band(p, y, 0.0048), 0.002),
                  lo + [0, 0.15, 0], hi - [0, 0.2, 0], 0.004, leg_weights)
        x = s * 0.059

        def sole(p, x=x):
            return rounded_box(p, (x, 0.016, 0.022), (0.041, 0.016, 0.073), 0.0155)

        def upper(p, x=x, s=s):
            d = ellipsoid(p, (x, 0.035, 0.028), (0.039, 0.044, 0.066))
            d = smin(d, ellipsoid(p, (x, 0.045, -0.018), (0.034, 0.05, 0.034)), 0.02)
            d = smin(d, capsule(p, (s * 0.057, 0.06, -0.008), (s * 0.057, 0.088, -0.01), 0.034, 0.035), 0.015)
            d = smax(d, p[:, 1] - 0.102, 0.008)
            return smax(d, 0.022 - p[:, 1], 0.004)

        low, high = np.array([x - 0.055, -0.01, -0.07]), np.array([x + 0.055, 0.12, 0.11])
        solid("Outfit", sole_color, sole, low, high - [0, 0.07, 0], 0.005, leg_weights)
        solid("Outfit", main, upper, low, high, 0.005, leg_weights)
        solid("Outfit", sole_color,
              lambda p: smax(upper(p) - 0.0025, 0.068 - p[:, 2] + 0.5 * (p[:, 1] - 0.03), 0.003),
              low, high, 0.0045, leg_weights)
        for i, z in enumerate((0.036, 0.05)):
            solid("Outfit", lace,
                  lambda p: smax(
                      smax(upper(p) - 0.0035, np.abs(p[:, 2] - z + 0.25 * (p[:, 1] - 0.07)) - 0.0042, 0.002),
                      np.abs(p[:, 0] - x) - 0.017, 0.003),
                  low + [0, 0.04, 0], high, 0.0035, leg_weights)
        solid("Outfit", collar,
              lambda p: smax(upper(p) - 0.0022, 0.09 - p[:, 1], 0.003),
              low + [0, 0.06, 0], high, 0.0045, leg_weights)
        solid("Outfit", heel,
              lambda p: smax(upper(p) - 0.0025, p[:, 2] + 0.034 + 0.2 * (p[:, 1] - 0.05), 0.003),
              low, high - [0, 0.035, 0], 0.0045, leg_weights)


# Hair

SKULL = np.array([0, 1.055, -0.008])
SKULL_R = np.array([0.133, 0.148, 0.135])


def around(phi, y, off, flare=0.0):
    """Point on a shell around the skull, hanging straight below its middle."""
    a = np.radians(phi)
    r = SKULL_R + off
    t = np.clip((y - SKULL[1]) / r[1], 0, 1)
    k = np.sqrt(1 - t * t)
    low = max(SKULL[1] - y, 0)
    return np.array([
        np.sin(a) * (r[0] * k + flare * low), y,
        SKULL[2] + np.cos(a) * (r[2] * k + flare * low),
    ])


def outward(c):
    q = (c - SKULL) / SKULL_R**2
    q[:, 1] = np.maximum(q[:, 1], 0)
    return unit(q)


def hair_uv(v, across):
    return np.column_stack([across, 1 - (v[:, 1] - HAIR_LOW) / HAIR_SPAN])


def taper(size, start=0.45, peak=0.45, sharp=0.8, curve=2.2):
    def f(t):
        grow = start + (1 - start) * smoothstep(0, peak, t)
        return size * grow * (1 - np.clip((t - peak) / (1 - peak), 0, 1) ** curve) ** sharp
    return f


def strand(points, width, thick, bones="head", material="hair", wrap=3.0, shift=0.0,
           start=0.45, peak=0.45, tip=(0.8, 2.2)):
    v, f, n, across, _ = lock(points, taper(width, start, peak, *tip), taper(thick, 0.6, peak),
                              outward, 24, 12, 0.5, wrap)
    if bones == "head":
        w = {"head": 1.0}
    else:
        names = SPRINGS[bones]
        ys = [unseat(vrm.position[k][1]) for k in names]
        w = chain_weights(names[:-1], v[:, 1], [ys[0] + 0.03, *ys[1:-1], ys[-1]], "head")
    add("Hair", material, v, f, n, w, hair_uv(v, across * 0.249 + shift % 1))


def cap_sdf(p):
    d = ellipsoid(p, SKULL, SKULL_R + 0.0125)
    # Keep the face open below the hairline
    cut = 1.092 - p[:, 1] - 1.3 * np.maximum(0.055 - p[:, 2], 0)
    return smax(smax(d, cut, 0.008), 0.985 - p[:, 1], 0.01)


def cap():
    solid("Hair", "hair", cap_sdf, (-0.16, 0.97, -0.165), (0.16, 1.22, 0.155), 0.0055,
          {"head": 1.0},
          lambda v, n: hair_uv(v, (np.arctan2(v[:, 0], v[:, 2]) / np.pi * 0.98 + 1) / 2))


# Face features. Every feature is a flat curve shape wrapped onto the face,
# and each expression is the same mesh with different curves.

# Per character tweaks of the drawn features
STYLE = {"eye": 1.0, "lash": 1.0, "brow": 1.0, "fang": 1.0}
EYE_X, EYE_Y, EYE_W = 0.0535, 0.985, 0.0345


def lids(shape, s):
    top, low = lid_curves(shape, s)
    return top * STYLE["eye"], low * STYLE["eye"]


def lid_curves(shape, s):
    """Upper and lower lid height for eye coordinate s, inner to outer."""
    e = np.clip(1 - np.abs(s) ** 2.5, 0, 1)
    corner = -0.004 * np.maximum(s, 0)
    if shape == "open":
        return 0.033 * e**0.55 + corner, -0.0295 * e**0.62 + corner
    if shape == "blink":
        y = -0.012 - 0.0085 * (1 - s * s)
        return y, y
    if shape == "happy":
        y = -0.013 + 0.0175 * (1 - s * s)
        return y, y
    if shape == "relaxed":
        return 0.012 * e**0.6 + corner, -0.0225 * e**0.62 + corner
    if shape == "angry":
        top = 0.033 * e**0.55 + corner
        return np.minimum(top, 0.014 + 0.012 * s) * (e > 0) , -0.0265 * e**0.62 + corner
    if shape == "sad":
        top = 0.033 * e**0.55 + corner
        return np.minimum(top, 0.016 - 0.012 * s) * (e > 0), -0.026 * e**0.62 + corner
    return 0.037 * e**0.5 + corner, -0.033 * e**0.55 + corner


BROWS = {
    "open": (0.0425, 0.004, 0.0), "happy": (0.043, 0.006, 0.0),
    "relaxed": (0.041, 0.005, -0.002), "angry": (0.034, 0.001, 0.0075),
    "sad": (0.040, 0.002, -0.0075), "surprised": (0.0475, 0.006, 0.0),
}


def wrap_face(points, layer):
    return on_head(np.column_stack([points, face_z(points) + layer]))


def stroke(curve, widths):
    d = unit(np.gradient(curve, axis=0))
    normal = np.column_stack([-d[:, 1], d[:, 0]]) * np.asarray(widths)[:, None]
    return np.stack([curve + normal, curve, curve - normal], 1).reshape(-1, 2)


def sheet(rows, columns):
    f = []
    for i in range(rows - 1):
        for j in range(columns - 1):
            a = i * columns + j
            f += [[a, a + 1, a + columns + 1], [a, a + columns + 1, a + columns]]
    return np.array(f)


def eye_part(kind, s, shape):
    if kind == "white":
        t = np.linspace(-0.97, 0.97, 21)
        top, low = lids(shape, t)
        k = np.linspace(0, 1, 11)
        y = low[:, None] * (1 - k) + top[:, None] * k
        p = np.column_stack([np.repeat(t, 11) * EYE_W, y.reshape(-1)])
        rows, columns = 21, 11
    elif kind == "lash":
        t = np.linspace(-0.97, 0.985, 30)
        top, _ = lids(shape, t)
        curve = np.column_stack([t * EYE_W, top])
        wing = curve[-1] + np.array([[0.0028, 0.0012], [0.0058, 0.0042]])
        curve = np.vstack([curve, wing])
        u = np.linspace(0, 1, 32)
        width = 0.0007 + 0.0040 * smoothstep(0, 0.45, u) * (1 - smoothstep(0.86, 1, u) * 0.93)
        p, rows, columns = stroke(curve + [0, 0.001], width * STYLE["lash"]), 32, 3
    elif kind == "low":
        t = np.linspace(-0.55, 0.97, 24)
        _, low = lids(shape, t)
        u = np.linspace(0, 1, 24)
        p = stroke(np.column_stack([t * EYE_W, low]), 0.0002 + 0.0011 * np.sin(np.pi * u**0.6))
        rows, columns = 24, 3
    elif kind == "fold":
        t = np.linspace(-0.55, 0.8, 20)
        top, _ = lids(shape, t)
        p = stroke(np.column_stack([t * EYE_W, top + 0.0072]),
                   0.0001 + 0.0007 * np.sin(np.pi * np.linspace(0, 1, 20)))
        rows, columns = 20, 3
    else:
        t = np.linspace(-0.8, 0.85, 20)
        lift, arch, tilt = BROWS.get(shape, BROWS["open"])
        y = lift + arch * (1 - t * t) + tilt * t
        p = stroke(np.column_stack([t * EYE_W, y]),
                   0.0002 + STYLE["brow"] * 0.0019 * np.sin(np.pi * np.linspace(0, 1, 20) ** 0.75))
        rows, columns = 20, 3
    p = np.column_stack([s * (p[:, 0] + EYE_X), p[:, 1] + EYE_Y])
    return p, sheet(rows, columns)


MOUTHS = {
    # Half width, corner lift, upper middle, lower middle
    "open": (0.0135, 0.0034, 0.0, 0.0),
    "happy": (0.0175, 0.0045, 0.0005, -0.0165),
    "relaxed": (0.0145, 0.0048, 0.0, 0.0),
    "angry": (0.0125, -0.004, 0.0022, 0.0),
    "sad": (0.0105, -0.0035, 0.0018, 0.0),
    "surprised": (0.0075, 0.0, 0.0065, -0.0085),
    "aa": (0.0145, 0.0015, 0.0035, -0.0175),
    "ih": (0.0165, 0.002, 0.001, -0.0065),
    "ou": (0.0065, 0.0, 0.0038, -0.0058),
    "ee": (0.0155, 0.001, 0.0022, -0.0095),
    "oh": (0.0095, 0.0, 0.006, -0.0115),
}
MOUTH_Y = 0.933


def mouth_part(kind, shape):
    half, corner, up, down = MOUTHS[shape]

    def curves(s):
        base = corner * s * s
        e = np.clip(1 - np.abs(s) ** 2.4, 0, 1)
        return base + up * e**0.6, base + down * e**0.55

    if kind == "inside":
        s = np.linspace(-1, 1, 21)
        top, low = curves(s)
        k = np.linspace(0, 1, 7)
        y = low[:, None] * (1 - k) + top[:, None] * k
        p = np.column_stack([np.repeat(s, 7) * half, y.reshape(-1)])
        rows, columns = 21, 7
    elif kind == "fang":
        size = {"happy": 0.0055, "aa": 0.0055, "ih": 0.0035, "ee": 0.0045}.get(shape, 0) * STYLE["fang"]
        x = np.array([0.42, 0.62, 0.82])
        top, _ = curves(x)
        drop = np.array([0, size, 0])
        p = np.column_stack([np.tile(x * half, 2), np.concatenate([top - drop, top])])
        p = p.reshape(2, 3, 2).transpose(1, 0, 2).reshape(-1, 2)
        rows, columns = 3, 2
    else:
        s = np.linspace(-1, 1, 25)
        top, low = curves(s)
        y = top if kind == "upper" else low
        p = stroke(np.column_stack([s * half, y]),
                   0.0004 + 0.0008 * (1 - np.abs(s) ** 3))
        rows, columns = 25, 3
    return p * 1.15 + [0, MOUTH_Y], sheet(rows, columns)


TARGETS = [
    "happy", "angry", "sad", "relaxed", "surprised", "blinkLeft", "blinkRight",
    "aa", "ih", "ou", "ee", "oh",
]


def feature(material, layer, build, eye_side=0):
    base, f = build("open")
    v = wrap_face(base, layer)
    # The closed mouth has no area, so read the winding from an open one
    q = wrap_face(build("aa")[0], layer) if not eye_side else v
    a, b, c = q[f[:, 0]], q[f[:, 1]], q[f[:, 2]]
    if np.cross(b - a, c - a)[:, 2].sum() < 0:
        f = f[:, ::-1]
    morphs = []
    for target in TARGETS:
        shape = "open"
        if eye_side:
            if target == {1: "blinkLeft", -1: "blinkRight"}[eye_side]:
                shape = "blink"
            elif target in ("happy", "angry", "sad", "relaxed", "surprised"):
                shape = target
        elif target in MOUTHS:
            shape = target
        morphs.append(wrap_face(build(shape)[0], layer))
    uv = np.zeros((len(v), 2))
    if material == "eye":
        x = base[:, 0] * eye_side - EYE_X
        uv = np.column_stack([0.5 + eye_side * (x + 0.002) / 0.09, 0.5 - (base[:, 1] - EYE_Y - 0.0005) / 0.081])
    elif material == "mouth":
        k = np.tile(np.linspace(1, 0, 7), 21)
        uv = np.column_stack([np.repeat(np.linspace(0, 1, 21), 7), k])
    n = np.tile([0, 0, 1.0], (len(v), 1))
    return vrm.primitive(v, f, n, {"head": 1.0}, M[material], uv, morphs)


def face_features():
    features = []
    for s in (1, -1):
        for kind, material, layer in (
            ("white", "eye", 0.0014), ("fold", "fold", 0.0014), ("low", "ink", 0.0019),
            ("lash", "ink", 0.0024), ("brow", "brow", 0.0024),
        ):
            features.append(feature(material, layer, lambda shape: eye_part(kind, s, shape), s))
    for kind, material, layer in (
        ("inside", "mouth", 0.0012), ("fang", "white", 0.0016),
        ("lower", "ink", 0.002), ("upper", "ink", 0.0021),
    ):
        features.append(feature(material, layer, lambda shape: mouth_part(kind, shape)))
    return features


def shade_uv(v, height=0.45):
    """Flat hair color, taken from one height of the hair map."""
    return np.column_stack([np.full(len(v), 0.125), np.full(len(v), 1 - height)])


# Assemble


def expression(face_node, *targets, mouth="none", blink="none", look="none"):
    return {
        "morphTargetBinds": [
            {"node": face_node, "index": TARGETS.index(t), "weight": 1.0} for t in targets
        ],
        "isBinary": False, "overrideMouth": mouth,
        "overrideBlink": blink, "overrideLookAt": look,
    }


def gaze(x, y):
    return {
        "textureTransformBinds": [
            {"material": M["eye"], "scale": [1, 1], "offset": [x, y]}
        ]
    }


def spring(name, stiffness, drag, radius, groups):
    joints = [
        {"node": vrm.bones[bone], "hitRadius": radius, "stiffness": stiffness,
         "gravityPower": 0, "gravityDir": [0, -1, 0], "dragForce": drag}
        for bone in SPRINGS[name]
    ]
    return {"name": name, "joints": joints, "colliderGroups": groups}


def finish(name, springs):
    """Writes the file named on the command line."""
    features = face_features()
    groups = {}
    for (group, material), items in parts.items():
        names = sorted({k for item in items for k in item[3]})
        offset, faces = 0, []
        for v, f, *_ in items:
            faces.append(f + offset)
            offset += len(v)
        weights = {
            k: np.concatenate(
                [np.broadcast_to(item[3].get(k, 0.0), len(item[0])) for item in items]
            )
            for k in names
        }
        uv = np.concatenate(
            [np.zeros((len(i[0]), 2)) if i[4] is None else i[4] for i in items]
        )
        v = np.concatenate([i[0] for i in items])
        f = np.concatenate(faces)
        n = np.concatenate([i[2] for i in items])
        used, f = np.unique(f, return_inverse=True)
        groups.setdefault(group, []).append(
            vrm.primitive(v[used], f.reshape(-1, 3), n[used],
                          {k: w[used] for k, w in weights.items()}, M[material], uv[used])
        )
    for group, primitives in groups.items():
        vrm.mesh(group, primitives)
    face_node = len(vrm.nodes) + vrm.mesh("Expressions", features, TARGETS)

    humanoid = {
        bone: {"node": vrm.bones[bone]}
        for bone in vrm.bones
        if not any(bone in names for names in SPRINGS.values())
    }

    extensions = {
        "VRMC_vrm": {
            "specVersion": "1.0",
            "meta": {
                "name": name,
                "version": "1.0",
                "authors": ["GitChan Team"],
                "licenseUrl": "https://vrm.dev/licenses/1.0/",
                "avatarPermission": "onlyAuthor",
                "allowExcessivelyViolentUsage": False,
                "allowExcessivelySexualUsage": False,
                "commercialUsage": "personalNonProfit",
                "allowPoliticalOrReligiousUsage": False,
                "allowAntisocialOrHateUsage": False,
                "creditNotation": "required",
                "allowRedistribution": True,
                "modification": "prohibited",
            },
            "humanoid": {"humanBones": humanoid},
            "expressions": {
                "preset": {
                    "happy": expression(face_node, "happy", mouth="block", blink="block"),
                    "angry": expression(face_node, "angry", mouth="block"),
                    "sad": expression(face_node, "sad", mouth="block"),
                    "relaxed": expression(face_node, "relaxed", mouth="block"),
                    "surprised": expression(face_node, "surprised", mouth="block", blink="block"),
                    "blink": expression(face_node, "blinkLeft", "blinkRight"),
                    "blinkLeft": expression(face_node, "blinkLeft"),
                    "blinkRight": expression(face_node, "blinkRight"),
                    **{k: expression(face_node, k) for k in ("aa", "ih", "ou", "ee", "oh")},
                    "neutral": {},
                    "lookLeft": gaze(-0.09, 0), "lookRight": gaze(0.09, 0),
                    "lookUp": gaze(0, 0.07), "lookDown": gaze(0, -0.07),
                }
            },
            "lookAt": {
                "offsetFromHeadBone": [0, 0.095, 0.12],
                "type": "expression",
                **{
                    k: {"inputMaxValue": 45, "outputScale": 1.0}
                    for k in ("rangeMapHorizontalInner", "rangeMapHorizontalOuter",
                              "rangeMapVerticalDown", "rangeMapVerticalUp")
                },
            },
        },
        "VRMC_springBone": {
            "specVersion": "1.0",
            "colliders": [
                {"node": vrm.bones["head"],
                 "shape": {"sphere": {"offset": [0, 0.15, -0.005], "radius": 0.115}}},
                {"node": vrm.bones["chest"],
                 "shape": {"capsule": {"offset": [0, 0, 0], "tail": [0, 0.11, 0], "radius": 0.06}}},
            ],
            "colliderGroups": [{"name": "body", "colliders": [0, 1]}],
            "springs": [spring(*item) for item in springs],
        },
    }
    size = vrm.save(sys.argv[1], extensions, "GitChan avatar builder")
    vertices = sum(len(i[0]) for items in parts.values() for i in items)
    print(f"{sys.argv[1]}: {size / 1e6:.2f} MB, about {vertices} vertices")
