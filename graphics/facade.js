import * as T from 'three';

// Reuse the cut profile for sills, posts, masonry courses and dressed beams.
// Only the exposed four long edges take a bevel. Its width stays in metres.
export function hewnProfile() {
  const geo = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(48 * 3), 3);
  const uv = new T.BufferAttribute(new Float32Array(48 * 2), 2);
  geo.setAttribute('position', xyz);
  geo.setAttribute('uv', uv);
  const triangles = [];
  for (let j = 0; j < 32; j += 4) triangles.push(j, j + 1, j + 2, j, j + 2, j + 3);
  for (const start of [32, 40])
    for (let j = 1; j < 7; j++) triangles.push(start, start + j, start + j + 1);
  geo.setIndex(triangles);
  return (w, h, d) => {
    const vertical = h > w;
    const r = Math.min(0.018, w * 0.115, h * 0.115, d * 0.115);
    const a = (vertical ? w : h) * 0.5,
      b = d * 0.5,
      l = (vertical ? h : w) * 0.5;
    const ring = [
      [a - r, b],
      [-a + r, b],
      [-a, b - r],
      [-a, -b + r],
      [-a + r, -b],
      [a - r, -b],
      [a, -b + r],
      [a, b - r],
    ];
    // Unwrap continuously round both face and bevel, with one seam per beam.
    const arc = [0];
    for (let j = 0; j < 8; j++) {
      const length = j % 2 ? Math.SQRT2 * r : 2 * ((j % 4 ? b : a) - r);
      arc.push(arc[j] + length);
    }
    function point(i, j, along) {
      const [u, v] = ring[j % 8];
      if (vertical) xyz.setXYZ(i, -u, along, v);
      else xyz.setXYZ(i, along, u, v);
      if (i < 32) uv.setXY(i, along, arc[j]);
      else uv.setXY(i, u, v);
    }
    for (let j = 0; j < 8; j++) {
      point(j * 4, j, -l);
      point(j * 4 + 1, j + 1, -l);
      point(j * 4 + 2, j + 1, l);
      point(j * 4 + 3, j, l);
      point(32 + j, 7 - j, -l);
      point(40 + j, j, l);
    }
    geo.computeVertexNormals();
    return geo;
  };
}

