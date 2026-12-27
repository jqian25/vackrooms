import type { GenerationVersion } from "./generation";
import { CELL, CHUNK, SPAN, canStand, generateChunk, random, type ChunkData } from "./maze";

export const KEY_PICKUP = 1.15;

const SPAWN = { x: CELL * 2.5, z: CELL * 4.5 };

/** Level 1 keeps the original pair. Each later level adds one or two monsters. */
export function monsterCount(seed: number, depth: number) {
  let count = 2;
  for (let level = 1; level <= depth; level++) {
    const rng = random(seed ^ (level * 9973) ^ 0x6d6f6e);
    count += rng() < 0.5 ? 1 : 2;
  }
  return count;
}

function sectionOf(x: number, z: number) {
  return { x: Math.floor(x / SPAN), z: Math.floor(z / SPAN) };
}

function loadAround(
  chunks: Map<string, ChunkData>,
  seed: number,
  depth: number,
  generation: GenerationVersion,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
) {
  for (let z = minZ; z <= maxZ; z++)
    for (let x = minX; x <= maxX; x++) {
      const key = `${x},${z}`;
      if (!chunks.has(key)) chunks.set(key, generateChunk(x, z, seed, depth, generation));
    }
}

function onStairs(data: ChunkData, x: number, z: number) {
  const cx = Math.floor((x - data.x * SPAN) / CELL);
  const cz = Math.floor((z - data.z * SPAN) / CELL);
  const cell = cz * CHUNK + cx;
  return data.stairs?.some((run) => run.cell === cell) ?? false;
}

/** True when a walking path joins the opening spawn to this floor spot. */
export function keyReachable(
  seed: number,
  depth: number,
  generation: GenerationVersion,
  spot: { x: number; z: number },
  chunks = new Map<string, ChunkData>(),
) {
  const from = sectionOf(SPAWN.x, SPAWN.z);
  const to = sectionOf(spot.x, spot.z);
  loadAround(
    chunks, seed, depth, generation,
    Math.min(from.x, to.x) - 1, Math.max(from.x, to.x) + 1,
    Math.min(from.z, to.z) - 1, Math.max(from.z, to.z) + 1,
  );
  const step = 1.2;
  const id = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const queue = [SPAWN];
  const seen = new Set([id(SPAWN.x, SPAWN.z)]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (Math.hypot(cur.x - spot.x, cur.z - spot.z) < KEY_PICKUP) return true;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const nx = cur.x + dx, nz = cur.z + dz;
      const key = id(nx, nz);
      if (seen.has(key)) continue;
      if (!canStand(chunks, nx, nz)) continue;
      seen.add(key);
      queue.push({ x: nx, z: nz });
    }
  }
  return false;
}

/** A reachable floor spot, away from the opening spawn, stable for this tape and level. */
export function keySpot(seed: number, depth: number, generation: GenerationVersion) {
  const rng = random(seed ^ (depth * 7919) ^ 0x6b6579);
  const chunks = new Map<string, ChunkData>();
  for (let attempt = 0; attempt < 48; attempt++) {
    const ring = attempt < 28 ? 1 : 2;
    const sx = Math.floor(rng() * (ring * 2 + 1)) - ring;
    const sz = Math.floor(rng() * (ring * 2 + 1)) - ring;
    if (sx === 0 && sz === 0 && attempt < 10) continue;
    loadAround(chunks, seed, depth, generation, sx - 1, sx + 1, sz - 1, sz + 1);
    const data = chunks.get(`${sx},${sz}`)!;
    const cx = 1 + Math.floor(rng() * 10);
    const cz = 1 + Math.floor(rng() * 10);
    const x = sx * SPAN + (cx + 0.5) * CELL;
    const z = sz * SPAN + (cz + 0.5) * CELL;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 8) continue;
    if (onStairs(data, x, z)) continue;
    if (!canStand(chunks, x, z)) continue;
    if (!keyReachable(seed, depth, generation, { x, z }, chunks)) continue;
    return { x, z };
  }
  for (let sz = -1; sz <= 1; sz++)
    for (let sx = -1; sx <= 1; sx++) {
      loadAround(chunks, seed, depth, generation, sx - 1, sx + 1, sz - 1, sz + 1);
      const data = chunks.get(`${sx},${sz}`)!;
      for (let cz = 1; cz < CHUNK - 1; cz++)
        for (let cx = 1; cx < CHUNK - 1; cx++) {
          const x = sx * SPAN + (cx + 0.5) * CELL;
          const z = sz * SPAN + (cz + 0.5) * CELL;
          if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 8) continue;
          if (onStairs(data, x, z) || !canStand(chunks, x, z)) continue;
          if (keyReachable(seed, depth, generation, { x, z }, chunks)) return { x, z };
        }
    }
  return { x: CELL * 6.5, z: CELL * 8.5 };
}

export function keyHits(player: { x: number; z: number }, key: { x: number; z: number }) {
  return Math.hypot(player.x - key.x, player.z - key.z) < KEY_PICKUP;
}
