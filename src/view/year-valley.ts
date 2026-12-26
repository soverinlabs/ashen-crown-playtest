import * as Three from 'three';
import type { Senses } from '../brain';
import type { Owner, Pos, Site } from '../sim/types';
import { keeps, kinds, mills, sides, woods } from '../sim/year';
import { baseKinds, type Troop } from '../sim/troops';
import { company } from './companies';
import { tiledRoof } from './settlements';
import { COLORS, makeSite, roof } from './world';
import { buildHamlet, tendHamlet, type Hamlet } from './year-hamlets';
import { buildWorks, tendWorks, type Works } from './year-works';
import { landscape } from './year-land';
// Land: shed burned crowns and their winter snow, including on replay resets.
import { canopy } from './year-wild';
// Relics: bake the five ruin models beside the squad portraits.
import { ruinAtlas } from './year-relics';
import { eye, groundDelta, height } from './year-camera';
// houses
import { houseColors } from '../sim/houses';

export class YearValley {
  private renderer = new Three.WebGLRenderer({ alpha: true, powerPreference: 'high-performance' });
  private scene = new Three.Scene();
  private camera = new Three.OrthographicCamera(-75, 75, 620 / 14, -620 / 14, 1, 300);
  private sun = new Three.DirectionalLight(0xffedcb, 2.45);
  private ground = new Three.MeshStandardMaterial({ roughness: 1 });
  private needles = new Three.MeshLambertMaterial();
  private snow = new Three.InstancedMesh(
    new Three.ConeGeometry(1, 1, 7),
    new Three.MeshLambertMaterial({ color: 0xdcecff, emissive: 0x475b71 }),
    2500,
  );
  private roofs = [roof, tiledRoof(0), tiledRoof(1), tiledRoof(2)].map((tile) => ({
    tile,
    original: tile.color.clone(),
  }));
  private settlements: Three.Group[] = [];
  private hamlets: Hamlet[] = [];
  private works: Works[] = [];
  private stage = -1;
  private frame = '';
  private tendTrees: ReturnType<typeof canopy>;
  private software: boolean;
  readonly backdrop = document.createElement('canvas');
  readonly soldiers = document.createElement('canvas');
  readonly ruins?: HTMLCanvasElement;

