"""Build map mip levels from the live island streets and fitted buildings."""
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
import {gzipSync} from 'node:zlib';
import {region,coast,piers} from './graphics/region.js';
import {aridity,irrigated} from './graphics/desert.js';
import {sabrathaWall,sabrathaStyle,terraceStone} from './graphics/sabrathaHouse.js';
import {wharf} from './graphics/sabrathaPort.js';
piers.push([wharf.x,wharf.z-32,6,64]);
import {scale,zMin,zMax,west} from './graphics/corridor.js';
import {sites,arteries} from './graphics/islandSites.js';
import {islandTowns,hamlets} from './graphics/islandTowns.js';
import {height} from './graphics/islandGround.js';
const {roads,plots}=region(), bank=[];
const towns=islandTowns(sites,height,arteries);
roads.push(...arteries,...towns.roads);
plots.push(...towns.plots);
if(!sites.every(s=>towns.plots.some(p=>p.village===s.id))) throw Error('Incomplete island foundations');
for(let z=zMin;z<=zMax;z++)bank.push([coast(z),z,west(z)]);
const climate = Buffer.alloc(3360*1920*2);
const town = sites.find(s=>s.id==='sabratha');
for(let j=0;j<1920;j++) {
  const z=(j/3-434)/scale-44;
  if(Math.abs(z-town.z)>550)continue;
  for(let i=0;i<3360;i++) {
    const x=(i/3-602)/scale+42;
    if(Math.abs(x-town.x)>550)continue;
    const a=(j*3360+i)*2;
    climate[a]=Math.round(aridity(x,z)*255);
    climate[a+1]=Math.round(irrigated(x,z)*255);
  }
}
for(const p of plots) if(p.village==='sabratha') {
  const id=sabrathaStyle(p);
  p.terrace=[terraceStone[id],sabrathaWall(p.kind,id)];
}
console.log(JSON.stringify({climate:gzipSync(climate).toString('base64'),roads,plots,scale,bank,piers,sites,hamlets}));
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
# Draw the reclaimed coastal pads under the real market streets. The old
# height survey predates these level terraces, especially by the three ports.
pads = Image.new('L', h.shape[::-1])
pad_pen = ImageDraw.Draw(pads)
for x, z, radius in ([(s['x'],s['z'],155 if s['major'] else 84) for s in scene['sites']]
                     + [(x,z,36) for x,z in scene['hamlets']]):
    u,v = project(x,z)
    r = (radius+12)*scale*3
    pad_pen.ellipse((u/2-r,v/2-r,u/2+r,v/2+r),255)
pads = np.array(pads)>0
h[pads] = np.maximum(h[pads], 1)
land = h > 0
shore = nd.distance_transform_edt(~land).astype('f')
h = np.maximum(h, 0)
y, x = np.ogrid[:1920, :3360]
n = noise(11)*.48 + noise(37)*.32 + noise(134)*.24 + noise(480)*.14
dry = clamp((x-2240)/270+n*.16)*clamp((y-862)/205+n*.15)
# Sample the same basin and irrigated plots as the live terrain shader.
climate = np.frombuffer(gzip.decompress(base64.b64decode(scene.pop('climate'))),
                        'uint8').reshape(1920,3360,2)
basin, garden = climate.transpose(2,0,1).astype('f') / 255
assert basin[403*3,880*3] == 1 and garden.max() == 1
snow = clamp((h-195)/67+n*.37)
woods = clamp(.38+noise(17)*.36+n*.4+noise(5)*.16-h*.002)*(1-dry)*(1-snow)
# Match woodland breaks along the live western perimeter.
with open('graphics/westField.json') as f:
    field = np.frombuffer(base64.b64decode(json.load(f)), 'uint8').reshape(400,720,2)
