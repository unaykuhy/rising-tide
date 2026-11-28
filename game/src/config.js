// Rising Tide tuning: world size, block kinds, island layout, player body and tide timing.
// Final verified build: these are the only numbers the tide, the tower and the player balance use.
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const FOV = 70;

export const WORLD = { width: 56, height: 44, depth: 56 };

// Block kinds. Every one is an original name; nothing here comes from another game.
export const AIR = 0;
export const CORAL_SAND = 1;
export const PALMWOOD = 2;
export const REEF_ROCK = 3;
export const SHELLSTONE = 4;
export const TIDE_CRYSTAL = 5;
export const BEACON = 6;
export const FROND = 7;

export const BLOCKS = [
  { name: 'Air', color: 0x000000, solid: false },
  { name: 'Coral Sand', color: 0xe9c79a, solid: true, english: 'sand' },
  { name: 'Palmwood', color: 0x8a5a33, solid: true, english: 'wood' },
  { name: 'Reef Rock', color: 0x5d7f76, solid: true, english: 'rock' },
  { name: 'Shellstone', color: 0xdcd5c4, solid: true, english: 'shell' },
  { name: 'Tide Crystal', color: 0x59f0ff, solid: true, glow: true, english: 'crystal' },
  { name: 'Beacon', color: 0xffcc5a, solid: true, glow: true, english: 'beacon' },
  { name: 'Palm Frond', color: 0x3f9c62, solid: true, english: 'frond' },
];

// The player's build palette. The Beacon is the last, and only lights on top of a 20 high tower.
export const HOTBAR = [CORAL_SAND, PALMWOOD, REEF_ROCK, SHELLSTONE, BEACON];

export const PLAYER = {
  width: 0.6,
  height: 1.75,
  depth: 0.6,
  eye: 1.62,
  speed: 5.2,
  jump: 8.4,
  gravity: 24,
  swimSpeed: 3.6,
  swimUp: 3.0,
  swimDown: 3.4,
  swimSink: 0.8,
  step: 1.02,
  reach: 6.5,
  breath: 1.4,
};

// Five waves, one a minute, two blocks each. The surface starts at y=3 and ends at y=11.
export const TIDE = { waves: 5, interval: 60, rise: 2, start: 3 };

export const CRYSTALS_NEEDED = 3;
export const TOWER_HEIGHT = 20;

// Three inhabited islands at different heights, plus two small islets for the view.
// peak is the y of the summit block; the tide at 11 covers the two lower islands by the last wave.
export const ISLANDS = [
  { name: 'Home', cx: 17, cz: 20, r: 11, base: 2, peak: 9, palms: 3 },
  { name: 'Low', cx: 43, cz: 13, r: 9, base: 1, peak: 6, palms: 2 },
  { name: 'High', cx: 33, cz: 42, r: 11, base: 3, peak: 10, palms: 3 },
  { name: 'Islet', cx: 8, cz: 40, r: 4, base: 1, peak: 5, palms: 1 },
  { name: 'Islet', cx: 30, cz: 30, r: 3.2, base: 1, peak: 4, palms: 0 },
];

export const BEST_KEY = 'rising-tide-best';
