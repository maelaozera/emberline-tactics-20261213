// Canvas renderer: the board with hand-drawn terrain, procedural unit sprites with a
// distinct silhouette per class, range overlays that keep the board readable, and the
// side panel (turn order, unit card, damage forecast, battle log, legend).

import { GRID_W, GRID_H, TERRAIN, classOf } from './data.js';
import { activeUnit, living } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 480;
export const TILE = 47;
export const BOARD_X = 10;
export const BOARD_Y = 50;
const PANEL_X = 588;
const PANEL_W = 682;

export function tileCenter(x, y) {
  return [BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + TILE / 2];
}

function hash(x, y, i) {
  let h = (x * 374761393 + y * 668265263 + i * 1274126177) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 600) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawScene(ctx, state, ui, t) {
  ui.buttons = [];
  drawBackdrop(ctx, t);
  drawTopBar(ctx, state, ui);
  drawBoard(ctx, state, ui, t);
  drawPanel(ctx, state, ui, t);
  drawEffects(ctx, ui);
  if (state.banner && t < state.bannerUntil) drawBanner(ctx, state.banner, t, state.bannerUntil);
  if (state.screen === 'title') drawTitle(ctx, state, ui, t);
  if (state.screen === 'summary') drawSummary(ctx, state, ui);
  if (state.screen === 'victory' || state.screen === 'defeat') drawEndScreen(ctx, state, ui);
  if (ui.help) drawHelp(ctx, ui);
}

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#1a1226');
  g.addColorStop(0.55, '#241631');
  g.addColorStop(1, '#120b1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 46; i++) {
    const ex = hash(i, 7, 1) * VIEW_W;
    const ey = VIEW_H - ((hash(i, 7, 2) * VIEW_H + t * (9 + hash(i, 7, 3) * 16)) % VIEW_H);
    ctx.fillStyle = 'rgba(255,' + (140 + Math.floor(hash(i, 7, 4) * 80)) + ',60,' +
      (0.12 + hash(i, 7, 5) * 0.3) + ')';
    ctx.beginPath();
    ctx.arc(ex, ey, 1 + hash(i, 7, 6) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopBar(ctx, state, ui) {
  ctx.fillStyle = 'rgba(10,6,18,0.72)';
  ctx.fillRect(0, 0, VIEW_W, 42);
  ctx.fillStyle = '#e8b64c';
  ctx.fillRect(0, 42, VIEW_W, 2);
  text(ctx, 'EMBERLINE TACTICS', 14, 21, 19, '#ffd98a', 'left', 800);
  const foes = living(state, 'enemy').length;
  const info = state.battleName + '   •   Round ' + state.round +
    '   •   Ashen remaining: ' + foes;
  text(ctx, info, 300, 21, 14, '#e8e0f0', 'left', 600);
  addButton(ctx, ui, 'help', 1136, 7, 62, 28, 'Help (H)', true);
  addButton(ctx, ui, 'mute', 1206, 7, 62, 28, ui.muted ? 'Unmute' : 'Mute', true);
}

function addButton(ctx, ui, id, x, y, w, h, label, enabled, accent) {
  ui.buttons.push({ id, x, y, w, h, enabled: !!enabled });
  const hover = ui.mouse && ui.mouse.x >= x && ui.mouse.x <= x + w &&
    ui.mouse.y >= y && ui.mouse.y <= y + h;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fillStyle = !enabled ? 'rgba(70,60,90,0.55)'
    : accent ? (hover ? '#c97e1e' : '#a8660f')
    : (hover ? '#4a3870' : '#372a56');
  ctx.fill();
  ctx.strokeStyle = enabled ? '#e8b64c' : '#5a4d78';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 12.5, enabled ? '#fff6e0' : '#9a8fb5', 'center', 700);
}

// ---------- board ----------

function drawBoard(ctx, state, ui, t) {
  ctx.save();
  if (ui.shake > 0) {
    ctx.translate((hash(Math.floor(t * 40), 1, 1) - 0.5) * ui.shake,
      (hash(Math.floor(t * 40), 2, 2) - 0.5) * ui.shake);
  }
  roundRect(ctx, BOARD_X - 4, BOARD_Y - 4, GRID_W * TILE + 8, GRID_H * TILE + 8, 8);
  ctx.fillStyle = '#0d0817';
  ctx.fill();
  ctx.strokeStyle = '#8a6a2a';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTile(ctx, state.tiles[y][x], x, y, t);
  }
  drawHighlights(ctx, state, ui, t);

  const sorted = state.units.filter(u => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) drawUnit(ctx, state, unit, ui, t);

  if (ui.cursor && state.screen === 'battle') {
    const [cx, cy] = [BOARD_X + ui.cursor.x * TILE, BOARD_Y + ui.cursor.y * TILE];
    ctx.strokeStyle = 'rgba(255,240,200,0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1.5, cy + 1.5, TILE - 3, TILE - 3);
  }
  ctx.restore();
}

