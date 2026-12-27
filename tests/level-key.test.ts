import assert from "node:assert/strict";
import test from "node:test";
import { keyHits, keyReachable, keySpot, monsterCount } from "../src/lib/game/level-key";
import { CELL } from "../src/lib/game/maze";

test("each later level adds one or two monsters and the key stays put", () => {
  assert.equal(monsterCount(199307, 0), 2);
  let previous = 2;
  for (let depth = 1; depth <= 4; depth++) {
    const next = monsterCount(199307, depth);
    assert.ok(next === previous + 1 || next === previous + 2);
    assert.equal(monsterCount(199307, depth), next);
    previous = next;
  }
  const spot = keySpot(199307, 0, 2);
  assert.deepEqual(keySpot(199307, 0, 2), spot);
  assert.ok(Math.hypot(spot.x - CELL * 2.5, spot.z - CELL * 4.5) >= 8);
  assert.equal(keyReachable(199307, 0, 2, spot), true);
  assert.equal(keyHits(spot, spot), true);
  assert.equal(keyHits({ x: spot.x + 4, z: spot.z }, spot), false);
});

test("keys on later tapes stay reachable from the opening spawn", () => {
  for (const seed of [100000, 424242, 777777]) {
    const spot = keySpot(seed, 1, 2);
    assert.equal(keyReachable(seed, 1, 2, spot), true);
  }
});
