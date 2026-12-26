"""Generate Vera's fitted kitchen masonry in an isolated Blender process.
blender -b --factory-startup -t 1 -P scripts/vera-kitchen.py
Coordinates below are metres in kitchen.glb space, +Y up and +Z streetward.
"""
import json
import struct
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1] / "public/ardea"
if not bpy.app.background:
    raise RuntimeError("Use --background in an isolated Blender process")
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(905)
verts, faces, dyes = [], [], []


def face(indices, color, shade=1.0):
    faces.append(indices)
    dyes.append(tuple(((int(color[i:i + 2], 16) / 255) ** 2.2) * shade for i in (0, 2, 4)))


def relief(points, z, depth, bevel, color, shade=1.0):
    """Form chipped joints from a splayed bed, shoulder and inset arris."""
    x0 = sum(x for x, _ in points) / len(points)
    y0 = sum(y for _, y in points) / len(points)
    n = len(points)
    start = len(verts)
    for offset, inset in ((-depth, 0), (-bevel, .002), (0, bevel)):
        for x, y in points:
            u = x - math.copysign(min(inset, abs(x - x0) * .4), x - x0)
            v = y - math.copysign(min(inset, abs(y - y0) * .4), y - y0)
            verts.append((u, -z - offset, v))
    face(tuple(reversed(range(start, start + n))), color, shade * .48)
    for j in range(2):
        for i in range(n):
            a = start + j * n + i
            b = start + j * n + (i + 1) % n
            face((a, b, b + n, a + n), color, shade * (.64 if j == 0 else .91))
    face(tuple(range(start + n * 2, start + n * 3)), color, shade)


def course(left, right, bottom, top, z, blocks, palette, depth=.085):
    edge = left
    for i in range(blocks):
        end = (left + (right - left) * (i + rng.uniform(.8, 1.2)) / blocks
               if i + 1 < blocks else right)
        x, u = edge + .004, end - .004
        y, v = bottom + rng.uniform(.002, .009), top - rng.uniform(.003, .011)
        chip = min((v - y) / 3, rng.uniform(.016, .049))
        relief([(x, y + .012), (x + .018, y), (u - chip, y),
                (u, y + chip), (u, v - .012), (u - .014, v),
                (x + chip, v), (x, v - chip)],
               z + rng.uniform(-.004, .006), depth, min(.014, chip / 2),
               rng.choice(palette), rng.uniform(.81, 1.04))
        edge = end


limestone = ['ddbf93', 'ddc7a8', 'c7956a', 'f0ca98', 'c89f76']
brick = ['b6623e', '985034', 'a95435', 'd4804d', 'd58b57']
# Relieving arch springs off the lintel. Stone wedges are keyed, with a
# shallow weathered cap where water lands below the projecting joists.
for i in range(9):
    t = (i - 4) / 4.5
    x = -2.46 + t * .91
    b = 2.795 + .076 * (1 - t * t)
    h = 3.038 + .062 * (1 - t * t) + (.062 if not t else 0)
    relief([(x - .094, b + t * .016), (x + .094, b - t * .016),
            (x + .105 + t * .075, h - t * .012),
            (x - .102 + t * .075, h + t * .012)],
           2.648 + rng.uniform(-.012, .009), .16, .014, rng.choice(limestone))
course(-3.39, -1.54, 2.788, 2.893, 2.581, 5, brick, .093)
# Dark wet courses under the iron hinge on the exposed corner.
for i, (a, b) in enumerate(((.028, .218), (.218, .349), (.349, .501), (.501, .645))):
    course(-3.726, -3.299, a, b, 2.676, 2 if i % 2 else 1, limestone)
# A worn centre and battered nose over the existing 20 cm threshold.
for a, b in [(-3.293, -2.883), (-2.874, -2.035), (-2.028, -1.626)]:
    edge = .208 if a == -2.874 else .215
    relief([(a, .039), (a + .032, .006), (b - .035, .006), (b, .028),
            (b, edge - .024), (b - .017, edge), (a + .029, edge), (a, edge - .031)],
           3.209 + rng.uniform(-.004, .004), .53, .014, rng.choice(limestone))
