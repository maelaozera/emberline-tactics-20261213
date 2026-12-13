// Emberline Tactics — static game data: terrain, unit classes and the three battle maps.
// Everything the rules and the renderer agree on lives here so both read the same numbers.

export const GRID_W = 12;
export const GRID_H = 9;

// Terrain table. `cost` is the movement points spent entering the tile (Infinity = impassable),
// `def` is added to a defender standing there, `avoid` is subtracted from an attacker's hit chance.
export const TERRAIN = {
  plain:  { name: 'Emberfield', cost: 1,        def: 0, avoid: 0,  glyph: '.' },
  forest: { name: 'Ashwood',    cost: 2,        def: 2, avoid: 15, glyph: 'F' },
  hill:   { name: 'Cinder Hill', cost: 2,       def: 1, avoid: 5,  glyph: 'H' },
  water:  { name: 'Siltmere',   cost: Infinity, def: 0, avoid: 0,  glyph: '~' },
  wall:   { name: 'Ruin Wall',  cost: Infinity, def: 0, avoid: 0,  glyph: '#' },
};

export const TERRAIN_BY_GLYPH = {};
for (const key of Object.keys(TERRAIN)) TERRAIN_BY_GLYPH[TERRAIN[key].glyph] = key;

// The five Emberwardens the player commands in every battle. `range` is [min, max] in Manhattan
// tiles; `ability` is the cooldown skill each class brings. Colours drive the procedural sprites.
export const PLAYER_CLASSES = {
  knight: {
    title: 'Knight', weapon: 'sword', color: '#e8b64c', trim: '#7a4d16', skin: '#e9b98d',
    hp: 39, atk: 12, def: 6, mov: 4, spd: 5, range: [1, 1],
    ability: { id: 'shieldwall', name: 'Shield Wall', cd: 3, kind: 'self',
      desc: '+4 DEF for 2 rounds and mend 5 HP.' },
    blurb: 'Armoured anchor of the line.',
  },
  lancer: {
    title: 'Lancer', weapon: 'lance', color: '#4cc3e8', trim: '#14506b', skin: '#c98a5e',
    hp: 31, atk: 13, def: 4, mov: 6, spd: 8, range: [1, 2],
    ability: { id: 'pierce', name: 'Piercing Lance', cd: 3, kind: 'attack', bonus: 6,
      desc: 'Strike for +6 damage, ignoring terrain cover.' },
    blurb: 'Charges farther, hits harder: +4 damage after moving 3+ tiles.',
  },
  archer: {
    title: 'Archer', weapon: 'bow', color: '#7ed957', trim: '#2c5e1e', skin: '#e9b98d',
    hp: 26, atk: 12, def: 3, mov: 5, spd: 9, range: [2, 3],
    ability: { id: 'deadeye', name: 'Deadeye Shot', cd: 3, kind: 'attack', bonus: 5, sure: true,
      desc: 'A shot that cannot miss, +5 damage.' },
    blurb: 'Long reach; +1 range and +2 damage from a hill.',
  },
  mage: {
    title: 'Mage', weapon: 'staff', color: '#c77dff', trim: '#4a1e7a', skin: '#f0c8a0',
    hp: 24, atk: 14, def: 2, mov: 4, spd: 6, range: [1, 2],
    ability: { id: 'nova', name: 'Ember Nova', cd: 3, kind: 'nova', range: [2, 3],
      desc: 'Blast a tile and its neighbours for 9 fire damage.' },
    blurb: 'Fragile, but fire ignores armour and cover.',
  },
  cleric: {
    title: 'Cleric', weapon: 'mace', color: '#f5f0e1', trim: '#b8860b', skin: '#8a5a3b',
    hp: 28, atk: 8, def: 3, mov: 5, spd: 7, range: [1, 2],
    ability: { id: 'mend', name: 'Mend', cd: 2, kind: 'heal', range: [1, 2], amount: 15,
      desc: 'Restore 15 HP to an ally in range.' },
    blurb: 'Keeps the Emberline burning — protect him.',
  },
};

