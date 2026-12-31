from PIL import Image, ImageFilter
from pathlib import Path
import sys
raw=Path(sys.argv[1]).read_bytes()
n=512*32*512
assert len(raw)==n+4096*4096
base=Path('public/graphics-art/maps')
Image.frombytes('L',(2048,4096),raw[:n]).save(base/'district-sky.png')
Image.frombytes('L',(4096,4096),raw[n:]).filter(ImageFilter.GaussianBlur(0.82)).save(base/'district-road.png')
