// Enemy AI: every Ashen unit scores every tile it can reach against every Emberwarden
// it could strike from there — expected damage, kill bonus, a bounty on the cleric and
// other soft targets, minus the counterattack it would eat. With no shot available it
// advances on the nearest warden, preferring cover.

import { reachableTiles, manhattan, terrainInfo } from './board.js';
import { strikeDamage, hitChance } from './combat.js';

const TARGET_BOUNTY = { cleric: 20, mage: 12, archer: 11, lancer: 5, knight: 0 };

function rangeFrom(unit, x, y, tx, ty) {
  const d = manhattan(x, y, tx, ty);
  return d >= unit.range[0] && d <= unit.range[1];
}

export function planAiTurn(state, unit) {
  const foes = state.units.filter(u => u.alive && u.side !== unit.side);
  const reach = reachableTiles(state, unit);
  let best = null;

  for (const tile of reach.values()) {
    const movedTiles = tile.path.length - 1;
    for (const foe of foes) {
      if (!rangeFrom(unit, tile.x, tile.y, foe.x, foe.y)) continue;
      const homeX = unit.x;
      const homeY = unit.y;
      unit.x = tile.x;
      unit.y = tile.y;
      const dmg = strikeDamage(state, unit, foe, { movedTiles });
      const hit = hitChance(state, unit, foe, {});
      let score = (dmg * hit) / 100;
      if (dmg >= foe.hp) score += 34;
      score += TARGET_BOUNTY[foe.cls] || 0;
      score += (1 - foe.hp / foe.maxHp) * 14;
      if (foe.hp > dmg && rangeFrom(foe, foe.x, foe.y, tile.x, tile.y)) {
        const counter = strikeDamage(state, foe, unit, { counter: true });
        score -= (counter * hitChance(state, foe, unit, {})) / 100 * 0.85;
        if (counter >= unit.hp) score -= 26;
      }
      score += terrainInfo(state, tile.x, tile.y).def * 1.6;
      score -= movedTiles * 0.15;
      unit.x = homeX;
      unit.y = homeY;
      if (!best || score > best.score) best = { score, tile, target: foe, movedTiles };
    }
  }
  if (best) return { path: best.tile.path, target: best.target, movedTiles: best.movedTiles };

  // No attack in reach: close the distance to the nearest warden, favouring cover
  // and tiles that put a target in range next turn.
  let advance = null;
  for (const tile of reach.values()) {
    let nearest = Infinity;
    for (const foe of foes) nearest = Math.min(nearest, manhattan(tile.x, tile.y, foe.x, foe.y));
    const score = -nearest * 3 + terrainInfo(state, tile.x, tile.y).def * 2 - (tile.path.length - 1) * 0.1;
    if (!advance || score > advance.score) advance = { score, tile };
  }
  return { path: advance.tile.path, target: null, movedTiles: advance.tile.path.length - 1 };
}
