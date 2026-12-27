import { CELL, CHUNK, N, E, S, W, generateChunk, ceilingAt, type ChunkData } from "./maze";
import {
  STAIR_LANDING,
  STAIR_START,
  STAIR_TREAD,
  type StairRun,
} from "./room-shapes";

export const STAIR_DOOR_WIDTH = 1.45;
export const STAIR_DOOR_HEIGHT = 2.05;
export const STAIR_ROOM_DEPTH = 2.3;
export const VIRUS_RADIUS = 0.62;

export interface StairDoor {
  /** Wall plane in section-local meters. */
  x: number;
  z: number;
  /** True when the wall runs along Z. */
  vertical: boolean;
  along: number;
  sill: number;
  ceiling: number;
}

export interface StairExit {
  room: { minX: number; maxX: number; minZ: number; maxZ: number; floor: number };
  virus: { x: number; z: number };
}

export interface VirusBody {
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  wait: number;
}

function landingAlong(run: StairRun) {
  const landing = STAIR_START + run.steps * STAIR_TREAD + STAIR_LANDING / 2;
  return run.dir > 0 ? landing : CELL - landing;
}

/** Door and dark room for one flight, in the section that owns the stairs. */
export function stairLayout(data: ChunkData, run: StairRun): StairDoor & StairExit {
  const cx = run.cell % CHUNK;
  const cz = Math.floor(run.cell / CHUNK);
  const bx = cx * CELL;
  const bz = cz * CELL;
  const along = landingAlong(run);
  const vertical = run.wall === W || run.wall === E;
  const x = run.wall === W ? bx : run.wall === E ? bx + CELL : bx + along;
  const z = run.wall === N ? bz : run.wall === S ? bz + CELL : bz + along;
  const outward = run.wall === N || run.wall === W ? -1 : 1;
  const room = vertical
    ? {
        minX: outward < 0 ? x - STAIR_ROOM_DEPTH : x,
        maxX: outward < 0 ? x : x + STAIR_ROOM_DEPTH,
        minZ: z - STAIR_DOOR_WIDTH / 2 - 0.15,
        maxZ: z + STAIR_DOOR_WIDTH / 2 + 0.15,
        floor: run.rise,
      }
    : {
        minX: x - STAIR_DOOR_WIDTH / 2 - 0.15,
        maxX: x + STAIR_DOOR_WIDTH / 2 + 0.15,
        minZ: outward < 0 ? z - STAIR_ROOM_DEPTH : z,
        maxZ: outward < 0 ? z : z + STAIR_ROOM_DEPTH,
        floor: run.rise,
      };
  const foot = STAIR_START - 0.55;
  const footAlong = run.dir > 0 ? foot : CELL - foot;
  const inward = run.wall === N || run.wall === W ? 1.15 : CELL - 1.15;
  const virus = vertical
    ? { x: bx + inward, z: bz + footAlong }
    : { x: bx + footAlong, z: bz + inward };
  return {
    x,
    z,
    vertical,
    along: vertical ? z : x,
    sill: run.rise,
    ceiling: ceilingAt(data, cx, cz),
    room,
    virus,
  };
}

function neighbor(data: ChunkData, dx: number, dz: number) {
  if (data.tapeSeed === undefined || data.generation === undefined) return null;
  return generateChunk(
    data.x + dx,
    data.z + dz,
    data.tapeSeed,
    data.depth ?? 0,
    data.generation,
  );
}

function doorsFrom(data: ChunkData, shiftX: number, shiftZ: number) {
  const doors: StairDoor[] = [];
  for (const run of data.stairs ?? []) {
    const layout = stairLayout(data, run);
    doors.push({
      x: layout.x + shiftX,
      z: layout.z + shiftZ,
      vertical: layout.vertical,
      along: layout.along + (layout.vertical ? shiftZ : shiftX),
      sill: layout.sill,
      ceiling: layout.ceiling,
    });
  }
  return doors;
}

