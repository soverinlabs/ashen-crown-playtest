// Adapted from the browser-game starter by anstap. MIT notice in graphics-art/credits.txt.
import * as THREE from 'three';
import { atmosphere } from './atmosphere.js';
export class Picture {
  constructor(renderer) {
    this.r = renderer;
    renderer.info.autoReset = false;
    this.buffer = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: Math.min(4, renderer.capabilities.maxSamples),
    });
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tC: { value: this.buffer.texture },
        clipRange: { value: new THREE.Vector2() },
        uPx: { value: new THREE.Vector2() },
        uSharp: { value: 0.5 },
        uLight: { value: 1.55 },
      },
      vertexShader:
        'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
        in vec2 vU; out vec4 o; uniform sampler2D tC, air, zMap; uniform vec2 uPx, clipRange; uniform float uSharp, uLight;
        // AgX: keeps the colour of very bright things instead of burning them to yellow or cyan
        vec3 agx(vec3 v){
          v = mat3(.842479,.0423283,.0423757, .0784336,.878469,.0784336, .0792237,.0791661,.879143) * v;
          v = (clamp(log2(max(v, 1e-6)), -12.47393, 4.026069) + 12.47393) / 16.5; vec3 a = v*v, b = a*a;
          v = 15.5*b*a - 40.14*b*v + 31.96*b - 6.868*a*v + .4298*a + .1191*v - .00232;
          v = pow(max(v, 0.), vec3(1.15)); v = max(vec3(0.), mix(vec3(dot(v, vec3(.2126,.7152,.0722))), v, 1.18));
          return mat3(1.19688,-.0528969,-.0529716, -.0980209,1.1519,-.0980435, -.0990297,-.0989612,1.15107) * v;
        }
        void main(){
          vec3 c = texture(tC, vU).rgb, n = (texture(tC, vU+vec2(uPx.x,0)).rgb + texture(tC, vU-vec2(uPx.x,0)).rgb + texture(tC, vU+vec2(0,uPx.y)).rgb + texture(tC, vU-vec2(0,uPx.y)).rgb) * .25;
          c = max(c + clamp((c - n) * uSharp, -.14*c, .35*c + .02), 0.);          // sharpening with a limit: no white rims
          // Reject half-resolution mist bleeding from the horizon over a near edge.
          float z=texture(zMap,vU).r;
          float viewZ=clipRange.x/(1.-z*(1.-clipRange.x/clipRange.y));
          vec4 fog=texture(air,vU);
          c+=fog.rgb*min(1.,1.5*viewZ/max(fog.a,.01));
          vec2 q = vU - .5; c = agx(c * uLight * (1. - dot(q, q) * .39));
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .006;      // grain hides steps in the sky
          o = vec4(clamp(c, 0., 1.), 1.);
        }`,
    });
    this.tri = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
      this.mat,
    );
    this.tri.frustumCulled = false;
    this.one = new THREE.Scene().add(this.tri);
    this.flat = new THREE.Camera();
    this.scatter = atmosphere(this);
  }
  resize(w, h) {
    this.buffer.setSize(w, h);
    this.mat.uniforms.uPx.value.set(1 / w, 1 / h);
  }
  draw(scene, cam, sun, t) {
    this.mat.uniforms.clipRange.value.set(cam.near, cam.far);
    this.r.info.reset();
    this.r.setRenderTarget(this.buffer);
    this.r.render(scene, cam);
    this.scatter(cam, sun, t);
    this.r.setRenderTarget(null);
    this.r.render(this.one, this.flat);
  }
}
