import * as T from 'three';

const { sin, cos, PI } = Math;
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const mix = T.MathUtils.lerp;

// A small local field for the different scales of fracture. The same position
// always gives the same crack, including where two lengths of coast meet.
function field(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  function sample(i, j) {
    const k = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    return (Math.imul(k ^ (k >>> 13), 1274126177) >>> 0) / 4294967296;
  }
  const a = smooth(0, 1, x - i),
    b = smooth(0, 1, z - j);
  return mix(
    mix(sample(i, j), sample(i + 1, j), a),
    mix(sample(i, j + 1), sample(i + 1, j + 1), a),
    b,
  );
}

// Bake the difference between the nearest two mineral nuclei into a repeating
// fracture field. A narrow gap is a joint. Keep the distance field in a
// separate tile so the random stream driving the coastline stays unchanged.
function fractureTile() {
  const n = 256,
    cells = 8;
  const data = new Uint8Array(n * n);
  const nuclei = Array.from({ length: cells * cells }, (_, i) => [
    0.08 + 0.84 * field(i, 991),
    0.08 + 0.84 * field(i, 173),
  ]);
  for (let j = 0; j < n; j++) {
    const z = (j * cells) / n;
    for (let i = 0; i < n; i++) {
      const x = (i * cells) / n;
      let near = Infinity,
        next = Infinity;
      for (let b = (z | 0) - 1; b <= (z | 0) + 1; b++) {
        for (let a = (x | 0) - 1; a <= (x | 0) + 1; a++) {
          const point = nuclei[(b & 7) * cells + (a & 7)];
          const dx = a + point[0] - x,
            dz = b + point[1] - z;
          const d = dx * dx + dz * dz;
          if (d < near) {
            next = near;
            near = d;
          } else if (d < next) next = d;
        }
      }
      data[j * n + i] = 255 * Math.min(1, (Math.sqrt(next) - Math.sqrt(near)) * 1.8);
    }
  }
  const tile = new T.DataTexture(data, n, n, T.RedFormat);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  return tile;
}

