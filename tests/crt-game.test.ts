import assert from "node:assert/strict";
import test from "node:test";
import { CRT_DOT_RADIUS, hitsDot, placeDot } from "../src/lib/game/crt-game";

test("signal dots stay inside the screen and only count a tap on the dot", () => {
  const dot = placeDot(640, 480, () => 0.5);
  assert.ok(dot.x >= CRT_DOT_RADIUS && dot.x <= 640 - CRT_DOT_RADIUS);
  assert.ok(dot.y >= CRT_DOT_RADIUS && dot.y <= 480 - CRT_DOT_RADIUS);
  assert.equal(hitsDot(dot.x, dot.y, dot), true);
  assert.equal(hitsDot(dot.x + CRT_DOT_RADIUS + 1, dot.y, dot), false);
});
