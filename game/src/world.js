// The voxel archipelago: generation, block storage, raycasting and the
// three Tide Crystals that wait on the island summits.

import { WORLD, ISLANDS, BLOCKS } from './config.js';
import { Random, valueNoise2 } from './random.js';

const AIR = 0;
const SAND = 1;
const PALM = 2;
const REEF = 3;
const SHELL = 4;
const CRYSTAL = 5;
const FROND = 6;
const BEACON = 7;

const smoothstep = (a, b, t) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export class World {
  constructor(seed = WORLD.seed) {
    this.size = WORLD.size;
    this.height = WORLD.height;
    this.seed = seed;
    this.blocks = new Uint8Array(this.size * this.size * this.height);
    this.crystals = [];
    this.palms = [];
    this.islandTops = {};
    this.dirty = new Set();
    this.generate();
  }

  index(x, y, z) {
    return (y * this.size + z) * this.size + x;
  }

  inside(x, y, z) {
    return x >= 0 && z >= 0 && y >= 0 &&
      x < this.size && z < this.size && y < this.height;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.blocks[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    this.blocks[this.index(x, y, z)] = id;
    this.markDirty(x, z);
    return true;
  }

  markDirty(x, z) {
    const cx = Math.floor(x / 16);
    const cz = Math.floor(z / 16);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        this.dirty.add(`${cx + dx},${cz + dz}`);
      }
    }
  }

  generate() {
    const rnd = new Random(this.seed);
    const noiseA = valueNoise2(this.seed + 101);
    const noiseB = valueNoise2(this.seed + 707);

    // Sea floor first: rolling reef rock with sand on the very top.
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const n = noiseA(x * 0.055, z * 0.055) * 0.65 + noiseB(x * 0.13, z * 0.13) * 0.35;
        const floor = 1 + Math.floor(n * 2.2);
        for (let y = 0; y <= floor; y++) {
          this.blocks[this.index(x, y, z)] = y === floor ? SAND : REEF;
        }
      }
    }

    // Three islands, each a different height so the tide has something to say.
    for (const island of ISLANDS) {
      const coast = valueNoise2(this.seed + island.x * 7 + island.z * 13);
      for (let z = 0; z < this.size; z++) {
        for (let x = 0; x < this.size; x++) {
          const dx = x - island.x;
          const dz = z - island.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          const wobble = (coast(x * 0.09, z * 0.09) - 0.5) * 0.16;
          const t = dist / island.radius + wobble;
          if (t > 1.18) continue;
          const fall = Math.pow(smoothstep(0.34, 1.12, t), 0.86);
          let h = Math.round(island.top - fall * (island.top + 2));
          if (t < 0.32) h = island.top;
          h = Math.max(1, Math.min(this.height - 4, h));
          for (let y = 0; y <= h; y++) {
            let id = SHELL;
            if (y > h - 2) id = SAND;
            else if (y > h - 5) id = REEF;
            else if (y <= 2) id = REEF;
            this.blocks[this.index(x, y, z)] = id;
          }
        }
      }
      this.islandTops[island.id] = island.top;
    }

    this.plantPalms(rnd, noiseA);
    this.seedCrystals();
  }

  surfaceAt(x, z) {
    for (let y = this.height - 1; y >= 0; y--) {
      if (this.isSolid(x, y, z)) return y;
    }
    return 0;
  }

  plantPalms(rnd, noise) {
    for (const island of ISLANDS) {
      const wanted = island.id === 'crown' ? 4 : 7;
      let planted = 0;
      let guard = 0;
      while (planted < wanted && guard++ < 240) {
        const angle = rnd.next() * Math.PI * 2;
        const radius = island.radius * (0.48 + rnd.next() * 0.34);
        const x = Math.round(island.x + Math.cos(angle) * radius);
        const z = Math.round(island.z + Math.sin(angle) * radius);
        if (x < 3 || z < 3 || x > this.size - 4 || z > this.size - 4) continue;
        const ground = this.surfaceAt(x, z);
        if (ground < 2 || ground > island.top - 1) continue;
        if (this.get(x, ground + 1, z) !== AIR) continue;
        if (this.palmNear(x, z, 5)) continue;
        const trunk = 4 + rnd.int(0, 2);
        for (let i = 1; i <= trunk; i++) this.blocks[this.index(x, ground + i, z)] = PALM;
        const topY = ground + trunk;
        // A closed dome, so the canopy reads as one palm crown and no frond
        // block floats away from the trunk.
        for (let lx = -2; lx <= 2; lx++) {
          for (let lz = -2; lz <= 2; lz++) {
            const ring = Math.abs(lx) + Math.abs(lz);
            if (ring > 2) continue;
            if (ring === 2 && rnd.chance(0.45)) continue;
            const ly = topY + (ring === 0 ? 1 : 0);
            if (this.inside(x + lx, ly, z + lz) && this.get(x + lx, ly, z + lz) === AIR) {
              this.blocks[this.index(x + lx, ly, z + lz)] = FROND;
            }
          }
        }
        if (this.get(x, topY + 2, z) === AIR) {
          this.blocks[this.index(x, topY + 2, z)] = FROND;
        }
        this.palms.push({ x, z, y: topY });
        planted++;
      }
    }
  }

  palmNear(x, z, r) {
    return this.palms.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);
  }

  seedCrystals() {
    for (const island of ISLANDS) {
      const x = island.x;
      const z = island.z;
      const top = this.surfaceAt(x, z);
      this.blocks[this.index(x, top + 1, z)] = SHELL;
      this.blocks[this.index(x, top + 2, z)] = CRYSTAL;
      this.crystals.push({
        x, y: top + 2, z,
        island: island.id,
        taken: false,
      });
    }
  }

  crystalAt(x, y, z) {
    return this.crystals.find((c) => !c.taken && c.x === x && c.y === y && c.z === z) || null;
  }

  takeCrystal(crystal) {
    if (!crystal || crystal.taken) return false;
    crystal.taken = true;
    this.set(crystal.x, crystal.y, crystal.z, AIR);
    return true;
  }

  placeBeacon(x, y, z) {
    return this.set(Math.floor(x), Math.floor(y), Math.floor(z), BEACON);
  }

  // Voxel DDA: the first solid block the crosshair meets.
  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin[0]);
    let y = Math.floor(origin[1]);
    let z = Math.floor(origin[2]);
    const stepX = dir[0] > 0 ? 1 : -1;
    const stepY = dir[1] > 0 ? 1 : -1;
    const stepZ = dir[2] > 0 ? 1 : -1;
    const deltaX = Math.abs(1 / (dir[0] || 1e-9));
    const deltaY = Math.abs(1 / (dir[1] || 1e-9));
    const deltaZ = Math.abs(1 / (dir[2] || 1e-9));
    let tMaxX = ((dir[0] > 0 ? x + 1 - origin[0] : origin[0] - x)) * deltaX;
    let tMaxY = ((dir[1] > 0 ? y + 1 - origin[1] : origin[1] - y)) * deltaY;
    let tMaxZ = ((dir[2] > 0 ? z + 1 - origin[2] : origin[2] - z)) * deltaZ;
    let normal = [0, 0, 0];
    let travelled = 0;

    for (let i = 0; i < 160; i++) {
      if (this.isSolid(x, y, z)) {
        return { x, y, z, normal, distance: travelled, block: this.get(x, y, z) };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; travelled = tMaxX; tMaxX += deltaX; normal = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY; travelled = tMaxY; tMaxY += deltaY; normal = [0, -stepY, 0];
      } else {
        z += stepZ; travelled = tMaxZ; tMaxZ += deltaZ; normal = [0, 0, -stepZ];
      }
      if (travelled > maxDist) break;
    }
    return null;
  }

  // A clear standing spot, used at spawn and by staged screenshots.
  surfaceY(x, z) {
    return this.surfaceAt(Math.floor(x), Math.floor(z)) + 1;
  }

  get blockNames() {
    return BLOCKS.map((b) => (b ? b.name : 'Air'));
  }
}

export { AIR, SAND, PALM, REEF, SHELL, CRYSTAL, FROND, BEACON };
