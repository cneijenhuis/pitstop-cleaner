"""
Turns the parts of a car's 3D model into one small mesh of our own, `src/scene/gt3/body.bin`. Run by hand, not part of
the build; the model itself is not in the repository.

    python -I tools/pack-car.py <model.blend> <glass.json> <out.bin>

Needs Python with Blender's module `bpy`. `glass.json` holds the windscreen of the car's shape (`GlassShape`):
    node -e "import('./src/cars/gt3.ts').then((m) => console.log(JSON.stringify(m.GT3.glass)))" > glass.json

What it does: takes the parts listed below (names without their prefix), drops the faces nobody can see from outside,
reduces the number of triangles, takes the normals over from the full model, bakes how much sky each point sees, and
fits the frame of the windscreen to our own glass. Of a pair or a mirrored part only the left half is stored.

The file: "PCM1", the length of the header (u32), the header (JSON, padded to 4 bytes), then for all parts together the
positions (3 x i16), the normals (2 x i8, octahedral), the light (u8) and the corners of the triangles (each as a varint:
how far back from the next new vertex). Everything little-endian. Read by `src/scene/gt3/pack.ts`.
"""
import json, math, struct, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MODEL, GLASS, OUT = sys.argv[-3:]
UNIT = 12000  # steps in a metre
NEAR = 0.3  # how far away a face still takes light (m)

# our name: (sources, triangles to keep, all of them if None). A source ending in _L stands for its pair, too.
PARTS = {
    'body': (['Body'], 6100),
    'mirror': (['Mirror_L'], 300),
    'mirrorGlass': (['MirrorGlass_L'], 24),
    'pane': (['Glass_Side_L', 'Glass_Quarter_L', 'Glass_Hatch_L', 'Glass_Rear'], 300),
    'lamp': (['Headlight_L'], 150),
    'led': (['Headlight_L'], None),
    'tail': (['Taillight'], 200),
    'tailHousing': (['TaillightHousing'], 120),
    'rain': (['RainLight'], None),
    'duct': (['HoodDuct', 'HoodVent'], 200),
    'pins': (['HoodPins'], None),
    'radiator': (['Radiator'], None),
    'grille': (['GrilleInserts'], None),
    'splitter': (['Splitter'], None),
    'canard': (['Canards_L'], None),
    'skirt': (['SideSkirt_L'], 240),
    'diffuser': (['Diffuser'], 300),
    'floor': (['Floor'], None),
    'exhaust': (['Exhaust'], 130),
    'wing': (['RearWing'], 320),
    'endplate': (['WingEndplates'], None),
    'mount': (['WingMounts'], 180),
    'filler': (['FuelFiller'], 190),
    'louvre': (['FenderLouvres_L'], None),
    'handle': (['DoorHandle_L'], 40),
    'jack': (['AirJack'], 60),
    'aerial': (['Antenna', 'AntennaStub'], None),
    'strap': (['TowStrap', 'RearTowStrap'], None),
    'cabin': (['CabinInner'], None),
    'dash': (['Dash'], None),
    'cage': (['RollCage'], 650),
    'net': (['WindowNet'], None),
    'equipment': (['PassengerEquip'], None),
    'rim': (['Wheel_FL'], 480),
}
INSIDE = ('cabin', 'dash', 'cage', 'net', 'equipment')
ROUNDED = ('body', 'mirror', 'pane', 'lamp', 'rim')  # their normals come from the full model
CREASE = 35  # the others have edges from this angle on (degrees)
CLEAR = ('Glass', 'Lens')  # seen through: they hide nothing
WHEEL = Vector((0.845, -1.2535, 0.335))

bpy.ops.wm.open_mainfile(filepath=MODEL, use_scripts=False)
deps = bpy.context.evaluated_depsgraph_get()
source = {o.name.split('_', 1)[1]: o for o in bpy.data.objects if o.type == 'MESH'}
rng = np.random.default_rng(1)


def halves(name):
    """The mesh of a part in the world, without its mirrored half; and whether it has one."""
    o = source[name]
    mirrored = name.endswith('_L') or any(m.type == 'MIRROR' for m in o.modifiers)
    for m in o.modifiers:
        if m.type == 'MIRROR':
            m.show_viewport = False
    deps.update()
    b = bmesh.new()
    b.from_mesh(o.evaluated_get(deps).to_mesh())
    b.transform(o.matrix_world)
    for m in o.modifiers:
        m.show_viewport = True
    deps.update()
    bmesh.ops.triangulate(b, faces=b.faces)
    return b, mirrored


def pieces(b):
    """The connected pieces of a mesh, as lists of faces, with their numbers of vertices."""
    left, out = set(b.faces), []
    while left:
        line, piece = [left.pop()], []
        while line:
            f = line.pop()
            piece.append(f)
            for v in f.verts:
                for g in v.link_faces:
                    if g in left:
                        left.remove(g)
                        line.append(g)
        out.append((piece, len({v for f in piece for v in f.verts})))
    return out


