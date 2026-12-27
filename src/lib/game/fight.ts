export const FIGHT_SECONDS = 12;
export const FIGHT_HP = 8;
export const FIGHT_COOLDOWN = 0.16;

export type Fight = { left: number; hp: number; cool: number };

export function startFight(): Fight {
  return { left: FIGHT_SECONDS, hp: FIGHT_HP, cool: 0 };
}

export function stepFight(fight: Fight, dt: number) {
  fight.left = Math.max(0, fight.left - dt);
  fight.cool = Math.max(0, fight.cool - dt);
}

export function hitFight(fight: Fight) {
  if (fight.cool > 0 || fight.hp <= 0 || fight.left <= 0) return false;
  fight.cool = FIGHT_COOLDOWN;
  fight.hp -= 1;
  return true;
}

export function fightWon(fight: Fight) {
  return fight.hp <= 0 && fight.left > 0;
}

export function fightLost(fight: Fight) {
  return fight.hp > 0 && fight.left <= 0;
}
