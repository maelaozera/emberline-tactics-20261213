// Screenshot scenes behind ?shot=title|move|nova|victory. Each stages a real game state
// (real units, terrain, highlights, forecast and effects through the normal render path)
// so the captured frame is exactly what playing the game looks like.

import { startBattle, initiativeOrder, campaignScore, pushLog } from './state.js';

function place(state, side, cls, x, y, hp) {
  const unit = state.units.find(u => u.side === side && u.cls === cls && !u.placed);
  unit.placed = true;
  unit.x = x;
  unit.y = y;
  unit.drawX = x;
  unit.drawY = y;
  if (hp != null) unit.hp = hp;
  return unit;
}

function makeActive(state, unit) {
  state.order = initiativeOrder(state);
  state.turnIdx = state.order.indexOf(unit.id);
  state.phase = 'move';
}

export function stageShot(name, state, ui, helpers) {
  if (name === 'move') return stageMove(state, ui, helpers);
  if (name === 'nova') return stageNova(state, ui, helpers);
  if (name === 'victory') return stageVictory(state, ui, helpers);
  // title: the opening battle behind the title overlay.
  state.screen = 'title';
  ui.cardUnit = state.units.find(u => u.cls === 'archer');
  ui.hint = 'Wren opens — fastest warden first.';
}

function stageMove(state, ui, helpers) {
  startBattle(state, 0);
  state.round = 3;
  place(state, 'player', 'knight', 5, 4, 26);
  const sera = place(state, 'player', 'lancer', 5, 3, 24);
  place(state, 'player', 'archer', 3, 6, 18);
  place(state, 'player', 'mage', 3, 2, 20);
  place(state, 'player', 'cleric', 2, 5, 21);
  place(state, 'enemy', 'brute', 8, 4, 21);
  place(state, 'enemy', 'skirmisher', 6, 4, 10);
  place(state, 'enemy', 'skirmisher', 6, 2, 13);
  place(state, 'enemy', 'skirmisher', 6, 6, 22);
  place(state, 'enemy', 'hexer', 9, 3, 19);
  place(state, 'enemy', 'stalker', 10, 6, 16);
  place(state, 'enemy', 'brute', 9, 7, 32);
  makeActive(state, sera);
  pushLog(state, 'Wren strikes Cinder Skirmisher for 8.');
  pushLog(state, 'Ash Hexer curses Bram for 5 — cover ignored.');
  pushLog(state, 'Milo mends Bram for 9 HP.');
  pushLog(state, '— Round 3 —');
  ui.hint = 'Sera: blue = move range, red ring = in lance range.';
  helpers.setCursor(6, 4);
  helpers.refreshHighlights();
  helpers.updateHover();
  const [cx, cy] = helpers.tileCenter(6, 2);
  helpers.addFloater(cx, cy - 38, '-8', '#ff9a8a', 18);
  helpers.burst(cx, cy - 8, '#ff7a5e', 12, 110);
}

function stageNova(state, ui, helpers) {
  startBattle(state, 1);
  state.round = 4;
  state.kills = 5;
  place(state, 'player', 'knight', 5, 3, 22);
  place(state, 'player', 'lancer', 4, 6, 19);
  place(state, 'player', 'archer', 3, 7, 15);
  const isolde = place(state, 'player', 'mage', 4, 4, 14);
  place(state, 'player', 'cleric', 2, 4, 24);
  place(state, 'enemy', 'brute', 7, 4, 18);
  place(state, 'enemy', 'skirmisher', 7, 3, 12);
  place(state, 'enemy', 'skirmisher', 7, 5, 17);
  place(state, 'enemy', 'hexer', 8, 4, 19);
  place(state, 'enemy', 'brute', 9, 6, 26);
  place(state, 'enemy', 'hexer', 10, 2, 13);
  place(state, 'enemy', 'stalker', 10, 7, 20);
  makeActive(state, isolde);
  pushLog(state, 'Bram raises Shield Wall (+4 DEF, +5 HP).');
  pushLog(state, 'Cinder Skirmisher strikes Isolde for 6.');
  pushLog(state, 'The Ashen cluster at the ruin gate —');
  ui.abilityMode = 'nova';
  ui.hint = 'Ember Nova: splash hits the tile and its neighbours.';
  helpers.setCursor(7, 4);
  helpers.refreshHighlights();
  helpers.updateHover();
  const [cx, cy] = helpers.tileCenter(7, 4);
  helpers.burst(cx, cy - 6, '#ff8c3c', 30, 150);
  helpers.addFloater(cx, cy - 42, 'EMBER NOVA', '#ffb35c', 20);
}

function stageVictory(state, ui, helpers) {
  startBattle(state, 2);
  state.round = 6;
  state.totalRounds = 14;
  state.kills = 24;
  place(state, 'player', 'knight', 8, 4, 24);
  place(state, 'player', 'lancer', 9, 3, 20);
  place(state, 'player', 'archer', 7, 6, 17);
  place(state, 'player', 'mage', 7, 2, 13);
  place(state, 'player', 'cleric', 6, 5, 22);
  for (const foe of state.units.filter(u => u.side === 'enemy')) {
    foe.alive = false;
    foe.hp = 0;
  }
  state.order = initiativeOrder(state);
  state.turnIdx = 0;
  pushLog(state, 'Sera strikes Cinder Warlord for 11 (critical!).');
  pushLog(state, 'Cinder Warlord has fallen.');
  pushLog(state, 'The Emberline holds!');
  state.screen = 'victory';
  ui.finalScore = campaignScore(state);
  ui.cardUnit = state.units.find(u => u.cls === 'knight');
  ui.hint = '';
}
