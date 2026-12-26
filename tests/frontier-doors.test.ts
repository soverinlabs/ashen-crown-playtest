import { expect, it } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import { Island, doorDetails } from '../src/frontier/world/island';

it('selects only the approached side of a private address within reach', () => {
  const field = new Island(new Int16Array(1536 * 1536));
  field.doorGrid = new Solids({ heightAt: () => 0 });
  const front = { ...doorDetails(), id: 'family', x: 0, z: 3, yaw: 0 };
  const rear = { ...front, z: -3, yaw: Math.PI };
  field.doors.push(front, rear);
  expect(field.nearestDoor(0, 4)).toBe(front);
  expect(field.nearestDoor(0, -4)).toBe(rear);
  expect(field.nearestDoor(0, 2)).toBeUndefined();
  expect(field.nearestDoor(0, 6)).toBeUndefined();
});

it('skips an obstructed home for an accessible civic door and respects streamed walls', () => {
  const field = new Island(new Int16Array(1536 * 1536));
  const grid = new Solids({ heightAt: () => 0 });
  field.doorGrid = grid;
  field.doors.push(
    { ...doorDetails(), id: 'home', x: 0, z: -1.5, yaw: 0 },
    { ...doorDetails(2), id: 'hall', x: 2, z: 0, yaw: -Math.PI / 2 },
  );
  expect(field.nearestDoor(0, 0)?.kind).toBe('home');
  grid.add('fence', -1, -0.75, 0.06, 2, 1, -0.75);
  expect(field.nearestDoor(0, 0)).toMatchObject({ kind: 'civic', name: 'Town hall' });
  grid.outside = new Solids(grid.terrain);
  grid.outside.add('stone', 1, -1, 0.1, 4, 1, 1);
  expect(field.nearestDoor(0, 0)).toBeUndefined();
});