function drawTile(ctx, kind, x, y, t) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const checker = (x + y) % 2 === 0;
  if (kind === 'plain') {
    ctx.fillStyle = checker ? '#5d7a3a' : '#557136';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(140,180,90,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const gx = px + 5 + hash(x, y, i) * (TILE - 10);
      const gy = py + 8 + hash(x, y, i + 9) * (TILE - 14);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 5);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 4, gy - 6);
      ctx.stroke();
    }
    if (hash(x, y, 21) > 0.72) {
      ctx.fillStyle = '#e8c85a';
      ctx.beginPath();
      ctx.arc(px + 10 + hash(x, y, 22) * 26, py + 10 + hash(x, y, 23) * 26, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'forest') {
    ctx.fillStyle = checker ? '#3d5c2e' : '#37542a';
    ctx.fillRect(px, py, TILE, TILE);
    const trees = [[13, 30, 15], [30, 24, 18], [22, 38, 13]];
    for (const [tx, ty, s] of trees) {
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(px + tx - 2, py + ty - 2, 4, 7);
      ctx.fillStyle = '#24401c';
      ctx.beginPath();
      ctx.moveTo(px + tx, py + ty - s - 8);
      ctx.lineTo(px + tx - s * 0.62, py + ty);
      ctx.lineTo(px + tx + s * 0.62, py + ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2f5524';
      ctx.beginPath();
      ctx.moveTo(px + tx, py + ty - s - 8);
      ctx.lineTo(px + tx - s * 0.4, py + ty - s * 0.34);
      ctx.lineTo(px + tx + s * 0.4, py + ty - s * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'hill') {
    ctx.fillStyle = checker ? '#8a744a' : '#7f6a42';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(60,44,20,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE * 0.78, 7 + i * 7, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b5836';
    ctx.beginPath();
    ctx.arc(px + 12 + hash(x, y, 3) * 8, py + 34, 3.4, 0, Math.PI * 2);
    ctx.arc(px + 32, py + 30 + hash(x, y, 4) * 6, 2.6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '▲', px + TILE - 9, py + 9, 10, 'rgba(255,230,170,0.9)', 'center', 800);
  } else if (kind === 'water') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#2a6a9e');
    g.addColorStop(1, '#1d4e78');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(170,220,255,0.65)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = py + 10 + i * 13;
      const off = Math.sin(t * 2 + x * 1.3 + i * 2.1) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 6 + off, wy);
      ctx.quadraticCurveTo(px + 15 + off, wy - 3.4, px + 24 + off, wy);
      ctx.quadraticCurveTo(px + 33 + off, wy + 3.4, px + 41 + off, wy);
      ctx.stroke();
    }
  } else if (kind === 'wall') {
    ctx.fillStyle = '#4c4653';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#5d5666';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 12);
    ctx.strokeStyle = 'rgba(20,16,28,0.8)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 3; r++) {
      const ry = py + 6 + r * 14;
      ctx.beginPath();
      ctx.moveTo(px + 2, ry + 11);
      ctx.lineTo(px + TILE - 2, ry + 11);
      ctx.stroke();
      const joints = r % 2 === 0 ? [14, 30] : [8, 23, 38];
      for (const jx of joints) {
        ctx.beginPath();
        ctx.moveTo(px + jx, ry);
        ctx.lineTo(px + jx, ry + 11);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,180,90,0.25)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 3);
  }
  ctx.strokeStyle = 'rgba(12,8,20,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function tileWash(ctx, x, y, fill, stroke) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  ctx.fillStyle = fill;
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
}