west = woods[1050:1650,750:1830]
j,i = np.ogrid[:600,:1080]
blend = clamp(np.minimum(np.minimum(i,1079-i),np.minimum(j,599-j))/42)
west += (nd.zoom(field[:,:,1].astype('f'),1.5,order=1)/255-west)*blend
woods[pads] *= .2
base = mix([91, 127, 77], [183, 165, 92], clamp(.42+n*.53))
base = mix(base, [36, 81, 59], woods)
dry = np.maximum(dry, basin)
base = mix(base, [218, 167, 100], dry)
base = mix(base, [99,129,59], garden)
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
                    color = rand.choice([(200,161,65,133),(146,155,58,143),
                                                  (104,112,50,132),(177,113,60,124)])
                    if basin[int(v/2),int(u/2)]:
                        continue
                    pen.polygon(poly,color)
                    pen.line(poly[1:3],(45,64,35,124))
# A directional shadow and sunlit shoulder remain legible after mip filtering.
# Keep the existing random sequence outside the basin when gardens change.
sample = rng.random(land.shape)
trees = land & (sample < woods*.16)
palms = land & (sample < garden*.128)
palm_rng = random.Random(403)
for j,i in zip(*np.nonzero(trees | palms)):
    u,v = int(i)*2,int(j)*2
    stream = rand if trees[j,i] else palm_rng
    r = stream.uniform(1.6,4.3)
    green = stream.randrange(127,170)
    if basin[j,i] and not palms[j,i]:
        continue
    pen.ellipse((u-r*.5,v-r*.3,u+r*1.9,v+r*1.7),(11,30,35,122))
    pen.ellipse((u-r,v-r,u+r,v+r),(32,74,49,188))
    pen.ellipse((u-r,v-r,u+r*.3,v+r*.15),(114,green,75,150))


def road(points, width):
    pen.line(points,(75,57,39,165),width+2,joint='curve')
    pen.line(points,(225,194,142,207),width,joint='curve')


before_roads = im.copy()
for lane in scene['roads']:
    road([project(*pt) for pt in lane['points']], max(1,round(lane['width']*scale*6)))


# Historic routes include ferry legs. Keep them out of the road surface.
water = Image.fromarray(~land).resize(im.size, Image.Resampling.NEAREST)
im.paste(before_roads, mask=water)
del before_roads, water


def roof(poly, terrace):
    dark = rand.choice([(137,66,42),(110,76,60),(89,80,72)])
    light = rand.choice([(216,148,90),(201,111,64),(175,142,105)])
    a,b,c,d = poly
    pen.polygon([(u+3,v+3) for u,v in poly],(17,26,32,166))
    if terrace:
        return
    pen.polygon(poly,dark)
    pen.polygon([a,b,((b[0]+c[0])/2,(b[1]+c[1])/2),((a[0]+d[0])/2,(a[1]+d[1])/2)],
                light)
    pen.line([a,b],(246,206,152,171))


# All roofs use the dimensions and heading of the actual building.
for x,z,w,d in scene['piers']:
    pen.polygon(quad(*project(x,z),w*scale*6,d*scale*6,0),(160,123,86))
for p in scene['plots']:
    poly = quad(*project(p['x'],p['z']),p['w']*scale*6,p['d']*scale*6,p['yaw'])
    roof(poly, 'terrace' in p)
    if 'terrace' not in p:
        continue
    floor, wall = [tuple(c.to_bytes(3,'big')) for c in p['terrace']]
    pen.polygon(poly,floor,outline=wall)
    pen.line(poly[:2],(248,223,176))
    if p['kind'] == 'warehouse':
        a,b,c,d = poly
        for t in (.33,.67):
            pen.line([(u+t*(x-u),v+t*(y-v)) for (u,v),(x,y) in [(a,b),(d,c)]],(248,223,176))
assert any('terrace' in p for p in scene['plots'])
assert len(scene['plots']) > 150 and abs(math.hypot(58,62)/scale-700)<.001
im.save('graphics/atlas.webp',quality=88)
im.resize((3360,1920), Image.Resampling.LANCZOS).save('graphics/atlas-flight.webp',quality=90)
im.resize((1680,960), Image.Resampling.LANCZOS).save('graphics/atlas-preview.webp',quality=84)
