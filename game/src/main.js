// Emberline Tactics — game controller. Owns the canvas, the turn flow (move, then act),
// animations and effects, mouse/keyboard input, and the ?shot= screenshot scenes.

import { GRID_W, GRID_H, classOf } from './data.js';
import { reachableTiles, ringTiles, inRangeOf, unitAt, manhattan } from './board.js';
import { forecast, resolveAttack, resolveNova, resolveHeal } from './combat.js';
import { planAiTurn } from './ai.js';
import {
  createCampaign, startBattle, activeUnit, advanceTurn, battleOutcome,
  snapshotParty, campaignScore, pushLog, living,
} from './state.js';
import { drawScene, tileCenter, VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const state = createCampaign(20261213);
startBattle(state, 0);
state.screen = 'title';

const ui = {
  mouse: null, cursor: { x: 1, y: 4 }, reach: null, pathPreview: null,
  rangeTiles: null, abilityTiles: null, novaPreview: null, targetIds: null,
  forecast: null, forecastHint: null, cardUnit: null, hint: '', help: false,
  muted: false, buttons: [], floaters: [], particles: [], shake: 0,
  abilityMode: null, healMode: false, canUndo: false, finalScore: null, frozen: false,
};

let preMove = null;       // {x, y} before the active warden moved, for undo
let movedTiles = 0;       // tiles the active warden moved this turn (lancer charge)
let animQueue = [];       // sequential animation steps {dur, tick(k), done()}
let animTime = 0;

const now = () => performance.now() / 1000;
let clock = 0;

// ---------- turn flow ----------

function beginTurn(unit) {
  preMove = null;
  movedTiles = 0;
  ui.abilityMode = null;
  ui.healMode = false;
  ui.canUndo = false;
  ui.cardUnit = unit;
  refreshHighlights();
  if (unit.side === 'enemy') {
    ui.hint = unit.name + ' is moving…';
    queueWait(0.45, () => runEnemyTurn(unit));
  } else {
    ui.hint = unit.name + ': move, strike, or use an ability.';
    sfx.turn();
  }
}

function refreshHighlights() {
  const unit = activeUnit(state);
  ui.pathPreview = null;
  ui.forecast = null;
  ui.novaPreview = null;
  if (!unit || state.screen !== 'battle' || unit.side !== 'player' || state.phase === 'anim') {
    ui.reach = null;
    ui.rangeTiles = null;
    ui.abilityTiles = null;
    ui.targetIds = null;
    return;
  }
  const ability = classOf(unit).ability;
  if (ui.abilityMode === 'nova') {
    ui.reach = null;
    ui.rangeTiles = null;
    ui.abilityTiles = ringTiles(unit.x, unit.y, ability.range[0], ability.range[1]);
    ui.targetIds = null;
    return;
  }
  if (ui.abilityMode === 'heal') {
    ui.reach = null;
    ui.rangeTiles = null;
    ui.abilityTiles = ringTiles(unit.x, unit.y, ability.range[0], ability.range[1]);
    ui.targetIds = living(state, 'player')
      .filter(u => manhattan(unit.x, unit.y, u.x, u.y) <= ability.range[1])
      .map(u => u.id);
    return;
  }
  ui.abilityTiles = null;
  ui.reach = state.phase === 'move' ? reachableTiles(state, unit) : null;
  ui.rangeTiles = state.phase === 'action' || ui.abilityMode === 'attack'
    ? ringTiles(unit.x, unit.y, unit.range[0],
        unit.range[1] + (unit.cls === 'archer' && state.tiles[unit.y][unit.x] === 'hill' ? 1 : 0))
    : null;
  ui.targetIds = living(state, 'enemy')
    .filter(u => inRangeOf(state, unit, u.x, u.y))
    .map(u => u.id);
}

function endTurn() {
  ui.abilityMode = null;
  ui.healMode = false;
  if (checkBattleEnd()) return;
  const unit = advanceTurn(state);
  if (!unit) return;
  if (state.round > (endTurn.lastRound || 1)) {
    endTurn.lastRound = state.round;
    showBanner('Round ' + state.round);
  }
  beginTurn(unit);
}

function checkBattleEnd() {
  const outcome = battleOutcome(state);
  if (!outcome) return false;
  state.phase = 'over';
  refreshHighlights();
  if (outcome === 'lost') {
    state.screen = 'defeat';
    ui.finalScore = campaignScore(state);
    sfx.defeat();
  } else if (state.battleIdx < 2) {
    snapshotParty(state);
    state.screen = 'summary';
    sfx.victory();
  } else {
    state.screen = 'victory';
    ui.finalScore = campaignScore(state);
    sfx.victory();
  }
  return true;
}

function showBanner(text) {
  state.banner = text;
  state.bannerUntil = clock + 1.6;
}

// ---------- actions ----------

function moveUnitAlong(unit, path, done) {
  if (!path || path.length < 2) {
    if (done) done();
    return;
  }
  state.phase = 'anim';
  refreshHighlights();
  let step = 0;
  const advance = () => {
    if (step >= path.length - 1) {
      unit.drawX = unit.x;
      unit.drawY = unit.y;
      if (done) done();
      return;
    }
    const [x0, y0] = path[step];
    const [x1, y1] = path[step + 1];
    if (x1 !== x0) unit.face = x1 > x0 ? 1 : -1;
    sfx.move();
    queueAnim(0.13, k => {
      unit.drawX = x0 + (x1 - x0) * k;
      unit.drawY = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 0.12;
    }, () => {
      step++;
      advance();
    });
  };
  advance();
}

function spawnEventFx(events) {
  for (const ev of events) {
    pushLog(state, ev.log);
    if (ev.kind === 'nova') {
      const [cx, cy] = tileCenter(ev.x, ev.y);
      burst(cx, cy, '#ff8c3c', 42, 190);
      burst(cx, cy, '#ffd98a', 24, 120);
      ui.shake = 7;
      sfx.nova();
      addFloater(cx, cy - 34, ev.text, '#ffb35c', 21);
      continue;
    }
    const u = ev.unit;
    const [cx, cy] = tileCenter(u.drawX, u.drawY);
    if (ev.kind === 'hit' || ev.kind === 'crit') {
      u.flash = 0.55;
      burst(cx, cy - 8, ev.kind === 'crit' ? '#ffd23c' : '#ff7a5e', ev.kind === 'crit' ? 26 : 15, 130);
      addFloater(cx, cy - 36, ev.text, ev.kind === 'crit' ? '#ffd23c' : '#ff9a8a',
        ev.kind === 'crit' ? 22 : 18);
      ui.shake = Math.max(ui.shake, ev.kind === 'crit' ? 5 : 3);
      if (ev.kind === 'crit') sfx.crit(); else sfx.hit();
    } else if (ev.kind === 'miss') {
      addFloater(cx, cy - 36, 'MISS', '#b8c8e8', 16);
      sfx.miss();
    } else if (ev.kind === 'heal') {
      burst(cx, cy - 10, '#7dff9a', 20, 80);
      addFloater(cx, cy - 36, ev.text, '#7dff9a', 19);
      sfx.heal();
    } else if (ev.kind === 'death') {
      burst(cx, cy - 8, u.side === 'player' ? '#ffd98a' : '#ff5347', 34, 160);
      addFloater(cx, cy - 40, 'FALLEN', '#ffffff', 17);
      if (u.side === 'enemy') state.kills++;
      sfx.death();
    }
  }
}

function strike(attacker, defender, ability) {
  state.phase = 'anim';
  refreshHighlights();
  const homeX = attacker.drawX;
  const homeY = attacker.drawY;
  const dx = Math.sign(defender.x - attacker.x) * 0.34;
  const dy = Math.sign(defender.y - attacker.y) * 0.34;
  if (defender.x !== attacker.x) attacker.face = defender.x > attacker.x ? 1 : -1;
  sfx.swing();
  queueAnim(0.16, k => {
    attacker.drawX = homeX + dx * Math.sin(k * Math.PI);
    attacker.drawY = homeY + dy * Math.sin(k * Math.PI);
  }, () => {
    attacker.drawX = homeX;
    attacker.drawY = homeY;
    const events = resolveAttack(state, attacker, defender, { ability, movedTiles });
    spawnEventFx(events);
    queueWait(0.55, endTurn);
  });
}

function useAbilityOnTile(unit, tx, ty) {
  const ability = classOf(unit).ability;
  unit.cd = ability.cd;
  ui.abilityMode = null;
  state.phase = 'anim';
  refreshHighlights();
  const events = resolveNova(state, unit, tx, ty);
  spawnEventFx(events);
  queueWait(0.7, endTurn);
}

function useHeal(unit, ally) {
  const ability = classOf(unit).ability;
  unit.cd = ability.cd;
  ui.abilityMode = null;
  ui.healMode = false;
  state.phase = 'anim';
  refreshHighlights();
  spawnEventFx(resolveHeal(state, unit, ally, ability.amount));
  queueWait(0.6, endTurn);
}

function useShieldWall(unit) {
  const ability = classOf(unit).ability;
  unit.cd = ability.cd;
  unit.buffDef = 4;
  unit.buffTurns = 2;
  const healed = Math.min(5, unit.maxHp - unit.hp);
  unit.hp += healed;
  pushLog(state, unit.name + ' raises Shield Wall (+4 DEF, +' + healed + ' HP).');
  const [cx, cy] = tileCenter(unit.drawX, unit.drawY);
  burst(cx, cy - 10, '#ffd98a', 22, 90);
  addFloater(cx, cy - 38, 'SHIELD WALL', '#ffd98a', 17);
  sfx.heal();
  state.phase = 'anim';
  refreshHighlights();
  queueWait(0.6, endTurn);
}

function runEnemyTurn(unit) {
  if (!unit.alive || state.screen !== 'battle') return;
  const plan = planAiTurn(state, unit);
  const dest = plan.path[plan.path.length - 1];
  unit.x = dest[0];
  unit.y = dest[1];
  movedTiles = plan.movedTiles;
  moveUnitAlong(unit, plan.path, () => {
    if (plan.target && plan.target.alive) {
      strike(unit, plan.target, null);
    } else {
      pushLog(state, unit.name + ' advances.');
      queueWait(0.25, endTurn);
    }
  });
}

// ---------- animation queue & effects ----------

function queueAnim(dur, tick, done) {
  animQueue.push({ dur, tick, done });
}

function queueWait(dur, done) {
  animQueue.push({ dur, tick: null, done });
}

function stepAnimations(dt) {
  if (animQueue.length === 0) return;
  const current = animQueue[0];
  animTime += dt;
  const k = Math.min(1, animTime / current.dur);
  if (current.tick) current.tick(k);
  if (k >= 1) {
    animQueue.shift();
    animTime = 0;
    if (current.done) current.done();
  }
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    ui.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 40,
      r: 1.6 + Math.random() * 2.6, color, life: 0.7 + Math.random() * 0.5,
    });
  }
}