# Tapered brick throat embedded in the existing dome. Narrow returns frame
# the working mouth but leave the live coal and flame layers unobscured.
for row in range(5):
    shoulder = .046 * (4 - row) / 4
    course(-.794 - shoulder, -.426 + shoulder, 1.966 + row * .082,
           2.048 + row * .082, 3.026 + shoulder, 2 + row % 2, brick, .31)
for side in (-1, 1):
    x = -.61 + .505 * side
    for row in range(4):
        y = 1.031 + row * .107
        course(x - .061, x + .061, y, y + .105, 3.466, 1, brick)
# Wrap the stones below the service ledge around the end piers.
for side, outward in ((-1, 1.479), (1, 2.919)):
    start = len(verts)
    for i in range(4):
        a = .012 + i * .215
        u, v = sorted((-side * 2.66, -side * 3.51))
        course(u, v, a, a + .212, outward, 1 + i % 2, limestone)
    for j in range(start, len(verts)):
        x, y, h = verts[j]
        verts[j] = (-side * y, side * x, h)


def strap(a, b, thickness, z, color):
    x, y = a
    u, v = b
    scale = .5 * thickness / math.hypot(u - x, v - y)
    dx, dy = (y - v) * scale, (u - x) * scale
    relief([(x - dx, y - dy), (u - dx, v - dy), (u + dx, v + dy),
            (x + dx, y + dy)], z, thickness, .003, color)


# A long wooden bread peel, hung from a peg below the awning. The blade
# clears the stock, and the crossed cords wrap the head of the peg.
x = .53
strap((x, 2.527), (x + .09, 1.803), .046, 2.823, 'b17d47')
relief([(.499, 1.597), (.525, 1.51), (.742, 1.541), (.76, 1.638),
        (.709, 1.852), (.629, 1.922), (.533, 1.849)],
       2.812, .045, .015, 'd6a063')
relief([(.487, 2.435), (.556, 2.435), (.562, 2.512), (.483, 2.517)],
       2.862, .258, .011, '56382a')
for i in range(2):
    strap((x - .025, 2.4 + i * .024), (x + .041, 2.41 + i * .024),
          .017, 2.828, 'd9b879')

# Support the lintel and existing canopy bar on short knee braces.
for x, side in [(-1.462, 1), (2.949, -1)]:
    strap((x, 2.152), (x + side * .484, 2.548), .112, 2.774, '905534')
    for dx, y in [(0, 2.157), (.412, 2.49)]:
        u = x + side * dx
        relief([(u + .024 * math.cos(i * math.pi / 3), y + .024 * math.sin(i * math.pi / 3))
                for i in range(6)], 2.785, .027, .004, '543820')

for a, b in [(-3.232, -2.665), (-2.655, -2.292), (-2.282, -1.738)]:
    relief([(a, -.012), (b, -.012), (b, .077), (b - .033, .105),
            (a + .015, .105), (a, .09)], 3.394 + rng.uniform(-.008, .006),
           .235, .008, rng.choice(limestone))

# Four grape canes in the shell stop mid-air, 90 cm above ground.
# Join them to the old, twisted rootstock beside the upper tread.
def cane(rings):
    start = len(verts)
    for row, (x, h, z, radius) in enumerate(rings):
        for i in range(8):
            a = i * math.pi / 4 + row * .19
            r = radius * (1 if i % 2 else .86)
            verts.append((x + r * math.cos(a), -z + r * math.sin(a), h))
        if row:
            for i in range(8):
                a = start + 8 * (row - 1) + i
                b = start + 8 * (row - 1) + (i + 1) % 8
                face((a, b, b + 8, a + 8), '6e4930' if i % 2 else '513722')


cane([(-3.499, -.052, 2.748, .118), (-3.436, .194, 2.745, .079),
      (-3.481, .369, 2.748, .066), (-3.439, .515, 2.771, .085),
      (-3.408, .569, 2.772, .052)])
for i, (x, z) in enumerate([(-3.52, 2.715), (-3.305, 2.8), (-3.198, 2.89), (-3.2, 2.976)]):
    cane([(-3.438, .484, 2.77, .047), ((x - 3.424) * .5, .657, z - .022, .039),
          (x, .917, z, .023)])

# Rain scours a thin patch of lime off the return into the side lane.
# The long lower course keys past the shorter split stones above it.
start = len(verts)
for a, b, height, count in ((1.22, 2.44, .012, 2), (1.58, 2.39, .203, 1),
                            (1.91, 2.39, .395, 1)):
    course(a, b, height, height + .192, 3.779, count, limestone, .11)
