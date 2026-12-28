// Metres from the eastern market. A quarter circle joins the public road
// tangentially to the gate lane, leaving the last 9 m straight for unloading.
export const districtX = 24;
export const districtZ = -136;
export function district(x: number, z: number) {
  return { x: x + districtX, z: z + districtZ };
}
const bend = -218 + districtX;
const approach = 9 - districtZ;
const radius = 4;
const arc = radius * Math.PI / 2;
export const intakeEnd = bend + arc + approach;
export function intakeRoad(distanceX: number) {
  const travel = Math.max(0, distanceX - bend);
  const a = Math.min(travel, arc) / radius;
  const straight = Math.min(approach, Math.max(0, travel - arc));
  return {
    x: Math.min(distanceX, bend) + radius * Math.sin(a),
    z: radius * (Math.cos(a) - 1) - straight,
    yaw: Math.PI / 2 + a,
    rolled: Math.min(distanceX, intakeEnd),
    parked: travel >= arc + approach,
  };
}
