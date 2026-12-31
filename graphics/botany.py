"""Bake grove textures from the repository root with uv run graphics/botany.py."""
# /// script
# dependencies = ["numpy", "pillow"]
# ///
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

out = Path('public/graphics-art/botany')
out.mkdir(exist_ok=True)


def bark():
    """Recover linear relief from the same tile as the trunk colour."""
    h = np.asarray(Image.open('public/ride/bark.jpg').convert('L'), dtype='f') / 255
    dx, dy = [np.roll(h, -1, axis) - np.roll(h, 1, axis) for axis in (1, 0)]
    n = np.stack((-2.5 * dx, 2.5 * dy, np.ones_like(h)), axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray((127.5 * (n + 1)).astype('uint8')).save(out / 'bark.webp', quality=82)


def save(tile, name, size):
    tile = tile.resize((size, size), Image.Resampling.LANCZOS)
    mask = np.array(tile)[:, :, 3] > 85
    assert 0.07 < mask.mean() < 0.68, (name, mask.mean())
    tile.save(out / (name + '.webp'), quality=87)


def crown(i):
    """Project individual sunlit leaf clusters for the far side of the water."""
    rng = np.random.default_rng(501 + i)
    tile = Image.new('RGBA', (1024, 1024))
    draw = ImageDraw.Draw(tile)
    points = []
    lean = rng.uniform(-0.08, 0.08)
    wide = (0.36, 0.21, 0.30)[i]

    def stem(y):
        return np.array([lean * y + 0.009 * math.sin(12 * y), y, 0.0])

    def xy(p):
        return (int((p[0] + 0.5) * 1024), int((1 - p[1]) * 1024))

    for y in np.arange(0, .88, .02):
        draw.line([xy(stem(y)), xy(stem(y + .02))], (49, 39, 29), max(1, int(23 - 24 * y)))
    for j in range(24):
        t = j / 24
        a = 2.4 * j + rng.uniform(-.32, .32)
        r = wide * (1 - t ** (2 if i == 0 else 1.1)) * rng.uniform(.62, 1.04)
        p = stem((.16, .085, .23)[i] + .53 * t)
        q = np.array([lean * t + r * math.cos(a), .33 + .52 * t, r * math.sin(a)])
        elbow = p * .55 + q * .45 + rng.uniform(-.03, .03, 3)
        draw.line([xy(p), xy(elbow), xy(q)], (47, 43, 32), int(6 - t * 4))
        for _ in range(9):
            tip = q + rng.uniform(-1, 1, 3) * [wide * .28, .09, .075]
            tip[1] += .025
            draw.line([xy(q), xy(tip)], (57, 48, 35), 2)
            # A lobed clump made of several smaller clusters keeps gaps in the silhouette.
            clumps = tip + rng.normal(size=(7, 1, 3)) * [.022, .028, .023]
            points.append((clumps + rng.normal(size=(7, 48, 3)) * [.015, .014, .014]).reshape(-1, 3))
    points = np.concatenate(points)
    points = points[np.all(np.abs(points[:, :2] - (0, .5)) < .487, axis=1)]
    # Shade in sun space. The sun comes from frame left in both exposed bays.
    sun = np.array([-.67, .72, -.18])
    side = np.array([.73, .68, 0])
    sky = np.cross(side, sun)
    depth = points @ sun
    u, v = ((points @ np.stack((side, sky)).T + 1.5) * 100).astype(int).T
    z = np.full((300, 300), -10.)
    np.maximum.at(z, (u, v), depth)
    light = np.exp(-14 * (z[u, v] - depth))
    lum = np.clip((.38 + .24 * points[:, 1] + .51 * light) * rng.uniform(.66, 1.13, len(points)), .2, 1.0)
    rgb = (np.stack((lum * (.8 + .20 * light), lum, lum * (.9 - .20 * light)), axis=1) * 255).astype(int)
    px = ((points[:, :2] + [.5, -1]) * [1024, -1024]).astype(int)
    for k in points[:, 2].argsort():
        x, y = px[k]
        r = 2 + k % 4
        draw.ellipse((x - r, y - 3, x + r, y + 3), tuple(rgb[k]))
    save(tile, 'ridge' + str(i), 384)


def spray(i):
    """Draw individual folded leaves in paired ranks on curved twiglets."""
    rng = np.random.default_rng(811 + i)
    tile = Image.new('RGBA', (1024, 1024))
    draw = ImageDraw.Draw(tile)
    stem = lambda t: np.array([512 + 22 * math.sin(t * 6), 1024 - t * 818])
    ranks = (10, 13, 8)[i]
    for j in range(ranks):
        t = j / ranks
        base = stem(t)
        draw.line([tuple(base), tuple(stem(t + 1/ranks))], (112, 94, 69), int(13 - 8*t))
        s = 1 if j % 2 else -1
        run = s * (324 - t*t*176) * rng.uniform(.77, 1.04)
        rise = min(245, 117 + (1-t) * 170) * rng.uniform(.72, 1.05)
        def at(f):
            return base + [run * f, -rise * f * (.68 + .32 * f)]
        for k in range(14):
            d = k / 14
            p = at(d)
            draw.line([tuple(p), tuple(at(d + 1/14))], (123, 113, 73), int(7 - 5*d))
            a = (.55 if k == 13 else (1.28 if k % 2 else -.33)) + rng.uniform(-.31, .31)
            length = (95, 74, 122)[i] * rng.uniform(.69, 1.18)
            mid = length * np.array([s * math.cos(a), -math.sin(a)])
            perp = np.array([mid[1], -mid[0]]) * (.293, .215, .34)[i] * rng.uniform(.58, 1)
            shade = min(255, int(rng.uniform(141, 220) * (.87 + .19*d + .20*t)))
            for sign in (-1, 1):
                l = int(shade * rng.uniform(.71, .98))
                edge = [tuple(p + mid*f + perp*sign*(math.sin(f*math.pi)**.84)*(1.1-.25*f)) for f in np.linspace(0,1,9)]
                draw.polygon(edge, (l, l, int(l*.8)))
                for f in (.29, .46, .62):
                    draw.line([tuple(p + mid*f), tuple(p + mid*(f+.2) + perp*sign*.64)], (shade, shade, int(shade*.88)))
            draw.line([tuple(p), tuple(p + mid*.8)], (shade, shade, int(shade*.86)), 2)
    save(tile, 'spray' + str(i), 512)


if __name__ == '__main__':
    bark()
    for i in range(3):
        crown(i)
        spray(i)