// Use one mipmapped field for long rain streaks and mineral deposits across
// joins. Position comes from town's baked vertices, so wear survives turns.
export function weather(surfaces, street) {
  let seed = 7941;
  const grain = Uint8Array.from({ length: 128 * 128 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const patina = new T.DataTexture(grain, 128, 128, T.RedFormat);
  patina.wrapS = patina.wrapT = T.RepeatWrapping;
  patina.magFilter = T.LinearFilter;
  patina.minFilter = T.LinearMipmapLinearFilter;
  patina.generateMipmaps = true;
  patina.needsUpdate = true;
  surfaces.pane.onBeforeCompile = (shader) => {
    shader.uniforms.frontage = { value: street };
    shader.uniforms.patina = { value: patina };
    shader.vertexShader =
      'varying vec3 windowPoint;varying float glazed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n windowPoint=position;glazed=step(uv.x,-1.)+step(uv.x,-5.);',
      );
    // Vary the reflection direction slightly across each uneven, handmade pane.
    shader.fragmentShader =
      'varying vec3 windowPoint;varying float glazed;uniform sampler2D frontage;uniform sampler2D patina;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    if (glazed>.5) {
      vec2 plane=vec2(windowPoint.x+windowPoint.z,windowPoint.y);
      vec3 N=(vec4(normal,0.)*viewMatrix).xyz;
      // District templates have translated and rotated roots. Use the world view ray.
      vec3 E=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
      vec3 R=reflect(-E,N);
      vec2 wave=vec2(texture2D(patina,plane*.054).r,texture2D(patina,plane.yx*.043).r)-.5;
      R.yz+=wave*.034;
      float facing=step(0.,R.x);
      float ray=(5.05+abs(windowPoint.x))/max(.06,abs(R.x));
      vec2 hit=windowPoint.zy+R.zy*ray;
      vec2 coords=(hit+vec2(36.,0.))/vec2(64.,32.);
      vec4 image=texture2D(frontage,clamp(coords,vec2(0.),vec2(1.,.498))+vec2(0.,facing*.5),.45);
      float visible=smoothstep(.7,.96,abs(N.x))*(1.-smoothstep(.45,.50,abs(coords.x-.5)));
      float dust=texture2D(patina,plane*.38).r;
      float edge=pow(1.-clamp(dot(E,N),0.,1.),3.);
      vec3 glassSky=vec3(.18,.24,.31)*smoothstep(-.3,.42,R.y);
      vec3 building=image.rgb*vec3(.53,.48,.43);
      vec3 reflection=mix(glassSky,building,image.a*visible);
      float shine=(.24+.5*edge)*(1.-.34*dust);
      outgoingLight=outgoingLight*(.68+.29*dust)+shine*reflection;
      // Only the amber panes transmit interior light.
      float lit=step(.1,vColor.r-vColor.b);
      outgoingLight+=lit*vec3(.065,.024,.005)*(.70+.26*wave.x+.28*wave.y);
      // Lead strips on the older sashes. Filter to the projected pixel width
      // and fade out subpixel diamonds before they shimmer on camera turns.
      if (glazed>1.5) {
        vec2 lead=vec2(plane.x*5.8+plane.y*3.6,plane.x*5.8-plane.y*3.6);
        vec2 width=max(fwidth(lead),vec2(.001));
        vec2 dist=abs(fract(lead+.5)-.5);
        vec2 strips=(1.-smoothstep(vec2(.024)-.5*width,vec2(.024)+.5*width,dist))
          *min(vec2(1.),.065/width)*(1.-smoothstep(vec2(.15),vec2(.46),width));
        outgoingLight=mix(outgoingLight,vec3(.015,.012,.009)+.08*reflection,max(strips.x,strips.y));
      }
    } else {
      outgoingLight+=.09*vColor.rgb;
    }
    #include <opaque_fragment>
    `,
      );
  };
  for (const material of [surfaces.plaster, surfaces.stone, surfaces.wood, surfaces.roof]) {
    if (material === surfaces.wood) material.defines.HEWN_WOOD = 1;
    if (material === surfaces.stone) material.defines.QUAY_STONE = 1;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.patina = { value: patina };
      shader.vertexShader =
        'varying vec4 wallPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwallPos=vec4(position,abs(normal.y));',
        );
      shader.fragmentShader =
        'varying vec4 wallPos;uniform sampler2D patina;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          // Rain runs down upright walls but spreads across horizontal sills.
          float upward=wallPos.w;
          vec2 wallUV=mix(vec2(wallPos.x+wallPos.z,wallPos.y),wallPos.xz,smoothstep(.65,.92,upward));
          float grain=texture2D(patina,wallUV*vec2(.093,.006)).r;
          float eroded=texture2D(patina,wallUV*.028).r;
          float grunge=texture2D(patina,wallUV*.335).r;
          float damp=1.-smoothstep(.14,.89,wallPos.y+.43*(eroded-.5));
          float patinaMask=smoothstep(.51,.86,.33*grain+.52*eroded+.15*grunge+.27*damp);
          diffuseColor.rgb*=mix(vec3(1.09,1.08,1.06),vec3(.44,.45,.38),patinaMask);
          diffuseColor.rgb*=.86+.28*grunge;
          #ifdef QUAY_STONE
            // Patchy damp growth at the waterline, salt drying just above it.
            float tideMark=wallPos.y+.32*(grain-.5)+.41*(eroded-.5)+.125*(grunge-.5);
            float growth=(1.-smoothstep(.12,.39,tideMark))*smoothstep(.28,.72,grunge*.52+eroded*.48);
            float salt=(1.-smoothstep(.025,.11,abs(tideMark-.44)))*smoothstep(.35,.74,grain);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.82,.38),growth*(1.-.72*upward));
            diffuseColor.rgb+=vec3(.081,.077,.065)*salt;
          #endif
          #if defined(HEWN_WOOD) && defined(USE_MAP)
            // UVs always run along a timber's long axis, also on the bevel.
            float split=texture2D(patina,vMapUv*vec2(.054,1.8)).r;
            diffuseColor.rgb*=1.05-.36*smoothstep(.62,.88,split)-.17*patinaMask;
          #endif
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
          #ifdef QUAY_STONE
            roughnessFactor=mix(roughnessFactor,.49,damp*(.31+.58*grunge));
          #endif`,
          );
    };
  }
}

// Project both streets onto the two facing building lines once. This supplies
// a low frequency reflection for old glass without a second camera or pass.
export function streetReflection(buildings) {
  const width = 512;
  const depth = new Float32Array(width * 256).fill(100);
  const data = new Uint8Array(width * 256 * 4);
  for (const { geometry } of buildings) {
    const { position: p, color: c, normal: n } = geometry.attributes;
    const indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        d = indices[i + 2];
      const east = p.getX(a) > 0;
      if ((east ? 1 : -1) * n.getX(a) > -0.1) continue;
      const y0 = east ? 128 : 0;
      const ax = 8 * (p.getZ(a) + 36),
        ay = y0 + 8 * p.getY(a);
      const bx = 8 * (p.getZ(b) + 36),
        by = y0 + 8 * p.getY(b);
      const dx = 8 * (p.getZ(d) + 36),
        dy = y0 + 8 * p.getY(d);
      const det = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
      if (Math.abs(det) < 0.05) continue;
      const xmin = Math.max(0, Math.ceil(Math.min(ax, bx, dx))),
        xmax = Math.min(width - 1, Math.max(ax, bx, dx));
      const ymin = Math.max(y0, Math.ceil(Math.min(ay, by, dy))),
        ymax = Math.min(y0 + 127, Math.max(ay, by, dy));
      for (let y = ymin; y <= ymax; y++)
        for (let x = xmin; x <= xmax; x++) {
          const u = ((x - ax) * (dy - ay) - (y - ay) * (dx - ax)) / det;
          const v = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const k = y * width + x;
          const dist = Math.abs((1 - u - v) * p.getX(a) + u * p.getX(b) + v * p.getX(d));
          if (dist >= depth[k]) continue;
          depth[k] = dist;
          data[4 * k] = Math.min(255, 255 * c.getX(a));
          data[4 * k + 1] = Math.min(255, 255 * c.getY(a));
          data[4 * k + 2] = Math.min(255, 255 * c.getZ(a));
          data[4 * k + 3] = 255;
        }
    }
  }
  const street = new T.DataTexture(data, width, 256);
  street.magFilter = T.LinearFilter;
  street.minFilter = T.LinearMipmapLinearFilter;
  street.generateMipmaps = true;
  street.needsUpdate = true;
  return street;
}