def everything():
    """All that hides something, as one tree."""
    verts, faces = [], []
    for name, o in source.items():
        if any(c in name for c in CLEAR):
            continue
        m = o.evaluated_get(deps).to_mesh()
        at = len(verts)
        on_glass = onto_glass if name == 'Body' else lambda p: p
        verts += [on_glass(o.matrix_world @ v.co) for v in m.vertices]
        faces += [[at + i for i in p.vertices] for p in m.polygons]
    return BVHTree.FromPolygons(verts, faces)


# Directions over the hemisphere around +z, more of them close to it.
k = np.arange(64) + 0.5
SKY = np.stack([np.sqrt(k / 64) * np.cos(k * 2.39996), np.sqrt(k / 64) * np.sin(k * 2.39996), np.sqrt(1 - k / 64)], 1)


def sky(p, n, far, off=0.0008):
    """How open a point is, 0 to 1: what lies closer than `far` takes light away, the closer the more."""
    q = Vector((0, 0, 1)).rotation_difference(n)
    lost = 0
    for d in SKY:
        d = q @ Vector(d)
        hit = WORLD.ray_cast(p + n * off, d, far)[3]
        if hit is not None:
            lost += 1 if far > 5 else 1 - hit / far
    return 1 - lost / len(SKY)


def hidden(f):
    """Whether nobody can see a face from anywhere: not its middle, nor near its corners."""
    mid = f.calc_center_median()
    return all(sky(p, f.normal, 20) < 1e-6 for p in [mid] + [mid.lerp(v.co, 0.8) for v in f.verts])


# The cone of the glass, as in `src/scene/windscreen.ts`, in the model's axes (the nose towards -y, z up).
g = json.load(open(GLASS))
ALONG = np.array([0, math.cos(g['rake']), math.sin(g['rake'])])
OUTWARD = np.array([0, -math.sin(g['rake']), math.cos(g['rake'])])
APEX = np.array([0, g['base']['z'], g['base']['y']]) + ALONG * g['apex']


def cone(p):
    """Distance of a point from the cone, and the direction away from it."""
    def f(p):
        v = p - APEX
        m = -(v @ ALONG) / g['apex']
        return math.hypot(v[0], v @ OUTWARD / g['flat'] + m * g['radius']) - m * g['radius']
    at = f(p)
    grad = np.array([(f(p + e) - at) / 1e-6 for e in np.eye(3) * 1e-6])
    size = np.linalg.norm(grad)
    return at / size, grad / size


def opening():
    """The edge of the model's own windscreen, from the middle of the hood round to that of the roof."""
    pane, _ = halves('Glass_Windshield')
    outer = {f for f in pane.faces if f.normal.dot(Vector(cone(np.array(f.calc_center_median()))[1])) > 0.8}
    rim = {v for f in outer for e in f.edges if sum(g in outer for g in e.link_faces) == 1 for v in e.verts}
    # The middle line is an edge too, for only half of the glass is there: of it only the ends.
    middle = sorted((v.co.copy() for v in rim if v.co.x < 1e-3), key=lambda c: c.y)
    side = [v.co.copy() for v in rim if v.co.x >= 1e-3]
    centre = (middle[0] + middle[-1]) / 2
    side.sort(key=lambda c: math.atan2(c.y - centre.y, c.x))
    return [middle[0], *side, middle[-1]]


EDGE = opening()
OFF = [cone(np.array(p)) for p in EDGE]
print('opening', len(EDGE), 'off by', round(min(o[0] for o in OFF), 4), 'to', round(max(o[0] for o in OFF), 4))
PULL = np.array([o[0] * o[1] for o in OFF])
EDGE = np.array(EDGE)


def onto_glass(p):
    """Moves a point of the bodywork close to the opening so that the opening lies on the cone, fading out over 9 cm."""
    left = 1 if p.x >= 0 else -1
    d = np.linalg.norm(EDGE - np.array((p.x * left, p.y, p.z)), axis=1)
    i = int(d.argmin())
    if d[i] >= 0.09:
        return p
    t = 1 - d[i] / 0.09
    x, y, z = PULL[i] * (t * t * (3 - 2 * t))
    return p - Vector((x * left, y, z))


deps.update()
WORLD = everything()


def reduced(b, target):
    """The mesh with about `target` triangles."""
    m = bpy.data.meshes.new('part')
    b.to_mesh(m)
    o = bpy.data.objects.new('part', m)
    bpy.context.scene.collection.objects.link(o)
    if len(m.polygons) > target:
        d = o.modifiers.new('less', 'DECIMATE')
        d.ratio = target / len(m.polygons)
        d.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    out = bmesh.new()
    out.from_mesh(o.evaluated_get(dg).to_mesh())
    bpy.data.objects.remove(o)
    bmesh.ops.triangulate(out, faces=out.faces)
    out.normal_update()
    return out


