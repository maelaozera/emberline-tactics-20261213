// Board geometry: terrain lookup, Dijkstra movement ranges over terrain costs, path
// reconstruction for the walk animation, and Manhattan attack rings.

import { GRID_W, GRID_H, TERRAIN, TERRAIN_BY_GLYPH } from './data.js';

export function parseMap(rows) {
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) {
    const row = [];
    for (let x = 0; x < GRID_W; x++) row.push(TERRAIN_BY_GLYPH[rows[y][x]] || 'plain');
    tiles.push(row);
  }
  return tiles;
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
}

export function terrainAt(state, x, y) {
  return state.tiles[y][x];
}

export function terrainInfo(state, x, y) {
  return TERRAIN[state.tiles[y][x]];
}

export function unitAt(state, x, y) {
  for (const u of state.units) {
    if (u.alive && u.x === x && u.y === y) return u;
  }
  return null;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Every tile `unit` can end its move on, with the cheapest path to each.
 * Allies may be passed through but not stopped on; enemies block passage entirely;
 * forest and hill tiles cost 2 movement. Returns a Map keyed "x,y".
 */
export function reachableTiles(state, unit) {
  const best = new Map();
  const startKey = unit.x + ',' + unit.y;
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] }];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const known = best.get(cur.x + ',' + cur.y);
    if (known && known.cost < cur.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = TERRAIN[state.tiles[ny][nx]].cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const key = nx + ',' + ny;
      const prev = best.get(key);
      if (prev && prev.cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: cur.path.concat([[nx, ny]]) };
      best.set(key, entry);
      frontier.push(entry);
    }
  }
  // Tiles occupied by anyone (including allies) are not legal stopping tiles,
  // except the unit's own start tile, which means "stay".
  for (const [key, entry] of best) {
    const occupant = unitAt(state, entry.x, entry.y);
    if (occupant && occupant !== unit) best.delete(key);
  }
  return best;
}

/** Tiles whose Manhattan distance from (x, y) lies inside [minR, maxR]. */
export function ringTiles(x, y, minR, maxR) {
  const out = [];
  for (let ty = y - maxR; ty <= y + maxR; ty++) {
    for (let tx = x - maxR; tx <= x + maxR; tx++) {
      if (!inBounds(tx, ty)) continue;
      const d = manhattan(x, y, tx, ty);
      if (d >= minR && d <= maxR) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

/** Effective attack range of a unit standing on its current tile (archers gain from hills). */
export function effectiveRange(state, unit) {
  let [minR, maxR] = unit.range;
  if (unit.cls === 'archer' && terrainAt(state, unit.x, unit.y) === 'hill') maxR += 1;
  return [minR, maxR];
}

export function inRangeOf(state, attacker, tx, ty) {
  const [minR, maxR] = effectiveRange(state, attacker);
  const d = manhattan(attacker.x, attacker.y, tx, ty);
  return d >= minR && d <= maxR;
}