for j in range(start, len(verts)):
    x, y, h = verts[j]
    verts[j] = (y, -x, h)

# The shell and static relief occlude skylight. Omit the movable door, loaves,
# people, flames and street props. Trace diffuse visibility on the CPU only.
bpy.ops.import_scene.gltf(filepath=str(root / "kitchen.glb"))
static_points = list(verts)
static_faces = list(faces)
for shell in bpy.context.scene.objects:
    if shell.name not in {"Lime", "Awning"}:
        continue
    base = len(static_points)
    static_points.extend(v.co[:] for v in shell.data.vertices)
    static_faces.extend(tuple(base + i for i in p.vertices) for p in shell.data.polygons)
bvh = BVHTree.FromPolygons(static_points, static_faces)
rays = []
for i in range(32):
    z = (i + .5) / 16 - 1
    r = math.sqrt(1 - z*z)
    rays.append(Vector((math.cos(2.4*i)*r, math.sin(2.4*i)*r, z)))


def visibility(point, normal):
    total = occlusion = 0.
    for ray in rays:
        weight = normal.dot(ray)
        if weight > 0:
            total += weight
            _, _, _, distance = bvh.ray_cast(point, ray, 1.1)
            if distance is not None:
                occlusion += (1 - distance / 1.1) * weight
    return 1 - .47 * occlusion / total


bpy.ops.object.select_all(action='DESELECT')
mesh = bpy.data.meshes.new("HelenaRelief")
mesh.from_pydata(verts, [], faces)
mesh.update()
assert not mesh.validate(), "Unexpected mesh correction"
assert all(p.area > .000001 for p in mesh.polygons)
obj = bpy.data.objects.new(mesh.name, mesh)
bpy.context.collection.objects.link(obj)
obj.select_set(True)
uv = mesh.uv_layers.new(name="UVMap")
colors = mesh.color_attributes.new(name="Color", domain="CORNER", type="BYTE_COLOR")
for poly, color in zip(mesh.polygons, dyes):
    n = poly.normal
    # Project onto the dominant plane. Diagonal bevels with no Y component
    # collapse to zero UV area when selected by a fixed axis threshold.
    axis = max(range(3), key=lambda a: abs(n[a]))
    for i in poly.loop_indices:
        x, y, z = mesh.vertices[mesh.loops[i].vertex_index].co
        uv.data[i].uv = ((y if axis == 0 else x) * .59,
                         (y if axis == 2 else z) * .59)
        pos = Vector((x, y, z)).lerp(poly.center, .04) + n * .004
        shade = visibility(pos, n)
        colors.data[i].color = (*(v * shade for v in color), 1)
mesh.calc_loop_triangles()
print("Relief triangles", len(mesh.loop_triangles))
bpy.ops.export_scene.gltf(
    filepath=str(root / "kitchen-relief.glb"), export_format='GLB',
    export_animations=False, export_normals=True, export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True, export_materials='NONE', use_selection=True)

# Blender exports BYTE_COLOR as normalized RGBA16. The WebGPU pipeline cache
# shares this layout with Lime, which requires RGBA8. Match it at bake time.
path = root / "kitchen-relief.glb"
glb = path.read_bytes()
n = struct.unpack_from("<I", glb, 12)[0]
doc = json.loads(glb[20:20 + n])
data = bytearray(glb[28 + n:])
attr = doc["meshes"][0]["primitives"][0]["attributes"]["COLOR_0"]
color = doc["accessors"][attr]
if color["componentType"] == 5123:
    view = doc["bufferViews"][color["bufferView"]]
    size = color["count"] * 4
    assert color["normalized"] and view["byteLength"] == 2 * size
    start = view["byteOffset"]
    packed = struct.unpack_from(f"<{size}H", data, start)
    data[start:start + size * 2] = bytes((x + 128) // 257 for x in packed)
    color["componentType"] = 5121
    view["byteLength"] = size
    for other in doc["bufferViews"]:
        if other.get("byteOffset", 0) > start:
            other["byteOffset"] -= size
    doc["buffers"][0]["byteLength"] = len(data)
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(data),
                                 len(header), b"JSON") + header +
                     struct.pack("<I4s", len(data), b"BIN\0") + data)
