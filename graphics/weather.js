import * as T from 'three';

// Carry the same moving cloud cover through light, reflections and surface moisture.
export function weather(scene, sky, sun, sea, moisture, regional = false) {
  const clock = { value: 0 },
    cloud = { value: 0 };
  const dome = new T.Mesh(
    new T.SphereGeometry(340, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        clock,
        horizon: { value: scene.fog.color },
        cloud,
        hdr: { value: sky },
        solar: { value: sun.position.clone().sub(sun.target.position).normalize() },
      },
      vertexShader: `varying vec3 ray;
    void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray; uniform sampler2D hdr; uniform float clock,cloud; uniform vec3 solar,horizon;
    void main(){
      vec3 d=normalize(ray);
      vec3 bent=normalize(d+vec3(.24*sin(.014*clock),0.,.12*cos(.014*clock))*smoothstep(.02,.3,d.y));
      vec2 uv=vec2(fract(atan(bent.z,bent.x)/6.2831853+.5),.5+asin(clamp(bent.y,-1.,1.))/3.14159265);
      vec3 sk=texture2D(hdr,uv).rgb*.67;
      float l=dot(sk,vec3(.21,.72,.07));
      float a=max(dot(d,solar),0.);
      // Horizon light travels through more air than overhead skylight.
      float airMass=1./max(.09,d.y+.09);
      vec3 transmittance=exp(-airMass*vec3(.014,.028,.068));
      sk=sk*transmittance+(1.-transmittance)*vec3(.55,.56,.62);
      sk+=vec3(1.,.72,.39)*(pow(a,22.)*.9+pow(a,220.)*1.7+smoothstep(.99995,.99999,a)*9.);
      vec3 storm=vec3(.62,.71,.84)*(.19+min(l,.92)*.4);
      float dusk=1.-smoothstep(0.,17.,abs(mod(clock,112.)-95.));
      sk*=mix(vec3(1.),mix(vec3(1.35,.58,.27),vec3(.27,.33,.55),smoothstep(.0,.44,d.y)),dusk);
      // Match the low cloud deck to the air in front of the ridge.
      ${regional ? 'storm=mix(horizon,storm,smoothstep(.09,.43,d.y));' : ''}
      sk=mix(sk,storm,cloud);
      gl_FragColor=vec4(sk,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  dome.renderOrder = 99;
  scene.background = null;
  scene.add(dome);
  const coords = [];
  for (let i = 0; i < 2900; i++) {
    const x = T.MathUtils.seededRandom() * 24,
      y = T.MathUtils.seededRandom() * 12,
      z = T.MathUtils.seededRandom() * 24;
    coords.push(x, y, z, x, y + 0.126, z);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  const rain = new T.LineSegments(
    g,
    new T.ShaderMaterial({
      uniforms: { clock, cloud },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float clock,cloud; varying float alpha;
    void main(){
      vec3 p=position;
      float tip=mod(float(gl_VertexID),2.);
      p.y-=tip*.126;
      vec3 v=mod(p+clock*vec3(1.1,-9.,.22)-cameraPosition*vec3(1,0,1)+vec3(12,0,12),vec3(24,12,24))-vec3(12,0,12);
      v.xz+=cameraPosition.xz; v.y-=1.35;
      v+=vec3(-.015,.126,-.003)*tip;
      alpha=.32*smoothstep(.55,.94,cloud)*smoothstep(.65,2.,distance(v,cameraPosition))*(1.-smoothstep(8.,12.,distance(v,cameraPosition)));
      gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
    }`,
      fragmentShader: `varying float alpha;
    void main(){gl_FragColor=vec4(.65,.76,.88,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  const clear = new T.Color(regional ? 0x798ba3 : 0xe6d8c5),
    storm = new T.Color(0x929fac);
  return (t, cam) => {
    clock.value = t;
    dome.position.copy(cam.position);
    dome.scale.setScalar(cam.far / 360);
    const u = t % 112;
    const overcast = (cloud.value =
      T.MathUtils.smoothstep(u, 22, 58) * (1 - T.MathUtils.smoothstep(u, 70, 99)));
    rain.visible = overcast > 0.55;
    moisture.value = T.MathUtils.smoothstep(u, 44, 69) * (1 - T.MathUtils.smoothstep(u, 78, 112));
    const dusk = 1 - T.MathUtils.smoothstep(Math.abs(u - 95), 0, 17);
    sun.color.setRGB(1, 0.79 - 0.41 * dusk, 0.566 - 0.42 * dusk);
    sun.intensity =
      (6.2 - 2.65 * dusk) * (1 - 0.93 * overcast) * (0.96 + 0.04 * Math.cos(t * 0.29));
    scene.environmentIntensity = 0.405 - 0.125 * overcast - 0.19 * dusk;
    scene.fog.density = 0.0044 + (regional ? 0.008 : 0.0181) * overcast;
    scene.fog.color
      .copy(clear)
      .lerp(storm, overcast)
      .multiplyScalar(1 - 0.45 * dusk);
    sea.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(1 - overcast * 0.92);
    sea.material.uniforms.distortionScale.value = 0.72 + 0.38 * overcast;
    return rain.visible ? 'rain' : dusk > 0.5 ? 'dusk' : 'day';
  };
}