function addFloater(x, y, text, color, size) {
  ui.floaters.push({ x, y, text, color, size, life: 1.25 });
}

function stepEffects(dt) {
  for (const p of ui.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  ui.particles = ui.particles.filter(p => p.life > 0);
  for (const f of ui.floaters) {
    f.y -= 30 * dt;
    f.life -= dt * 0.75;
  }
  ui.floaters = ui.floaters.filter(f => f.life > 0);
  ui.shake = Math.max(0, ui.shake - dt * 26);
  for (const u of state.units) u.flash = Math.max(0, u.flash - dt * 1.6);
}

// ---------- input ----------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW_W / rect.width,
    y: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}

function tileAtPoint(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE);
  const y = Math.floor((p.y - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

function updateHover() {
  ui.pathPreview = null;
  ui.forecast = null;
  ui.novaPreview = null;
  const unit = activeUnit(state);
  if (state.screen !== 'battle' || !unit) return;
  const hovered = unitAt(state, ui.cursor.x, ui.cursor.y);
  ui.cardUnit = hovered || unit;
  if (unit.side !== 'player' || state.phase === 'anim') return;

  if (ui.abilityMode === 'nova' && ui.abilityTiles) {
    const ok = ui.abilityTiles.some(t => t.x === ui.cursor.x && t.y === ui.cursor.y);
    if (ok) {
      const { x, y } = ui.cursor;
      ui.novaPreview = [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
        .filter(([tx, ty]) => tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H);
      const victims = living(state, 'enemy').filter(u =>
        ui.novaPreview.some(([tx, ty]) => tx === u.x && ty === u.y));
      ui.forecastHint = victims.length
        ? 'Ember Nova would scorch ' + victims.map(v => v.name).join(', ') + '. Click to unleash.'
        : 'Ember Nova: click a highlighted tile to blast it and its neighbours.';
    }
    return;
  }
  ui.forecastHint = null;
  const canForecast = hovered && hovered.side === 'enemy' &&
    inRangeOf(state, unit, hovered.x, hovered.y) &&
    (!ui.abilityMode || ui.abilityMode === 'attack');
  if (canForecast) {
    const ability = ui.abilityMode === 'attack' ? classOf(unit).ability : null;
    ui.forecast = Object.assign(
      { attacker: unit, defender: hovered },
      forecast(state, unit, hovered, { ability, movedTiles }));
  }
  if (state.phase === 'move' && ui.reach) {
    const entry = ui.reach.get(ui.cursor.x + ',' + ui.cursor.y);
    if (entry && entry.path.length > 1) ui.pathPreview = entry.path;
  }
}

function clickTile(tx, ty) {
  const unit = activeUnit(state);
  if (state.screen !== 'battle' || !unit || unit.side !== 'player' || state.phase === 'anim') return;
  const clicked = unitAt(state, tx, ty);

  if (ui.abilityMode === 'nova') {
    if (ui.abilityTiles && ui.abilityTiles.some(t => t.x === tx && t.y === ty)) {
      useAbilityOnTile(unit, tx, ty);
    }
    return;
  }
  if (ui.abilityMode === 'heal') {
    if (clicked && clicked.side === 'player' &&
        manhattan(unit.x, unit.y, tx, ty) <= classOf(unit).ability.range[1]) {
      useHeal(unit, clicked);
    }
    return;
  }
  if (clicked && clicked.side === 'enemy' && inRangeOf(state, unit, tx, ty)) {
    const ability = ui.abilityMode === 'attack' ? classOf(unit).ability : null;
    if (ability) unit.cd = ability.cd;
    ui.abilityMode = null;
    strike(unit, clicked, ability);
    return;
  }
  if (state.phase === 'move' && ui.reach) {
    const entry = ui.reach.get(tx + ',' + ty);
    if (entry) {
      preMove = { x: unit.x, y: unit.y };
      movedTiles = entry.path.length - 1;
      unit.x = tx;
      unit.y = ty;
      ui.canUndo = movedTiles > 0;
      moveUnitAlong(unit, entry.path, () => {
        state.phase = 'action';
        ui.hint = unit.name + ': strike a red-ringed enemy, use an ability, or Wait.';
        refreshHighlights();
        updateHover();
      });
      return;
    }
  }
  if (clicked) {
    ui.cardUnit = clicked;
    sfx.select();
  }
}

function pressButton(id) {
  const unit = activeUnit(state);
  if (id === 'help') ui.help = true;
  else if (id === 'closehelp') ui.help = false;
  else if (id === 'mute') {
    ui.muted = !ui.muted;
    setMuted(ui.muted);
  } else if (id === 'start') {
    state.screen = 'battle';
    showBanner(state.battleName);
    beginTurn(activeUnit(state));
  } else if (id === 'next') {
    startBattle(state, state.battleIdx + 1);
    endTurn.lastRound = 1;
    showBanner(state.battleName);
    beginTurn(activeUnit(state));
  } else if (id === 'restart') {
    const fresh = createCampaign(20261213);
    Object.assign(state, fresh);
    startBattle(state, 0);
    state.screen = 'title';
    ui.finalScore = null;
    ui.floaters = [];
    ui.particles = [];
    animQueue = [];
  } else if (id === 'wait' && unit && unit.side === 'player') {
    pushLog(state, unit.name + ' waits.');
    state.phase = 'anim';
    refreshHighlights();
    queueWait(0.2, endTurn);
  } else if (id === 'undo' && unit && preMove) {
    unit.x = preMove.x;
    unit.y = preMove.y;
    unit.drawX = preMove.x;
    unit.drawY = preMove.y;
    movedTiles = 0;
    ui.canUndo = false;
    state.phase = 'move';
    ui.abilityMode = null;
    refreshHighlights();
    updateHover();
  } else if (id === 'ability' && unit && unit.side === 'player' && unit.cd === 0) {
    const ability = classOf(unit).ability;
    if (ability.kind === 'self') useShieldWall(unit);
    else if (ability.kind === 'nova') {
      ui.abilityMode = ui.abilityMode === 'nova' ? null : 'nova';
      ui.hint = 'Ember Nova: click a highlighted tile.';
    } else if (ability.kind === 'heal') {
      ui.abilityMode = ui.abilityMode === 'heal' ? null : 'heal';
      ui.healMode = ui.abilityMode === 'heal';
      ui.hint = 'Mend: click a wounded ally.';
    } else {
      ui.abilityMode = ui.abilityMode === 'attack' ? null : 'attack';
      ui.hint = ability.name + ': click a red-ringed enemy.';
    }
    sfx.select();
    refreshHighlights();
    updateHover();
  }
}

canvas.addEventListener('mousemove', event => {
  ui.mouse = canvasPoint(event);
  const tile = tileAtPoint(ui.mouse);
  if (tile) {
    ui.cursor = tile;
    updateHover();
  }
});

canvas.addEventListener('click', event => {
  const p = canvasPoint(event);
  ui.mouse = p;
  for (const b of ui.buttons) {
    if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = tileAtPoint(p);
  if (tile) {
    ui.cursor = tile;
    clickTile(tile.x, tile.y);
    updateHover();
  }
});

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'h') { ui.help = !ui.help; return; }
  if (key === 'm') { pressButton('mute'); return; }
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) { pressButton('start'); return; }
  if (state.screen === 'summary' && (key === 'enter' || key === ' ')) { pressButton('next'); return; }
  if ((state.screen === 'victory' || state.screen === 'defeat') && key === 'enter') {
    pressButton('restart');
    return;
  }
  if (key === 'escape') {
    if (ui.help) ui.help = false;
    else if (ui.abilityMode) {
      ui.abilityMode = null;
      ui.healMode = false;
      refreshHighlights();
      updateHover();
    } else if (ui.canUndo) pressButton('undo');
    return;
  }
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[key]) {
    ui.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, ui.cursor.x + moves[key][0])),
      y: Math.max(0, Math.min(GRID_H - 1, ui.cursor.y + moves[key][1])),
    };
    updateHover();
  } else if (key === 'enter' || key === ' ') {
    clickTile(ui.cursor.x, ui.cursor.y);
    updateHover();
  } else if (key === 'e') {
    pressButton('wait');
  } else if (key === 'tab') {
    event.preventDefault();
    const upcoming = [];
    for (let i = 1; i <= state.order.length; i++) {
      const u = state.units.find(unit =>
        unit.id === state.order[(state.turnIdx + i) % state.order.length]);
      if (u && u.alive && u.side === 'player') upcoming.push(u);
    }
    if (upcoming.length) {
      ui.cursor = { x: upcoming[0].x, y: upcoming[0].y };
      updateHover();
    }
  }
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- boot & loop ----------

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  ui.frozen = true;
  stageShot(shot, state, ui, {
    beginTurn, refreshHighlights, updateHover, showBanner, addFloater, burst,
    tileCenter, setCursor: (x, y) => { ui.cursor = { x, y }; },
  });
}

let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, t - last);
  last = t;
  if (!ui.frozen) {
    clock += dt;
    stepAnimations(dt);
    stepEffects(dt);
  }
  drawScene(ctx, state, ui, ui.frozen ? 2.35 : clock);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
