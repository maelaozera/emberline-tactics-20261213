// Campaign state: building units, initiative order, advancing turns and battles,
// and the final score. Presentation (animation, effects) lives in main.js; this file
// only decides what is true.

import { BATTLES, PARTY, PLAYER_CLASSES, ENEMY_CLASSES } from './data.js';
import { parseMap } from './board.js';
import { makeRng } from './combat.js';

let nextId = 1;

function makeUnit(side, cls, name, x, y, scale) {
  const base = side === 'player' ? PLAYER_CLASSES[cls] : ENEMY_CLASSES[cls];
  const bonus = side === 'enemy' ? scale : 0;
  return {
    id: nextId++, side, cls, name, x, y,
    hp: base.hp + bonus * 2, maxHp: base.hp + bonus * 2,
    atk: base.atk, def: base.def, mov: base.mov, spd: base.spd, // battle scale toughens HP only
    range: base.range.slice(),
    cd: 0, buffDef: 0, buffTurns: 0, alive: true, face: side === 'player' ? 1 : -1,
    drawX: x, drawY: y, flash: 0,
  };
}

export function createCampaign(seed) {
  return {
    rng: makeRng(seed || 20261213),
    screen: 'title',           // title | battle | summary | victory | defeat
    battleIdx: 0,
    battleName: '',
    brief: '',
    tiles: [],
    units: [],
    order: [],                 // unit ids in initiative order
    turnIdx: 0,
    round: 1,
    phase: 'move',             // move | action | ability | anim | over
    log: [],
    carryHp: null,             // party HP fractions carried between battles
    totalRounds: 0,
    kills: 0,
    banner: '',
    bannerUntil: 0,
  };
}

export function startBattle(state, idx) {
  const battle = BATTLES[idx];
  state.battleIdx = idx;
  state.battleName = battle.name;
  state.brief = battle.brief;
  state.tiles = parseMap(battle.rows);
  state.units = [];
  PARTY.forEach((member, i) => {
    const [x, y] = battle.party[i];
    const unit = makeUnit('player', member.cls, member.name, x, y, 0);
    if (state.carryHp && state.carryHp[i] != null) {
      // Between battles the wardens rest: recover 45% of what they lost, never below 40%.
      const frac = Math.max(0.4, state.carryHp[i] + (1 - state.carryHp[i]) * 0.45);
      unit.hp = Math.max(1, Math.round(unit.maxHp * frac));
    }
    state.units.push(unit);
  });
  for (const [cls, x, y] of battle.foes) {
    const foe = makeUnit('enemy', cls, ENEMY_CLASSES[cls].title.replace(/^The /, ''), x, y, battle.scale);
    state.units.push(foe);
  }
  state.round = 1;
  state.order = initiativeOrder(state);
  state.turnIdx = 0;
  state.phase = 'move';
  state.screen = 'battle';
  pushLog(state, battle.name + ' — ' + battle.brief);
  return state;
}

/** Fastest first; wardens win ties so the player usually opens. */
export function initiativeOrder(state) {
  return state.units
    .filter(u => u.alive)
    .sort((a, b) => (b.spd - a.spd) || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map(u => u.id);
}

export function unitById(state, id) {
  return state.units.find(u => u.id === id) || null;
}

export function activeUnit(state) {
  return unitById(state, state.order[state.turnIdx]);
}

export function living(state, side) {
  return state.units.filter(u => u.alive && u.side === side);
}

/**
 * Move to the next living unit in initiative order. Returns the unit whose turn
 * begins, or null when the battle has ended. Cooldowns and buffs tick at turn start.
 */
export function advanceTurn(state) {
  for (let guard = 0; guard < 64; guard++) {
    state.turnIdx++;
    if (state.turnIdx >= state.order.length) {
      state.turnIdx = 0;
      state.round++;
      state.totalRounds++;
      state.order = initiativeOrder(state);
      pushLog(state, '— Round ' + state.round + ' —');
    }
    const unit = activeUnit(state);
    if (!unit || !unit.alive) continue;
    if (unit.cd > 0) unit.cd--;
    if (unit.buffTurns > 0) {
      unit.buffTurns--;
      if (unit.buffTurns === 0) unit.buffDef = 0;
    }
    state.phase = 'move';
    return unit;
  }
  return null;
}

/** 'won' | 'lost' | null for the current battle. */
export function battleOutcome(state) {
  if (living(state, 'enemy').length === 0) return 'won';
  if (living(state, 'player').length === 0) return 'lost';
  return null;
}

export function snapshotParty(state) {
  state.carryHp = PARTY.map(member => {
    const unit = state.units.find(u => u.side === 'player' && u.cls === member.cls);
    return unit && unit.alive ? unit.hp / unit.maxHp : 0.4;
  });
}

export function campaignScore(state) {
  const survivors = living(state, 'player');
  const hpLeft = survivors.reduce((sum, u) => sum + u.hp, 0);
  const hpMax = state.units.filter(u => u.side === 'player')
    .reduce((sum, u) => sum + u.maxHp, 0);
  const points = Math.max(0,
    1000 + survivors.length * 220 + hpLeft * 6 + state.kills * 45 - state.totalRounds * 18);
  const grade = points >= 2900 ? 'S' : points >= 2400 ? 'A' : points >= 1800 ? 'B' : 'C';
  return { points, grade, survivors: survivors.length, hpLeft, hpMax };
}

export function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}