def strayed(low, full):
    """How far the reduced surface lies from the full one, and the full one from it: the worst and the mean (mm)."""
    out = []
    for a, b in ((low, full), (full, low)):
        tree = BVHTree.FromBMesh(b)
        d = [tree.find_nearest(p)[3] * 1000 for f in a.faces for p in (f.calc_center_median(),)]
        out.append(f'{max(d):.1f}/{sum(d) / len(d):.2f}')
    return ' '.join(out)


def corner_normals(b):
    """The normals at the corners of the full mesh, smooth but over its sharp edges."""
    m = bpy.data.meshes.new('full')
    b.to_mesh(m)
    n = np.empty(len(m.loops) * 3, np.float32)
    m.corner_normals.foreach_get('vector', n)
    return n.reshape(-1, 3, 3)  # all faces are triangles


def shaded(low, full, half):
    """Corners of the reduced mesh as (position, normal), the normals taken from the full one."""
    normals = corner_normals(full)
    full.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(full)
    tris = []
    for f in low.faces:
        if f.calc_area() < 1e-9:
            continue
        mid = f.calc_center_median()
        corners = []
        for v in f.verts:
            p = v.co.lerp(mid, 0.06)
            best, n = 0.55, f.normal.copy()
            for co, _, i, dist in tree.find_nearest_range(p, 0.012):
                hf = full.faces[i]
                agree = hf.normal.dot(f.normal) - dist * 60
                if agree <= best:
                    continue
                a, c, d = (w.co for w in hf.verts)
                w = barycentric(np.array(co), np.array(a), np.array(c), np.array(d))
                best, n = agree, Vector(w @ normals[i]).normalized()
            if n.dot(f.normal) < 0.2:
                n = f.normal.copy()
            co = v.co.copy()
            if half and abs(co.x) < 0.0015:
                co.x = 0
                n.x = 0
                n.normalize()
            corners.append((co, n))
        tris.append(corners)
    return tris


def creased(low):
    """Corners of a mesh with normals of its own, smooth over the edges below `CREASE`."""
    limit = math.cos(math.radians(CREASE))
    out = []
    for f in low.faces:
        if f.calc_area() < 1e-9:
            continue
        corners = []
        for v in f.verts:
            n = Vector()
            for g in v.link_faces:
                if g.normal.dot(f.normal) >= limit:
                    n += g.normal * g.calc_area()
            corners.append((v.co.copy(), n.normalized()))
        out.append(corners)
    return out


def barycentric(p, a, b, c):
    u, v, w = b - a, c - a, p - a
    uu, uv, vv, wu, wv = u @ u, u @ v, v @ v, w @ u, w @ v
    det = uu * vv - uv * uv
    if det < 1e-18:
        return np.array([1, 0, 0.0])
    s, t = (vv * wu - uv * wv) / det, (uu * wv - uv * wu) / det
    r = np.clip([1 - s - t, s, t], 0, 1)
    return r / r.sum()


def welded(tris):
    """Vertices with one normal each: corners at the same place whose normals nearly agree share one."""
    verts, at, out = [], {}, []
    for corners in tris:
        row = []
        for co, n in corners:
            key = tuple(round(c * UNIT) for c in co)
            for i in at.setdefault(key, []):
                if (verts[i][1] / verts[i][2]).normalized().dot(n) > 0.97:
                    verts[i][1] += n
                    verts[i][2] += 1
                    break
            else:
                i = len(verts)
                verts.append([co, n.copy(), 1])
                at[key].append(i)
            row.append(i)
        if len(set(row)) == 3:
            out.append(row)
    return [(v[0], v[1].normalized()) for v in verts], out


def calmed(verts, tris, rounds=6):
    """Normals evened out with those of their neighbours, but not over edges: the paint mirrors every little wave."""
    near = [set() for _ in verts]
    for t in tris:
        for v in t:
            near[v].update(t)
    n = [v[1] for v in verts]
    for _ in range(rounds):
        n = [sum((n[j] for j in near[i] if n[j].dot(n[i]) > 0.93), Vector()).normalized() for i in range(len(n))]
    # On the middle line they stay in it, or both halves would meet in a crease.
    return [(co, Vector((0, m.y, m.z)).normalized() if abs(co.x) < 1e-6 and abs(v.x) < 1e-3 else m) for (co, v), m in zip(verts, n)]


def in_order(tris):
    """Triangles in an order in which neighbours follow each other, so that the corners pack well."""
    by = {}
    for i, t in enumerate(tris):
        for v in t:
            by.setdefault(v, []).append(i)
    done, out = set(), []
    for first in range(len(tris)):
        line = [first]
        while line:
            i = line.pop()
            if i in done:
                continue
            done.add(i)
            out.append(tris[i])
            line += [j for v in tris[i] for j in by[v] if j not in done][::-1]
    return out


