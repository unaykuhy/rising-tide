// RISING TIDE — the tuning table for one five-minute run.
// Every number the sea obeys lives here so the twist stays readable.

export const WORLD = {
  size: 112,          // blocks along x and z
  height: 48,         // build ceiling of the voxel volume
  seed: 7,            // fixed world seed; ?seed= changes it
};

export const SEA = {
  start: 4,           // water level (in blocks) when the run begins
  rise: 2,            // blocks added at each wave boundary
  waves: 5,           // waves in one run
  waveSeconds: 60,    // length of a single wave
  drownSeconds: 1.8,  // time with the head under before the run ends
};

export const PLAYER = {
  width: 0.62,
  height: 1.78,
  eye: 1.62,
  walk: 5.4,
  swim: 3.6,
  gravity: 26,
  swimGravity: 7,
  jump: 8.4,
  swimUp: 4.2,
  reach: 6.2,
  placeCooldown: 0.14,
};

export const ISLANDS = [
  { id: 'shallows', name: 'Shallows', x: 32, z: 82, radius: 16, top: 5,  tint: '#ead9a8' },
  { id: 'reefback', name: 'Reefback', x: 83, z: 64, radius: 13, top: 11, tint: '#d8cfae' },
  { id: 'crown',    name: 'Crown',    x: 56, z: 24, radius: 11, top: 16, tint: '#cfc9b4' },
];

// Six block kinds, all our own. The terrain generator paints with the first
// five; the sixth is the mast the player lights at the end.
export const BLOCKS = [
  null,
  { id: 1, key: 'sand',   name: 'Coral Sand', color: '#ead9a8', build: true },
  { id: 2, key: 'palm',   name: 'Palmwood',   color: '#8a5b3c', build: true },
  { id: 3, key: 'reef',   name: 'Reef Rock',  color: '#48655f', build: true },
  { id: 4, key: 'shell',  name: 'Shellstone', color: '#cfc9b4', build: true },
  { id: 5, key: 'crystal',name: 'Tide Crystal', color: '#5ff2df', glow: true },
  { id: 6, key: 'frond',  name: 'Palm Frond', color: '#3f8a4c' },
  { id: 7, key: 'beacon', name: 'Beacon',     color: '#ffd479', glow: true },
];

export const HOTBAR = [1, 2, 3, 4];

export const COLORS = {
  skyTop: [0.055, 0.31, 0.42],
  skyHorizon: [0.68, 0.88, 0.84],
  fog: [0.62, 0.83, 0.81],
  waterDeep: [0.02, 0.2, 0.29],
  waterShallow: [0.05, 0.46, 0.49],
  sun: [1.0, 0.95, 0.82],
};

export const TOWER_TARGET = 20;