  constructor(info: Senses) {
    const context = this.renderer.getContext();
    const debug = context.getExtension('WEBGL_debug_renderer_info');
    this.software =
      !!debug &&
      /swiftshader|llvmpipe|software rasterizer/i.test(
        context.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      );
    this.sun.position.set(-32, 46, 28);
    this.scene.add(this.sun, new Three.HemisphereLight(0xe2f0ff, 0x9a936e, 1.65));
    this.portraits(info.villages ? baseKinds : kinds);
    if (info.relics) this.ruins = ruinAtlas(this.renderer);
    const terrain = new Three.PlaneGeometry(150, 1240 / 12, 150, 104);
    terrain.rotateX(-Math.PI / 2);
    const positions = terrain.attributes.position;
    for (let index = 0; index < positions.count; index++)
      positions.setY(index, height(positions.getX(index), positions.getZ(index)));
    terrain.computeVertexNormals();
    const meadow = new Three.Mesh(terrain, this.ground);
    const outskirts = new Three.Mesh(
      new Three.PlaneGeometry(360, 340),
      new Three.MeshBasicMaterial({ color: 0x233d3c }),
    );
    outskirts.rotation.x = -Math.PI / 2;
    outskirts.position.y = -0.4;
    this.scene.add(outskirts);
    meadow.receiveShadow = true;
    this.scene.add(meadow);
    this.tendTrees = this.forest();
    const town = (pos: Pos, id: string, kind: Site['kind'], owner: Owner) => {
      const model = makeSite({
        x: pos.x,
        z: pos.z,
        id,
        name: id,
        kind,
        owner,
        hp: 1,
        maxHp: 1,
        capturing: null,
        capture: 0,
        training: 0,
        queue: [],
        rally: pos,
      });
      model.position.y = 0;
      model.userData.banner.visible = false;
      model.userData.ring.visible = false;
      model.userData.glow.color.setHex(0xffad51);
      model.userData.glow.emissive.setHex(0xff9e38);
      this.scene.add(model);
      return model;
    };
    this.settlements = info.seats.map((seat) => town(seat, seat.id, 'seat', seat.oath));
    for (const side of sides) {
      town(keeps[side], side, 'keep', side);
      town(mills[side], side + '-mill', 'mill', side);
    }
    this.hamlets = (info.villages ?? []).map((site, index) => {
      const hamlet = buildHamlet(site, index);
      this.scene.add(hamlet.group);
      return hamlet;
    });
    if (info.realm.keep) this.works = sides.map((side) => buildWorks(this.scene, side));
    if (!this.software) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      Object.assign(this.sun.shadow.camera, {
        left: -78,
        right: 78,
        top: 66,
        bottom: -66,
        near: 0.1,
        far: 180,
      });
      this.sun.shadow.camera.updateProjectionMatrix();
      this.sun.shadow.normalBias = 0.08;
    }
  }

  private portraits(roster: Troop[]) {
    const half = roster.length * 2;
    this.renderer.setSize(roster.length * 128, 256, false);
    this.soldiers.width = roster.length * 128;
    this.soldiers.height = 256 * 6;
    const models = new Three.Group();
    const camera = new Three.OrthographicCamera(-half, half, 4, -4, 1, 60);
    camera.position.set(0, 12, 16);
    camera.lookAt(0, 0, 0);
    const cast = [];
    for (const [row, side] of sides.entries()) {
      for (const [column, kind] of roster.entries()) {
        const actor = company(kind, COLORS[side]);
        const model = actor.root;
        cast.push({ ...actor, kind });
        if (kind === 'warden') {
          const shield = new Three.Mesh(
            new Three.CylinderGeometry(0.64, 0.57, 0.18, 8),
            new Three.MeshStandardMaterial({ color: COLORS[side], flatShading: true }),
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(0, -0.42, 0.36);
          actor.arms[row ? 1 : 0].add(shield);
        }
        model.rotation.y = row ? -0.85 : 0.85;
        model.position.set(column * 4 - half + 2, kind === 'moth' ? 1 : 0, (row * 20) / 3 - 2);
        models.add(model);
      }
    }
    this.scene.add(models);
    for (let frame = 0; frame < 6; frame++) {
      const stride = Math.sin((frame * Math.PI) / 2);
      for (const actor of cast) {
        actor.limbs.forEach((limb, index) => {
          limb.rotation.x = stride * (index ? 0.66 : -0.66);
        });
        actor.arms.forEach((arm, index) => {
          if (actor.kind === 'ram') arm.position.z = frame === 5 ? 0.24 : frame === 4 ? -0.24 : 0;
          else if (actor.kind === 'moth') arm.rotation.z = (index ? 1 : -1) * stride * 0.7;
          else if (actor.kind === 'kiln') arm.rotation.x = frame >= 4 ? -0.38 : 0;
          else
            arm.rotation.x =
              frame >= 4
                ? actor.kind === 'commander'
                  ? 1.38
                  : -0.42
                : stride * (index ? -0.22 : 0.22);
        });
        actor.torso.rotation.x = frame === 5 ? 0.23 : 0;
      }
      this.renderer.render(this.scene, camera);
      this.soldiers.getContext('2d')!.drawImage(this.renderer.domElement, 0, frame * 256);
    }
    this.scene.remove(models);
  }

  private forest() {
    const crowns = new Three.InstancedMesh(new Three.ConeGeometry(1, 1, 7), this.needles, 5000);
    const transform = new Three.Object3D();
    let seed = 742;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let count = 0;
    const pine = (left: number, depth: number) => {
      const size = 0.65 + random() * 0.7;
      for (let layer = 0; layer < 2; layer++) {
        transform.position.set(left, size * (1.5 + layer * 1.3), depth);
        transform.scale.set(size, 3.3 * size, size).multiplyScalar(1 - 0.24 * layer);
        transform.rotation.y = random() * 6;
        transform.updateMatrix();
        crowns.setMatrixAt(count, transform.matrix);
        crowns.setColorAt(
          count++,
          new Three.Color().setHSL(
            0.36 + random() * 0.1,
            0.33,
            0.055 + random() * 0.08 + layer * 0.045,
          ),
        );
      }
      transform.position.y += size * 0.45;
      transform.scale.multiplyScalar(0.79);
      transform.updateMatrix();
      this.snow.setMatrixAt(count / 2 - 1, transform.matrix);
    };
    const perWood = 78;
    for (const wood of woods) {
      for (let index = 0; index < perWood; index++) {
        const angle = random() * 2 * Math.PI,
          distance = Math.sqrt(random()) * 6;
        pine(wood.x + Math.cos(angle) * distance, wood.z + Math.sin(angle) * distance);
      }
    }
    for (let index = 0; index < 2000; index++) {
      const left = random() * 150 - 75,
        depth = random() * 100 - 50;
      if (Math.abs(left) > 59 || (Math.abs(depth) > (this.ruins ? 46 : 30) && Math.abs(left) > 4))
        pine(left, depth);
    }
    crowns.count = count;
    crowns.castShadow = true;
    this.snow.count = count / 2;
    this.scene.add(crowns, this.snow);
    return canopy(crowns, this.snow, perWood);
  }

  draw(info: Senses, stage: number, center: Pos, scale: number) {
    const fixed = this.software;
    const width = fixed ? 2560 : innerWidth,
      depth = fixed ? 1600 : innerHeight;
    const ratio = fixed ? 1 : scale;
    const offset = groundDelta(0, (innerHeight * 0.02) / ratio);
    const left = fixed ? 0 : center.x + offset.x,
      front = fixed ? 0 : center.z + offset.z;
    const dusk = info.tick % 480 >= 420;
    let rebuilt = this.tendTrees(info.land);
    if (rebuilt) this.frame = '';
    for (const [index, site] of (info.villages ?? []).entries())
      if (this.hamlets[index] && tendHamlet(this.hamlets[index], site, info.tick)) rebuilt = true;
    for (const works of this.works) if (tendWorks(works, info)) rebuilt = true;
    if (rebuilt && !this.software) this.renderer.shadowMap.needsUpdate = true;
    const key = [
      stage,
      dusk,
      width,
      depth,
      left.toFixed(2),
      front.toFixed(2),
      ratio.toFixed(3),
      ...info.seats.map((seat) => seat.oath),
      // houses
      ...(info.houses
        ? info.seats.map((seat) => {
            const court = info.houses!.courts[seat.id];
            return `${court.mourning ? 1 : 0}${court.crowning ? 1 : 0}`;
          })
        : []),
      ...this.hamlets.map((hamlet) => hamlet.state),
      ...this.works.map((works) => works.state),
      ...this.roofs.map(({ tile }) => tile.map?.version),
    ].join(':');
    if (key !== this.frame) {
      if (stage !== this.stage) {
        if (!this.software) this.renderer.shadowMap.needsUpdate = true;
        this.ground.map?.dispose();
        this.ground.map = new Three.CanvasTexture(landscape(info.seats, stage, true));
        this.ground.map.colorSpace = Three.SRGBColorSpace;
        this.ground.needsUpdate = true;
        for (const { tile, original } of this.roofs) {
          tile.color.copy(original);
          tile.emissive.setHex(stage === 2 ? 0xb8cddd : 0);
          tile.emissiveIntensity = 0.85;
        }
        this.snow.visible = stage === 2;
        this.needles.emissive.setHex(stage === 2 ? 0x314e63 : 0);
        this.stage = stage;
      }
      this.frame = key;
      this.sun.color.setHex(dusk ? 0xffb779 : [0xffedcb, 0xffdf9b, 0xe4f4ff][stage]);
      this.sun.position.set(-32, stage === 2 ? 21 : 46, 28);
      this.sun.intensity = stage === 2 ? 3.35 : dusk ? 1.3 : 2.45;
      this.settlements.forEach((model, index) => {
        const seat = info.seats[index];
        const court = info.houses?.courts[seat.id];
        // houses: mourning darkens the town; crowning flashes the house colour
        if (court?.mourning) model.userData.team.color.setHex(0x3a3a48);
        else if (court?.crowning)
          model.userData.team.color.setHex(Number.parseInt(houseColors[seat.id].slice(1), 16));
        else model.userData.team.color.setHex(COLORS[seat.oath]);
      });
      if (width !== this.backdrop.width || depth !== this.backdrop.height) {
        this.renderer.setSize(width, depth, false);
        this.backdrop.width = width;
        this.backdrop.height = depth;
      }
      const camera = this.camera;
      camera.right = width / (28 * ratio);
      camera.left = -camera.right;
      camera.top = depth / (28 * ratio);
      camera.bottom = -camera.top;
      camera.position.set(left + eye.x * 2, eye.y * 2, front + eye.z * 2);
      camera.lookAt(left, 0, front);
      camera.updateProjectionMatrix();
      this.renderer.render(this.scene, camera);
      const ink = this.backdrop.getContext('2d')!;
      ink.clearRect(0, 0, width, depth);
      ink.drawImage(this.renderer.domElement, 0, 0);
    }
    return fixed;
  }
}
