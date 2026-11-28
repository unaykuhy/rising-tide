// The archipelago: three inhabited islands at different heights, two islets, a shallow seafloor,
// palm trees, reefs and one Tide Crystal on the summit of each inhabited island.
// Final verified build: generate() draws every random value up front, so one seed is one world.
import {
  AIR, BLOCKS, CORAL_SAND, FROND, ISLANDS, PALMWOOD, REEF_ROCK, SHELLSTONE, TIDE_CRYSTAL, WORLD,
} from './config.js';

const CRYSTAL_ISLANDS = 3;

export function createWorld(random) {
  const W = WORLD.width, H = WORLD.height, D = WORLD.depth;
  const cells = new Uint8Array(W * H * D);
  const noise = new Float32Array(W * D);
  const crystals = [];
  let revision = 0;

  const idx = (x, y, z) => (y * D + z) * W + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D;
  // Outside the world is solid on the sides and below, open sky above: the player stays inside.
  const get = (x, y, z) => (y >= H ? AIR : inside(x, y, z) ? cells[idx(x, y, z)] : 1);
  const solid = (x, y, z) => {
    const block = BLOCKS[get(x, y, z)];
    return block ? block.solid : true;
  };
  const set = (x, y, z, id) => {
    if (!inside(x, y, z)) return false;
    cells[idx(x, y, z)] = id;
    revision += 1;
    return true;
  };

  function noiseAt(x, z) {
    return noise[((z % D + D) % D) * W + ((x % W + W) % W)];
  }

  // The tallest island surface at a column, from three overlapping island domes.
  function heightAt(x, z) {
    let height = 0;
    for (const is of ISLANDS) {
      const dx = x - is.cx, dz = z - is.cz;
      const dist = Math.hypot(dx, dz);
      if (dist > is.r) continue;
      const t = 1 - dist / is.r;
      const wobble = (noiseAt(x, z) - 0.5) * (0.8 + 1.9 * t);
      let h = is.base + (is.peak - is.base) * Math.pow(t, 0.75) + wobble;
      if (dist < 2.4) h = is.peak; // a flat summit to crystal and build on
      height = Math.max(height, Math.round(h));
    }
    return height;
  }

  function topY(x, z) {
    for (let y = H - 1; y >= 0; y--) if (solid(x, y, z)) return y;
    return -1;
  }

  function generate() {
    revision += 1;
    cells.fill(AIR);
    crystals.length = 0;
    for (let i = 0; i < noise.length; i++) noise[i] = random();

    // Seabed: a shallow reef floor under every open-water column, never a hole to fall through.
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        if (heightAt(x, z) > 0) continue;
        const n = noiseAt(x, z);
        set(x, 0, z, n > 0.24 ? REEF_ROCK : CORAL_SAND);
        if (n > 0.58) set(x, 1, z, n > 0.82 ? SHELLSTONE : REEF_ROCK);
      }
    }

    // Island bodies: reef rock below, coral sand shores, shellstone summits.
    for (const is of ISLANDS) {
      const reach = Math.ceil(is.r) + 1;
      for (let z = Math.floor(is.cz) - reach; z <= is.cz + reach; z++) {
        for (let x = Math.floor(is.cx) - reach; x <= is.cx + reach; x++) {
          if (!inside(x, 0, z)) continue;
          const h = heightAt(x, z);
          if (h <= 0) continue;
          for (let y = 0; y <= h; y++) {
            let id = REEF_ROCK;
            if (y === h) id = h >= 7 ? SHELLSTONE : CORAL_SAND;
            else if (y >= h - 2) id = h >= 9 ? SHELLSTONE : CORAL_SAND;
            set(x, y, z, id);
          }
        }
      }
    }

    // Reefs and shells out in the water, for depth in the view and something to swim over.
    for (let i = 0; i < 22; i++) {
      const cx = 2 + Math.floor(random() * (W - 4));
      const cz = 2 + Math.floor(random() * (D - 4));
      if (heightAt(cx, cz) > 0) continue;
      const radius = 1 + Math.floor(random() * 2);
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.hypot(dx, dz) > radius + 0.2) continue;
          const x = cx + dx, z = cz + dz;
          if (!inside(x, 0, z) || heightAt(x, z) > 0) continue;
          const tall = Math.round(random() * 2);
          for (let y = 1; y <= 1 + tall; y++) {
            if (get(x, y, z) === AIR) set(x, y, z, random() < 0.22 ? SHELLSTONE : REEF_ROCK);
          }
        }
      }
    }

    // One Tide Crystal on each inhabited island's summit.
    for (let i = 0; i < CRYSTAL_ISLANDS; i++) {
      const is = ISLANDS[i];
      const x = Math.round(is.cx), z = Math.round(is.cz);
      const y = topY(x, z) + 1;
      set(x, y, z, TIDE_CRYSTAL);
      crystals.push({ x, y, z, island: is.name, collected: false });
    }

    // Palms: a straight trunk and a flat frond canopy, set back from the summit.
    ISLANDS.forEach((is, islandIndex) => {
      for (let p = 0; p < is.palms; p++) {
        const angle = (p + 0.35 + random() * 0.3) * (Math.PI * 2) / Math.max(1, is.palms) + islandIndex;
        const dist = is.r * (0.42 + random() * 0.22);
        const x = Math.round(is.cx + Math.cos(angle) * dist);
        const z = Math.round(is.cz + Math.sin(angle) * dist);
        const ground = topY(x, z);
        if (ground < 2 || ground > 11) continue;
        const trunk = 4 + Math.floor(random() * 3);
        for (let y = 1; y <= trunk; y++) set(x, ground + y, z, PALMWOOD);
        const crown = ground + trunk + 1;
        set(x, crown, z, FROND);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + dx, crown, z + dz, FROND);
        for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) set(x + dx, crown, z + dz, FROND);
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) set(x + dx, crown, z + dz, FROND);
      }
    });

    // A few shellstone pebbles on the beaches, and coral on the shallows.
    for (const is of ISLANDS) {
      for (let i = 0; i < 7; i++) {
        const angle = random() * Math.PI * 2;
        const dist = is.r * (0.55 + random() * 0.4);
        const x = Math.round(is.cx + Math.cos(angle) * dist);
        const z = Math.round(is.cz + Math.sin(angle) * dist);
        const y = topY(x, z);
        if (y < 1 || y > 9) continue;
        if (get(x, y + 1, z) === AIR) set(x, y + 1, z, SHELLSTONE);
      }
    }
  }

  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    return set(x, y, z, id);
  }

  // Voxel ray march (Amanatides & Woo) from the camera eye, for mining and placing.
  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    if (!inside(x, y, z) || solid(x, y, z)) return null;
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const dX = Math.abs(dx) < 1e-6 ? Infinity : Math.abs(1 / dx);
    const dY = Math.abs(dy) < 1e-6 ? Infinity : Math.abs(1 / dy);
    const dZ = Math.abs(dz) < 1e-6 ? Infinity : Math.abs(1 / dz);
    let maxX = dX === Infinity ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * dX;
    let maxY = dY === Infinity ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * dY;
    let maxZ = dZ === Infinity ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * dZ;
    let nx = 0, ny = 0, nz = 0;
    let travel = 0;
    for (let guard = 0; guard < 256; guard++) {
      if (maxX < maxY && maxX < maxZ) {
        x += stepX; travel = maxX; maxX += dX; nx = -stepX; ny = 0; nz = 0;
      } else if (maxY < maxZ) {
        y += stepY; travel = maxY; maxY += dY; ny = -stepY; nx = 0; nz = 0;
      } else {
        z += stepZ; travel = maxZ; maxZ += dZ; nz = -stepZ; nx = 0; ny = 0;
      }
      if (travel > maxDist) return null;
      if (y >= H) return null;
      if (solid(x, y, z)) return { x, y, z, nx, ny, nz, distance: travel };
    }
    return null;
  }

  function spawnPoint() {
    const is = ISLANDS[0];
    const x = is.cx + 0.5, z = is.cz + 4.5;
    const y = topY(Math.floor(x), Math.floor(z)) + 1.02;
    const target = ISLANDS[2];
    const yaw = Math.atan2(-(target.cx - x), -(target.cz - z));
    return { x, y, z, yaw };
  }

  function heightUnder(x, z) {
    return topY(Math.floor(x), Math.floor(z)) + 1;
  }

  generate();

  return {
    get, set, solid, dig, place, generate, raycast, topY, heightUnder, spawnPoint,
    crystals, islands: ISLANDS,
    width: W, height: H, depth: D,
    get revision() { return revision; },
  };
}
