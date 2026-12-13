// Combat maths: damage forecasts the player sees before committing, and resolution
// (hit roll, crit, counterattack) once they do. Fire and hexes ignore cover; forests
// protect; hills reward archers; a lancer who charged 3+ tiles hits harder.

import { terrainAt, terrainInfo, inRangeOf } from './board.js';
import { classOf } from './data.js';

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function ignoresCover(attacker, ability) {
  if (ability && (ability.id === 'pierce' || ability.id === 'nova')) return true;
  return attacker.cls === 'mage' || attacker.cls === 'hexer';
}

/** Raw damage one strike would deal, before hit/crit rolls. */
export function strikeDamage(state, attacker, defender, opts = {}) {
  const ability = opts.ability || null;
  let atk = attacker.atk + (ability && ability.bonus ? ability.bonus : 0);
  if (attacker.cls === 'lancer' && (opts.movedTiles || 0) >= 3) atk += 4;
  if (attacker.cls === 'archer' && terrainAt(state, attacker.x, attacker.y) === 'hill') atk += 2;
  let guard = defender.def + (defender.buffDef || 0);
  if (!ignoresCover(attacker, ability)) guard += terrainInfo(state, defender.x, defender.y).def;
  if (attacker.cls === 'mage' || attacker.cls === 'hexer') guard = Math.floor(guard / 2);
  let dmg = Math.max(1, atk - guard);
  if (opts.counter) dmg = Math.max(1, Math.floor(dmg * 0.7));
  return dmg;
}

export function hitChance(state, attacker, defender, opts = {}) {
  const ability = opts.ability || null;
  if (ability && ability.sure) return 100;
  let hit = 92 + (attacker.spd - defender.spd);
  if (!ignoresCover(attacker, ability)) hit -= terrainInfo(state, defender.x, defender.y).avoid;
  if (terrainAt(state, attacker.x, attacker.y) === 'hill') hit += 8;
  return Math.max(55, Math.min(100, hit));
}

export function critChance(attacker) {
  return attacker.cls === 'skirmisher' || attacker.cls === 'archer' ? 15 : 8;
}

/**
 * The full preview shown in the forecast panel: damage, hit, crit, whether it kills,
 * and the counterattack the defender would answer with (if it survives in range).
 */
export function forecast(state, attacker, defender, opts = {}) {
  const dmg = strikeDamage(state, attacker, defender, opts);
  const hit = hitChance(state, attacker, defender, opts);
  const lethal = dmg >= defender.hp;
  let counter = null;
  if (!lethal && inRangeOf(state, defender, attacker.x, attacker.y)) {
    counter = {
      dmg: strikeDamage(state, defender, attacker, { counter: true }),
      hit: hitChance(state, defender, attacker, {}),
    };
  }
  return { dmg, hit, crit: critChance(attacker), lethal, counter };
}

function applyHit(state, attacker, defender, opts, events, label) {
  const roll = state.rng() * 100;
  const hit = hitChance(state, attacker, defender, opts);
  if (roll >= hit) {
    events.push({ kind: 'miss', unit: defender, text: 'MISS',
      log: `${attacker.name} ${label} ${defender.name} — missed (${hit}% to hit).` });
    return 0;
  }
  let dmg = strikeDamage(state, attacker, defender, opts);
  const crit = state.rng() * 100 < critChance(attacker);
  if (crit) dmg = Math.floor(dmg * 1.5);
  defender.hp = Math.max(0, defender.hp - dmg);
  events.push({ kind: crit ? 'crit' : 'hit', unit: defender, amount: dmg,
    text: (crit ? 'CRIT ' : '') + '-' + dmg,
    log: `${attacker.name} ${label} ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.` });
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    events.push({ kind: 'death', unit: defender, text: 'FALLEN',
      log: `${defender.name} (${classOf(defender).title}) has fallen.` });
  }
  return dmg;
}

/** Resolve a normal or ability attack, including the defender's counterattack. */
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const verb = opts.ability ? `uses ${opts.ability.name} on` : 'strikes';
  applyHit(state, attacker, defender, opts, events, verb);
  if (defender.alive && inRangeOf(state, defender, attacker.x, attacker.y)) {
    applyHit(state, defender, attacker, { counter: true }, events, 'counters');
  }
  return events;
}

/** Ember Nova: fixed fire damage to every enemy on the target tile and its neighbours. */
export function resolveNova(state, mage, tx, ty) {
  const events = [{ kind: 'nova', x: tx, y: ty, text: 'EMBER NOVA',
    log: `${mage.name} unleashes Ember Nova!` }];
  const splash = [[tx, ty], [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]];
  for (const [x, y] of splash) {
    const victim = state.units.find(u => u.alive && u.side !== mage.side && u.x === x && u.y === y);
    if (!victim) continue;
    const dmg = Math.max(1, 9 - Math.floor(victim.def / 2));
    victim.hp = Math.max(0, victim.hp - dmg);
    events.push({ kind: 'hit', unit: victim, amount: dmg, text: '-' + dmg,
      log: `Nova fire scorches ${victim.name} for ${dmg}.` });
    if (victim.hp <= 0) {
      victim.alive = false;
      events.push({ kind: 'death', unit: victim, text: 'FALLEN',
        log: `${victim.name} (${classOf(victim).title}) has fallen.` });
    }
  }
  return events;
}

export function resolveHeal(state, cleric, ally, amount) {
  const healed = Math.min(amount, ally.maxHp - ally.hp);
  ally.hp += healed;
  return [{ kind: 'heal', unit: ally, amount: healed, text: '+' + healed,
    log: `${cleric.name} mends ${ally.name} for ${healed} HP.` }];
}
