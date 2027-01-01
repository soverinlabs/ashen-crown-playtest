"""Bake the playable terrain from the Ardea height survey in metre coordinates."""
import argparse
import base64
import gzip
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

parser = argparse.ArgumentParser()
parser.add_argument('--south-inlet', action='store_true', help='Preserve surveyed heights outside the South Docks inlet')
args = parser.parse_args()

data = json.loads(subprocess.check_output(['node', '--input-type=module','-e',"""
import {sites,arteries,crossing} from './graphics/islandSites.js';
import {scale,coastX,west} from './graphics/corridor.js';
import {hamlets} from './graphics/islandTowns.js';
const shore=[];
for(let z=-160;z<=528;z+=8)shore.push([z,west(z),coastX(z)]);
console.log(JSON.stringify({scale,sites,arteries,crossing,hamlets,shore}));
"""]))
with gzip.open('src/frontier/world/island.bin') as f:
    base = np.frombuffer(f.read(), '<i2').reshape(1920,3360).astype('f')*.1

# Repeat the atlas vegetation survey, including the dry eastern slopes.
rng = np.random.default_rng(219)
def noise(s):
    return nd.zoom(rng.normal(size=(s*4,s*7)).astype('f'),480/s,order=1)
def clamp(x):
    return np.clip(x,0,1)
def smooth(x):
    t = clamp(x)
    return t*t*(3-2*t)
y,x = np.ogrid[:1920,:3360]
n = noise(11)*.48 + noise(37)*.32 + noise(134)*.24 + noise(480)*.14
dry = clamp((x-2240)/270+n*.16)*clamp((y-862)/205+n*.15)
snow = clamp((base-195)/67+n*.37)
woods = clamp(.38+noise(17)*.36+n*.4+noise(5)*.16-base*.002)*(1-dry)*(1-snow)
scale = data['scale']
left,top,step = -4992,-3712,8
z,x = np.mgrid[top:1665:step,left:4353:step].astype('f')
coords = [3*(434+scale*(z+44)),3*(602+scale*(x-42))]
h = nd.map_coordinates(base,coords,order=1,cval=-30)
trees = nd.map_coordinates(woods,coords,order=1)
print("Survey land",[(a[h>0].min(),a[h>0].max()) for a in (x,z,h)])
shore = np.array(data['shore'])
# Keep the player's rebuilt coast on the same open strait as the atlas.
west = np.interp(z,shore[:,0],shore[:,1])
bank = np.interp(z,shore[:,0],shore[:,2])+np.where(z<36,110*smooth((36-z)/90),0)
# Let the strait widen past the last quay. Keep its inlet clear of town pads.
mouth = smooth((x+449)/64)
south = 505 + mouth*(17 + 14*np.sin((x+370)*.042) + 5*np.cos(x*.11)
                     + 41*smooth((x+275)/100))
edge = np.maximum(np.maximum(x-bank-123+np.sin(z*.046)*8,west-x),np.maximum(-110-z,z-south))
h = np.where(h>0, nd.gaussian_filter(np.maximum(0,h),.9)*.55, np.maximum(h,-9))
edge = np.maximum(edge, np.minimum(bank-x-10,np.maximum(-110-z,z-south)))
h = np.minimum(h,-6+np.maximum(edge,0)*.28)
h = np.minimum(h,np.maximum(0,np.maximum(-160-z,z-528)*.18)+np.maximum(0,np.maximum(x-bank,west-x))*.18)
h = np.where((x<west)&(x>-2816)&(z>=-640)&(z<=768),0,h)
# Carry the arterial approaches above the water and grade their shoulders.
im = Image.new('L',h.shape[::-1])
for road in data['arteries']:
    for p,q in zip(road['points'],road['points'][1:]):
        if [p,q] != data['crossing']:
            ImageDraw.Draw(im).line([(round((a-left)/step),round((b-top)/step)) for a,b in (p,q)],255)
dist = nd.distance_transform_edt(np.array(im)==0)*step
grade = nd.gaussian_filter(np.maximum(0,h),2.5)
h += (np.maximum(0,grade)-h)*smooth((46-dist)/28)
trees *= smooth((dist-4)/21)
# Zero is shared by building anchors. Bound the slope near each settlement
# so high mountain passes ease into the town instead of forming a pit.
pads = [(s['x'],s['z'],155 if s['major'] else 84) for s in data['sites']]
pads.extend((a,b,1) for a,b in data['crossing'])
for a,b in data['hamlets']:
    if h[round((b-top)/step),round((a-left)/step)]>=0:
        pads.append((a,b,36))
clear = np.full_like(h,10000.)
for a,b,r in pads:
    clear = np.minimum(clear,np.hypot(x-a,z-b)-r-12)
trees *= smooth((clear+28)/68)
# Smooth minimum integrated over the surrounding hillside.
limit = np.maximum(0,clear)*(.24+.07*np.sin(x*.012+z*.008)*np.cos(z*.009))
h = np.where(h>0,h*np.tanh(limit/np.maximum(.001,h)),h*smooth(clear/34))
h = nd.gaussian_filter(h,.6)*smooth(clear/22)
# A constant southern cutoff produced a ruler-straight bank at RTS height.
bank_z = [z[:,i][(z[:,i] > 505) & (h[:,i] > -1.2)][0]
          for i in range((-384-left)//step,(-224-left)//step)]
assert np.ptp(bank_z) >= 24
for a,b,r in pads:
    assert not np.any(h[np.hypot(x-a,z-b)<r+11])
encoded = np.zeros((*h.shape,3),'uint8')
height = np.rint((h+12)*100).astype('uint16')
encoded[:,:,0] = height//256
encoded[:,:,1] = height%256
encoded[:,:,2] = np.rint(trees*255)
encoded[h<-5]=0
if args.south_inlet:
    previous = json.loads(Path('graphics/islandField.json').read_text())
    assert (previous['left'],previous['top'],previous['step']) == (left,top,step)
    saved = np.frombuffer(base64.b64decode(previous['field']),dtype='uint8').reshape(encoded.shape)
    outside = (x < -456) | (x > -112) | (z < 472) | (z > 648)
    encoded[outside] = saved[outside]
payload = dict(left=left,top=top,step=step,rows=h.shape[0],cols=h.shape[1],field=base64.b64encode(encoded.tobytes()).decode())
Path('graphics/islandField.json').write_text(json.dumps(payload,separators=(',',':'))+'\n')
print("Baked heights",h.min(),h.max(),"towns and hamlets",len(pads),"grid",h.shape)