def packed(verts, tris):
    """Bytes of the corners, and the vertices in the order of their first use."""
    new, order, data = {}, [], bytearray()
    for t in in_order(tris):
        for v in t:
            if v not in new:
                new[v] = len(order)
                order.append(v)
                back = 0
            else:
                back = len(order) - new[v]
            while back > 127:
                data.append(back & 127 | 128)
                back >>= 7
            data.append(back)
    return [verts[i] for i in order], data


def octahedral(n):
    x, y, z = n
    s = abs(x) + abs(y) + abs(z)
    x, y = x / s, y / s
    if z < 0:
        x, y = (1 - abs(y)) * math.copysign(1, x), (1 - abs(x)) * math.copysign(1, y)
    return round(x * 127), round(y * 127)


head, pos, nor, light, corners = [], bytearray(), bytearray(), bytearray(), bytearray()
total = 0
for part, (names, target) in PARTS.items():
    low_all, full_all, half = bmesh.new(), bmesh.new(), False
    for name in names:
        b, half = halves(name)
        if part == 'body':
            for v in b.verts:
                v.co = onto_glass(v.co)
            b.normal_update()
        gone = [] if part in INSIDE else [f for f in b.faces if hidden(f)]
        if part in ('lamp', 'led', 'rain'):
            # The glowing chips are plain blocks of their own, in housings.
            chips = [f for piece, n in pieces(b) if n == 8 for f in piece]
            gone = [f for f in gone if f not in chips] + chips if part == 'lamp' else [f for f in b.faces if f not in chips]
        if part == 'dash':
            # Display and column belong to our own steering wheel.
            gone = [f for piece, n in pieces(b) if n == 8 for f in piece if 0.2 < f.calc_center_median().x < 0.5 and -0.7 < sum(g.calc_center_median().y for g in piece) / len(piece) < -0.55]
        if part == 'pane':
            # Only the outer skin of the glass.
            gone = [f for f in b.faces if max(f.normal.z, f.normal.y if name == 'Glass_Rear' else f.normal.x) < 0.35 or f.normal.z < -0.3]
        elif part == 'rim':
            # Only spokes, lip and hub: tyre, barrel and discs are our own.
            keep = {f for piece, n in pieces(b) if n > 160 and max((v.co - WHEEL).yz.length for f in piece for v in f.verts) < 0.27 for f in piece}
            gone = [f for f in b.faces if f not in keep or min(v.co.x for v in f.verts) < 0.87]
        bmesh.ops.delete(b, geom=gone, context='FACES')
        b.normal_update()
        m = bpy.data.meshes.new('t')
        b.to_mesh(m)
        full_all.from_mesh(m)
    full = full_all
    full.normal_update()
    low = reduced(full, target or 10**9)
    verts, tris = welded(shaded(low, full, half) if part in ROUNDED else creased(low))
    if part == 'body':
        verts = calmed(verts, tris)
    verts, data = packed(verts, tris)
    if part == 'rim':
        # Around its own middle, the face towards +z.
        face = max(co.x for co, _ in verts)
        verts = [(Vector((-co.y + WHEEL.y, co.x - face, co.z - WHEEL.z)), Vector((-n.y, n.x, n.z))) for co, n in verts]
    for co, n in verts:
        # The car's axes: the nose towards -z, y up, its left towards -x.
        pos += struct.pack('<3h', *(round(c * UNIT) for c in (-co.x, co.z, co.y)))
        nor += struct.pack('<2b', *octahedral((-n.x, n.z, n.y)))
        light.append(255 if part == 'rim' else round(255 * sky(co, n, NEAR, 0.003)))
    corners += data
    head.append({'name': part, 'mirror': half and part != 'rim', 'vertices': len(verts), 'triangles': len(tris)})
    drawn = len(tris) * (2 if head[-1]['mirror'] else 1)
    total += 0 if part == 'rim' else drawn
    print(f'{part:12} {len(full.faces):6} -> {len(tris):5} drawn {drawn:5}  vertices {len(verts):5}  off {strayed(low, full)}')

header = json.dumps({'unit': UNIT, 'parts': head, 'opening': [[round(float(c), 4) for c in (-p[0], p[2], p[1])] for p in EDGE - PULL]}, separators=(',', ':')).encode()
header += b' ' * (-len(header) % 4)
data = b'PCM1' + struct.pack('<I', len(header)) + header + pos + nor + light + corners
open(OUT, 'wb').write(data)
import zlib
print('triangles drawn without the wheels', total, 'bytes', len(data), 'compressed', len(zlib.compress(data, 9)))