function drawHighlights(ctx, state, ui, t) {
  if (state.screen !== 'battle') return;
  const pulse = 0.16 + Math.sin(t * 4) * 0.05;
  if (ui.reach && state.phase === 'move') {
    for (const tile of ui.reach.values()) {
      tileWash(ctx, tile.x, tile.y, 'rgba(70,150,255,' + pulse + ')', 'rgba(120,190,255,0.55)');
    }
  }
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.fillStyle = '#ffe9a8';
    for (const [x, y] of ui.pathPreview.slice(1)) {
      const [cx, cy] = tileCenter(x, y);
      ctx.beginPath();
      ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ui.rangeTiles) {
    for (const tile of ui.rangeTiles) {
      tileWash(ctx, tile.x, tile.y, 'rgba(255,70,50,0.20)', 'rgba(255,110,90,0.6)');
    }
  }
  if (ui.abilityTiles) {
    for (const tile of ui.abilityTiles) {
      tileWash(ctx, tile.x, tile.y, 'rgba(255,150,40,0.24)', 'rgba(255,190,90,0.75)');
    }
  }
  if (ui.novaPreview) {
    for (const [x, y] of ui.novaPreview) {
      tileWash(ctx, x, y, 'rgba(255,90,30,0.42)', '#ffb35c');
    }
  }
  if (ui.targetIds) {
    for (const id of ui.targetIds) {
      const u = state.units.find(unit => unit.id === id);
      if (!u || !u.alive) continue;
      const [cx, cy] = tileCenter(u.x, u.y);
      ctx.strokeStyle = ui.healMode ? '#7dff9a' : '#ff5347';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      const a = t * 3;
      for (let i = 0; i < 4; i++) {
        const ang = a + i * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * TILE * 0.52, cy + Math.sin(ang) * TILE * 0.52);
        ctx.lineTo(cx + Math.cos(ang) * TILE * 0.4, cy + Math.sin(ang) * TILE * 0.4);
        ctx.stroke();
      }
    }
  }
}

// ---------- unit sprites ----------

function drawUnit(ctx, state, unit, ui, t) {
  const [cx, baseY] = tileCenter(unit.drawX, unit.drawY);
  const cy = baseY + 4;
  const active = activeUnit(state) === unit && state.screen === 'battle';
  const bob = active ? Math.sin(t * 5) * 1.6 : Math.sin(t * 2 + unit.id) * 0.7;

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 15, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = unit.side === 'player' ? '#ffd98a' : '#ff6b5e';
  ctx.lineWidth = active ? 3 : 1.8;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 15, 16.5, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (active) {
    ctx.fillStyle = '#ffd98a';
    const ay = cy - 40 + Math.sin(t * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(cx - 6, ay);
    ctx.lineTo(cx + 6, ay);
    ctx.lineTo(cx, ay + 8);
    ctx.closePath();
    ctx.fill();
  }

  drawSprite(ctx, unit, cx, cy + bob, 1, t);

  if (unit.flash > 0) {
    ctx.fillStyle = 'rgba(255,80,60,' + Math.min(0.55, unit.flash) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 17, 0, Math.PI * 2);
    ctx.fill();
  }

  // HP bar with numbers, class badge, status pips.
  const bw = 38;
  const bx = cx - bw / 2;
  const by = cy + 19;
  ctx.fillStyle = 'rgba(8,5,14,0.85)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 9);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57d957' : frac > 0.25 ? '#e8c33c' : '#e84c3c';
  ctx.fillRect(bx, by, bw * frac, 7);
  text(ctx, unit.hp + '/' + unit.maxHp, cx, by + 3.5, 8.5, '#ffffff', 'center', 800);

  const info = classOf(unit);
  ctx.fillStyle = info.color;
  ctx.beginPath();
  ctx.arc(cx - 16, cy - 22, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,6,18,0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, info.title.replace(/^(Ash |Cinder |Soot |The )/, '')[0], cx - 16, cy - 21.5, 9,
    '#17102a', 'center', 900);
  if (unit.buffDef > 0) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 28);
    ctx.lineTo(cx + 22, cy - 28);
    ctx.lineTo(cx + 22, cy - 20);
    ctx.quadraticCurveTo(cx + 17, cy - 15, cx + 12, cy - 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,6,18,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (unit.side === 'player' && unit.cd > 0) {
    text(ctx, '◷' + unit.cd, cx + 17, cy - 22, 10, '#ffd98a', 'center', 800);
  }
}

