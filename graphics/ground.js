import { westHeight } from './westGeo.js';
import { dx, dz, start, end, west, move, elevation } from './corridor.js';
import { gangways, berths } from './boarding.js';
import * as T from 'three';
import { doorOffset } from './blocks.js';
import { shore, piers, aulonPaving } from './region.js';

// Two road masks share the survey coordinates with the pocket map. Ground
// uses metre-space UVs, including in narrow yards and at diagonal verges.
// Two sheets share one sampler. The street shader already reaches the
// WebGL2 limit on 16-unit devices. Transpose the long sheet into the east half.
export function plan(layout, shade = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4096;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sheet(layout, shade, false), 0, 0);
  ctx.setTransform(0, 1, 1, 0, 2048, 0);
  ctx.drawImage(sheet(layout, shade, true), 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}
function sheet(layout, shade, western) {
  const canvas = document.createElement('canvas');
  canvas.width = western ? 4096 : 2048;
  canvas.height = western ? 2048 : 4096;
  const g = canvas.getContext('2d'),
    scale = canvas.height / 920;
  // Shear along the survey diagonal so both towns retain sub-metre texels.
  if (western) g.setTransform(1, 0, 0, 1, 4032, 920);
  else g.setTransform(scale, 0, scale * 0.83, scale, 250 * scale, 160 * scale);
  g.fillStyle = '#000';
  g.fillRect(-4100, -1000, 5100, 2200);
  if (!shade) {
    if (!western) {
      g.fillStyle = '#f00';
      for (const polygon of aulonPaving) {
        g.beginPath();
        for (const [x, z] of polygon) g.lineTo(x, z);
        g.closePath();
        g.fill();
      }
      g.fillRect(-116 + dx, 60 + dz, 80, 42);
    }
    // Keep the stone under the dirt and wheel tracks on urban roads.
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    for (const { points, width } of layout.roads) {
      g.strokeStyle = '#0f0';
      g.lineWidth = width;
      g.beginPath();
      for (const [x, z] of points) g.lineTo(x, z);
      g.stroke();
    }
    if (!western)
      for (const [x, z, w, d] of [
        [11, -69, 57, 32],
        [26, -48, 32, 23],
        [-89, 78, 53, 13],
        [-50, 60, 14, 42],
      ])
        g.fillRect(...move(x, z), w, d);
  }
  for (const p of shade ? layout.obstacles : layout.plots) {
    if (p.island || !!p.western !== western || p.tree || (western && p.w < 2)) continue;
    g.save();
    g.translate(p.x, p.z);
    g.rotate(-p.yaw);
    g.fillStyle = shade ? '#f00' : '#0f0';
    if (shade) {
      g.shadowColor = '#f00';
      g.shadowBlur = western ? 3 : 13;
      g.fillRect(-p.w * 0.5, -p.d * 0.5, p.w, p.d);
      g.shadowBlur = 3;
    } else if ((p.z < -26 && p.x > 0) || (p.z >= 60 + dz && p.x > -95 + dx)) g.fillStyle = '#f00';
    g.fillRect(-p.w * 0.5, -p.d * 0.5, p.w, p.d);
    if (!shade) {
      // Hardstanding for foot traffic. Leave the back yards and farm tracks unpaved.
      const shop = ['store', 'warehouse', 'inn'].includes(p.kind);
      g.fillStyle = '#f00';
      if (shop) g.fillRect(-p.w / 2, p.d / 2 - 0.5, p.w, 2.15);
      const width = p.kind === 'warehouse' ? 3 : 1.8;
      g.fillRect(doorOffset(p) - width / 2, p.d / 2 - 0.5, width, shop ? 3.1 : 2.2);
    }
    g.restore();
  }
  if (shade) {
    // Contact lives in red. Green is the projected canopy of the planted
    // trees, which are only textured cards outside the shadow cascades.
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#0b0';
    g.shadowColor = '#080';
    g.shadowBlur = western ? 0 : 7;
    g.beginPath();
    let batch = 0;
    for (const o of layout.obstacles) {
      if (!o.tree || !!o.western !== western) continue;
      if (western && ++batch % 512 === 0) {
        g.fill();
        g.beginPath();
      }
      const radius = 4.5 * o.w;
      g.moveTo(
        o.x - radius * 0.45 + radius * Math.cos(0.17),
        o.z + radius * 1.6 + radius * Math.sin(0.17),
      );
      g.ellipse(
        o.x - radius * 0.45,
        o.z + radius * 1.6,
        radius,
        radius * 1.8,
        0.17,
        0,
        Math.PI * 2,
      );
    }
    g.fill();
  } else {
    // Blue stores cart wheel tracks, following actual bends through both ports.
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = '#0000ff';
    g.lineWidth = 0.32;
    for (const { points } of layout.roads)
      for (const side of [-0.77, 0.77]) {
        g.beginPath();
        for (let i = 1; i < points.length; i++) {
          const [a, b] = points[i - 1],
            [x, z] = points[i],
            k = side / Math.hypot(x - a, z - b);
          g.lineTo(a + (b - z) * k, b + (x - a) * k);
          g.lineTo(x + (b - z) * k, z + (x - a) * k);
        }
        g.stroke();
      }
  }
  const blur = document.createElement('canvas');
  blur.width = canvas.width;
  blur.height = canvas.height;
  const dest = blur.getContext('2d');
  dest.filter = western
    ? shade
      ? 'blur(1px)'
      : 'blur(0.68px)'
    : shade
      ? 'blur(1px)'
      : 'blur(4px)';
  dest.drawImage(canvas, 0, 0);
  return blur;
}
export async function ground(scene, mats, layout, moisture, relief) {
  const layer = plan(layout);
  const loader = new T.TextureLoader();
  const maps = await Promise.all(
    ['g0_c', 'g0_n', 'g1_c', 'g1_n'].map(async (name) => {
      const tex = await loader.loadAsync('/graphics-art/maps/' + name + '.avif');
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4;
      if (name.endsWith('_c')) tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }),
  );
  const m = mats.street;
  m.soilScans = maps;

  m.onBeforeCompile = (s) => {
    for (const [name, value] of Object.entries({
      track: layer,

      cobbleHeight: relief,
      earth: maps[0],
      earthN: maps[1],
      pasture: maps[2],
      pastureN: maps[3],
    }))
      s.uniforms[name] = { value };
    s.uniforms.wet = moisture;
    s.fragmentShader =
      'uniform sampler2D cobbleHeight,track,earth,earthN,pasture,pastureN; uniform float wet;\n' +
      ` float h(vec2 p){vec3 x=fract(p.xyx*.1031);x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
 float n(vec2 q){
 vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
 }
` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 vec3 wPos=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec2 q=wPos.xz;
 vec2 tex=q*vec2(.33,-.33);
 vec3 bed=texture2D(earth,tex).rgb;
 vec2 wear=texture2D(pasture,tex*.24).rg;
 vec2 localUv=vec2(q.x+.83*q.y+250.,q.y+160.)/vec2(460.,920.);
 bool outside=any(lessThan(localUv,vec2(.01)))||any(greaterThan(localUv,vec2(.99)));
 vec2 erosion=(bed.rg-.18)*1.5+(wear-.17)*2.4;
 vec2 westUv=(q.yx+vec2(2968.,4032.))/4096.;
 vec2 coord=outside?westUv:localUv*vec2(.5,1.);
 vec3 lanes=texture2D(track,coord+(outside?erosion.yx/4096.:erosion/920.)).rgb;
 // Broken stone edges and exposed paving beneath worn town roads.
 float cobbles = n(q*.81)*.56 + n(q*4.)*.27 + n(q*16.)*.17;
 float paved=smoothstep(.05,.92,lanes.r+.33*(cobbles-.5));
 float worn=smoothstep(.46,.66,cobbles+.08*lanes.b);
 paved=max(paved, smoothstep(.45,.96,lanes.g)*worn*.92);
 float path=smoothstep(.06,.94,lanes.g);
 float tint=texture2D(pasture,tex*.123).r;
 vec3 grass=texture2D(pasture,tex*.83).rgb*vec3(.59,.94,.53)*(.46+2.*tint);
 // Wider views need metre-scale changes of grass colour as the scanned
 // blades approach a single texel. Keep these tied to the world surface.
 float survey=smoothstep(20.,78.,cameraPosition.y);
 if(survey>0.){
   vec2 valley=vec2(q.x*.89+q.y*.68,q.y*.87-q.x*.71);
   float soil=.42*n(valley*.025)+.36*n(valley*.097)+.22*n(q*.21);
   vec3 field=texture2D(pasture,valley*.187).rgb;
   float hedge = n(floor(valley/vec2(36.,67.)+.14*n(q*.04)));
   vec3 blades=mix(vec3(.19,.50,.37),vec3(.69,1.07,.59),smoothstep(.24,.74,soil));
   float cultivated = smoothstep(.39,.68,n(valley*.008))*smoothstep(115.,220.,cameraPosition.y);
   blades=mix(blades,mix(vec3(.3,.55,.29),vec3(1.06,1.02,.47),hedge),cultivated*.72);
   grass=mix(grass,field*blades,survey*.89);
 }
 // Trace through the scanned 26 mm relief. Fade to the original sample
          // before the grazing angle makes the displaced UVs unstable.
          vec2 st = vMapUv;
          vec2 gx = dFdx(st), gy = dFdy(st);
          vec2 eye = cameraPosition.xz - q;
          float nearWeight = 1.-smoothstep(3.,11.,max(length(eye),cameraPosition.y));
          if(nearWeight>0. && paved>.01){
            vec2 stepUv = eye * (.026 / (3.5*10.)) * nearWeight / max(abs(cameraPosition.y),1.);
            float gap = 1.-textureGrad(cobbleHeight,st,gx,gy).r;
            for(int i=1;i<=10;i++){
              st-=stepUv;
              float nextGap=1.-float(i)*.1-textureGrad(cobbleHeight,st,gx,gy).r;
              if(nextGap<=0.){st+=stepUv*(-nextGap/max(gap-nextGap,.0001));break;}
              gap=nextGap;
            }
          }
          float crown = textureGrad(cobbleHeight,st,gx,gy).r;

 vec3 stones=textureGrad(map,st,gx,gy).rgb;
 float grit=n(q*.67)*.52+n(q*3.)*.30+n(q*15.)*.18;
 float rut=smoothstep(.01,.17,lanes.b);
 float grainWeight=1.-smoothstep(.003,.011,length(fwidth(q)));
 stones*=1.+(n(q*114.)-.5)*grainWeight*.29;
 float pool=smoothstep(.64,.75,grit+wet*.135+rut*.09-crown*.095)*max(paved,path*.4*wet);
 float damp=smoothstep(.33,.7,grit+wet*.15+rut*.15);
 stones*=mix(vec3(.30,.245,.19),vec3(.83,.86,.89),smoothstep(.09,.44,crown));
 stones*=mix(vec3(1.),vec3(.50,.57,.64),pool);
 stones*=mix(vec3(.77,.78,.76),vec3(.26,.25,.207),damp);
 bed*=1.-rut*.45;
 float canopy=texture2D(localShade,coord).g;
 diffuseColor.rgb*=mix(vec3(1.),vec3(.25,.32,.43),canopy*max(survey,smoothstep(26.,50.,length(eye)))*(1.-wet*.65));

 vec3 paving=mix(mix(grass,mix(bed*.53,vec3(.155,.092,.044),.33)*(1.-.34*rut),path),stones,paved);
 // Keep sunlit dirt legible when the wheel tracks are smaller than one pixel.
 float trackWeight=smoothstep(165.,880.,cameraPosition.y)*smoothstep(.07,.72,lanes.g);
 diffuseColor.rgb*=mix(paving,vec3(.39,.267,.145),trackWeight*.76)*(1.-.34*wet);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(mix(.94-.12*wet,mix(.84,.38,damp),paved),.19,pool);
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 vec3 relief=mix(mix(texture2D(pastureN,tex*.83).xyz,texture2D(earthN,tex).xyz,path),textureGrad(normalMap,st,gx,gy).xyz,paved)*2.-1.;
 normal=normalize(mix(tbn*relief,viewMatrix[1].xyz,pool*.92));
 `,
        );
  };
  const pos = [],
    uv = [],
    indices = [];
  for (let i = 0; i < shore.length; i++) {
    const [z, x] = shore[i];
    const count = 144;
    for (let j = 0; j <= count; j++) {
      // The survey ends under the northern and southern hills. Taper the
      // hidden overlap to avoid a rectangular turf shelf in the open sea.
      const extra = T.MathUtils.smoothstep(Math.min(z + 160, 1.89 * (dz + 145 - z)), 0, 63);
      const u = x + (west(z) + 43 - extra * 108 - x) * (1 - j / count);
      pos.push(u, elevation(u, z), z);
      uv.push(u / 3.5, z / 3.5);
      const a = i * (count + 1) + j,
        b = a - count - 1;
      if (i && j) indices.push(b - 1, a - 1, b, b, a - 1, a);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const plane = new T.Mesh(geo, m);
  plane.receiveShadow = true;
  scene.add(plane);
  // Cull land by tile, with identical samples on both sides of each edge.
  // The extra eastern strip sits just under the original port paving.
  for (let x = -2816; x < 0; x += 128)
    for (let z = -640; z < 768; z += 128) {
      const tile = new T.PlaneGeometry(128, 128, 32, 32).rotateX(-Math.PI / 2);
      const { position, uv } = tile.attributes;
      let high = -Infinity;
      for (let i = 0; i < position.count; i++) {
        const a = x + 64 + position.getX(i),
          b = z + 64 + position.getZ(i);
        const gap = west(b) - a;
        const y =
          westHeight(a, b) *
            (1 - T.MathUtils.smoothstep(-a, 2660, 2752) * T.MathUtils.smoothstep(-b, 608, 640)) -
          0.035 * (1 - T.MathUtils.smoothstep(gap, 20, 60)) -
          7 * T.MathUtils.smoothstep(-gap, 0, 16);
        position.setXYZ(i, a, y, b);
        high = Math.max(y, high);
        uv.setXY(i, a / 3.5, b / 3.5);
      }
      if (high < -2) continue;
      tile.computeVertexNormals();
      const lawn = new T.Mesh(tile, m);
      lawn.name = 'Western highlands';
      lawn.receiveShadow = true;
      scene.add(lawn);
    }
}
export function quays(layout, work) {
  return ({
    vessel,
    box,
    bar,
    pole,
    stone,
    wood,
    iron,
    coil,
    rope,
    hemp,
    flat,
    finish,
    crate,
    cask,
    quad,
  }) => {
    const obstacle = (x, z, w, d) => layout.obstacles.push({ x, z, w, d, yaw: 0 });
    for (let i = 1; i < shore.length; i++) {
      const [z, x] = shore[i],
        [u, v] = shore[i - 1];
      if (u >= start && z <= end) {
        // Earth banks slope into the water outside the two stone ports.
        const inset = (s) => Math.min(1, (end - s) / 6, (s - start) / 6);
        quad(stone, 0x82796b, [v, -2.1, u], [x, -2.1, z], [x, 0, z], [v, 0, u], 1, 1);
        quad(
          stone,
          0x837864,
          [v + 2 * inset(u), -1.6, u],
          [x + 2 * inset(z), -1.6, z],
          [x, 0, z],
          [v, 0, u],
          1,
          1,
        );
        continue;
      }
      const n = Math.ceil(Math.hypot(z - u, x - v) / 1.5);
      for (let j = 0; j < n; j++) {
        const pt = (k, y) => [v + ((x - v) * k) / n, y, u + ((z - u) * k) / n];
        // Cap the retaining wall with individual worn coping stones.
        const len = Math.hypot(z - u, x - v);
        const edge = (k, offset, height) => {
          const [a, , b] = pt(k, height);
          return [a + (offset * (z - u)) / len, height, b - (offset * (x - v)) / len];
        };
        const h = 0.028 + 0.009 * Math.sin(j * 21 + i);
        const tint = [0xad9982, 0xb8a78c, 0x9a917c, 0xa39985][(j + i) % 4];
        const a = edge(j + 0.008, -0.33, h),
          b = edge(j + 0.992, -0.33, h);
        const c = edge(j + 0.992, 0.084, h),
          d = edge(j + 0.008, 0.084, h);
        quad(stone, tint, a, b, c, d, len / n, 0.42);
        quad(
          stone,
          tint,
          d,
          c,
          edge(j + 0.992, 0.084, -0.17),
          edge(j + 0.008, 0.084, -0.17),
          len / n,
          0.2,
        );
        quad(
          stone,
          tint,
          b,
          a,
          edge(j + 0.008, -0.33, -0.01),
          edge(j + 0.992, -0.33, -0.01),
          len / n,
          0.05,
        );
        for (let r = 0; r < 4; r++)
          quad(
            stone,
            r > 1 ? 0x776955 : 0xc4b29a,
            pt(j, -r * 0.55),
            pt(j + 1, -r * 0.55),
            pt(j + 1, -(r + 1) * 0.55),
            pt(j, -(r + 1) * 0.55),
            1.5,
            0.55,
          );
      }
    }
    // Mooring posts project out over water, clear of the walking edge.
    for (const [z, span] of [
      [-66, 6],
      [-49, 7],
      [-11, 4],
      [6, 5],
      [16, 4],
      [31, 3],
    ]) {
      const post = (s) => [layout.coast(s) + 0.18, 0.33, s];
      pole(layout.coast(z) + 0.18, z, 0.66);
      pole(layout.coast(z + span) + 0.18, z + span, 0.61);
      const point = (t) => {
        const [x, y, s] = post(z + t * span);
        return [x, y - 0.29 * Math.sin(t * Math.PI), s];
      };
      for (let j = 0; j < 14; j++) rope(point(j / 14), point((j + 1) / 14), 0.031, hemp);
      coil(layout.coast(z) - 0.7, z);
    }
    for (const [x, z, w, d] of piers) {
      const planks = w * 4;
      const timber = [0x83694e, 0x967555, 0x86674d, 0x9f805d, 0x8f755a];
      for (let j = 0; j < planks; j++) {
        const mid = x + 0.125 + j * 0.25;
        box(mid, -0.063, z, 0.241, 0.126, d, timber[(j + (j % 3)) % 5]);
        for (const sign of [-1, 1])
          box(mid, 0.002, z + sign * (d / 2 - 0.22), 0.034, 0.012, 0.034, iron);
      }
      for (const sign of [-1, 1]) {
        const a = z + sign * (d / 2 - 0.14);
        box(x + w / 2, -0.21, a, w, 0.23, 0.18);
        for (let k = 0; k <= 4; k++) {
          const b =
            z === 69 + dz && sign === 1 && k === 2 ? -28.4 + dx : x + 0.22 + (k * (w - 0.44)) / 4;
          pole(b, a, 0.55);
          obstacle(b, a, 0.26, 0.26);
          if (k) bar([b, -0.32, a], [b - (w - 0.44) / 4, -1.28, a], 0.082, 0x70533a, wood, 5);
        }
      }
      for (let j = 0; j < 3; j++) {
        const a = x + 1.3 + j * 0.79,
          b = z + d / 2 - 0.87;
        if (j === 1) cask(a, b, 0.97);
        else {
          crate(a, b, 0.88);
          if (!j) crate(a, b, 0.67, 0.46);
        }
        obstacle(a, b, 0.71, 0.88);
      }
      coil(x + w - 1, z - d / 2 + 0.8);
      // Loading derrick, braced mast and iron sheaves.
      const a = x + w * 0.65,
        b = z - d / 2 + 0.49;
      box(a, 2, b, 0.29, 4, 0.29);
      obstacle(a, b, 0.39, 0.39);
      bar([a, 3.6, b + 0.7], [a, 4, b - 2.1], 0.118, 0xc29973, wood, 6);
      bar([a, 2, b], [a, 3.8, b - 1.4], 0.086, 0xab886a, wood, 5);
      bar([a - 0.1, 4, b - 2], [a + 0.1, 4, b - 2], 0.164, iron, wood, 12);
      // The waterfront winch and sling, rotated to hoist over the side of the pier.
      const hook = b - 2;
      for (const h of [0.18, 1.29, 3.18, 3.76]) box(a, h, b, 0.34, 0.12, 0.34, iron, flat);
      bar([a - 0.61, 1.2, b], [a + 0.61, 1.2, b], 0.15, hemp, flat, 12);
      for (const side of [-1, 1]) {
        const end = a + side * 0.56;
        bar([end - 0.05, 1.2, b], [end + 0.05, 1.2, b], 0.27, iron, wood, 14);
        rope([a + side * 0.08, 4, hook], [a, 2.08, hook], 0.025, hemp);
      }
      rope([a + 0.32, 1.2, b], [a + 0.12, 4.1, b], 0.024, hemp);
      rope([a + 0.12, 4.1, b], [a, 4.1, hook], 0.024, hemp);
      bar([a, 1.86, hook], [a, 2.16, hook], 0.104, iron, wood);
      if (w === 18 || w === 14 || w === 13) {
        for (const dx of [-0.39, 0.39])
          for (const dz of [-0.39, 0.39])
            rope([a, 1.9, hook], [a + dx, 0.84, hook + dz], 0.023, hemp);
        box(a, 0.81, hook, 0.93, 0.09, 0.93);
        crate(a, hook, 0.72, 0.855);
      }
    }
    gangways({ bar, quad, wood, iron, hemp, flat });
    finish('Regional piers');
    for (const berth of berths) {
      const [x, z, angle] = berth;
      vessel(x, z, 15.3, 2.28, angle, true, null, true, berth === berths[0] ? work : null);
    }
    for (const [x, z, length, width, angle, canvas] of [
      // Keep the fleet south of the raised road to Riverside church.
      [87, -5, 15.3, 2.28, 0],
      [78, 6, 10.4, 1.6, 1.57, 0xb65636],
      [62, -14, 4.9, 0.96, 0.4],

      [-30, 92, 5, 0.94, 1.22],
      [-20, 105, 10.4, 1.6, 0.3, 0x975438],
      [5, 71, 10.4, 1.6, 3, 0xcebd9e],
      [46, 41, 15.3, 2.28, 0.9],
      [70, -8, 10.4, 1.6, -1, 0x93322b],
    ])
      vessel(...(z > 60 ? move(x, z) : [x, z]), length, width, angle, length > 6, canvas);
  };
}