// The Ashen host. `priority` is how eagerly the AI hunts soft targets (healers and archers first).
export const ENEMY_CLASSES = {
  brute: {
    title: 'Ash Brute', weapon: 'club', color: '#b0413e', trim: '#4a1512', skin: '#9c6b52',
    hp: 32, atk: 12, def: 4, mov: 4, spd: 4, range: [1, 1],
    blurb: 'Slow wall of burnt muscle.',
  },
  skirmisher: {
    title: 'Cinder Skirmisher', weapon: 'daggers', color: '#e07a3f', trim: '#5e2a10', skin: '#b07a52',
    hp: 22, atk: 10, def: 3, mov: 6, spd: 10, range: [1, 1],
    blurb: 'Fast knives that circle for the healer.',
  },
  hexer: {
    title: 'Ash Hexer', weapon: 'wand', color: '#8e44ad', trim: '#33124a', skin: '#c9a189',
    hp: 19, atk: 12, def: 2, mov: 4, spd: 6, range: [1, 2],
    blurb: 'Curse-fire that ignores cover.',
  },
  stalker: {
    title: 'Soot Stalker', weapon: 'bow', color: '#5d6d7e', trim: '#1c2733', skin: '#a9835f',
    hp: 20, atk: 10, def: 2, mov: 5, spd: 9, range: [2, 3],
    blurb: 'Arrows from the treeline.',
  },
  warlord: {
    title: 'The Cinder Warlord', weapon: 'greatsword', color: '#922b21', trim: '#2b0a08', skin: '#8a5a3b',
    hp: 46, atk: 15, def: 6, mov: 5, spd: 7, range: [1, 1],
    blurb: 'He burned the first Emberline. End him.',
  },
};

export const PARTY = [
  { cls: 'knight', name: 'Bram' },
  { cls: 'lancer', name: 'Sera' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage', name: 'Isolde' },
  { cls: 'cleric', name: 'Milo' },
];

// Three battles. Rows are 12 glyphs wide, 9 tall (see TERRAIN). `party` and `foes` are spawn
// tiles [x, y]; `scale` toughens enemy stats in later battles.
export const BATTLES = [
  {
    name: 'Battle I — The Ashwood Crossing',
    brief: 'Ashen raiders hold the crossing. Break them and keep the relic lit.',
    scale: 0,
    rows: [
      '....FF......',
      '..F....~~.F.',
      '....#..~~...',
      '.H..F..~~.F.',
      '....F.......',
      '..F....~~.H.',
      '....#..~~...',
      '.F.....~~.F.',
      '....FF......',
    ],
    party: [[1, 4], [1, 2], [0, 6], [0, 3], [0, 5]],
    foes: [
      ['brute', 9, 4], ['skirmisher', 9, 2], ['skirmisher', 9, 6],
      ['hexer', 10, 3], ['stalker', 10, 6], ['brute', 9, 7], ['skirmisher', 8, 4],
    ],
  },
  {
    name: 'Battle II — Ruins of the First Watch',
    brief: 'The old watchtower ruins funnel every road. Hold the centre, or be flanked.',
    scale: 1,
    rows: [
      '..F....F....',
      '....##......',
      '.H..##..F...',
      '...F....H...',
      '..F..##.....',
      '.....##..F..',
      '.F......H...',
      '....##......',
      '..F....F....',
    ],
    party: [[1, 4], [1, 1], [0, 7], [0, 3], [0, 5]],
    foes: [
      ['brute', 9, 4], ['brute', 8, 6], ['skirmisher', 8, 1], ['skirmisher', 7, 7],
      ['hexer', 10, 4], ['hexer', 10, 2], ['stalker', 10, 7],
    ],
  },
  {
    name: 'Battle III — The Cinder Warlord',
    brief: 'The Warlord himself bars the relic shrine. No one leaves until the line holds.',
    scale: 1,
    rows: [
      '...F....F...',
      '.H...~~.....',
      '.....~~..#..',
      '..F..~~.....',
      '..........F.',
      '.F...~~.....',
      '.....~~..H..',
      '..#..~~.....',
      '...F....F...',
    ],
    party: [[1, 4], [1, 2], [0, 6], [0, 3], [0, 5]],
    foes: [
      ['warlord', 10, 4], ['brute', 8, 3], ['brute', 8, 5], ['skirmisher', 7, 1],
      ['skirmisher', 7, 7], ['hexer', 10, 2], ['hexer', 10, 6], ['stalker', 11, 4],
    ],
  },
];

export function classOf(unit) {
  return unit.side === 'player' ? PLAYER_CLASSES[unit.cls] : ENEMY_CLASSES[unit.cls];
}
