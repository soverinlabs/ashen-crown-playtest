import { Mesh, Vector3, type Group, type Object3D, type Scene } from 'three/webgpu';
import type { FrontierContext } from '../types';

// The relief preview uses the same camera. Three updates its shadow map only
// once per animation frame, so the covered campaign draw must go first.
export function warmBeforeRelief(ctx: FrontierContext, draw: () => void) {
  const previous = ctx.shadowFocus;
  if (ctx.terrain.island && ctx.sim.year.household) ctx.shadowFocus = new Vector3(-8, 2, -86);
  const remove = ctx.frame(() => {
    remove();
    try {
      draw();
    } finally {
      ctx.shadowFocus = previous;
    }
  });
}

// The covered equipment draw is the only chance to upload the campaign rigs
// before their first appearance. A later camera warm-up must never draw them.
export function loadingPass(scene: Scene) {
  const pending = new Set<Group>();
  return {
    queue(...groups: Group[]) {
      for (const group of groups) pending.add(group);
    },
    draw(render: () => void) {
      if (!pending.size) return render();
      const stages = [...pending].filter((group) => !group.parent);
      pending.clear();
      const hidden: Object3D[] = [];
      const culled: Mesh[] = [];
      try {
        for (const stage of stages) {
          // Actors and ship start far apart. Submit both without moving or posing them.
          stage.traverse((part) => {
            if (!part.visible) {
              hidden.push(part);
              part.visible = true;
            }
            if (part instanceof Mesh && part.frustumCulled) {
              culled.push(part);
              part.frustumCulled = false;
            }
          });
          scene.add(stage);
        }
        render();
      } finally {
        for (const stage of stages) scene.remove(stage);
        for (const part of hidden) part.visible = false;
        for (const mesh of culled) mesh.frustumCulled = true;
      }
    },
  };
}
