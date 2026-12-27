import assert from "node:assert/strict";
import test from "node:test";
import { FIGHT_HP, FIGHT_SECONDS, fightLost, fightWon, hitFight, startFight, stepFight } from "../src/lib/game/fight";

test("eight hits inside twelve seconds win the fight", () => {
  const fight = startFight();
  for (let i = 0; i < FIGHT_HP; i++) {
    stepFight(fight, 0.2);
    assert.equal(hitFight(fight), true);
  }
  assert.equal(fight.hp, 0);
  assert.equal(fightWon(fight), true);
  assert.equal(fightLost(fight), false);
});

test("the monster survives if twelve seconds pass first", () => {
  const fight = startFight();
  hitFight(fight);
  stepFight(fight, FIGHT_SECONDS);
  assert.equal(fightWon(fight), false);
  assert.equal(fightLost(fight), true);
});

test("hits during the short cooldown do not count", () => {
  const fight = startFight();
  assert.equal(hitFight(fight), true);
  assert.equal(hitFight(fight), false);
  assert.equal(fight.hp, FIGHT_HP - 1);
});
