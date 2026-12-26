// The contract between the Frontier tracks. Changes here are made by hand, never inside a track round.
import type { PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import type { SimBridge } from './sim';

/** World metres per sim unit. The sim's valley spans x -60..60, so the valley is about 600 m across. */
export const SCALE = 5;

export type Frame = (dt: number, time: number) => void;
export type Moment = (ctx: FrontierContext) => void | Promise<void>;

/** Ground height in world metres. The world track replaces the flat default. */
export interface Terrain {
  island?: import('./world/island').Island;
  solids?: import('./ride/solids').Solids;
  heightAt(x: number, z: number): number;
}

/** The player's body in the world. The army track moves it; the flow track's camera follows it. */
export interface Commander {
  position: Vector3;
  heading: number;
  speed: number;
  mounted: boolean;
  /** Fraction of the climb into the saddle. Stays at zero on the walk to the stirrup. */
  saddleRise?: number;
  reversing?: boolean;
  horseHint?: 'Ride' | 'Call horse' | 'Dismount';
  melee?(soldier: import('./army/effects').Soldier, enemy: boolean): void;
}

export type CameraMode = 'cinematic' | 'ground' | 'table';

export interface FrontierContext {
  payrollTime?: number;
  decisionFrozen?: boolean;
  renderer: WebGPURenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Overlay root for any DOM the tracks draw. */
  ui: HTMLElement;
  sim: SimBridge;
  terrain: Terrain;
  commander: Commander;
  /** Center the shadow map on a distant operation while the rider stays behind. */
  shadowFocus?: Vector3;
  /** Rear grip in world space. Only the on-foot controller advances it after contact. */
  wagonPush?: {
    x: number;
    z: number;
    ready: boolean;
    advance: (dt: number) => void;
    release: () => void;
  };
  porter?: { x: number; z: number; stop: number };
  shops?: { counterYaw?: number; x: number; z: number; name: string; id: string; kind: 'shop' }[];
  customerAt?: { x: number; z: number };
  handling?: {
    cartSpeed?: number;
    cartOffset?: { x: number; z: number; yaw: number };
    cartOpposed?: boolean;
    walkSpeed?: number;
    action: string;
    start: number;
    receiver?: Vector3;
    castSource?: Vector3;
    workshop?: {
      id: number;
      x: number;
      z: number;
      kind: 'workshop' | 'aid' | 'claim';
      grip?: Vector3;
    };
  };
  /** Which camera is in charge. The flow track owns the camera and sets this. */
  mode: CameraMode;
  quality: 'high' | 'low';
  /** Seconds since start, paused while the tab is hidden. */
  time: number;
  frame(fn: Frame): () => void;
  /** Register a named state the harness can open with ?moment=name for screenshots. */
  moment(name: string, run: Moment): void;
  emit(type: string, detail?: unknown): void;
  on(type: string, fn: (detail: unknown) => void): () => void;
  /** A sim position as a world point on the ground, lifted by `lift` metres. */
  toWorld(p: { x: number; z: number }, lift?: number, out?: Vector3): Vector3;
  /** A world point back to sim units. */
  toSim(p: { x: number; z: number }): { x: number; z: number };
}

export interface FrontierModule {
  mount(ctx: FrontierContext): void | Promise<void>;
}
