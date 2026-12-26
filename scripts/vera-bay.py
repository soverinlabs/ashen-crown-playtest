# Rebuild the inhabited kitchen bay in Blender, preserving original GLB accessors.
# blender -b --factory-startup -P scripts/vera-bay.py -- source.glb output.glb
import json, struct, sys, hashlib
from pathlib import Path
from math import pi, sin, cos
import bpy
import numpy as np
from mathutils import Vector as V

src,out = [Path(s) for s in sys.argv[sys.argv.index('--')+1:]]
raw = src.read_bytes()
assert hashlib.sha256(raw).hexdigest() == '01cb728bd702841c60613ee34a8fc8611d7190245c290ca45547bec1dd0aa216'
n = struct.unpack('<I',raw[12:16])[0]
g = json.loads(raw[20:20+n])
blob = raw[28+n:]
bpy.ops.wm.read_factory_settings(use_empty=True)
# Kitchen local metres, Y up, positive Z toward the lane.
pts = {'Oak':[], 'Lime':[]}
def quad(mat,col,*vs,shade=1):
    p = list(map(V,vs))
    normal = (p[1]-p[0]).cross(p[2]-p[0]).normalized()
    assert normal.length>.99
    pts[mat].append((p,normal,V(col)*shade))

def beam(a,b,w,h,col,mat='Oak'):
    a,b = V(a),V(b)
    axis = (b-a).normalized()
    u = axis.cross(V((0,1,0)) if abs(axis.y)<.95 else V((0,0,1))).normalized()*w*.5
    v = axis.cross(u).normalized()*h*.5
    ring = [u+v, -u+v, -u-v, u-v]
    for j,q in enumerate(ring):
        r=ring[(j+1)%4]
        quad(mat,col,a+q,a+r,b+r,b+q)
    quad(mat,col,*[b+k for k in ring],shade=.77)
    quad(mat,col,*[a+k for k in ring[::-1]],shade=.71)
def box(x,y,z,w,h,d,col,mat='Lime'):
    beam((x-w*.5,y,z),(x+w*.5,y,z),d,h,col,mat)
