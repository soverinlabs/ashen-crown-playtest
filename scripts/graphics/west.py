"""Extract shore distance and local canopy cover from the original island artwork."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, binary_closing, label
import json, base64
root = Path(__file__).resolve().parents[2]
area = Image.open(root/'docs/island.webp').crop((250*6,350*6,610*6,550*6))
r,g,b = np.asarray(area.convert('RGB'), dtype=float).transpose(2,0,1)
water = binary_closing((b>r+19)&(b>g-9),iterations=4)
labels, _ = label(water)
water = (labels != 0) & (np.bincount(labels.ravel())[labels] > 3500)
cover = gaussian_filter(((g<108)&(g>r+7)&~water).astype(float),25)
depth = distance_transform_edt(~water)-distance_transform_edt(water)
# Half survey units, packed as two unsigned bytes per sample.
field=np.stack([np.clip(128+depth*2,0,255),np.clip(cover*820,0,255)],axis=-1)
data=field[::3,::3].astype('uint8')
assert data.shape == (400, 720, 2)
(root/'graphics/westField.json').write_text(json.dumps(base64.b64encode(data).decode())+'\n')
