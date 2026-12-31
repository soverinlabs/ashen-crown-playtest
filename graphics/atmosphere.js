import * as T from 'three';

// Integrate light along the viewing ray at half resolution. Only accumulate
// scattering, so moving people and rigging never inherit yesterday's colour.
export function atmosphere(picture) {
  const target = () =>
    new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthBuffer: false,
    });
  const a = target(),
    b = target();
  let write = a,
    history = b,
    last = -1;
  const depth = (picture.buffer.depthTexture = new T.DepthTexture(4, 4));
  const u = {},
    set = (key, value) => (u[key] = { value });
  set('zMap', depth);
  set('prev', b.texture);
  set('prevVP', new T.Matrix4());
  set('inverseVP', new T.Matrix4());
  set('origin', new T.Vector3());
  set('lightVP', new T.Matrix4());
  set('sunDir', new T.Vector3());
  set('shadowZ', null);
  set('clock', 0);
  set('storm', 0);
  set('blend', 0);
  const material = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: u,
    vertexShader: picture.mat.vertexShader,
    fragmentShader: `
    in vec2 vU; out vec4 outAir;
    uniform sampler2D zMap,prev;
    uniform highp sampler2DShadow shadowZ;
    uniform mat4 inverseVP,lightVP,prevVP;
    uniform vec3 origin,sunDir;
    uniform float clock,storm,blend;
    void main(){
      float depth=texture(zMap,vU).r;
      vec4 farPoint=inverseVP*vec4(vU*2.-1.,depth*2.-1.,1.);
      vec3 line=farPoint.xyz/farPoint.w-origin;
      float distanceToEye=length(line);
      vec3 ray=line/distanceToEye;
      float lengthToMarch=min(distanceToEye,105.);
      float mu=max(0.,dot(ray,sunDir));
      float phase=.20+.063/pow(1.64-1.6*mu,1.35);
      float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+floor(clock*60.)*.618);
      float light=0., haze=0.;
      for(int i=0;i<16;i++){
        float s=(float(i)+offset)/16.;
        vec3 p=origin+ray*(s*s*lengthToMarch);
        vec3 q=(lightVP*vec4(p,1.)).xyz;
        float visible=1.;
        if(all(lessThan(abs(q-.5),vec3(.5))))visible=texture(shadowZ,q);
        float density=exp(-max(0.,p.y)*.095)*s*lengthToMarch*.125;
        haze+=density;
        light+=density*visible;
      }
      vec3 scatter=vec3(1.,.69,.36)*phase*light*.0053*(1.-storm)
         +mix(vec3(.45,.59,.78),vec3(.63,.70,.8),storm)*haze*.00085;
      vec4 old=prevVP*vec4(origin+ray*lengthToMarch,1.);
      vec2 uv=old.xy/old.w*.5+.5;
      vec4 h=texture(prev,uv);
      if(old.w>0. && all(lessThan(abs(uv-.5),vec2(.5))) && abs(h.a-lengthToMarch)<.08*lengthToMarch)
        scatter=mix(scatter,h.rgb,blend);
      outAir=vec4(scatter,lengthToMarch);
    }`,
  });
  const air = (picture.mat.uniforms.air = { value: null });
  picture.mat.uniforms.zMap = u.zMap;
  return (cam, sun, t) => {
    const { width, height } = picture.buffer;
    const w = Math.ceil(width / 2),
      h = Math.ceil(height / 2);
    if (write.width !== w || write.height !== h) {
      a.setSize(w, h);
      b.setSize(w, h);
      last = -1;
    }
    u.inverseVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.origin.value.copy(cam.position);
    u.sunDir.value.subVectors(sun.position, sun.target.position).normalize();
    u.shadowZ.value = sun.shadow.map.depthTexture;
    u.lightVP.value.copy(sun.shadow.matrix);
    u.clock.value = t;
    u.storm.value = T.MathUtils.clamp(1 - sun.intensity / 6, 0, 1);
    u.prev.value = history.texture;
    u.blend.value = t > last && t - last < 0.06 ? 0.72 : 0;
    last = t;
    picture.tri.material = material;
    picture.r.setRenderTarget(write);
    picture.r.render(picture.one, picture.flat);
    picture.tri.material = picture.mat;
    air.value = write.texture;
    u.prevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    history = write;
    write = write === a ? b : a;
  };
}
