"""Run with Blender Python from repository root. No change to the active scene."""
from math import cos, sin, pi
import json
from pathlib import Path
import bpy

def tower(style):
    vertices, faces, colors = [], [], []
    stone, trim, dark = [0xd4b98c,0x9d9281,0xe4be8a][style],0xf4d6a1,0x413935
    roof = [0x51837a,0x484759,0xbd552c][style]
    def rings(color, layers, count=4, x=0, z=0, angle=pi/4):
        start=len(vertices)
        for j,(y,r) in enumerate(layers):
            for i in range(count):
                a=angle+2*pi*i/count
                vertices.append((x+r*cos(a),y,z+r*sin(a)))
                if j:
                    k=start+j*count
                    b=(i+1)%count
                    faces.append((k+i-count,k+i,k+b,k+b-count))
                    colors.append(color)
    rings(stone,[(-2,4.31),(1,4.31),(1.4,3.91),(9,3.91),(9.4,4.3),(10,4.3),(10.1,.01)])
    for h in [1,5.1,9.4,9.95]:
        rings(trim,[(h-.15,3.93),(h,4.38),(h+.18,4.38),(h+.19,3.9)])
    for i in range(4):
        a=i*pi/2
        for offset in [-2.58,2.58]:
            rings(trim,[(1,.32),(9.3,.32)],4,2.65*cos(a)-offset*sin(a),2.65*sin(a)+offset*cos(a))
        for h in [2.8,7.1]:
            for offset in [-1.28,0,1.28]:
                x,z=2.72*cos(a)-offset*sin(a),2.72*sin(a)+offset*cos(a)
                rings(dark,[(h-1,.43),(h+.56,.43),(h+1,.04)],4,x,z)
                rings(trim,[(h-1.2,.61),(h-1,.61),(h-.97,.01)],4,x,z)
    for i in range(8):
        a=i*pi/4
        x,z=2.37*cos(a),2.37*sin(a)
        rings(trim,[(10,.45),(10.35,.45),(10.5,.27),(12.9,.27),(13.3,.54)],8,x,z)
    rings(0xb17e38,[(11.2,.01),(11.3,1.12),(12,.76),(13,.55)],12)
    rings(stone,[(13,3),(13.5,3),(13.65,3.3),(14,3.3)],8)
    layers=[[(14,3.4),(14.8,3.1),(16,2.58),(16.9,1.6),(17.3,.38)],[(14,3.6),(15,2.8),(21,.22)],[(14,3.65),(16,1.5),(16.3,1.52),(16.5,1.9),(18,.2)]][style]
    rings(roof,layers,[16,8,6][style])
    top=layers[-1][0]
    rings(0xe7b14d,[(top,.4),(top+.4,.4),(top+1.8,.01)],8)
    mesh=bpy.data.meshes.new("District tower")
    try:
        mesh.from_pydata(vertices,[],faces)
        assert not mesh.validate()
        mesh.calc_loop_triangles()
        return [[round(p,3) for v in mesh.vertices for p in v.co],
                [[*t.vertices,colors[t.polygon_index]] for t in mesh.loop_triangles]]
    finally:
        bpy.data.meshes.remove(mesh)

path=Path(globals().get('project_root','.'))/'src/frontier/world/towers.json'
path.write_text(json.dumps([tower(i) for i in range(3)],separators=(',',':')))
print(path,path.stat().st_size)
