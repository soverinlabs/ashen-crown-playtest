import * as T from 'three';

// The centre map covers the whole street. A tighter map follows the player,
// snapped to the light's texels. The outer one covers the opposite coast.
export function harbourShadows(scene, sun, roaming = false) {
  function cascade(radius, distance, normalBias) {
    const light = new T.DirectionalLight(0xffffff, 0);
    light.castShadow = true;
    light.position.subVectors(sun.position, sun.target.position).setLength(distance);
    const s = light.shadow;
    s.mapSize.setScalar(2048);
    Object.assign(s.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 1,
      far: distance * 2,
    });
    s.camera.updateProjectionMatrix();
    s.normalBias = normalBias;
    s.bias = -0.00005;
    s.autoUpdate = false;
    scene.add(light, light.target);
    return light;
  }
  const close = cascade(8, 65, 0.009),
    coast = cascade(150, 240, 0.12);
  const outerOffset = coast.position.clone();
  const offset = close.position.clone();
  const axis = offset.clone().normalize(),
    right = new T.Vector3().crossVectors(close.up, axis).normalize();
  const up = new T.Vector3().crossVectors(axis, right);
  // Snap in light space using each cascade's actual world units per texel.
  const texel = ({ shadow: { camera, mapSize } }) => (camera.right - camera.left) / mapSize.width;
  const inner = texel(close),
    middle = texel(sun);
  const snap = (p, v, step) => Math.round(p.dot(v) / step) * step;
  // All three lights share one sun direction and only the first emits.
  const sample = (i) =>
    `getShadow(directionalShadowMap[${i}],directionalLightShadows[${i}].shadowMapSize,1.,directionalLightShadows[${i}].shadowBias,directionalLightShadows[${i}].shadowRadius,vDirectionalShadowCoord[${i}])`;
  const shader = T.ShaderChunk.lights_fragment_begin;
  T.ShaderChunk.lights_fragment_begin = shader.replace(
    /directLight\.color \*= .*getShadow\( directionalShadowMap.*;/,
    `
    #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS == 3
    if(receiveShadow){
      vec2 local=abs(vDirectionalShadowCoord[1].xy-.5);
      vec2 district=abs(vDirectionalShadowCoord[0].xy-.5);
      float nearEdge=max(local.x,local.y);
      float farEdge=max(district.x,district.y);
      float sunlight;
      if(nearEdge<.425) sunlight=${sample(1)};
      else if(farEdge>.495) sunlight=${sample(2)};
      else {
        sunlight=${sample(0)};
        if(nearEdge<.495) sunlight=mix(${sample(1)},sunlight,smoothstep(.425,.495,nearEdge));
        if(farEdge>.46) sunlight=mix(sunlight,${sample(2)},smoothstep(.46,.495,farEdge));
      }
      directLight.color*=sunlight;
    }
    #else
    $&
    #endif`,
  );
  const sunlight = sun.position.clone().sub(sun.target.position);
  const ground = new T.Vector3();
  let frame = 0,
    wasSurvey = false;
  return (cam, refresh) => {
    const remote = !!cam.userData.survey;
    const anchor = remote ? ground.copy(cam.position) : cam.position;
    if (remote) {
      // Follow the ground under the lens so the sun still reaches the roofs.
      const drop = Math.max(0, anchor.y - 3);
      anchor.z -= drop / Math.tan(Math.max(0.4, -cam.rotation.x));
      anchor.y -= drop;
    }
    refresh ||= wasSurvey !== remote;
    wasSurvey = remote;
    close.target.position
      .copy(right)
      .multiplyScalar(snap(anchor, right, inner))
      .addScaledVector(up, snap(anchor, up, inner))
      .addScaledVector(axis, anchor.dot(axis));
    close.position.copy(close.target.position).add(offset);
    if (roaming) {
      coast.target.position
        .copy(right)
        .multiplyScalar(snap(anchor, right, texel(coast)))
        .addScaledVector(up, snap(anchor, up, texel(coast)))
        .addScaledVector(axis, anchor.dot(axis));
      coast.position.copy(coast.target.position).add(outerOffset);
      sun.target.position
        .copy(right)
        .multiplyScalar(snap(anchor, right, middle))
        .addScaledVector(up, snap(anchor, up, middle))
        .addScaledVector(axis, anchor.dot(axis));
      sun.position.copy(sun.target.position).add(sunlight);
    }
    close.shadow.needsUpdate = true;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = refresh || frame % 2 === 0;
    coast.shadow.needsUpdate = refresh || frame % 4 === (roaming ? 1 : 0) || frame === 0;
    frame++;
  };
}