// One textile batch per block. The U intervals distinguish top-pinned banners,
// side-pinned pennants stretched awnings and washing without an extra vertex attribute.
export function courtCloth(clock) {
  const mat = new T.MeshStandardMaterial({
    roughness: 0.96,
    vertexColors: true,
    side: T.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windClock = clock;
    shader.vertexShader =
      'varying vec2 textile;uniform float windClock;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      textile=uv;
      float sail=step(1.5,uv.x)*(1.-step(3.5,uv.x));
      float freeEnd=mix(1.-uv.y,uv.x-2.,sail);
      float beat=windClock*(2.1+sail*2.)-6.*freeEnd+position.x*.71;
      float wave=sin(beat)+.22*sin(beat*2.4+position.y);
      float washing=step(5.5,uv.x);
      float drape=(1.-step(3.5,uv.x)+washing)*freeEnd*(.075+.132*sail);
      float slope=-6.*(cos(beat)+.528*cos(2.4*beat+position.y))*drape;
      objectNormal=normalize(objectNormal+vec3(-slope*sail*.62,slope*(1.-sail)*.24,0.));
    `,
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n transformed.xz+=vec2(washing,1.-washing)*drape*wave;',
        );
    shader.fragmentShader =
      'varying vec2 textile;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 stitch=vec2(mod(textile.x,2.),textile.y);
      vec2 extent=mix(vec2(1.24,4.24),vec2(1.6,.75),step(1.5,textile.x));
      vec2 border=min(stitch,1.-stitch)*extent;
      float edge=min(border.x,border.y);
      vec2 motif=(stitch-vec2(.5,.57))*extent;
      float radius=length(motif);
      float waveWidth=max(.004,fwidth(radius));
      float rays=cos(16.*atan(motif.y,motif.x+.0001));
      float raysRadius=.297+.076*rays;
      float star=1.-smoothstep(raysRadius-waveWidth,raysRadius+waveWidth,radius);
      float trim=1.-smoothstep(.011,.018+waveWidth, min(abs(edge-.051),abs(edge-.1)));
      float thread=sin(stitch.x*366.)*sin(stitch.y*654.);
      float visibleThread=1.-smoothstep(.002,.01,length(fwidth(stitch)));
      vec3 gold=vec3(.84,.48,.128)*(.94+.06*rays);
      if(textile.x<3.5) {
        diffuseColor.rgb=mix(diffuseColor.rgb,gold,max(trim,star)*.88);
      }else{
        diffuseColor.rgb*=1.-.28*(1.-smoothstep(0.,.025,border.x));
      }
      diffuseColor.rgb*=.96+.19*thread*visibleThread;
    `,
      );
  };
  return mat;
}

// Far houses retain the same per-face UVs and scanned colours as the close
// model. Skip normal and roughness maps here and keep the entire house in one draw.
export function distantMasonry(surfaces) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 });
  material.onBeforeCompile = (shader) => {
    for (const key of ['wood', 'stone', 'plaster', 'roof'])
      shader.uniforms[key + 'Surface'] = { value: surfaces[key].map };
    shader.vertexShader =
      'attribute vec3 finishUV; varying vec3 distantUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ndistantUV=finishUV;',
      );
    shader.fragmentShader =
      `
    varying vec3 distantUV;
    uniform sampler2D woodSurface,stoneSurface,plasterSurface,roofSurface;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 coord=distantUV.xy;
      vec2 dx=dFdx(coord),dy=dFdy(coord);
      vec3 grain=vec3(0.83);
      if(distantUV.z>2.5)grain=textureGrad(roofSurface,coord,dx,dy).rgb;
      else if(distantUV.z>1.5)grain=textureGrad(plasterSurface,coord,dx,dy).rgb;
      else if(distantUV.z>.5)grain=textureGrad(stoneSurface,coord,dx,dy).rgb;
      else if(distantUV.z>-.5)grain=textureGrad(woodSurface,coord,dx,dy).rgb;
      diffuseColor.rgb*=grain;
    `,
      );
  };
  return material;
}
