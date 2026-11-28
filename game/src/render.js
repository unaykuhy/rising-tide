// All of the 3D view: procedural block textures, the stepped sea surface, sky, crystal glow,
// the beacon beam, the block the player is about to break, the held block and splash particles.
// Final verified build: all of it is built in code from game state; the only library is vendored three.js.
import { BEACON, BLOCKS, FOV, FROND, PALMWOOD, PLAYER, REEF_ROCK, SHELLSTONE, TIDE_CRYSTAL, VIEW, WORLD } from './config.js';

const T = window.THREE;

function rgbString(hex, darken = 0) {
  const r = Math.max(0, Math.min(255, ((hex >> 16) & 255) + darken));
  const g = Math.max(0, Math.min(255, ((hex >> 8) & 255) + darken));
  const b = Math.max(0, Math.min(255, (hex & 255) + darken));
  return `rgb(${r},${g},${b})`;
}

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A 16 by 16 pixel texture per block, painted in code: no image files.
function blockTexture(id) {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  const base = BLOCKS[id].color;
  const rand = makeRng(1337 + id * 7919);
  g.fillStyle = rgbString(base);
  g.fillRect(0, 0, size, size);

  if (id === PALMWOOD) {
    for (let x = 0; x < size; x++) {
      const band = 8 + Math.floor(rand() * 16);
      g.fillStyle = rgbString(base, x % 4 === 0 ? -band : Math.floor(rand() * 10) - 4);
      g.fillRect(x, 0, 1, size);
    }
    for (let y = 0; y < size; y += 3) {
      g.fillStyle = 'rgba(52,32,18,0.35)';
      g.fillRect(0, y, size, 1);
    }
  } else if (id === REEF_ROCK) {
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      g.fillStyle = rand() < 0.5 ? rgbString(base, 14) : rgbString(base, -18);
      g.fillRect(x, y, 1 + Math.floor(rand() * 3), 1 + Math.floor(rand() * 2));
    }
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(208,236,220,0.4)';
      g.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 1);
    }
  } else if (id === SHELLSTONE) {
    for (let i = 0; i < 22; i++) {
      const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      g.fillStyle = rand() < 0.5 ? rgbString(base, 18) : rgbString(base, -14);
      g.fillRect(x, y, 2, 1);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(150,140,120,0.5)';
      g.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
    }
  } else if (id === TIDE_CRYSTAL) {
    g.fillStyle = '#0f6a7a';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 5; i++) {
      const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      g.fillStyle = i % 2 ? 'rgba(120,246,255,0.95)' : 'rgba(226,255,255,0.85)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 3, y + 2);
      g.lineTo(x + 1, y + 5);
      g.closePath();
      g.fill();
    }
  } else if (id === BEACON) {
    g.fillStyle = rgbString(base);
    g.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      if (y % 5 === 0) {
        g.fillStyle = 'rgba(255,250,220,0.85)';
        g.fillRect(0, y, size, 1);
      }
    }
  } else if (id === FROND) {
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      g.fillStyle = rand() < 0.5 ? rgbString(base, 18) : rgbString(base, -20);
      g.fillRect(x, y, 2, 1);
    }
    for (let x = 0; x < size; x += 5) {
      g.fillStyle = 'rgba(28,96,54,0.8)';
      g.fillRect(x, 0, 1, size);
    }
  } else {
    // Coral Sand: a warm speckled grain with a few coral flecks.
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      g.fillStyle = rand() < 0.6 ? rgbString(base, 12) : rgbString(base, -16);
      g.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(226,150,120,0.55)';
      g.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
    }
  }

  // A soft dark edge on every tile makes each voxel read as its own block.
  g.fillStyle = 'rgba(40,32,28,0.16)';
  g.fillRect(0, 0, size, 1);
  g.fillRect(0, 0, 1, size);
  g.fillStyle = 'rgba(255,255,255,0.10)';
  g.fillRect(0, size - 1, size, 1);

  const texture = new T.CanvasTexture(canvas);
  texture.magFilter = T.NearestFilter;
  texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function radialGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function skyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const gradient = g.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#4fa8d8');
  gradient.addColorStop(0.55, '#8ed0e8');
  gradient.addColorStop(1, '#e2f3f2');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 4, 256);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function createRenderer(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(VIEW.width, VIEW.height, false);

  const scene = new T.Scene();
  scene.background = skyTexture();
  const airFog = new T.Fog(0xd6eff2, 48, 165);
  const waterFog = new T.Fog(0x0d5d76, 0.4, 26);
  scene.fog = airFog;

  const camera = new T.PerspectiveCamera(FOV, VIEW.width / VIEW.height, 0.08, 320);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  scene.add(new T.HemisphereLight(0xcdeeff, 0x7c6a52, 1.15));
  const sun = new T.DirectionalLight(0xfff3dd, 1.35);
  sun.position.set(38, 62, 14);
  scene.add(sun);

  const boxGeometry = new T.BoxGeometry(1, 1, 1);
  const materials = {};
  for (let id = 1; id < BLOCKS.length; id++) {
    const block = BLOCKS[id];
    const material = new T.MeshLambertMaterial({ map: blockTexture(id) });
    if (block.glow) material.emissive = new T.Color(block.color);
    if (block.glow) material.emissiveIntensity = id === BEACON ? 0.9 : 0.75;
    materials[id] = material;
  }

  const meshes = {};
  const capacities = {};
  const group = new T.Group();
  scene.add(group);

  function ensureMesh(id, count) {
    if (!meshes[id]) {
      const capacity = Math.max(512, count + 256);
      const mesh = new T.InstancedMesh(boxGeometry, materials[id], capacity);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      meshes[id] = mesh;
      capacities[id] = capacity;
      group.add(mesh);
    } else if (count > capacities[id]) {
      const capacity = Math.ceil(count * 1.5) + 256;
      group.remove(meshes[id]);
      meshes[id].dispose();
      const mesh = new T.InstancedMesh(boxGeometry, materials[id], capacity);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      meshes[id] = mesh;
      capacities[id] = capacity;
      group.add(mesh);
    }
  }

  const matrix = new T.Matrix4();
  const color = new T.Color();
  let builtRevision = -1;
  let worldRef = null;

  function rebuild(world) {
    const visible = {};
    for (let id = 1; id < BLOCKS.length; id++) visible[id] = [];
    for (let y = 0; y < world.height; y++) {
      for (let z = 0; z < world.depth; z++) {
        for (let x = 0; x < world.width; x++) {
          const id = world.get(x, y, z);
          if (id === 0) continue;
          // Only the blocks with an exposed face, so the draw never carries hidden geometry.
          if (world.solid(x + 1, y, z) && world.solid(x - 1, y, z) && world.solid(x, y + 1, z)
            && world.solid(x, y - 1, z) && world.solid(x, y, z + 1) && world.solid(x, y, z - 1)) continue;
          visible[id].push([x, y, z]);
        }
      }
    }
    for (let id = 1; id < BLOCKS.length; id++) {
      const list = visible[id];
      ensureMesh(id, list.length);
      const mesh = meshes[id];
      mesh.count = list.length;
      for (let i = 0; i < list.length; i++) {
        const [x, y, z] = list[i];
        matrix.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
        mesh.setMatrixAt(i, matrix);
        const shade = 0.94 + (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) % 11) / 100;
        color.setRGB(shade, shade, shade);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    builtRevision = world.revision;
  }

  // The sea: one flat surface at the current tide height, with a small animated ripple on top.
  const waterGeometry = new T.PlaneGeometry(190, 190, 56, 56);
  const waterMaterial = new T.MeshLambertMaterial({
    color: 0x2f9ec2, transparent: true, opacity: 0.74, side: T.DoubleSide, depthWrite: false,
  });
  const water = new T.Mesh(waterGeometry, waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.set(WORLD.width / 2, 3, WORLD.depth / 2);
  scene.add(water);
  const waterPositions = waterGeometry.attributes.position;
  const waterBase = new Float32Array(waterPositions.count * 3);
  for (let i = 0; i < waterPositions.count; i++) {
    waterBase[i * 3] = waterPositions.getX(i);
    waterBase[i * 3 + 1] = waterPositions.getY(i);
    waterBase[i * 3 + 2] = waterPositions.getZ(i);
  }

  // Crystal glow: a small turning shard and a soft halo above each uncollected crystal.
  const glowTexture = radialGlowTexture();
  const crystalEffects = new Map();
  const shardGeometry = new T.OctahedronGeometry(0.28, 0);
  const shardMaterial = new T.MeshBasicMaterial({ color: 0xa8fbff, transparent: true, opacity: 0.95 });

  function syncCrystals(world) {
    for (const crystal of world.crystals) {
      const key = `${crystal.x},${crystal.y},${crystal.z}`;
      let effect = crystalEffects.get(key);
      if (!effect) {
        const shard = new T.Mesh(shardGeometry, shardMaterial);
        shard.position.set(crystal.x + 0.5, crystal.y + 1.35, crystal.z + 0.5);
        const halo = new T.Sprite(new T.SpriteMaterial({
          map: glowTexture, color: 0x6ff6ff, transparent: true, opacity: 0.85,
          blending: T.AdditiveBlending, depthWrite: false,
        }));
        halo.scale.set(3.2, 3.2, 1);
        halo.position.copy(shard.position);
        scene.add(shard, halo);
        effect = { shard, halo };
        crystalEffects.set(key, effect);
      }
      effect.shard.visible = !crystal.collected;
      effect.halo.visible = !crystal.collected;
    }
  }

  // Beacon: a gold block already in the world, a halo and a beam when it is lit.
  const beaconBeam = new T.Mesh(
    new T.CylinderGeometry(0.26, 0.26, 70, 10, 1, true),
    new T.MeshBasicMaterial({
      color: 0xffe9a0, transparent: true, opacity: 0.5,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    }),
  );
  beaconBeam.visible = false;
  scene.add(beaconBeam);
  const beaconHalo = new T.Sprite(new T.SpriteMaterial({
    map: glowTexture, color: 0xffd76a, transparent: true, opacity: 0.9,
    blending: T.AdditiveBlending, depthWrite: false,
  }));
  beaconHalo.scale.set(6, 6, 1);
  beaconHalo.visible = false;
  scene.add(beaconHalo);

  // The face the player is looking at, outlined so mining and building never miss.
  const highlight = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(1.004, 1.004, 1.004)),
    new T.LineBasicMaterial({ color: 0xf6ffff, transparent: true, opacity: 0.85 }),
  );
  highlight.visible = false;
  scene.add(highlight);

  // The block in hand, so the hotbar choice is visible in the world.
  const held = new T.Mesh(new T.BoxGeometry(0.34, 0.34, 0.34), materials[1]);
  held.position.set(0.44, -0.36, -0.72);
  held.rotation.set(0.16, 0.62, 0.06);
  held.renderOrder = 2;
  camera.add(held);

  // Splash particles, in one small pool.
  const PARTICLE_COUNT = 64;
  const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  const particleVelocity = new Float32Array(PARTICLE_COUNT * 3);
  const particleLife = new Float32Array(PARTICLE_COUNT);
  const particles = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(particlePositions, 3)),
    new T.PointsMaterial({ color: 0xdffbff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  particles.frustumCulled = false;
  scene.add(particles);
  let particleCursor = 0;

  function spawnSplash(x, y, z, count = 16) {
    for (let i = 0; i < count; i++) {
      const slot = particleCursor % PARTICLE_COUNT;
      particleCursor += 1;
      particlePositions[slot * 3] = x;
      particlePositions[slot * 3 + 1] = y;
      particlePositions[slot * 3 + 2] = z;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 1.6;
      particleVelocity[slot * 3] = Math.cos(angle) * speed * 0.5;
      particleVelocity[slot * 3 + 1] = 0.9 + Math.random() * 1.7;
      particleVelocity[slot * 3 + 2] = Math.sin(angle) * speed * 0.5;
      particleLife[slot] = 0.55 + Math.random() * 0.4;
    }
  }

  function updateParticles(dt) {
    let live = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (particleLife[i] <= 0) continue;
      live += 1;
      particleLife[i] -= dt;
      particleVelocity[i * 3 + 1] -= 9 * dt;
      particlePositions[i * 3] += particleVelocity[i * 3] * dt;
      particlePositions[i * 3 + 1] += particleVelocity[i * 3 + 1] * dt;
      particlePositions[i * 3 + 2] += particleVelocity[i * 3 + 2] * dt;
      if (particleLife[i] <= 0) particlePositions[i * 3 + 1] = -50;
    }
    particles.visible = live > 0;
    particles.geometry.attributes.position.needsUpdate = true;
  }

  let lastInWater = false;
  let effectSignature = '';

  function draw(game, dt = 0) {
    const run = game.run;
    const world = game.world;
    if (worldRef !== world) {
      worldRef = world;
      builtRevision = -1;
    }
    if (builtRevision !== world.revision) rebuild(world);

    const signature = world.crystals.map((c) => `${c.collected ? 1 : 0}`).join('');
    if (signature !== effectSignature) {
      effectSignature = signature;
      syncCrystals(world);
    }

    const view = game.viewPoint();
    camera.position.set(view.x, view.y, view.z);
    camera.rotation.y = view.yaw;
    camera.rotation.x = view.pitch;
    const bob = game.player.walkPhase;
    camera.position.y += Math.sin(bob * 2) * (view.override ? 0 : 0.035);

    // The tide surface, stepped at each wave.
    water.position.y = run.waterLevel;
    const time = run.time;
    for (let i = 0; i < waterPositions.count; i++) {
      const x = waterBase[i * 3];
      const z = waterBase[i * 3 + 1];
      waterPositions.setZ(i, Math.sin(x * 0.22 + time * 1.1) * 0.055 + Math.cos(z * 0.3 + time * 0.8) * 0.045);
    }
    waterPositions.needsUpdate = true;

    // Above or below the surface changes the whole light of the scene.
    const underwater = camera.position.y < run.waterLevel - 0.02;
    scene.fog = underwater ? waterFog : airFog;
    water.visible = true;

    if (game.target) {
      highlight.visible = true;
      highlight.position.set(game.target.x + 0.5, game.target.y + 0.5, game.target.z + 0.5);
    } else {
      highlight.visible = false;
    }

    const selected = BLOCKS[run.selectedBlock];
    if (selected && materials[selected.id]) held.material = materials[run.selectedBlock];
    held.visible = run.mode !== 'title';
    held.position.y = -0.36 + Math.sin(bob * 2) * 0.012;
    held.position.x = 0.44 + Math.cos(bob) * 0.012;

    for (const effect of crystalEffects.values()) {
      effect.shard.rotation.y += dt * 1.2;
      effect.shard.position.y += Math.sin(time * 2.2 + effect.shard.position.x) * 0.002;
      effect.halo.material.opacity = 0.7 + Math.sin(time * 3) * 0.15;
    }

    const beacon = run.beacon;
    if (beacon && run.beaconLit) {
      beaconBeam.visible = true;
      beaconBeam.position.set(beacon.x + 0.5, beacon.y + 0.5 + 35, beacon.z + 0.5);
      beaconHalo.visible = true;
      beaconHalo.position.set(beacon.x + 0.5, beacon.y + 1.1, beacon.z + 0.5);
      beaconBeam.material.opacity = 0.42 + Math.sin(time * 2.4) * 0.08;
    } else {
      beaconBeam.visible = false;
      beaconHalo.visible = false;
    }

    if (game.player.inWater && !lastInWater) {
      spawnSplash(game.player.body.x, run.waterLevel, game.player.body.z, 18);
    }
    lastInWater = game.player.inWater;
    updateParticles(dt);

    renderer.render(scene, camera);
  }

  return { draw, spawnSplash };
}
