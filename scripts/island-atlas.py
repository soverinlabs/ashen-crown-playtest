"""Bake the distant LOD from the campaign terrain and placements. See island-atlas.mjs."""
import gzip
import json
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

scene = json.load(sys.stdin)
rng = np.random.default_rng(919)
with gzip.open("src/frontier/world/island.bin") as source:
    h = np.frombuffer(source.read(), dtype="<i2").reshape(1920, 3360).astype("f") * .1


def noise(s):
    return nd.zoom(rng.normal(size=(s * 4, s * 7)).astype("f"), 480/s, order=1)


def clamp(x):
    return np.clip(x, 0, 1)


def mix(a, b, w):
    w = w[:, :, None]
    return (1-w)*np.asarray(a, "f") + w*np.asarray(b, "f")


district = '--district' in sys.argv
if district:
    mask = Image.new("L", (3360, 1920))
    polygon = [(x / 2 + 520 * 3, y / 2 + 399 * 3) for x, y in scene["bank"]]
    ImageDraw.Draw(mask).polygon(polygon, fill=255)
    h[np.asarray(mask, dtype=bool)] = -1

land = h > 0
coast = nd.distance_transform_edt(~land).astype("f")
h = np.maximum(h, 0)
n = noise(13)*.46 + noise(36)*.31 + noise(120)*.22 + noise(480)*.14
gy, gx = np.gradient(nd.gaussian_filter(h, 1))
slope = np.hypot(gy, gx)
shade = 0
for s, k in [(1, .54), (4, .32), (13, .14)]:
    dy, dx = np.gradient(nd.gaussian_filter(h, s))
    shade += k*(dx*.68 + dy*.73 + 3.7)/np.sqrt(dx*dx+dy*dy+6.7**2)
rgb = mix([195, 167, 112], [98, 130, 73], clamp(.4+h*.003+n*.39+noise(3)*.21))
east = (np.arange(3360, dtype="f")[None, :] - 1638)/.168
north = (np.arange(1920, dtype="f")[:, None] - 1089)/.168
dry = clamp((clamp((east-3700)/1500)*clamp((north+1100)/1100)-.2)/.6)
marsh = clamp((-east-2200)/800)*clamp((north-1400)/540)*clamp((18-h)/14)
rgb = mix(rgb, rgb*[.73, .95, 1.1], clamp((-east-2200)/3200))
rgb = mix(rgb, [99,108,62], marsh)
rgb = mix(rgb, [218,169,104], dry)
forest = np.zeros_like(h)
for x, z, size in scene["trees"]:
    forest[round(1089+z*.504), round(1638+x*.504)] += size*.12
rgb = mix(rgb, [48, 88, 62], clamp(nd.gaussian_filter(forest, 3)*1.75))
rgb = mix(rgb, [145, 133, 111], clamp((h-194)/86+slope*.09+n*.35))
rgb = mix(rgb, [240, 238, 219], clamp((h-197)/72+n*.34))
rgb *= (.71+.66*shade+n*.12+noise(480)*.055)[:, :, None]
rgb += np.array([8, 13, 20], "f")
sea = mix([34, 110, 118], [7, 31, 48], clamp((coast+n*10+noise(5)*13)/155)**.58)
sea = mix(sea, [81, 177, 154], clamp(1-coast/15+n*.32)**2)
sea = mix(sea, [254, 237, 191], clamp(1.23-coast/2.3))
sea *= (1+n*.04+noise(4)*.052)[:, :, None]
rgb[~land] = sea[~land]
im = Image.fromarray(rgb.clip(0, 255).astype("uint8")).resize((6720, 3840), Image.Resampling.LANCZOS)
d = ImageDraw.Draw(im, "RGBA")


def point(x, z):
    return 3276+x*1.008, 2178+z*1.008


for x, z, size in scene["trees"]:
    u, v = point(x, z)
    r = size*.234
    d.ellipse((u-2*r, v-r, u, v+r), (21, 34, 30, 115))
    d.ellipse((u-r, v-r, u+r, v+r), (43, 101-size, 62, 162))


if district:
    im.crop((520 * 6, 399 * 6, 638 * 6, 522 * 6)).save(sys.stdout.buffer, format="PNG")
    sys.exit(0)

