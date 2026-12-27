import assert from "node:assert/strict";
import test from "node:test";
import { generateChunk } from "../src/lib/game/maze";
import {
  insideStairRoom,
  stairLayout,
  stepVirus,
  virusHits,
} from "../src/lib/game/stair-exit";

test("stair rooms sit past the landing and the virus stays at the foot", () => {
  const data = generateChunk(0, 0, 199307, 0, 2);
  assert.ok(data.stairs?.length);
  const layout = stairLayout(data, data.stairs![0]);
  assert.ok(layout.sill > 1.5);
  assert.equal(insideStairRoom(layout, (layout.room.minX + layout.room.maxX) / 2, layout.sill + 1.66, (layout.room.minZ + layout.room.maxZ) / 2), true);
  assert.equal(virusHits({ x: layout.virus.x, y: 1.66, z: layout.virus.z }, layout.virus), true);
  assert.equal(virusHits({ x: layout.virus.x + 3, y: 1.66, z: layout.virus.z }, layout.virus), false);
});

test("a virus wanders near its stair and does not chase", () => {
  const virus = { x: 0, z: 0, homeX: 0, homeZ: 0, targetX: 0, targetZ: 0, wait: 0 };
  stepVirus(virus, 1, () => 0.5);
  assert.ok(Math.hypot(virus.x, virus.z) < 1.4);
});