// Project grain onto world space, including vertical cuts. The detail mipmaps
// away at grazing angles. The rock becomes dark and glossy at the tide line.
function outcropMaterial(random) {
  const data = new Uint8Array(128 * 128);
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const noise = new T.DataTexture(data, 128, 128, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.minFilter = T.LinearMipMapLinearFilter;
  noise.magFilter = T.LinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  const joints = fractureTile();
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.89,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.granite = { value: noise };
    shader.uniforms.joints = { value: joints };
    shader.fragmentShader =
      'uniform sampler2D granite, joints;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 bed=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec2 p=bed.xz+bed.y*vec2(.61,-.78);
      float broad=texture2D(granite,p*.0047).r;
      float crack=texture2D(granite,p*.026).r;
      float stain=texture2D(granite,(bed.xz+.09*bed.y)*.013).r;
      float band=bed.y+.084*bed.x-.13*bed.z+.35*broad+.09*crack;
      float schist=texture2D(granite,vec2(p.x+p.y,band*8.)*.009).r;
      float sand=texture2D(granite,p*.085).r;
      float wet=1.-smoothstep(-1.16,-.72,bed.y+.19*(crack-.5));
      vec3 face=normalize(cross(dFdx(bed),dFdy(bed)));
      float moss=smoothstep(.62,.9,broad*.55+stain*.25+face.y*.45+.14*crack);
      // Broad plates break into smaller, oblique shards on exposed cuts.
      vec2 strata = vec2(p.x+.57*p.y,band*1.7+.34*p.y);
      strata += .16*vec2(stain,broad)+.04*crack;
      float slab = texture2D(joints,strata*.085).r;
      float shard = texture2D(joints,mat2(.8,.6,-.6,.8)*strata*.248).r;
      float grain = .06+.36*broad+.29*stain+.44*schist+.28*crack+.26*sand;
      grain *= .66+.34*smoothstep(.014,.18,slab);
      grain *= .79+.21*smoothstep(.02,.23,shard);
      grain += .09*slab+.05*shard;
      diffuseColor.rgb*=grain*grain;
      float splash = 1.-smoothstep(-.97,-.39,bed.y+.25*stain+.12*shard);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.63,.46),splash);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.59,.24),moss*(1.-wet));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.32,.39,.34),wet);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal), ry=cross(normal,dx);
      float det=dot(dx,rx);
      vec3 bumps=sign(det)*(dFdx(grain)*rx+dFdy(grain)*ry);
      normal=normalize(abs(det)*normal-.035*bumps);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.27,wet);
    `,
        );
  };
  return { mat, noise, joints };
}

// Cut a family of half-buried angular stones from icospheres. Use the low
// detail shape for small scree. All rock faces share the same material batch.
function cutStone(random, detail) {
  const seed = new T.IcosahedronGeometry(1, detail);
  const vertices = seed.attributes.position,
    points = [];
  const cuts = [];
  for (let i = 0; i < 10; i++) {
    const a = 2.4 * i + random() * 0.58,
      y = i * 0.207 - 0.94;
    cuts.push([new T.Vector3(cos(a), y, sin(a)).normalize(), 0.48 + 0.4 * random()]);
  }
  for (let i = 0; i < vertices.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(vertices, i);
    for (const [n, d] of cuts) v.addScaledVector(n, -Math.max(0, n.dot(v) - d));
    v.multiplyScalar(0.94 + 0.11 * field(v.x * 9, v.z * 6 + v.y));
    points.push(v.toArray());
  }
  seed.dispose();
  return points;
}

export function geology({ quad, box, bar, stone, flat, roof, random }) {
  const { mat: rock, noise, joints } = outcropMaterial(random);
  const pieces = Array.from({ length: 8 }, (_, i) => cutStone(random, i % 2));
  function rubble([x, y, z], r, angle, fieldstone = false) {
    // The loose stones beside the road are close enough to see the cuts.
    const stone = pieces[2 * Math.floor(random() * 4) + Number(r > (fieldstone ? 0.48 : 1.04))];
    const c = cos(angle),
      s = sin(angle),
      sy = 0.43 + 0.38 * random(),
      sz = 0.46 + 0.45 * random();
    const color = new T.Color([0xb0ab99, 0x827970, 0x8a8276, 0xa29a90][Math.floor(random() * 4)]);
    if (fieldstone) color.multiplyScalar(0.38);
    function place([u, v, w]) {
      return [
        x + r * (u * c - w * s * sz),
        y + r * (v * sy - 0.14 + 0.2 * u),
        z + r * (u * s + w * c * sz),
      ];
    }
    for (let i = 0; i < stone.length; i += 3) {
      const a = place(stone[i]),
        b = place(stone[i + 1]),
        d = place(stone[i + 2]);
      quad(rock, color, a, b, d, d);
    }
  }

  // Shoals alternate with high shoulders. Horizontal jumps at the joints
  // form tilted strata and overhangs, exposing broken seams in silhouette.
  function bank(land, start, count, step, ridge, fort = false) {
    const levels = [0, 0.14, 0.26, 0.33, 0.37, 0.49, 0.56, 0.6, 0.76, 0.81, 0.86, 1];
    let prev;
    for (let i = 0; i <= count; i++) {
      const s = start + i * step;
      const a = land(s, 0),
        b = fort ? null : land(s, 0.266);
      const [x, , z] = a;
      const exposure = field(x * 0.075 + 3, z * 0.075);
      const tilt = sin(s * 0.34) * 0.15;
      const joint = field(s * 1.17, 4) - 0.5;
      const height = fort
        ? 0.27 + smooth(14, 26, s) * (4.53 + 1.5 * field(s * 0.21, 11))
        : -0.41 + 7.6 * smooth(0.27, 0.84, exposure) ** 1.5;
      const ledge = levels.map((f) => {
        const t = fort ? f : -0.137 + f * 0.403;
        const p = fort ? land(s, t) : [0, 0, 0];
        const h = height + joint * (fort ? 0.59 : 1.08);
        const shape = 1 - Math.abs(f - 0.5) * 1.55;
        const fracture = field(s * 0.6, f * 7);
        const jut =
          shape *
          (1.3 * joint + 1.58 * (fracture - 0.37) + 0.63 * sin(f * PI * 8 + 2.42 * fracture));
        const y = mix(-2.12, h, f) + shape * (tilt + (field(s * 0.81, f * 9) - 0.29) * 1.07);
        if (fort) {
          p[2] += jut;
          p[1] = y;
        } else {
          // Extrapolate from the base rather than sample the terrain behind
          // the water, where its fractional slope would be undefined.
          p[0] = mix(a[0], b[0], (t - jut * 0.034) / 0.266);
          p[2] = mix(a[2], b[2], (t - jut * 0.034) / 0.266);
          p[1] = Math.max(y, mix(a[1], b[1], t / 0.266) + 0.17);
        }
        // Displace across the slope as well as up it. Straight columns
        // are conspicuous when the player looks across a sunlit inlet.
        const shear = shape * (0.83 * (fracture - 0.5) + 0.58 * sin(s * 0.59 + f * 6));
        if (fort) p[0] += shear * 0.61;
        else {
          const dx = b[0] - a[0],
            dz = b[2] - a[2];
          const across = shear / Math.hypot(dx, dz);
          p[0] -= dz * across;
          p[2] += dx * across;
        }
        return p;
      });
      // The western end of the bluff terminates beneath the rear cottages.
      // Restore its full depth beyond the east wall of the washing court.
      const end = fort ? [s, 0.01, mix(-18, -28, smooth(21, 27, s))] : land(s, 0.43);
      ledge.push(end);
      if (prev)
        for (let j = 1; j < ledge.length; j++) {
          const tint = new T.Color(
            [
              0x887d69, 0x9d927e, 0x9e9586, 0x827664, 0xa89d8d, 0x867967, 0x897f6e, 0x978b78,
              0xb3aa9a, 0x8e816c, 0x898065, 0x565c33,
            ][j - 1],
          );
          tint.multiplyScalar(0.35 + 0.91 * field(s * 0.78, j * 0.42));
          quad(rock, tint, prev[j - 1], ledge[j - 1], ledge[j], prev[j]);
        }
      prev = ledge;
      if (i === 0 || i === count) continue;
      const at = ledge.findIndex((v) => v[1] > -1.25);
      if (at < 0) continue;
      const angle =
        (fort ? 0 : Math.atan2(land(s + step, 0)[2] - z, land(s + step, 0)[0] - x)) + tilt;
      if (random() < 0.77) rubble(ledge[at], 0.34 + random() ** 2 * (fort ? 1.27 : 2.22), angle);
      if (random() < (fort ? 0.86 : 0.47))
        rubble(ledge[1 + Math.floor(random() * 9)], 0.24 + random() * 0.91, angle + 0.3);
      if (!fort && height > 2.4 && field(s * 0.56, 2.45) > 0.48) {
        const shelf = ledge[6];
        rubble(shelf, 0.85 + field(s * 1.3, 6) * 0.18, angle + 0.79);
        ridge(...ledge[5], 0.52 + 2.1 * field(s * 0.85, 2.5));
      }
      if (random() < 0.67) {
        const top = ledge[11];
        ridge(...top, 0.92 + random() * 1.94);
        if (random() < 0.6) ridge(...top, 1.7 + random() * (fort ? 2.1 : 4.2));
      }
      if (ledge[7][1] > -0.45 && random() < 0.58) {
        const v = 0.85 + random() ** 2 * 1.83;
        ridge(...ledge[7], v);
        ridge(...ledge[8], v * 0.71);
      }
      if (ledge[4][1] > -0.6 && random() < 0.48) {
        rubble(ledge[4], 0.74 + random() * 0.29, angle + tilt);
        if (random() < 0.39) ridge(...ledge[4], 0.48 + random());
      }
    }
  }
  // Two receding ranges beyond the immediate hills. Scatter increases lower
  // down the mountain, keeping the high ridges clear above the marine haze.
  function rangeMaterial() {
    const distant = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true });
    distant.onBeforeCompile = (shader) => {
      shader.uniforms.granite = { value: noise };
      shader.uniforms.joints = { value: joints };
      shader.vertexShader =
        'varying vec3 summit, worldSummit;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        summit=position; worldSummit=(modelMatrix*vec4(position,1.)).xyz;
      `,
        );
      shader.fragmentShader =
        'uniform sampler2D granite, joints; varying vec3 summit, worldSummit;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        float elevation = summit.y/length(summit.xz);
        vec2 p = vec2(atan(summit.z, summit.x),elevation);
        float ridge = texture2D(granite,p*vec2(.18,.11)).r;
        p.x += p.y*(ridge-.5)*.32 + sin(17.*p.y)*.006;
        p.y += .014*sin(p.x*36.)+.027*ridge;
        float spur = texture2D(granite,p*vec2(.56,.39)).r;
        float cut = texture2D(granite,mat2(.891,.454,-.454,.891)*p*vec2(1.8,1.31)).r;
        float grit = texture2D(granite,p*vec2(4.3,4.5)).r;
        float crag = ridge*.32 + spur*.33 + cut*.24 + grit*.11;
        vec3 slope = normalize(cross(dFdx(summit),dFdy(summit)));
        float sun = smoothstep(.05,.87,dot(slope,normalize(vec3(26.,19.,-44.))));
        float plate = smoothstep(.26,.77,.41*cut+.23*grit+.36*spur);
        float exposure = smoothstep(.07,.29,elevation+.08*(ridge-.5));
        float edge = smoothstep(.53,.83,crag)*exposure*sun;
        // Tilted strata follow the slope. Break them into rock shelves with
        // the same nearest-joint field as the shore, at a coarser scale.
        float bed = dot(summit, vec3(.06,.28,-.04))+.83*ridge+.29*spur;
        float joint = texture2D(joints,vec2(dot(summit.xz,vec2(.021,-.017)),bed*.097)).r;
        float shelf = smoothstep(.66,.82,fract(bed))*(1.-smoothstep(.82,1.,fract(bed)));
        float strata = mix(.52,1.,smoothstep(.02,.28,joint))*(1.-.31*shelf);
        diffuseColor.rgb *= strata;
        diffuseColor.rgb *= (.29+crag*1.32)*(.78+.45*plate);
        diffuseColor.rgb += sun*vec3(.083,.072,.049)*exposure*(.23+plate);
        diffuseColor.rgb += edge*vec3(.31,.19,.09)*strata;
      `,
          )
          .replace(
            '#include <fog_fragment>',
            `
        #ifdef FOG_EXP2
          float density = fogDensity * length(worldSummit-cameraPosition);
          density *= mix(mix(.46,.135,smoothstep(.02,.23,elevation+.05*(crag-.5))),.88,smoothstep(.006,.019,fogDensity));
          gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb,exp(-density*density));
        #endif
      `,
          );
    };
    return distant;
  }
  function ranges() {
    const distant = rangeMaterial();
    for (const layer of [0, 1]) {
      const radius = 155 + 72 * layer;
      const slate = new T.Color(layer ? 0x455e7a : 0x273f55);
      let prev;
      for (let i = 0; i <= 1040; i++) {
        const a = -1.4 + i * (4.495 / 1040);
        const hill = field(a * 2.7, 37 + layer);
        const spur = field(a * 11.4, 91 + layer);
        const ridge =
          0.031 +
          0.052 * layer +
          hill * 0.205 +
          0.052 * field(a * 5.4, 9 + layer) +
          0.049 * spur +
          0.022 * field(a * 47, 8 + layer) +
          0.011 * field(a * 131, layer) +
          0.005 * field(a * 293, layer);
        // Lobes of the same ridge extend down towards the water. The
        // changing slope drives light and shadow across the folds.
        const line = [0, 0.22, 0.46, 0.67, 0.84, 1].map((level) => {
          const t = level + 0.48 * level * (1 - level) * (field(a * 31, level * 19 + layer) - 0.5);
          const spurLine = field(a * 19 + t * 1.2, 1.8 * t + layer);
          const ravine = Math.abs(field(a * 42 - t * 1.67, 2.6 * t + layer) - 0.5);
          const r = radius * (0.69 + 0.25 * t + 0.073 * spur + 0.071 * spurLine + 0.059 * ravine);
          return [cos(a) * r, radius * ridge * t - 2, sin(a) * r];
        });
        if (prev)
          for (let k = 1; k < line.length; k++) {
            quad(distant, slate, prev[k - 1], line[k - 1], line[k], prev[k]);
          }
        prev = line;
      }
    }
  }
  function fortress(ridge) {
    ranges();
    // The promontory narrows back to the town quay west of the lookout.
    const land = (x, t) => [
      x,
      0,
      -11.24 -
        4.2 * t +
        smooth(15, 23, x) * (3.4 * (1 - t) + 1.16 * sin(x * 0.57) + 0.57 * cos(x * 1.33)),
    ];
    bank(land, 14, 104, 0.43, ridge, true);
    for (let i = 0; i < 43; i++) {
      const x = 11 + random() * 13;
      ridge(x, -0.06, -12.6 - random() * 4, 1.6 + random() * 3);
    }
    const pale = 0xe2d3ad,
      dark = 0x493e31;
    function tower(x, z, r, h, cap) {
      const n = 16;
      function belt(y0, y1, w0, w1, col, mat = stone) {
        bar([x, y0, z], [x, y1, z], r * w0, col, mat, n, r * w1);
      }
      belt(0.02, 5, 1.36, 1.04, 0x9a8466);
      belt(4.95, h, 1.045, 0.94, 0xd4c2a3);
      belt(6.3, 6.53, 1.09, 1.07, pale);
      belt(h - 2.17, h - 1.97, 0.98, 1.07, pale);
      belt(h - 1.97, h - 1.61, 1.07, 1.17, 0xab977b);
      belt(h - 1.61, h, 1.17, 1.17, 0xc7b492);
      belt(h - 0.14, h + 0.1, 1.18, 1.2, pale);
      for (let i = 0; i < n; i++) {
        const a = (2 * PI * (i + 0.5)) / n,
          u = cos(a),
          v = sin(a);
        const face = (d, y, s) => [x + u * r * d - v * s, y, z + v * r * d + u * s];
        function panel(y, d, w, b, t, col) {
          quad(
            stone,
            col,
            face(d, y + b, -w),
            face(d, y + b, w),
            face(d, y + t, w),
            face(d, y + t, -w),
            2 * w,
            t - b,
          );
        }
        if (i % 2 === 0) {
          panel(h, 1.15, 0.18, -1.42, -0.4, 0x292322);
          panel(h, 1.16, 0.26, -1.49, -1.37, pale);
          panel(h, 1.16, 0.24, -0.45, -0.34, 0xad9876);
          if (h > 10) panel(h, 1.011, 0.08, -3.94, -3.14, dark);
        }
        bar(face(1.01, h - 2.12, 0), face(1.145, h - 1.63, 0), 0.115, pale, stone, 5, 0.15);
        if (!cap) {
          const a = face(1.026, h + 0.05, 0),
            b = face(1.026, h + 0.63, 0);
          bar(a, b, 0.33, 0xb69f82, stone, 5);
        }
      }
      if (cap) {
        const peak = h + r * cap;
        // Slated skirt and a steeper upper pitch with raised lead seams.
        belt(h + 0.08, h + 0.25, 1.32, 1.32, dark);
        belt(h + 0.25, h + 0.78, 1.36, 0.95, 0x777477, roof);
        belt(h + 0.78, peak, 0.95, 0.04, 0x726e71, roof);
        for (let i = 0; i < n; i += 2) {
          const a = (2 * PI * i) / n;
          bar(
            [x + 0.95 * r * cos(a), h + 0.78, z + 0.95 * r * sin(a)],
            [x, peak, z],
            0.038,
            0xb4a484,
            flat,
            3,
            0.017,
          );
        }
        bar([x, peak - 0.2, z], [x, peak + 1.52, z], 0.063, 0x766242, flat, 5, 0.03);
        quad(
          flat,
          0x8a3423,
          [x, peak + 0.8, z],
          [x + 0.44, peak + 0.7, z + 0.73],
          [x + 0.44, peak + 1.17, z + 0.73],
          [x, peak + 1.41, z],
        );
        const tip = [x + 0.84, peak + 1.18, z + 1.46];
        quad(
          flat,
          0x9b4224,
          [x + 0.44, peak + 0.7, z + 0.73],
          [x + 0.44, peak + 1.17, z + 0.73],
          tip,
          tip,
        );
      }
    }
    // The three lookouts have independent foundations and parapet heights.
    // The low curtain follows the slope between them, resting behind the lip.
    for (const [a, b, z, h] of [
      [25, 34, -18.34, 7.26],
      [34, 43, -17.7, 8.44],
      [43, 53, -18.88, 7.53],
    ]) {
      const w = b - a,
        m = (a + b) * 0.5;
      box(m, h * 0.5, z, w, h, 1.37, 0xbca684, stone);
      box(m, h - 1.04, z, w, 0.18, 1.62, 0x958667, stone);
      box(m, h - 0.19, z, w, 0.24, 1.75, pale, stone);
      for (let x = a + 0.6; x < b; x += 1.24) {
        box(x, h + 0.28, z + 0.32, 0.69, 0.76, 0.89, 0xbdaa8b, stone);
        box(x, h + 0.69, z + 0.32, 0.78, 0.1, 0.96, pale, stone);
        box(x, h - 0.69, z + 0.71, 0.11, 0.48, 0.07, dark, flat);
      }
      box(m, (h - 1) * 0.5, z + 0.72, 0.81, h - 1, 0.67, 0xa89370, stone);
      box(m, h - 1, z + 0.72, 0.9, 0.23, 0.74, pale, stone);
    }
    tower(25, -18.34, 1.8, 9.53, 1.71);
    tower(34, -17.65, 2.36, 11.18, 0);
    tower(43, -18.71, 2.42, 12.67, 1.7);
    tower(53, -18.9, 1.71, 9.27, 0);
    tower(36.5, -24.8, 2.1, 14.8, 1.94);
    for (let i = 0; i < 17; i++) {
      const x = 20 + random() * 34;
      ridge(x, 0, -23 - random() * 3, 6 + random() * 6);
    }
  }
  return { bank, rock, rubble, fortress, rangeMaterial };
}