# Draw the actual model from above once per style. Rotate in world space before downsampling.
def overhead(model):
    xyz = np.asarray(model["points"]).reshape(-1, 3)
    faces = np.asarray(model["faces"]).reshape(-1, 3)
    tri = xyz[faces]
    normals = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    lit = np.sign(normals[:, 1])*(normals @ [0.65, 0.6, -0.45])/np.maximum(np.linalg.norm(normals, axis=1), 1e-8)
    paint = np.asarray(model["colors"]).reshape(-1, 3)[faces[:, 0]]
    colors = (255*paint**(1/2.2)*(.71+.48*lit[:, None])).clip(0,255).astype(int)
    radius = math.ceil(np.abs(xyz[:, [0,2]]).max()*8)+2
    sprite = Image.new("RGBA", (2*radius, 2*radius))
    pen = ImageDraw.Draw(sprite)
    for i in tri[:, :, 1].mean(axis=1).argsort():
        if abs(normals[i,1]) > .001:
            pen.polygon([(radius+x*8, radius+z*8) for x, _, z in tri[i]], tuple(colors[i]))
    assert sprite.getbbox()
    return sprite


models = [overhead(m) for m in scene["models"]]
# Keep the district floor under buildings and paths, leaving the surrounding land intact.
for home in scene["homes"]:
    x, y = point(home["u"], home["v"])
    r = (21 if home["style"] >= 9 else 9)*home["size"]
    for scale, alpha in [(1.4,34), (1,69), (.76,104)]:
        w = r*scale
        d.ellipse((x-w,y-w,x+w,y+w), (180,148,116,alpha))
for yard in scene["courts"]:
    x, y = point(yard["x"],yard["z"])
    if yard["h"]:
        r = 2.2
        d.ellipse((x-5, y-1, x, y+4), (26,28,25,146))
        d.ellipse((x-r,y-r,x+r,y+r), (61,90,43))
        d.ellipse((x-1,y-2,x+2,y+1), (129,154,59) if yard["palm"] else (98,133,68))
    else:
        color = {"dyer": (83, 80, 152), "wheat": (222, 166, 58)}.get(
            yard.get("work"), (200,100,49) if yard["shade"] else (103,125,52))
        d.rectangle((x-1,y-2,x+1,y+1), color)
        d.line((x-1,y-1,x+1,y-1), (236,204,135) if yard["shade"] else (61,80,42))
for key in ["roads", "streets"]:
    for lane in scene[key]:
        x, z = lane["x"], lane["z"]
        pts = [point(x, z), point(x+lane["dx"], z+lane["dz"])]
        d.line(pts, (98, 73, 44, 159), 7 if key == "roads" else 4)
        d.line(pts, (236, 204, 159, 205), 3)
roofs = []
for home in scene["homes"]:
    x, y = point(home["u"], home["v"])
    model = models[home["model"]]
    view = model.rotate(math.degrees(home["yaw"]), expand=True, resample=Image.Resampling.BICUBIC)
    size = round(view.width*home["size"]*1.008/8)
    roof = view.resize((size,size), Image.Resampling.LANCZOS)
    pos = round(x-size/2), round(y-size/2)
    shadow = roof.getchannel("A").filter(ImageFilter.GaussianBlur(.66)).point(lambda v: v*.55)
    reach = 7 if home["style"] >= 9 else 4 if home["model"] >= 15 else 2
    for offset in (1,reach):
        im.paste((32,28,26),(pos[0]-offset,pos[1]+offset//2),shadow)
    roofs.append((roof,pos))
for roof, pos in roofs:
    im.paste(roof,pos,roof)

# Preserve the authored market using its overhead render. Feather the surrounding slopes.
box = (2571, 1473, 3981, 2883)
valley = np.asarray(Image.open("scripts/valley.webp").resize((1410,1410),Image.Resampling.LANCZOS)).astype("f")
z, x = np.mgrid[-705:705, -705:705]
a = clamp((np.hypot(x, z*1.38)-294)/95)
patch = mix(valley*[.88, 1, .96]+[0, 4, 2], im.crop(box), a*a*(3-2*a))
im.paste(Image.fromarray(patch.clip(0,255).astype("uint8")), box)
im = im.filter(ImageFilter.UnsharpMask(1, 49, 5))
im.save("docs/island.webp", quality=92)
im.resize((1440, 823), Image.Resampling.LANCZOS).save("docs/island-preview.webp", quality=82)
