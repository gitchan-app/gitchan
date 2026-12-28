"""Small numpy toolkit that models meshes and writes a VRM 1.0 file."""

import io
import json
import struct

import numpy as np


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def linear(color):
    rgb = np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    out = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return [round(float(c), 5) for c in out]


def spline(points, n):
    """Centripetal style Catmull Rom curve through the points."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    count = len(p) - 3
    t = np.linspace(0, count, n)
    i = np.minimum(t.astype(int), count - 1)
    f = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (
        2 * b
        + (c - a) * f
        + (2 * a - 5 * b + 4 * c - d) * f**2
        + (3 * b - a - 3 * c + d) * f**3
    )


# Signed distance shapes


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ellipsoid(p, c, r):
    q = p - np.asarray(c, float)
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def capsule(p, a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = ra if rb is None else rb
    h = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - h[:, None] * (b - a), axis=1) - (
        ra + (rb - ra) * h
    )


def rounded_box(p, c, half, r):
    q = np.abs(p - np.asarray(c, float)) - (np.asarray(half, float) - r)
    return (
        np.linalg.norm(np.maximum(q, 0), axis=1)
        + np.minimum(q.max(axis=1), 0)
        - r
    )


def profile_tube(p, rows, r=0.01):
    """Vertical elliptic tube. Rows hold y, half width, half depth, z center."""
    rows = np.asarray(rows, float)
    fine = spline(rows, 80)
    fine = fine[np.argsort(fine[:, 0])]
    a, b, z = (np.interp(p[:, 1], fine[:, 0], fine[:, i]) for i in (1, 2, 3))
    side = (np.hypot(p[:, 0] / a, (p[:, 2] - z) / b) - 1) * np.minimum(a, b)
    lid = np.maximum(p[:, 1] - rows[:, 0].max(), rows[:, 0].min() - p[:, 1])
    q0, q1 = side + r, lid + r
    return (
        np.hypot(np.maximum(q0, 0), np.maximum(q1, 0))
        + np.minimum(np.maximum(q0, q1), 0)
        - r
    )


def gradient(f, p, e=4e-4):
    g = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        g[:, i] = (f(p + d) - f(p - d)) / (2 * e)
    return g


def polygonize(f, lo, hi, h):
    """Surface nets, then a projection onto the exact surface."""
    axes = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    shape = tuple(len(a) for a in axes)
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    d = np.concatenate(
        [f(chunk) for chunk in np.array_split(grid, len(grid) // 200000 + 1)]
    ).reshape(shape)
    inside = d < 0
    cells = tuple(n - 1 for n in shape)
    total = np.zeros(cells + (3,))
    count = np.zeros(cells)
    for axis in range(3):
        u, v = [i for i in range(3) if i != axis]
        for du in (0, 1):
            for dv in (0, 1):
                s0 = [None] * 3
                s0[axis] = slice(0, -1)
                s0[u] = slice(du, du + cells[u])
                s0[v] = slice(dv, dv + cells[v])
                s1 = list(s0)
                s1[axis] = slice(1, None)
                d0, d1 = d[tuple(s0)], d[tuple(s1)]
                cross = (d0 < 0) != (d1 < 0)
                t = np.where(cross, d0 / np.where(cross, d0 - d1, 1), 0)
                total[..., axis] += t
                total[..., u] += cross * du
                total[..., v] += cross * dv
                count += cross
    active = count > 0
    index = np.full(cells, -1)
    index[active] = np.arange(active.sum())
    base = np.stack(np.nonzero(active), 1)
    verts = np.asarray(lo) + (base + total[active] / count[active][:, None]) * h
    faces = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        s0 = [slice(1, -1)] * 3
        s1 = [slice(1, -1)] * 3
        s0[axis], s1[axis] = slice(0, -1), slice(1, None)
        a, b = inside[tuple(s0)], inside[tuple(s1)]
        e = np.stack(np.nonzero(a != b), 1)
        flip = a[a != b]
        e[:, u] += 1
        e[:, v] += 1

        def cell(du, dv):
            c = e.copy()
            c[:, u] -= du
            c[:, v] -= dv
            return index[c[:, 0], c[:, 1], c[:, 2]]

        q = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1)
        q = np.where(flip[:, None], q, q[:, ::-1])
        faces += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    for _ in range(4):
        g = gradient(f, verts)
        step = f(verts)[:, None] * g / np.maximum((g * g).sum(1), 0.05)[:, None]
        verts = verts - np.clip(step, -h, h)
    return verts, np.concatenate(faces), unit(gradient(f, verts))


def vertex_normals(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], fn)
    return unit(n)


def lock(points, width, thick, outward, n=22, ring=12, back=0.45, wrap=0.0):
    """Swept lens shaped tube for hair, ears and tails.

    Outward maps center points to surface normals. Wrap bends the edges
    toward the inside so a wide lock hugs the head.
    """
    c = spline(points, n)
    t = np.linspace(0, 1, n)
    tangent = unit(np.gradient(c, axis=0))
    out = outward(c) if callable(outward) else np.tile(outward, (n, 1))
    out = unit(out - (out * tangent).sum(1, keepdims=True) * tangent)
    side = np.cross(tangent, out)
    w, h = np.maximum(width(t), 4e-4), np.maximum(thick(t), 3e-4)
    a = np.arange(ring) / ring * 2 * np.pi
    x, y = np.cos(a), np.sin(a)
    y = np.where(y > 0, y, y * back)
    v = (
        c[:, None]
        + side[:, None] * (w[:, None] * x)[..., None]
        + out[:, None]
        * (h[:, None] * y - wrap * (w[:, None] * x) ** 2)[..., None]
    ).reshape(-1, 3)
    f = []
    for i in range(n - 1):
        for j in range(ring):
            k = (j + 1) % ring
            p, q, r, s = (
                i * ring + j,
                i * ring + k,
                (i + 1) * ring + k,
                (i + 1) * ring + j,
            )
            f += [[p, q, r], [p, r, s]]
    m = len(v)
    v = np.vstack([v, c[0], c[-1]])
    for j in range(ring):
        k = (j + 1) % ring
        f += [[m, k, j], [m + 1, (n - 1) * ring + j, (n - 1) * ring + k]]
    f = np.array(f)
    solid = np.einsum(
        "ij,ij->i", v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])
    ).sum()
    if solid < 0:
        f = f[:, ::-1]
    across = np.append(np.tile(x * 0.5 + 0.5, n), [0.5, 0.5])
    along = np.append(np.repeat(t, ring), [0, 1])
    return v, f, vertex_normals(v, f), across, along


class Vrm:
    def __init__(self):
        self.blob = bytearray()
        self.views, self.accessors, self.images = [], [], []
        self.materials, self.nodes, self.meshes = [], [], []
        self.bones, self.position = {}, {}

    def view(self, data, target=None):
        self.blob += b"\0" * (-len(self.blob) % 4)
        entry = {
            "buffer": 0,
            "byteOffset": len(self.blob),
            "byteLength": len(data),
        }
        if target:
            entry["target"] = target
        self.blob += data
        self.views.append(entry)
        return len(self.views) - 1

    def accessor(self, array, kind, component, target=None, bounds=False):
        types = {5126: "<f4", 5123: "<u2", 5125: "<u4"}
        a = np.ascontiguousarray(array, dtype=types[component])
        entry = {
            "bufferView": self.view(a.tobytes(), target),
            "componentType": component,
            "count": len(a),
            "type": kind,
        }
        if bounds:
            entry["min"] = [float(x) for x in a.min(0)]
            entry["max"] = [float(x) for x in a.max(0)]
        self.accessors.append(entry)
        return len(self.accessors) - 1

    def texture(self, image):
        out = io.BytesIO()
        image.save(out, "PNG", optimize=True)
        self.images.append(
            {"bufferView": self.view(out.getvalue()), "mimeType": "image/png"}
        )
        return len(self.images) - 1

    def bone(self, name, parent, position):
        self.nodes.append({"name": name})
        self.bones[name] = len(self.nodes) - 1
        self.position[name] = np.asarray(position, float)
        base = self.position[parent] if parent else np.zeros(3)
        self.nodes[-1]["translation"] = [
            round(float(x), 6) for x in self.position[name] - base
        ]
        if parent:
            self.nodes[self.bones[parent]].setdefault("children", []).append(
                self.bones[name]
            )

    def material(
        self,
        name,
        color="#ffffff",
        shade=None,
        texture=None,
        outline=0.0,
        outline_color="#3a2433",
        shift=-0.05,
        toony=0.92,
        alpha=False,
        double=False,
        rim=None,
    ):
        shade = shade or color
        pbr = {
            "baseColorFactor": linear(color) + [1],
            "metallicFactor": 0,
            "roughnessFactor": 0.9,
        }
        toon = {
            "specVersion": "1.0",
            "shadeColorFactor": linear(shade),
            "shadingShiftFactor": shift,
            "shadingToonyFactor": toony,
            "giEqualizationFactor": 1.0,
            "outlineWidthMode": "worldCoordinates" if outline else "none",
            "outlineWidthFactor": outline,
            "outlineColorFactor": linear(outline_color),
            "outlineLightingMixFactor": 0,
        }
        if rim:
            toon["parametricRimColorFactor"] = linear(rim)
            toon["parametricRimFresnelPowerFactor"] = 5
        if texture is not None:
            pbr["baseColorTexture"] = {"index": texture}
            toon["shadeMultiplyTexture"] = {"index": texture}
        entry = {
            "name": name,
            "pbrMetallicRoughness": pbr,
            "extensions": {
                "KHR_materials_unlit": {},
                "VRMC_materials_mtoon": toon,
            },
        }
        if alpha:
            entry["alphaMode"] = "BLEND"
        if double:
            entry["doubleSided"] = True
        self.materials.append(entry)
        return len(self.materials) - 1

    def primitive(self, v, f, n, weights, material, uv=None, morphs=None):
        names = list(weights)
        w = np.stack([np.broadcast_to(weights[k], len(v)) for k in names], 1)
        order = np.argsort(-w, 1)[:, :4]
        top = np.take_along_axis(w, order, 1)
        joint = np.array([self.bones[k] for k in names])[order]
        if top.shape[1] < 4:
            pad = 4 - top.shape[1]
            top = np.pad(top, ((0, 0), (0, pad)))
            joint = np.pad(joint, ((0, 0), (0, pad)))
        joint = np.where(top > 0, joint, 0)
        top = top / top.sum(1, keepdims=True)
        attributes = {
            "POSITION": self.accessor(v, "VEC3", 5126, 34962, True),
            "NORMAL": self.accessor(n, "VEC3", 5126, 34962),
            "TEXCOORD_0": self.accessor(
                np.zeros((len(v), 2)) if uv is None else uv, "VEC2", 5126, 34962
            ),
            "JOINTS_0": self.accessor(joint, "VEC4", 5123, 34962),
            "WEIGHTS_0": self.accessor(top, "VEC4", 5126, 34962),
        }
        entry = {
            "attributes": attributes,
            "indices": self.accessor(f.reshape(-1), "SCALAR", 5125, 34963),
            "material": material,
        }
        if morphs:
            entry["targets"] = [
                {"POSITION": self.accessor(m - v, "VEC3", 5126, 34962, True)}
                for m in morphs
            ]
        return entry

    def mesh(self, name, primitives, targets=None):
        entry = {"name": name, "primitives": primitives}
        if targets:
            entry["weights"] = [0] * len(targets)
            entry["extras"] = {"targetNames": targets}
        self.meshes.append(entry)
        return len(self.meshes) - 1

    def save(self, path, extensions, generator):
        joints = list(range(len(self.nodes)))
        inverse = np.tile(np.eye(4), (len(joints), 1, 1))
        for name, index in self.bones.items():
            inverse[index, 3, :3] = -self.position[name]
        skin = {
            "joints": joints,
            "skeleton": 0,
            "inverseBindMatrices": self.accessor(
                inverse.reshape(-1, 16), "MAT4", 5126
            ),
        }
        first = len(self.nodes)
        nodes = self.nodes + [
            {"name": m["name"], "mesh": i, "skin": 0}
            for i, m in enumerate(self.meshes)
        ]
        self.blob += b"\0" * (-len(self.blob) % 4)
        used = ["KHR_materials_unlit", "VRMC_materials_mtoon", *extensions]
        document = {
            "asset": {"version": "2.0", "generator": generator},
            "extensionsUsed": used,
            "scene": 0,
            "scenes": [{"nodes": [0, *range(first, len(nodes))]}],
            "nodes": nodes,
            "meshes": self.meshes,
            "skins": [skin],
            "materials": self.materials,
            "samplers": [
                {
                    "magFilter": 9729,
                    "minFilter": 9987,
                    "wrapS": 33071,
                    "wrapT": 33071,
                }
            ],
            "textures": [
                {"sampler": 0, "source": i} for i in range(len(self.images))
            ],
            "images": self.images,
            "accessors": self.accessors,
            "bufferViews": self.views,
            "buffers": [{"byteLength": len(self.blob)}],
            "extensions": extensions,
        }
        text = json.dumps(document, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        size = 28 + len(text) + len(self.blob)
        with open(path, "wb") as out:
            out.write(struct.pack("<4sII", b"glTF", 2, size))
            out.write(struct.pack("<I4s", len(text), b"JSON") + text)
            out.write(struct.pack("<I4s", len(self.blob), b"BIN\0"))
            out.write(self.blob)
        return size