/** Doors that cut the north or west walls drawn by this section, including neighbor stairs. */
export function sectionStairDoors(data: ChunkData) {
  const doors = doorsFrom(data, 0, 0);
  const north = neighbor(data, 0, -1);
  const west = neighbor(data, -1, 0);
  if (north) doors.push(...doorsFrom(north, 0, -CHUNK * CELL));
  if (west) doors.push(...doorsFrom(west, -CHUNK * CELL, 0));
  return doors;
}

function roomsIn(data: ChunkData, shiftX: number, shiftZ: number) {
  return (data.stairs ?? []).map((run) => {
    const room = stairLayout(data, run).room;
    return {
      minX: room.minX + shiftX,
      maxX: room.maxX + shiftX,
      minZ: room.minZ + shiftZ,
      maxZ: room.maxZ + shiftZ,
      top: room.floor + STAIR_DOOR_HEIGHT + 0.35,
    };
  });
}

/** Neighbor ceilings stay low unless a stair room needs the headroom. */
export function sectionCeiling(data: ChunkData, cx: number, cz: number) {
  const base = ceilingAt(data, cx, cz);
  if (cx < 0 || cz < 0 || cx >= CHUNK || cz >= CHUNK) return base;
  const north = neighbor(data, 0, -1);
  const south = neighbor(data, 0, 1);
  const west = neighbor(data, -1, 0);
  const east = neighbor(data, 1, 0);
  const extra = [
    ...(north ? roomsIn(north, 0, -CHUNK * CELL) : []),
    ...(south ? roomsIn(south, 0, CHUNK * CELL) : []),
    ...(west ? roomsIn(west, -CHUNK * CELL, 0) : []),
    ...(east ? roomsIn(east, CHUNK * CELL, 0) : []),
  ];
  const minX = cx * CELL, maxX = minX + CELL, minZ = cz * CELL, maxZ = minZ + CELL;
  let height = base;
  for (const room of [...roomsIn(data, 0, 0), ...extra]) {
    if (room.maxX > minX && room.minX < maxX && room.maxZ > minZ && room.minZ < maxZ)
      height = Math.max(height, room.top);
  }
  return height;
}

export function doorOnWall(
  doors: StairDoor[],
  vertical: boolean,
  x: number,
  z: number,
  cellStart: number,
) {
  return doors.find((door) =>
    door.vertical === vertical &&
    Math.abs((vertical ? door.x : door.z) - (vertical ? x : z)) < 0.05 &&
    door.along > cellStart &&
    door.along < cellStart + CELL,
  );
}

export function insideStairRoom(exit: StairExit, x: number, y: number, z: number) {
  const room = exit.room;
  return (
    x > room.minX + 0.15 &&
    x < room.maxX - 0.15 &&
    z > room.minZ + 0.1 &&
    z < room.maxZ - 0.1 &&
    y > room.floor + 0.8 &&
    y < room.floor + 2.4
  );
}

export function virusHits(
  player: { x: number; y: number; z: number },
  virus: { x: number; z: number },
) {
  const dx = player.x - virus.x;
  const dz = player.z - virus.z;
  return Math.hypot(dx, dz) < VIRUS_RADIUS + 0.22 && player.y < 2.5;
}

export function stepVirus(virus: VirusBody, dt: number, random = Math.random) {
  virus.wait -= dt;
  if (virus.wait <= 0) {
    const angle = random() * Math.PI * 2;
    const reach = 0.3 + random() * 0.9;
    virus.targetX = virus.homeX + Math.cos(angle) * reach;
    virus.targetZ = virus.homeZ + Math.sin(angle) * reach;
    virus.wait = 1.6 + random() * 1.8;
  }
  const dx = virus.targetX - virus.x;
  const dz = virus.targetZ - virus.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.04) return;
  const step = Math.min(dist, 0.35 * dt);
  virus.x += (dx / dist) * step;
  virus.z += (dz / dist) * step;
}