def block(x,y,z,w,h,d,col,k=.019):
    # Weathered arris on the lane side, solid returns to the wall.
    def ring(t,offset):
        return [V((x+i*(w*.5-offset),y+j*(h*.5-offset),t))
                for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    a,b,c=ring(z-d*.5,0),ring(z+d*.5-k,0),ring(z+d*.5,k)
    quad('Lime',col,*c)
    quad('Lime',col,*a[::-1],shade=.76)
    for j in range(4):
        n=(j+1)%4
        quad('Lime',col,a[j],a[n],b[n],b[j],shade=.84)
        quad('Lime',col,b[j],b[n],c[n],c[j],shade=1.08)
oak=(.21,.112,.056)
lime=(.71,.535,.352)
soot=(.115,.072,.047)
clay=(.57,.235,.12)
def tint(col,intensity):
    return V(col)*intensity


# The bakehouse exhaust crosses the front plane of the roof. Leave an open
# draught below two fired capstones. The tall face sits over the oven centre.
def chimney():
    x,z=-.61,1.89
    block(x,6.355,z,1.09,1.08,.83,tint(lime,.88))
    block(x,6.935,z,1.18,.109,.921,tint(clay,.85))
    block(x,7.043,z,1.221,.107,.956,tint(lime,.89))
    for x0 in [x-.464,x+.464]:
        for z0 in [z-.309,z+.309]:
            block(x0,7.221,z0,.178,.267,.183,tint(clay,.73),.01)
    box(x,7.106,z,.779,.025,.603,(.019,.012,.008))
    block(x,7.217,z-.31,.775,.262,.141,tint(soot,.12))
    for i in [-1,1]:
        block(x+.316*i,7.421+.01*i,z,.646,.163,1.036,tint(lime,.78+.088*i))
        block(x+.316*i,7.51+.01*i,z,.661,.055,1.045,tint(clay,1.1-.08*i),.012)
    for j in range(4):
        block(x-.406+j*.268,6.823,z+.418,.223,.113,.041,tint(clay,.57+j*.064),.009)

def loggia():
    # Outer posts bear on the balcony floor, the rear plate on the wall.
    for x,sign in [(-1.26,1),(2.53,-1)]:
        box(x,3.435,3.355,.212,.143,.212,tint(lime,.66))
        beam((x,3.486,3.355),(x,5.27,3.355),.136,.126,oak)
        beam((x,4.752,3.355),(x+.442*sign,5.217,3.355),.101,.102,tint(oak,.89))
        beam((x,4.754,3.355),(x,5.36,2.771),.093,.098,tint(oak,.81))
        box(x,5.159,3.355,.295,.106,.196,tint(oak,.86),'Oak')
    box(.64,5.259,3.355,4.314,.13,.162,oak,'Oak')
    box(.64,5.458,2.516,4.314,.136,.157,tint(oak,.74),'Oak')
    for j in range(9):
        x=-1.371+j*.498
        beam((x,5.572,2.464),(x,5.319,3.633),.098,.103,tint(oak,.74+.34*(j%2)))
    # Staggered half-round clay courses, laid over boarding. The lower course
    # ends free of the beam so the dark underside reads from the cart lane.
    beam((.64,5.591,2.47),(.64,5.347,3.593),4.239,.058,tint(oak,.73))
    for j in range(17):
        x=-1.36+j*.25
        for row in range(3):
            z0=2.464+row*.365
            z1=z0+.407+(.038*sin(2.41*j) if row==2 else 0)
            c=tint(clay,.82+.146*sin(5.42*j+7.42*row))
            def tile(a,t):
                z=z0+t*(z1-z0)
                y=5.607-.217*(z-2.466)+.038*t
                return V((x+.129*a,y+.088*(1-a*a),z))
            for part in range(4):
                i=part*.5-1
                a,b,c0,d=tile(i,0),tile(i,1),tile(i+.5,1),tile(i+.5,0)
                quad('Lime',c,a,b,c0,d)
                f=V((0,.036,0))
                quad('Lime',c,b-f,c0-f,c0,b,shade=.72)
                if row==2:
                    quad('Lime',c,d-f,c0-f,b-f,a-f,shade=.5)


def workbench():
    # Carry the balcony across a shallow keyed segmental arch. Spring the
    # shoulders from the masonry ends of the counter, beyond the loose loaves.
    for x,w in [(.051,.145),(2.773,.219)]:
        for j in range(4):
            block(x,1.117+j*.228,2.73,w+.01*sin(j*3.41),.23,.649+.036*cos(j*4.73),
                  tint(lime,.61+.08*sin(7.38*j+x)),.012)
        block(x,1.912,2.755,w+.114,.125,.693,tint(lime,.8))
        block(x,2.023,2.749,w+.06,.112,.688,tint(clay,.84))
    for j in range(13):
        def curve(t,r,z):
            k=1.0-2.0*(j+t)/13
            return V((1.412-k*(1.286+r*.195),
                      2.074+(.371+.229*r)*(1-k*k),z))
        depth=3.034+.019*sin(j*5.27)+(.048 if j==6 else 0)
        c=tint(lime,.585+.15*cos(2.839*j)+(.18 if j==6 else 0))
        p=[curve(0,0,depth-.021),curve(1,0,depth-.021),
           curve(1,1,depth-.021),curve(0,1,depth-.021)]
        q=[curve(.031,.071,depth),curve(.969,.071,depth),
           curve(.969,.929,depth),curve(.031,.929,depth)]
        r=[V((v.x,v.y,2.43)) for v in p]
        quad('Lime',c,*q)
        quad('Lime',c,*r[::-1],shade=.5)
        for i in range(4):
            k=(i+1)%4
            quad('Lime',c,p[i],p[k],q[k],q[i],shade=.71)
            if i%2==0 or (i==3 and j==0) or (i==1 and j==12):
                quad('Lime',c,r[i],r[k],p[k],p[i],shade=.46 if i==0 else .64)
    # Deep lintel and diagonal knee braces under the canopy, inside end caps.
    box(.721,2.713,2.775,4.472,.177,.265,tint(oak,.88),'Oak')
    for x in [-1.324,2.797]:
        beam((x,2.146,2.674),(x,2.624,3.817),.113,.108,tint(oak,.91))
        beam((x,2.648,3.769),(x,2.795,3.104),.173,.115,tint(oak,.72))
        block(x,2.097,2.641,.221,.153,.33,tint(lime,.72))
    # The stone side returns support the lintel above the front door.
    for x in [-3.308,-1.614]:
        block(x,2.689,2.627,.325,.224,.365,tint(lime,.91))
        beam((x,2.731,2.674),(x,3.151,2.854),.117,.149,tint(oak,.93))
    box(-2.472,3.141,2.735,1.93,.167,.372,tint(oak,.89),'Oak')
    for j in range(4):
        block(-3.166+j*.47,2.94,2.682,.473,.143,.454,tint(lime,.77+.14*sin(j*2.77)))
chimney()
loggia()
workbench()



pantiles={}
def hip_roof():
    # Four boarded pitches with real timber returns. The pantile runs turn
    # through ninety degrees on the gables, with half-round caps at each joint.
    for sign in (-1,1):
        def deck(a,b,c,d):
            cols=[V(p) for p in [a,b,c,d]]
            if (cols[1]-cols[0]).cross(cols[2]-cols[0]).y<0: cols.reverse()
            lower=[p-V((0,.115,0)) for p in cols]
            quad('Oak',tint(oak,.54),*cols)
            quad('Oak',tint(oak,.62),*lower[::-1])
            for i in range(4):
                j=(i+1)%4
                quad('Oak',tint(oak,.73),lower[i],lower[j],cols[j],cols[i])
        deck((-1,7.14,0),(1,7.14,0),(3.964,5.96,2.964*sign),(-3.964,5.96,2.964*sign))
        deck((sign*1.004,7.138,-.004),(sign*1.004,7.138,.004),
             (3.964*sign,5.96,2.964),(3.964*sign,5.96,-2.964))
        beam((3.888*sign,5.879,-2.918),(3.888*sign,5.879,2.918),.126,.15,tint(oak,.83))
        for r in (-1,1):
            beam((sign,7.04,0),(3.91*sign,5.831,2.91*r),.155,.169,tint(oak,.62))
        for j in range(11):
            z=-2.5+.5*j
            beam((3.51*sign,5.995,z),(3.945*sign,5.807,z),.136,.121,tint(oak,.75))

        for side in (False,True):
            half=12 if side else 16
            for row in range(8):
                lo=.370*row
                for i in range(-half,half):
                    u=.13+i*.25
                    edge=abs(u)-(0 if side else 1)
                    if edge>lo+.46: continue
                    hi=lo+.432+(.021*sin(i*5.5+sign) if row==7 else .012*sin(i*4.87+row*3.31+sign))
                    lap=.037+.006*sin(i*1.96+row*3.8+sign)
                    rounding=.054+.007*cos(i*5+sign+row*1.9)
                    col=tint((.318,.122,.049),.89+.17*cos(14.76*i+4.2*row+sign+.43*i*row))
                    def tile(k,t):
                        x=u+k*.129
                        cutoff=abs(x)-(0 if side else 1)
                        d=max(lo,min(hi-.029,cutoff-.034)) if t==0 else hi
                        y=7.168-.398*d+lap*(d-lo)/.432+rounding*(1-k*k)
                        return V(((1+d)*sign,y,x) if side else (x,y,d*sign))
                    for part in range(4):
                        k=part*.5-1
                        a,b,c,d=tile(k,0),tile(k,1),tile(k+.5,1),tile(k+.5,0)
                        if (b-a).cross(c-a).y<0: a,b,c,d=d,c,b,a
                        # Preserve the direction of the trough on each hip.
                        # The inner seam stays dark, the projecting lip exposed.
                        values=[]
                        for p in (a,b,c,d):
                            t=((p.z if side else p.x)-u)/.129
                            run=.398-lap/.432
                            rise=2*rounding*t/.129
                            n=V((sign*run,1,rise) if side else (rise,1,sign*run))
                            values.append((n.normalized(),.93-.21*t*t))
                        pantiles[len(pts['Lime'])]=values
                        quad('Lime',col,a,b,c,d)
                        drop=V((0,lap+.003,0))
                        quad('Lime',col,b-drop,c-drop,c,b,shade=.61)

    def ridge(start,end,count):
        a,b=V(start),V(end)
        axis=(b-a).normalized()
        cross=axis.cross(V((0,1,0))).normalized()
        up=cross.cross(axis)
        for j in range(count):
            def cap(i,t):
                ang=(i/6-.5)*pi
                mid=a.lerp(b,(j+t*1.045)/count)
                return mid+(.172+.018*t)*(up*sin(ang+pi/2)+cross*sin(ang))
            col=tint((.332,.135,.052),.85+.19*cos(j*2.215))
            for i in range(6):
                p=[cap(i,0),cap(i,1),cap(i+1,1),cap(i+1,0)]
                if (p[1]-p[0]).cross(p[2]-p[0]).dot(up)<0: p.reverse()
                quad('Lime',col,*p)
                a1,b1=cap(i,1),cap(i+1,1)
                quad('Lime',col,a1,b1,b1-up*.032,a1-up*.032,shade=.58)
        mid=b+axis*.014
        for i in range(6):
            quad('Lime',tint(clay,.38),cap(i,1),cap(i+1,1),
                 mid.lerp(cap(i+1,1),.089),mid.lerp(cap(i,1),.089))
    for sign in (-1,1):
        for side in (-1,1):
            ridge((sign,7.199,0),(3.882*sign,6.064,2.882*side),10)
    ridge((-1.068,7.232,0),(1.068,7.232,0),5)
hip_roof()

for x in (-2.75,.022,2.794):
    beam((x,4.206,3.456),(x,5.594,2.765),.112,.105,(.133,.061,.033))

# Return free tails inside the existing camera envelope.
for group in pts.values():
    for corners, normal, col in group:
        if min(p.y for p in corners)>5.67:
            for i, v in enumerate(corners):
                p=v.copy()
                if abs(p.z)>2.70:
                    p.z=(2.70+(abs(p.z)-2.70)*.64)*(1 if p.z>0 else -1)
                    corners[i]=p
            normal[:]=(corners[1]-corners[0]).cross(corners[2]-corners[0]).normalized()


# Preserve the original six draw groups and all untouched buffer data.
replacements={}
def attr(k):
    a=g['accessors'][k]
    view=g['bufferViews'][a['bufferView']]
    assert not a.get('byteOffset') and not view.get('byteStride')
    return np.frombuffer(blob,{5126:'<f4',5123:'<u2',5121:'u1',5125:'<u4'}[a['componentType']],
                         offset=view['byteOffset'], count=view['byteLength']//{5126:4,5123:2,5121:1,5125:4}[a['componentType']]).reshape(a['count'],-1)

def extend(k,rows):
    a=g['accessors'][k]
    old=retained[k]
    arr=np.vstack([old,np.asarray(rows,dtype=old.dtype).reshape(-1,old.shape[1])])
    a['count']=len(arr)
    for key in ('min','max'):
        if key in a: a[key]=getattr(arr,key)(axis=0).tolist()
    replacements[a['bufferView']]=arr.tobytes()

# Carry the trellis back to the house over the high balcony rail.
def train(v):
    x,y,z=v.T
    run=np.clip((y-4.292)/1.226,0,1) ** .51
    z-=.689*run*np.clip((z-2.515)/.874,0,1)
study={'p':[],'c':[],'i':[]}
for node in g['nodes']:
    name=node['name']
    if name not in pts: continue
    prim=g['meshes'][node['mesh']]['primitives'][0]
    attrs=prim['attributes']
    vertices=attr(attrs['POSITION'])
    tri=attr(prim['indices']).reshape(-1,3)
    top=vertices[tri][:,:,1]
    keep=top.min(axis=1)<5.90 if name=='Lime' else top.max(axis=1)<6.77
    used,renumber=np.unique(tri[keep].reshape(-1),return_inverse=True)
    retained={k:attr(k)[used] for k in attrs.values()}
    retained[prim['indices']]=renumber.reshape(-1,1).astype('<u2')
    # Cut back the original gable tips at the wall plate.
    v=retained[attrs['POSITION']]
    v[:,1]=np.minimum(v[:,1],7.135-.398*np.maximum(abs(v[:,0])-1,abs(v[:,2])))
    if name=='Oak':
        def face_ids(first,last):
            return np.searchsorted(used,np.unique(tri[first:last]))
        for post in (3753,4017,4281):
            ids=face_ids(post,post+12)
            v[ids,1]=np.minimum(v[ids,1],4.266)
            ids=face_ids(post+12,post+24)
            v[ids,2]-=.689*(v[ids,2]>3)
        v[face_ids(4329,4341),2]-=.689
        ids=face_ids(4341,5109)
        stems=v[ids].copy()
        train(stems)
        v[ids]=stems
    else:
        # Bond the ends of the counter into the four stepped courses
        # of the relief mesh. Keep the slab intact and inset each face
        # from the worktop edge. Preserve each existing chamfer.
        for course,(left,right) in enumerate(((21658,21938),(21966,22190),
                                              (22218,22470),(22498,22750))):
            for first,sign in ((left,-1),(right,1)):
                ids=np.unique(tri[first:first+28])
                ends=vertices[ids,0]*sign
                outer=ends>=(1.32 if sign<0 else 2.81)
                goal=(1.483 if sign<0 else 2.925)-.005*((course+(sign>0))%2)
                assert 0<goal-ends.max()<.065
                v[np.searchsorted(used,ids[outer]),0]+=sign*(goal-ends.max())
        # The donor projected an entire face using its first chipped edge.
        # Area-weight the six triangles of each dressed face and use the wall's
        # 1.79 m limestone repeat. The chamfers have their own vertices.
        for first in (*range(21658,22778,28), *range(22778,22938,40)):
            face=np.searchsorted(used,tri[first:first+6])
            ids=np.unique(face)
            p=v[face]
            normal=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]).sum(axis=0)
            normal/=np.linalg.norm(normal)
            assert len(ids)==8 and normal[2]>.98
            retained[attrs['NORMAL']][ids]=normal
            retained[attrs['TEXCOORD_0']][ids]=v[ids,:2]*(1,-1)/1.79
    # Reorient the existing normals where the stems turn. Preserve the
    # artist's original smoothing everywhere else, including leaf folds.
    if name=='Oak':
        ids=renumber.reshape(-1,3)
        active=np.flatnonzero((np.flatnonzero(keep)>=4341)&(np.flatnonzero(keep)<5109))
        faces=ids[active]
        norm=retained[attrs['NORMAL']]
        def face_normal(t):
            n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
            return n/np.linalg.norm(n,axis=1,keepdims=True)
        a=face_normal(vertices[used][faces])
        b=face_normal(v[faces])
        c=(a*b).sum(axis=1)
        assert c.min()>0
        k=np.cross(a,b)[:,None,:]
        turn=np.cross(k,norm[faces])
        normals=norm[faces]+turn+np.cross(k,turn)/(1+c[:,None,None])
        accum=np.zeros_like(norm)
        np.add.at(accum,faces,normals)
        ids=np.unique(faces)
        norm[ids]=accum[ids]/np.linalg.norm(accum[ids],axis=1,keepdims=True)
    start=len(v)
    print(name,'retained',keep.sum(),'cut',len(keep)-keep.sum())
    pos=[]; norms=[]; uv=[]; colors=[]; faces=[]
    for face,(corners,normal,col) in enumerate(pts[name]):
        axis=(corners[1]-corners[0]).normalized()
        up=normal.cross(axis)
        first=len(pos)
        faces.append(tuple(range(first,first+4)))
        for j,p in enumerate(corners):
            pos.append((p.x,-p.z,p.y))
            n,falloff=pantiles[face][j] if name=="Lime" and face in pantiles else (normal,1.0)
            norms.append(tuple(n))
            uv.append((p.dot(axis)/2,p.dot(up)/2))
            colors.append([min(255,max(0,round(s*255*falloff))) for s in col]+[255])
    mesh=bpy.data.meshes.new('Vera bay '+name)
    mesh.from_pydata(pos,[],faces)
    assert not mesh.validate(verbose=True)
    mesh.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(mesh.name,mesh))
    mesh.calc_loop_triangles()
    xyz=np.array([(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices])
    tri=np.array([list(f.vertices) for f in mesh.loop_triangles])
    assert start+len(xyz)<65536
    print(name, start, len(xyz), len(tri), attrs)
    for key,new in [('POSITION',xyz),('NORMAL',norms),('TEXCOORD_0',uv),('COLOR_0',colors)]:
        extend(attrs[key],new)
    extend(prim['indices'],tri+start)
    study['i'].extend((tri+len(study['p'])//3).flatten().tolist())
    study['p'].extend((xyz*[-1,1,-1]+[-259,14.1,8.5]).flatten().tolist())
    study['c'].extend((np.array(colors)[:,:3]/255).flatten().tolist())
assert len(replacements)==10
for node in g['nodes']:
    if node['name']!='Vines': continue
    prim=g['meshes'][node['mesh']]['primitives'][0]
    accessor=prim['attributes']['POSITION']
    a=g['accessors'][accessor]
    v=attr(accessor).copy()
    # Move each 6-triangle leaf as one blade, retaining its creases and normals.
    leaves=v.reshape(-1,18,3)
    center=leaves.mean(axis=1)
    v=center.copy()
    train(v)
    # Tie the drooping outer shoots to the corner post.
    x,y,z=v.T
    z-=.185*np.clip((-x-2.43)/.31,0,1)*np.clip((z-2.81)/.36,0,1)*np.clip(1-abs(y-4.75)/.49,0,1)
    leaves+=((v-center)[:,None,:])
    v=leaves.reshape(-1,3)
    for key in ('min','max'):
        if key in a: a[key]=getattr(v,key)(axis=0).tolist()
    replacements[a['bufferView']]=v.tobytes()
b=bytearray()
for j,v in enumerate(g['bufferViews']):
    i=v['byteOffset']
    rawview=replacements.get(j,blob[i:i+v['byteLength']])
    v.update(byteOffset=len(b),byteLength=len(rawview))
    b.extend(rawview)
    b.extend(bytes(-len(b)%4))
g['buffers'][0]['byteLength']=len(b)
j=json.dumps(g,separators=(',',':')).encode()
j+=b' '*(-len(j)%4)
out.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(j)+len(b),len(j),0x4e4f534a)+j+
                struct.pack('<II',len(b),0x004e4942)+b)
if __import__('os').environ.get('VERA_STUDY'):
    Path('geometry.json').write_text(json.dumps(study))

