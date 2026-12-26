"""Bake the approved survey into decimetres. Run from repo root with Pillow, numpy and scipy."""
import gzip
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, minimum_filter

dem = np.asarray(Image.open("docs/island-elevation.png"), dtype=np.float32)
assert dem.shape == (1920, 3360) and dem.max() == 1773
survey = json.loads(Path("docs/island-routes.json").read_text())
lanes = Image.new("L", (3360, 1920))
approaches = [[(824,341),(2465/3,1097/3)],[(820,386),(2462/3,1133/3)],
              [(708,438),(2229/3,1325/3)],[(775,445),(2300/3,1332/3)]]
exits = json.loads(Path("src/frontier/world/exits.json").read_text())
links = [[(546+x*.168,363+z*.168) for x,z in road] for road in exits]
for path in survey["roads"] + approaches + links:
    ImageDraw.Draw(lanes).line([(round(x*3), round(z*3)) for x,z in path], fill=1)
distance = distance_transform_edt(np.asarray(lanes)==0)
sea = dem == 0
depth = distance_transform_edt(sea)
ground = gaussian_filter(dem*.25, 1.1)
# Ease the climb towards mountain passes, keeping peaks outside the road corridor.
grade = np.maximum(2.,gaussian_filter(ground, 6))
# Pin roads near the old walls to the existing valley terrace.
grade[990:1189,1485:1792]=14.1
for _,(u,v) in approaches:
    x,z=round(3*u),round(3*v)
    grade[z-2:z+3,x-2:x+3]=.6
# Propagate the grade limit until even the longest mountain approaches settle.
while True:
    updated = np.minimum(grade, minimum_filter(grade, size=3)+.13)
    if np.array_equal(grade,updated):
        break
    grade = updated
grade = gaussian_filter(grade, .85)
# Grade full-sized districts into the surrounding hills. Preserve water at the shore.
districts = Image.new("L", lanes.size)
for i,(x,z) in enumerate(survey["centers"]+survey["hamlets"]):
    radius = {2:205,4:180,9:190,12:220,16:200,21:205}.get(i,75 if i<40 else 37)*.504
    ImageDraw.Draw(districts).ellipse((3*x-radius,3*z-radius,3*x+radius,3*z+radius),fill=1)
edge = distance_transform_edt(np.asarray(districts)==0)
blend = np.clip(np.minimum((distance-6)/46, edge/42),0,1)
# Ease the hills beside roads so the shorter horizontal scale doesn't create vertical cuts.
rise = np.maximum(0, ground-grade)
clearance = np.minimum(distance-6,edge).clip(min=0)
height = grade + (np.minimum(0,ground-grade) + np.minimum(rise, clearance*1.55))*blend**2*(3-2*blend)
height = gaussian_filter(height,1.2)
height = np.where(sea,-np.minimum(30,depth*1.15),np.maximum(.6,height))
# Short survey gaps become raised causeways, never fill open water.
height = np.where(distance<=3.5,np.maximum(.6,grade),height)
# Leave the pier approach dry and dredge the channel beyond its first plank.
for (_, (u,v)),(dx,dz) in zip(approaches,[(0,1),(0,-1),(1,0),(-1,0)]):
    x,z=round(u*3),round(v*3)
    for forward in range(2,14):
        for side in range(-5,6):
            height[z+forward*dz+side*dx,x+forward*dx-side*dz]=-min(2*forward-1,5)
data = np.rint(height*10).astype("<i2").tobytes()
payload = gzip.compress(data, compresslevel=6, mtime=0)
assert gzip.decompress(payload)==data
Path("src/frontier/world/island.bin").write_bytes(payload)
print(len(payload), height[1089,1638], height[np.asarray(lanes)>0].min())
# First load covers every visible tile around the valley before the outer terrain arrives.
home = np.frombuffer(data, dtype="<i2").reshape(1920,3360)[321:1857,870:2406]
Path("src/frontier/world/home.bin").write_bytes(gzip.compress(home.tobytes(),mtime=0))
