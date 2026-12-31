"""Build the island and its live survey surround in the same projection."""
import base64
import gzip
import json
import math
import random
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

scene = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
import {region,coast,piers} from './graphics/region.js';
import {scale,zMin,zMax,west} from './graphics/corridor.js';
const {roads,plots}=region(), bank=[];
for(let z=zMin;z<=zMax;z++)bank.push([coast(z),z,west(z)]);
console.log(JSON.stringify({roads,plots,scale,bank,piers}));
"""]))
scale = scene['scale']
with open('docs/island-routes.json') as f:
    routes = json.load(f)
with gzip.open('src/frontier/world/island.bin') as f:
    h = np.frombuffer(f.read(), '<i2').reshape(1920, 3360).astype('f') * .1
rng = np.random.default_rng(219)
rand = random.Random(219)


def project(x, z):
    return (602 + scale*(x-42))*6, (434 + scale*(z+44))*6


def noise(s):
    return nd.zoom(rng.normal(size=(s*4, s*7)).astype('f'), 480/s, order=1)


def clamp(x):
    return np.clip(x, 0, 1)


def mix(a, b, w):
    t = w[..., None]
    return (1-t)*np.asarray(a, 'f') + t*np.asarray(b, 'f')


# Keep the new bank continuous with the survey on both ends of the strait.
bank = np.array([project(x, z) for x, z, _ in scene['bank']])/2
for j in range(round(bank[0, 1])-19, round(bank[-1, 1])+20):
    u = round(np.interp(j, bank[:, 1], bank[:, 0]))
    taper = max(bank[0, 1]-j, j-bank[-1, 1], 0)
    # Continue the slope of each headland past the last surveyed point.
    if taper:
        u += round(-.8*taper + 2*math.sin(.55*taper))
    width = int(68*(1-(taper/20)**2)**.5)
    h[j, u-width:u] = np.maximum(3, h[j, u-width:u])
    h[j, u:u+width] = -2
land = h > 0
shore = nd.distance_transform_edt(~land).astype('f')
h = np.maximum(h, 0)
y, x = np.ogrid[:1920, :3360]
n = noise(11)*.48 + noise(37)*.32 + noise(134)*.24 + noise(480)*.14
dry = clamp((x-2240)/270+n*.16)*clamp((y-862)/205+n*.15)
snow = clamp((h-195)/67+n*.37)
woods = clamp(.38+noise(17)*.36+n*.4+noise(5)*.16-h*.002)*(1-dry)*(1-snow)
# Match woodland breaks along the live western perimeter.
with open('graphics/westField.json') as f:
    field = np.frombuffer(base64.b64decode(json.load(f)), 'uint8').reshape(400,720,2)
west = woods[1050:1650,750:1830]
j,i = np.ogrid[:600,:1080]
blend = clamp(np.minimum(np.minimum(i,1079-i),np.minimum(j,599-j))/42)
west += (nd.zoom(field[:,:,1].astype('f'),1.5,order=1)/255-west)*blend
base = mix([91, 127, 77], [183, 165, 92], clamp(.42+n*.53))
base = mix(base, [36, 81, 59], woods)
base = mix(base, [218, 167, 100], dry)
shade = 0
for radius, gain in [(1, .53), (4, .3), (13, .17)]:
    dy, dx = np.gradient(nd.gaussian_filter(h, radius))
    slope = np.hypot(dx, dy)
    shade += gain*(dx*.76+dy*.64+3.5)/np.sqrt(slope*slope+6**2)
    if radius == 1:
        base = mix(base, [133, 119, 98], clamp((h-162)/95+slope*.09+n*.26))
base = mix(base, [241, 241, 229], snow)
base *= (.58+.81*shade+n*.1+noise(480)*.065)[..., None]
base += np.array([6, 13, 20], 'f')
sea = mix([28, 114, 126], [6, 29, 45], clamp((shore+n*9+noise(5)*12)/184)**.64)
sea = mix(sea, [79, 174, 157], clamp(1-shore/24+n*.35)**2)
sea = mix(sea, [226, 232, 202], clamp(1.06-shore/2.6+n*.24))
ripples = nd.gaussian_filter(noise(480), (.3, 2.4))
sea += (clamp(ripples-.48)**2*104+5*ripples)[..., None]*clamp(1-shore/135)[..., None]
base[~land] = sea[~land]
im = Image.fromarray(base.clip(0, 255).astype('uint8')).resize((6720, 3840), Image.Resampling.LANCZOS)
del base, sea
pen = ImageDraw.Draw(im, 'RGBA')


def quad(u, v, w, d, angle):
    c, s = math.cos(angle), math.sin(angle)
    return [(u+a*w*c+b*d*s, v-a*w*s+b*d*c)
            for a, b in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]


def dry_land(poly):
    return all(land[int(v/2), int(u/2)] for u, v in poly)


# Farm strips and hedges follow the roads. Leave the alpine ridges bare.
for lane in routes['roads']:
    for (a,b), (c,d) in zip(lane, lane[1:]):
        angle = math.atan2(b-d,c-a)
        for side in [-1,1]:
            if rand.random() < .36:
                continue
            for row in range(rand.randrange(2,7)):
                t = (row-2)*11
                r = side*rand.uniform(24,34)
                u = a*6+t*math.cos(angle)+r*math.sin(angle)
                v = b*6-t*math.sin(angle)+r*math.cos(angle)
                poly = quad(u,v,10,rand.uniform(25,45),angle)
                if dry_land(poly) and h[int(v/2),int(u/2)] < 135:
                    pen.polygon(poly,rand.choice([(200,161,65,133),(146,155,58,143),
                                                  (104,112,50,132),(177,113,60,124)]))
                    pen.line(poly[1:3],(45,64,35,124))
# A directional shadow and sunlit shoulder remain legible after mip filtering.
trees = land & (rng.random(land.shape)<woods*.16)
for j,i in zip(*np.nonzero(trees)):
    u,v = int(i)*2,int(j)*2
    r = rand.uniform(1.6,4.3)
    pen.ellipse((u-r*.5,v-r*.3,u+r*1.9,v+r*1.7),(11,30,35,122))
    pen.ellipse((u-r,v-r,u+r,v+r),(32,74,49,188))
    pen.ellipse((u-r,v-r,u+r*.3,v+r*.15),(114,rand.randrange(127,170),75,150))


def road(points, width):
    pen.line(points,(75,57,39,165),width+2,joint='curve')
    pen.line(points,(225,194,142,207),width,joint='curve')


before_roads = im.copy()
live = {p['id'] for p in scene['roads'] if 'id' in p}
for i,lane in enumerate(routes['roads']):
    if i not in live and i != 22:
        road([(6*u,6*v) for u,v in lane], 3)
for lane in scene['roads']:
    road([project(*pt) for pt in lane['points']], max(1,round(lane['width']*scale*6)))


# Historic routes include ferry legs. Keep them out of the road surface.
water = Image.fromarray(~land).resize(im.size, Image.Resampling.NEAREST)
im.paste(before_roads, mask=water)
del before_roads, water


def roof(poly):
    a,b,c,d = poly
    pen.polygon([(u+3,v+3) for u,v in poly],(17,26,32,166))
    pen.polygon(poly,rand.choice([(137,66,42),(110,76,60),(89,80,72)]))
    pen.polygon([a,b,((b[0]+c[0])/2,(b[1]+c[1])/2),((a[0]+d[0])/2,(a[1]+d[1])/2)],
                rand.choice([(216,148,90),(201,111,64),(175,142,105)]))
    pen.line([a,b],(246,206,152,171))


# Only unmapped settlements get schematic roofs. Live plots use their true rotation.
for group,size in [('centers',6),('hamlets',3)]:
    for a,b in routes[group]:
        if 267 < a < 616 and 352 < b < 513:
            continue
        angle = rand.uniform(-1,1)
        for row in range(-size,size+1):
            for col in range(-size,size+1):
                if not row or not col or math.hypot(row,col)>size*rand.uniform(.75,1.2):
                    continue
                u = 6*a+10*col*math.cos(angle)+11*row*math.sin(angle)
                v = 6*b-10*col*math.sin(angle)+11*row*math.cos(angle)
                p = quad(u+rand.uniform(-1,1),v+rand.uniform(-1,1),rand.uniform(5,9),rand.uniform(5,8),angle+.05*row)
                if dry_land(p):
                    roof(p)
for x,z,w,d in scene['piers']:
    pen.polygon(quad(*project(x,z),w*scale*6,d*scale*6,0),(160,123,86))
for p in scene['plots']:
    roof(quad(*project(p['x'],p['z']),p['w']*scale*6,p['d']*scale*6,p['yaw']))
assert len(scene['plots']) > 150 and abs(math.hypot(58,62)/scale-700)<.001
im.save('graphics/atlas.webp',quality=88)
im.resize((3360,1920), Image.Resampling.LANCZOS).save('graphics/atlas-flight.webp',quality=90)
im.resize((1680,960), Image.Resampling.LANCZOS).save('graphics/atlas-preview.webp',quality=84)
# WebGL surround uses the same footprint as the north-up camera plane.
cx, cy = project(-1800, 300)
r = 2048 * scale * 6
box = tuple(round(v) for v in (cx-2*r, cy-r, cx+2*r, cy+r))
surround = Image.new('RGB',(box[2]-box[0],box[3]-box[1]),(6,29,45))
surround.paste(im,(-box[0],-box[1]))
surround.resize((4096,2048),Image.Resampling.LANCZOS).save('graphics/hinterland.webp',quality=86)
