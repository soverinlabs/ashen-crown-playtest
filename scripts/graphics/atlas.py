"""Rebuild the graphics overlay from the original island relief and current shoreline.
Run from the repository root. Requires Pillow, NumPy, SciPy and Node.
"""
from io import BytesIO
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
import subprocess, sys, json

points=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {coast} from './graphics/region.js';import {zMin,zMax,scale} from './graphics/corridor.js';const pts=[];for(let z=zMin;z<=Math.ceil(zMax);z++)pts.push([(602+scale*(coast(z)-42)-520)*6,(434+scale*(z+44)-399)*6]);console.log(JSON.stringify(pts))"""]))
points+= [[159,613],[164,622],[171,629],[170,642],[191,657],[216,646],[233,651],[246,641],[279,653],[305,636],[337,635],[435,512],[415,438],[416,404],[437,379],[452,349],[448,330],[469,314],[498,306],[523,291],[538,279],[549,241],[573,226],[567,198],[555,188],[547,169],[537,164],[549,139],[540,113],[542,91],[531,117],[542,139]]
terrain = subprocess.check_output(
    [sys.executable, 'scripts/island-atlas.py', '--district'],
    input=json.dumps({'trees': [], 'bank': points}).encode(),
)
im=Image.open(BytesIO(terrain))
mask=Image.new('L',im.size)
d=ImageDraw.Draw(mask)
d.ellipse((295,19,687,404),fill=255)
d.ellipse((48,489,231,672),fill=255)
d.line([(146,580),(267,634),(291,610),(315,560),(352,513),(366,440),(395,387),(383,351)],fill=255,width=68,joint='curve')
points=[tuple(p) for p in points]
d.polygon(points, fill=255)
d.line(points,fill=255,width=65,joint="curve")
im.putalpha(mask.filter(ImageFilter.GaussianBlur(5)))
im.save('graphics/atlas.webp',quality=86)

# Keep the full relief outside the live 8192 by 4096 m area's shoreline mask.
# Its centre (-1800, 300) uses the same projection as districtAtlas.project.
base = Image.open('docs/island.webp').convert('RGB')
overlay = Image.open('graphics/atlas.webp')
base.paste(overlay, (520 * 6, 399 * 6), overlay)
scale = (58**2 + 62**2)**0.5 / 1000
cx = (602 - 1842 * scale) * 6
cy = (434 + 344 * scale) * 6
radius = 2048 * scale * 6
bounds = (cx - 2*radius, cy - radius, cx + 2*radius, cy + radius)
crop = base.crop(tuple(round(value) for value in bounds))
ImageEnhance.Brightness(crop).enhance(0.78).save('graphics/hinterland.webp', quality=88)