/** Procedural chibi sprite; silhouette and weapon differ per class. */
export function drawSprite(ctx, unit, cx, cy, scale, t) {
  const info = classOf(unit);
  const s = scale * (unit.cls === 'warlord' ? 1.22 : unit.cls === 'brute' ? 1.12 : 1);
  const f = unit.face;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s * f, s);

  // Cloak / body.
  ctx.fillStyle = info.color;
  ctx.beginPath();
  ctx.moveTo(-10, 14);
  ctx.quadraticCurveTo(-12, -6, -6, -13);
  ctx.lineTo(6, -13);
  ctx.quadraticCurveTo(12, -6, 10, 14);
  ctx.quadraticCurveTo(0, 17, -10, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = info.trim;
  ctx.fillRect(-8, 3, 16, 3.4);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-6, -12, 3.4, 24);

  // Head.
  ctx.fillStyle = info.skin;
  ctx.beginPath();
  ctx.arc(0, -19, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#221733';
  ctx.beginPath();
  ctx.arc(2.6, -19.5, 1.25, 0, Math.PI * 2);
  ctx.fill();

  const w = info.weapon;
  ctx.lineCap = 'round';
  if (unit.cls === 'knight') {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(0, -20.5, 8.4, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-8.4, -21, 16.8, 3);
    ctx.fillStyle = '#e84c3c';
    ctx.beginPath();
    ctx.moveTo(-2, -29);
    ctx.quadraticCurveTo(7, -31, 9, -25);
    ctx.quadraticCurveTo(3, -26, -2, -25);
    ctx.closePath();
    ctx.fill();
    // Shield.
    ctx.fillStyle = '#8a93a5';
    ctx.beginPath();
    ctx.moveTo(-15, -12);
    ctx.lineTo(-6, -12);
    ctx.lineTo(-6, 2);
    ctx.quadraticCurveTo(-10.5, 9, -15, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, '✦', -10.5, -5, 10, '#ffd98a', 'center', 800);
    drawBlade(ctx, 12, -8, 26, -24, '#e8ecf2');
  } else if (unit.cls === 'lancer') {
    ctx.fillStyle = info.trim;
    ctx.beginPath();
    ctx.arc(0, -21, 8.2, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(3.4, -24);
    ctx.lineTo(-3.4, -24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a9743c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, 12);
    ctx.lineTo(19, -30);
    ctx.stroke();
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.moveTo(19, -30);
    ctx.lineTo(24, -38);
    ctx.lineTo(14.5, -33);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4cc3e8';
    ctx.beginPath();
    ctx.moveTo(16, -27);
    ctx.lineTo(24, -22);
    ctx.lineTo(15, -20);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'archer' || unit.cls === 'stalker') {
    ctx.fillStyle = info.trim;
    ctx.beginPath();
    ctx.arc(0, -20, 8.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(7, -14);
    ctx.lineTo(-7, -14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a4d16';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(13, -10, 15, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    const bx = 13 + Math.cos(Math.PI * 0.42) * 15;
    ctx.beginPath();
    ctx.moveTo(bx, -10 - Math.sin(Math.PI * 0.42) * 15);
    ctx.lineTo(bx, -10 + Math.sin(Math.PI * 0.42) * 15);
    ctx.stroke();
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(24, -10);
    ctx.stroke();
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.moveTo(24, -10);
    ctx.lineTo(19, -12.6);
    ctx.lineTo(19, -7.4);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.fillStyle = info.trim;
    ctx.beginPath();
    ctx.moveTo(-9, -23);
    ctx.lineTo(2, -40);
    ctx.lineTo(9, -23);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-11, -24.5, 22, 3.4);
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(13, 13);
    ctx.lineTo(16, -26);
    ctx.stroke();
    const glow = 0.65 + Math.sin(t * 4 + unit.id) * 0.3;
    ctx.fillStyle = unit.cls === 'mage' ? 'rgba(255,150,50,' + glow + ')' : 'rgba(190,110,255,' + glow + ')';
    ctx.beginPath();
    ctx.arc(16.5, -30, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(16.5, -30, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.fillStyle = '#f5f0e1';
    ctx.beginPath();
    ctx.arc(0, -20, 9, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(8, -12);
    ctx.lineTo(-8, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#8a6a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(11, 8);
    ctx.lineTo(15, -16);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(13.4, -24, 3.4, 11);
    ctx.fillRect(9.6, -20.4, 11, 3.4);
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = '#3a2a28';
    ctx.beginPath();
    ctx.arc(0, -21, 8.6, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8dcc8';
    ctx.beginPath();
    ctx.moveTo(-8, -22);
    ctx.lineTo(-13, -29);
    ctx.lineTo(-5.4, -26);
    ctx.closePath();
    ctx.moveTo(8, -22);
    ctx.lineTo(13, -29);
    ctx.lineTo(5.4, -26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(11, 4);
    ctx.lineTo(20, -18);
    ctx.stroke();
    ctx.fillStyle = '#7a5a38';
    ctx.beginPath();
    ctx.arc(21, -21, 6.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'skirmisher') {
    ctx.fillStyle = info.trim;
    ctx.fillRect(-8, -26, 16, 5);
    ctx.fillStyle = '#e07a3f';
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(-16, -14);
    ctx.lineTo(-7, -18);
    ctx.closePath();
    ctx.fill();
    drawBlade(ctx, 10, -4, 20, -14, '#dfe6ee');
    drawBlade(ctx, -10, -2, -19, -11, '#dfe6ee');
  } else if (unit.cls === 'warlord') {
    ctx.fillStyle = '#2b0a08';
    ctx.beginPath();
    ctx.arc(0, -20.5, 8.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(-16, -36);
    ctx.lineTo(-4.6, -28);
    ctx.closePath();
    ctx.moveTo(8, -24);
    ctx.lineTo(16, -36);
    ctx.lineTo(4.6, -28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff6b35';
    ctx.beginPath();
    ctx.arc(3, -19.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    drawBlade(ctx, 12, -4, 27, -30, '#aab3c2');
    ctx.fillStyle = '#922b21';
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-18, 14);
    ctx.lineTo(-9, 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawBlade(ctx, x1, y1, x2, y2, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = '#8a6a2a';
  ctx.lineWidth = 2.6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1 + px * 4.4, y1 + py * 4.4);
  ctx.lineTo(x1 - px * 4.4, y1 - py * 4.4);
  ctx.stroke();
}

// ---------- side panel ----------

function panelBox(ctx, x, y, w, h, title) {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(22,15,38,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) text(ctx, title, x + 10, y + 11, 10.5, '#c9a86a', 'left', 800);
}

function drawPanel(ctx, state, ui, t) {
  drawTurnOrder(ctx, state, ui, t);
  drawUnitCard(ctx, state, ui, t);
  drawForecast(ctx, state, ui);
  drawLog(ctx, state);
  drawLegend(ctx, state, ui);
}

function drawTurnOrder(ctx, state, ui, t) {
  const y = 50;
  panelBox(ctx, PANEL_X, y, PANEL_W, 76, 'TURN ORDER — initiative by speed');
  const order = [];
  for (let i = 0; i < state.order.length; i++) {
    const u = state.units.find(unit => unit.id === state.order[(state.turnIdx + i) % state.order.length]);
    if (u && u.alive) order.push(u);
  }
  const shown = order.slice(0, 12);
  shown.forEach((u, i) => {
    const cx = PANEL_X + 8 + i * 56;
    const cy = y + 22;
    const isActive = i === 0;
    roundRect(ctx, cx, cy, 52, 48, 6);
    ctx.fillStyle = isActive ? 'rgba(232,182,76,0.28)' : 'rgba(52,40,84,0.75)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd98a' : u.side === 'player' ? '#6a8f5a' : '#8f4a44';
    ctx.lineWidth = isActive ? 2.2 : 1.2;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, 52, 34);
    ctx.clip();
    drawSprite(ctx, u, cx + 26, cy + 26, 0.62, t);
    ctx.restore();
    text(ctx, u.name.slice(0, 8), cx + 26, cy + 40, 8.6, '#f2ead8', 'center', 700);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx + 4, cy + 44.5, 44, 3);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#57d957' : '#e84c3c';
    ctx.fillRect(cx + 4, cy + 44.5, 44 * Math.max(0, u.hp / u.maxHp), 3);
    if (isActive) text(ctx, '▼', cx + 26, cy - 4, 10, '#ffd98a', 'center', 900);
  });
  if (order.length > shown.length) {
    text(ctx, '+' + (order.length - shown.length), PANEL_X + PANEL_W - 16, y + 46, 11, '#c9bce0', 'center', 700);
  }
}

function drawUnitCard(ctx, state, ui, t) {
  const y = 132;
  panelBox(ctx, PANEL_X, y, PANEL_W, 104, null);
  const unit = ui.cardUnit || activeUnit(state);
  if (!unit) return;
  const info = classOf(unit);
  roundRect(ctx, PANEL_X + 10, y + 10, 84, 84, 8);
  const g = ctx.createLinearGradient(0, y, 0, y + 104);
  g.addColorStop(0, '#3a2a5e');
  g.addColorStop(1, '#1d1433');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#ffd98a' : '#ff6b5e';
  ctx.stroke();
  drawSprite(ctx, unit, PANEL_X + 52, y + 58, 1.35, t);

  const tx = PANEL_X + 106;
  const terrain = TERRAIN[state.tiles[unit.y][unit.x]];
  text(ctx, unit.name === info.title ? info.title : unit.name + ' — ' + info.title,
    tx, y + 17, 17, '#fff6e0', 'left', 800);
  text(ctx, (unit.side === 'player' ? 'Emberwarden' : 'Ashen host') + ' • on ' + terrain.name +
    (terrain.def ? ' (+' + terrain.def + ' DEF, ' + terrain.avoid + '% avoid)' : ''),
    tx, y + 36, 11.5, '#c9bce0', 'left', 600);
  const stats = 'HP ' + unit.hp + '/' + unit.maxHp + '    ATK ' + unit.atk +
    '    DEF ' + (unit.def + (unit.buffDef || 0)) + '    MOV ' + unit.mov +
    '    RNG ' + unit.range[0] + '–' + unit.range[1] + '    SPD ' + unit.spd;
  text(ctx, stats, tx, y + 55, 13.5, '#ffe9a8', 'left', 700);
  text(ctx, info.blurb, tx, y + 73, 11.5, '#a99cc4', 'left', 500);

  const mine = unit.side === 'player' && activeUnit(state) === unit && state.screen === 'battle';
  if (info.ability) {
    const ready = mine && unit.cd === 0 && state.phase !== 'anim';
    const label = info.ability.name + (unit.cd > 0 ? ' (cd ' + unit.cd + ')' : '');
    addButton(ctx, ui, 'ability', tx, y + 82, 196, 18, '✦ ' + label, ready, ui.abilityMode);
    text(ctx, info.ability.desc, tx + 206, y + 91, 10.5, '#a99cc4', 'left', 500);
  }
  if (mine && state.phase !== 'anim') {
    addButton(ctx, ui, 'wait', PANEL_X + PANEL_W - 176, y + 10, 78, 26, 'Wait (E)', true);
    addButton(ctx, ui, 'undo', PANEL_X + PANEL_W - 90, y + 10, 78, 26, 'Undo', !!ui.canUndo);
  }
  if (ui.hint) text(ctx, ui.hint, PANEL_X + PANEL_W - 12, y + 91, 11, '#ffd98a', 'right', 700);
}

function drawForecast(ctx, state, ui) {
  const y = 242;
  panelBox(ctx, PANEL_X, y, PANEL_W, 62, 'COMBAT FORECAST');
  const fc = ui.forecast;
  if (!fc) {
    text(ctx, ui.forecastHint || 'Hover an enemy in range to preview damage, hit chance and the counterattack.',
      PANEL_X + 12, y + 38, 12, '#a99cc4', 'left', 500);
    return;
  }
  const a = fc.attacker;
  const d = fc.defender;
  const line = a.name + ' → ' + d.name + ':   ' + fc.dmg + ' dmg   •   ' + fc.hit +
    '% hit   •   ' + fc.crit + '% crit' + (fc.lethal ? '   •   ☠ LETHAL' : '');
  text(ctx, line, PANEL_X + 12, y + 32, 15, fc.lethal ? '#ff9a8a' : '#fff6e0', 'left', 800);
  const counter = fc.counter
    ? 'Counter: ' + fc.counter.dmg + ' dmg at ' + fc.counter.hit + '% — ' +
      d.name + ' answers if it survives in range.'
    : 'No counterattack: ' + d.name + ' cannot reach back from there.';
  text(ctx, counter, PANEL_X + 12, y + 51, 12, '#c9bce0', 'left', 600);
}

function drawLog(ctx, state) {
  const y = 310;
  panelBox(ctx, PANEL_X, y, PANEL_W, 82, 'BATTLE LOG');
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line, PANEL_X + 12, y + 28 + i * 14.5, 11.5,
      i === lines.length - 1 ? '#f2ead8' : '#9a8fb5', 'left', 500);
  });
}

function drawLegend(ctx, state, ui) {
  const y = 398;
  panelBox(ctx, PANEL_X, y, PANEL_W, 74, 'TERRAIN & CONTROLS');
  const items = [
    ['#557136', 'Field'], ['#2f5524', 'Ashwood +2 DEF, move 2'],
    ['#8a744a', 'Hill +1 DEF, archer +range'], ['#2a6a9e', 'Water — blocked'],
    ['#5d5666', 'Ruin — blocked'],
  ];
  let lx = PANEL_X + 12;
  for (const [color, label] of items) {
    ctx.fillStyle = color;
    ctx.fillRect(lx, y + 24, 13, 13);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(lx + 0.5, y + 24.5, 12, 12);
    text(ctx, label, lx + 17, y + 31, 10.5, '#d8cfe8', 'left', 600);
    lx += 24 + label.length * 5.6;
  }
  text(ctx, 'Mouse: blue tile = move, red-ringed enemy = strike, hover = forecast.  ' +
    'Keys: WASD cursor • Enter confirm • Tab next • E wait • Esc undo • H help',
    PANEL_X + 12, y + 54, 10.8, '#a99cc4', 'left', 500);
}

// ---------- effects & overlays ----------

function drawEffects(ctx, ui) {
  for (const p of ui.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of ui.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = '900 ' + f.size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,5,18,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, banner, t, until) {
  const remain = until - t;
  const alpha = Math.min(1, remain / 0.35);
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, BOARD_X + 70, BOARD_Y + 128, GRID_W * TILE - 140, 52, 10);
  ctx.fillStyle = 'rgba(16,9,30,0.88)';
  ctx.fill();
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, banner, BOARD_X + GRID_W * TILE / 2, BOARD_Y + 155, 24, '#ffd98a', 'center', 900);
  ctx.restore();
}

function overlayShade(ctx) {
  ctx.fillStyle = 'rgba(8,4,16,0.62)';
  ctx.fillRect(0, 42, VIEW_W, VIEW_H - 42);
  roundRect(ctx, 178, 62, 924, 396, 14);
  ctx.fillStyle = 'rgba(18,11,34,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitle(ctx, state, ui, t) {
  overlayShade(ctx);
  const cx = VIEW_W / 2;
  text(ctx, 'EMBERLINE TACTICS', cx, 118, 54, '#ffd98a', 'center', 900);
  text(ctx, 'Five Emberwardens. Three battles. One relic that must not go dark.',
    cx, 152, 16, '#f2ead8', 'center', 600);
  const lines = [
    'Command Bram, Sera, Wren, Isolde and Milo in initiative order against the Ashen host.',
    'Blue tiles are where the active warden can move; red rings are who they can strike.',
    'Forests grant cover, hills extend an archer, and every forecast shows the counterattack.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 186 + i * 22, 14, '#d8cfe8', 'center', 500));
  const party = state.units.filter(u => u.side === 'player');
  party.forEach((u, i) => {
    const px = cx - 220 + i * 110;
    drawSprite(ctx, u, px, 292 + Math.sin(t * 2.4 + i) * 2, 1.25, t);
    text(ctx, u.name, px, 326, 13, '#fff6e0', 'center', 800);
    text(ctx, classOf(u).title, px, 343, 11, '#c9bce0', 'center', 600);
  });
  addButton(ctx, ui, 'start', cx - 130, 372, 260, 44, '▶  Begin Battle I', true, true);
  text(ctx, 'Mouse + keyboard • H for help • sound on first click', cx, 438, 12, '#a99cc4', 'center', 500);
}

function drawSummary(ctx, state, ui) {
  overlayShade(ctx);
  const cx = VIEW_W / 2;
  text(ctx, 'VICTORY — ' + state.battleName.split('—')[1].trim(), cx, 140, 36, '#ffd98a', 'center', 900);
  const survivors = living(state, 'player');
  text(ctx, survivors.length + ' of 5 wardens still stand. They rest and recover before the next battle.',
    cx, 182, 15, '#f2ead8', 'center', 600);
  survivors.forEach((u, i) => {
    const px = cx - (survivors.length - 1) * 62 + i * 124;
    drawSprite(ctx, u, px, 248, 1.3, 0);
    text(ctx, u.name + '  ' + u.hp + '/' + u.maxHp + ' HP', px, 284, 12.5, '#fff6e0', 'center', 700);
  });
  text(ctx, 'Rounds fought so far: ' + state.totalRounds + '   •   Ashen felled: ' + state.kills,
    cx, 322, 14, '#d8cfe8', 'center', 600);
  addButton(ctx, ui, 'next', cx - 150, 352, 300, 44,
    '▶  Onward to Battle ' + ['I', 'II', 'III'][state.battleIdx + 1], true, true);
}

function drawEndScreen(ctx, state, ui) {
  overlayShade(ctx);
  const cx = VIEW_W / 2;
  const won = state.screen === 'victory';
  text(ctx, won ? 'THE EMBERLINE HOLDS' : 'THE LINE HAS FALLEN', cx, 122, 44,
    won ? '#ffd98a' : '#ff9a8a', 'center', 900);
  text(ctx, won
    ? 'The Cinder Warlord is ash, and the relic burns on.'
    : 'The Ashen host overruns the shrine. The embers wait for another guard.',
    cx, 160, 16, '#f2ead8', 'center', 600);
  const score = ui.finalScore;
  if (score) {
    text(ctx, 'GRADE', cx - 150, 216, 13, '#c9a86a', 'center', 800);
    text(ctx, score.grade, cx - 150, 258, 64, '#ffd98a', 'center', 900);
    const rows = [
      ['Final score', score.points],
      ['Wardens standing', score.survivors + ' / 5'],
      ['Party HP remaining', score.hpLeft + ' / ' + score.hpMax],
      ['Rounds fought', state.totalRounds],
      ['Ashen felled', state.kills],
    ];
    rows.forEach(([label, value], i) => {
      text(ctx, label, cx - 40, 204 + i * 26, 14, '#c9bce0', 'left', 600);
      text(ctx, String(value), cx + 230, 204 + i * 26, 14, '#fff6e0', 'right', 800);
    });
  }
  addButton(ctx, ui, 'restart', cx - 130, 372, 260, 44, '↻  Play again', true, true);
}

function drawHelp(ctx, ui) {
  ctx.fillStyle = 'rgba(8,4,16,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 240;
  const y = 56;
  roundRect(ctx, x, y, 800, 372, 12);
  ctx.fillStyle = '#1d1433';
  ctx.fill();
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', x + 400, y + 34, 26, '#ffd98a', 'center', 900);
  const lines = [
    'Units act one at a time in the TURN ORDER (fastest first). Gold ring = acting now.',
    'On a warden’s turn: click a blue tile to move (forest/hill cost 2), then click a',
    'red-ringed enemy to strike — or strike first and stay put. Hover any enemy for the',
    'damage forecast, including the counterattack you would take.',
    '',
    'Abilities (✦ button, cooldown in rounds): Shield Wall, Piercing Lance, Deadeye,',
    'Ember Nova (splash), Mend. Lancer charges +4 damage after moving 3+ tiles;',
    'archers gain range and damage on hills; forests give +2 DEF and 15% avoid.',
    'Mage and hexer fire ignores cover. Win a battle by felling every Ashen unit;',
    'lose if all five wardens fall. Survive all three battles for a grade.',
    '',
    'Keys: WASD / arrows move the cursor, Enter/Space confirm, Tab jumps to the next',
    'warden, E waits, Esc cancels or undoes a move, H closes this help, M mutes.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 44, y + 76 + i * 21, 14, '#e8e0f0', 'left', 500));
  addButton(ctx, ui, 'closehelp', x + 320, y + 322, 160, 36, 'Close (H)', true, true);
}
