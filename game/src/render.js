// A small WebGL renderer written for this game: chunked voxel meshes, a
// hand-drawn texture atlas, a stepped water plane, sky gradient, block glow
// and a wireframe cursor. No engine and no network: one canvas, one context.

import { COLORS, BLOCKS } from './config.js';

const CHUNK = 16;
const TILES_X = 4;
const TILES_Y = 2;
const TILE_PX = 16;

const FACE_DEFS = [
  { n: [1, 0, 0], shade: 0.76, c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], shade: 0.70, c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], shade: 1.00, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], shade: 0.48, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], shade: 0.84, c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], shade: 0.66, c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      out[i * 4 + j] =
        a[j] * b[i * 4] +
        a[4 + j] * b[i * 4 + 1] +
        a[8 + j] * b[i * 4 + 2] +
        a[12 + j] * b[i * 4 + 3];
    }
  }
  return out;
}

function lookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}

function program(gl, vertexSource, fragmentSource) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('program: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

function tileNoise(rand) {
  return () => rand();
}

// ---------------------------------------------------------------------------
// The atlas is drawn here, pixel by pixel, from our own palette. Eight tiles:
// coral sand, palmwood, reef rock, shellstone, tide crystal, palm frond,
// beacon basalt and a spare capstone.
// ---------------------------------------------------------------------------
function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = TILES_X * TILE_PX;
  canvas.height = TILES_Y * TILE_PX;
  const ctx = canvas.getContext('2d');
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const px = (x, y, r, g, b, a = 1) => {
    ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a})`;
    ctx.fillRect(x, y, 1, 1);
  };
  const shade = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return [r, g, b];
  };

  const tileOrigin = (index) => [(index % TILES_X) * TILE_PX, Math.floor(index / TILES_X) * TILE_PX];

  // 1 Coral Sand: pale grains with a few coral flecks.
  let [ox, oy] = tileOrigin(0);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const g = rand();
      const [r, gg, b] = shade('#e7d6a4', (g - 0.5) * 30);
      px(ox + x, oy + y, r, gg, b);
      if (g > 0.94) px(ox + x, oy + y, 236, 186, 140);
      if (g < 0.03) px(ox + x, oy + y, 186, 168, 128);
    }
  }

  // 2 Palmwood: warm bark with dark vertical seams and knots.
  [ox, oy] = tileOrigin(1);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const ring = Math.sin(x * 1.35 + Math.sin(y * 0.4) * 1.6) * 16;
      const [r, g, b] = shade('#8b5c3c', ring + (rand() - 0.5) * 14);
      px(ox + x, oy + y, r, g, b);
    }
  }
  ctx.fillStyle = 'rgba(70,42,26,0.55)';
  ctx.fillRect(ox + 3, oy, 1, TILE_PX);
  ctx.fillRect(ox + 11, oy + 2, 1, TILE_PX - 2);
  ctx.fillStyle = 'rgba(190,140,96,0.5)';
  ctx.fillRect(ox + 7, oy + 5, 2, 2);

  // 3 Reef Rock: cool porous stone with tiny shells.
  [ox, oy] = tileOrigin(2);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const n = Math.sin(x * 0.9) * Math.cos(y * 1.1) * 12 + (rand() - 0.5) * 26;
      const [r, g, b] = shade('#4b6a63', n);
      px(ox + x, oy + y, r, g, b);
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(rand() * TILE_PX), y = Math.floor(rand() * TILE_PX);
    px(ox + x, oy + y, 124, 150, 140);
    px(ox + (x + 1) % TILE_PX, oy + y, 92, 118, 110);
  }

  // 4 Shellstone: creamy rock with banded shell curves.
  [ox, oy] = tileOrigin(3);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const band = Math.sin(y * 0.85 + Math.sin(x * 0.32) * 2.4) * 9;
      const [r, g, b] = shade('#d4cdb6', band + (rand() - 0.5) * 12);
      px(ox + x, oy + y, r, g, b);
    }
  }
  ctx.strokeStyle = 'rgba(154,146,122,0.55)';
  ctx.beginPath();
  ctx.arc(ox + 5, oy + 10, 3.5, 0.4, 4.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + 11, oy + 5, 2.5, 2.2, 6.0);
  ctx.stroke();

  // 5 Tide Crystal: cyan facets with a bright core.
  [ox, oy] = tileOrigin(4);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      const glow = Math.max(0, 1 - d / 11);
      px(ox + x, oy + y, 70 + glow * 130, 220 + glow * 35, 214 + glow * 40);
      if ((x + y) % 7 === 0) px(ox + x, oy + y, 210, 255, 248);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(ox + 8, oy + 1); ctx.lineTo(ox + 14, oy + 8);
  ctx.lineTo(ox + 8, oy + 15); ctx.lineTo(ox + 2, oy + 8); ctx.closePath();
  ctx.stroke();

  // 6 Palm Frond: deep green with a bright midrib.
  [ox, oy] = tileOrigin(5);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const rib = Math.abs(x - 8) < 1 ? 30 : 0;
      const [r, g, b] = shade('#3f8a4c', rib + (rand() - 0.5) * 22);
      px(ox + x, oy + y, r, g, b);
      if ((x * 3 + y) % 11 === 0) px(ox + x, oy + y, 96, 168, 96);
    }
  }

  // 7 Beacon: dark basalt inset with amber runes.
  [ox, oy] = tileOrigin(6);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const [r, g, b] = shade('#2c3a3e', (rand() - 0.5) * 16);
      px(ox + x, oy + y, r, g, b);
    }
  }
  ctx.fillStyle = '#ffcf5e';
  ctx.fillRect(ox + 5, oy + 1, 6, 3);
  ctx.fillRect(ox + 5, oy + 12, 6, 3);
  ctx.fillRect(ox + 6, oy + 4, 4, 8);
  ctx.fillStyle = '#fff2b4';
  ctx.fillRect(ox + 7, oy + 5, 2, 6);

  // 8 Capstone: shellstone with a pale top edge.
  [ox, oy] = tileOrigin(7);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const [r, g, b] = shade('#c8c2ad', (rand() - 0.5) * 14 + (y === 0 ? 30 : 0));
      px(ox + x, oy + y, r, g, b);
    }
  }

  return canvas;
}

function glowTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (kind === 'beam') {
    const grad = ctx.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0, 'rgba(255,214,120,0.85)');
    grad.addColorStop(0.35, 'rgba(255,226,150,0.5)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const edge = ctx.createLinearGradient(0, 0, 128, 0);
    edge.addColorStop(0, 'rgba(255,220,140,0)');
    edge.addColorStop(0.5, 'rgba(255,236,180,0.8)');
    edge.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(220,255,248,1)');
    grad.addColorStop(0.28, 'rgba(96,246,222,0.72)');
    grad.addColorStop(1, 'rgba(30,180,170,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.world = null;
    this.chunks = new Map();
    this.time = 0;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.setup();
  }

  setup() {
    const gl = this.gl;
    this.worldProgram = program(gl, `
      attribute vec3 aPos;
      attribute vec2 aUV;
      attribute float aShade;
      uniform mat4 uVP;
      varying vec2 vUV;
      varying float vShade;
      varying float vDist;
      void main() {
        vUV = aUV;
        vShade = aShade;
        vec4 clip = uVP * vec4(aPos, 1.0);
        vDist = clip.w;
        gl_Position = clip;
      }
    `, `
      precision mediump float;
      uniform sampler2D uAtlas;
      uniform vec3 uFog;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec2 vUV;
      varying float vShade;
      varying float vDist;
      void main() {
        vec3 tex = texture2D(uAtlas, vUV).rgb;
        vec3 lit = tex * vShade;
        float f = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 0.92);
        gl_FragColor = vec4(mix(lit, uFog, f), 1.0);
      }
    `);

    this.lineProgram = program(gl, `
      attribute vec3 aPos;
      uniform mat4 uVP;
      void main() { gl_Position = uVP * vec4(aPos, 1.0); }
    `, `
      precision mediump float;
      uniform vec4 uColor;
      void main() { gl_FragColor = uColor; }
    `);

    this.spriteProgram = program(gl, `
      attribute vec2 aCorner;
      uniform mat4 uVP;
      uniform vec3 uCenter;
      uniform vec2 uSize;
      uniform vec3 uRight;
      uniform vec3 uUp;
      varying vec2 vUV;
      varying float vHeight;
      void main() {
        vec3 offset = uRight * (aCorner.x * uSize.x) + uUp * (aCorner.y * uSize.y);
        vUV = vec2(aCorner.x * 0.5 + 0.5, aCorner.y * 0.5 + 0.5);
        vHeight = aCorner.y * 0.5 + 0.5;
        gl_Position = uVP * vec4(uCenter + offset, 1.0);
      }
    `, `
      precision mediump float;
      uniform sampler2D uTex;
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uBeam;
      varying vec2 vUV;
      varying float vHeight;
      void main() {
        vec4 t = texture2D(uTex, vUV);
        float edge = uBeam > 0.5 ? 1.0 : 1.0;
        float a = t.a * uAlpha * edge;
        gl_FragColor = vec4(uColor * t.rgb, a);
      }
    `);

    this.waterProgram = program(gl, `
      precision mediump float;
      attribute vec2 aXZ;
      uniform mat4 uVP;
      uniform float uLevel;
      uniform float uTime;
      varying vec3 vWorld;
      varying float vWave;
      void main() {
        float w = sin(aXZ.x * 0.55 + uTime * 1.25) * 0.05
                + cos(aXZ.y * 0.44 - uTime * 1.05) * 0.05
                + sin((aXZ.x + aXZ.y) * 0.22 + uTime * 0.7) * 0.03;
        vWave = w;
        vWorld = vec3(aXZ.x, uLevel + 0.06 + w, aXZ.y);
        gl_Position = uVP * vec4(vWorld, 1.0);
      }
    `, `
      precision mediump float;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uCam;
      uniform float uTime;
      uniform vec3 uFog;
      varying vec3 vWorld;
      varying float vWave;
      void main() {
        vec3 view = normalize(uCam - vWorld);
        float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 2.2);
        vec3 col = mix(uDeep, uShallow, 0.28 + fres * 0.38);
        float glint = pow(max(0.0, sin(vWorld.x * 0.7 + uTime * 1.6) * cos(vWorld.z * 0.6 - uTime * 1.2)), 24.0);
        col += vec3(glint * 0.07);
        float dist = length(vWorld - uCam);
        float fogF = clamp((dist - 60.0) / 130.0, 0.0, 0.95);
        gl_FragColor = vec4(mix(col, uFog, fogF), mix(0.82, 0.9, fres));
      }
    `);

    this.skyProgram = program(gl, `
      attribute vec2 aPos;
      varying vec2 vUV;
      void main() {
        vUV = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.999, 1.0);
      }
    `, `
      precision mediump float;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSun;
      uniform float uSunVis;
      varying vec2 vUV;
      void main() {
        float h = clamp(vUV.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.85));
        float band = smoothstep(0.35, 0.75, h) * (1.0 - smoothstep(0.75, 1.0, h));
        col += vec3(0.05, 0.06, 0.04) * band * (sin(vUV.x * 9.0 + vUV.y * 3.0) * 0.5 + 0.5);
        float d = distance(vUV, uSun.xy);
        col += uSun.z * uSunVis * vec3(1.0, 0.88, 0.66) * pow(max(0.0, 1.0 - d / 0.14), 3.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `);

    this.atlasTexture = this.makeTexture(buildAtlas());
    this.glowTexture = this.makeTexture(glowTexture('glow'));
    this.beamTexture = this.makeTexture(glowTexture('beam'));

    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

    this.cornerBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

    this.waterBuffer = gl.createBuffer();
    this.buildWaterGrid();
    this.lineBuffer = gl.createBuffer();

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0.1, 0.3, 0.35, 1);
  }

  makeTexture(canvas) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  buildWaterGrid() {
    const gl = this.gl;
    const N = 40;
    const size = this.world ? this.world.size : 112;
    const margin = size * 0.6;
    const verts = [];
    const idx = [];
    for (let z = 0; z <= N; z++) {
      for (let x = 0; x <= N; x++) {
        verts.push(-margin + (x / N) * (size + margin * 2), -margin + (z / N) * (size + margin * 2));
      }
    }
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const a = z * (N + 1) + x;
        idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    this.waterIndexBuffer = this.waterIndexBuffer || gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.waterIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.waterCount = idx.length;
  }

  resize(cssWidth, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.width = Math.max(1, Math.floor(cssWidth * dpr));
    this.height = Math.max(1, Math.floor(cssHeight * dpr));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.canvas.style.width = cssWidth + 'px';
    this.canvas.style.height = cssHeight + 'px';
    this.gl.viewport(0, 0, this.width, this.height);
  }

  setWorld(world) {
    this.world = world;
    this.chunks.clear();
    this.buildWaterGrid();
  }

  tileFor(blockId) {
    const tile = Math.max(0, Math.min(7, blockId - 1));
    return { col: tile % TILES_X, row: Math.floor(tile / TILES_X) };
  }

  rebuildDirty() {
    if (!this.world) return;
    for (const key of this.world.dirty) {
      const [cx, cz] = key.split(',').map(Number);
      const chunk = this.chunks.get(key);
      if (chunk) {
        this.gl.deleteBuffer(chunk.buffer);
        this.chunks.delete(key);
      }
    }
    this.world.dirty.clear();
  }

  buildChunk(cx, cz) {
    const gl = this.gl;
    const world = this.world;
    const verts = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const x1 = Math.min(world.size, x0 + CHUNK);
    const z1 = Math.min(world.size, z0 + CHUNK);

    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        for (let y = 0; y < world.height; y++) {
          const id = world.get(x, y, z);
          if (id === 0) continue;
          const glow = id === 5 || id === 7;
          const tile = this.tileFor(id);
          for (const face of FACE_DEFS) {
            const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
            if (world.isSolid(nx, ny, nz)) continue;
            const u0 = (tile.col + 0.02) / TILES_X;
            const u1 = (tile.col + 0.98) / TILES_X;
            const v0 = 1 - (tile.row + 0.98) / TILES_Y;
            const v1 = 1 - (tile.row + 0.02) / TILES_Y;
            const shade = glow ? 1.0 : face.shade;
            const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
            const inset = id === 6 ? 0.2 : 0; // fronds are leaf clusters, not full cubes
            for (const corner of [0, 1, 2, 0, 2, 3]) {
              const c = face.c[corner];
              verts.push(
                x + 0.5 + (c[0] - 0.5) * (1 - inset),
                y + 0.5 + (c[1] - 0.5) * (1 - inset),
                z + 0.5 + (c[2] - 0.5) * (1 - inset),
                uvs[corner][0], uvs[corner][1], shade,
              );
            }
          }
        }
      }
    }

    const key = `${cx},${cz}`;
    if (verts.length === 0) {
      this.chunks.set(key, null);
      return;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    this.chunks.set(key, { buffer, count: verts.length / 6 });
  }

  ensureChunks(camPos) {
    if (!this.world) return;
    const chunks = Math.ceil(this.world.size / CHUNK);
    for (let cz = 0; cz < chunks; cz++) {
      for (let cx = 0; cx < chunks; cx++) {
        const key = `${cx},${cz}`;
        if (!this.chunks.has(key)) this.buildChunk(cx, cz);
      }
    }
    // Keep only nearby chunk meshes on the GPU; rebuild lazily when we turn back.
    for (const [key, chunk] of this.chunks) {
      if (!chunk) continue;
      const [cx, cz] = key.split(',').map(Number);
      const dx = (cx + 0.5) * CHUNK - camPos[0];
      const dz = (cz + 0.5) * CHUNK - camPos[2];
      if (dx * dx + dz * dz > 220 * 220) {
        this.gl.deleteBuffer(chunk.buffer);
        this.chunks.delete(key);
      }
    }
  }

  cameraMatrix(camera) {
    const eye = camera.pos;
    const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const dir = [sy * cp, sp, -cy * cp];
    const target = [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]];
    const view = lookAt(eye, target, [0, 1, 0]);
    const proj = perspective(camera.fov || 1.28, this.width / Math.max(1, this.height), 0.08, 360);
    return { vp: multiply(proj, view), dir, eye };
  }

  render(frame) {
    const gl = this.gl;
    const { camera, waterLevel, time, crystals, beacon, underwater, target } = frame;
    this.time = time;
    this.ensureChunks(camera.pos);
    const { vp, dir, eye } = this.cameraMatrix(camera);
    this.lastCamera = { eye, dir };

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProgram);
    const sunDir = [0.52, 0.42, -0.74];
    const sunPoint = [eye[0] + sunDir[0] * 200, eye[1] + sunDir[1] * 200, eye[2] + sunDir[2] * 200];
    const clip = this.project(vp, sunPoint);
    const sunScreen = [clip[0] * 0.5 + 0.5, clip[1] * 0.5 + 0.5, 1];
    gl.uniform3fv(gl.getUniformLocation(this.skyProgram, 'uTop'), COLORS.skyTop);
    gl.uniform3fv(gl.getUniformLocation(this.skyProgram, 'uHorizon'), COLORS.skyHorizon);
    gl.uniform3fv(gl.getUniformLocation(this.skyProgram, 'uSun'), sunScreen);
    gl.uniform1f(gl.getUniformLocation(this.skyProgram, 'uSunVis'), 0.55);
    const skyLoc = gl.getAttribLocation(this.skyProgram, 'aPos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.enableVertexAttribArray(skyLoc);
    gl.vertexAttribPointer(skyLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    gl.disableVertexAttribArray(skyLoc);
    gl.enable(gl.DEPTH_TEST);

    // Opaque voxels
    gl.useProgram(this.worldProgram);
    const w = this.worldProgram;
    gl.uniformMatrix4fv(gl.getUniformLocation(w, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(w, 'uFog'), COLORS.fog);
    gl.uniform1f(gl.getUniformLocation(w, 'uFogNear'), 46);
    gl.uniform1f(gl.getUniformLocation(w, 'uFogFar'), 190);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTexture);
    gl.uniform1i(gl.getUniformLocation(w, 'uAtlas'), 0);
    const aPos = gl.getAttribLocation(w, 'aPos');
    const aUV = gl.getAttribLocation(w, 'aUV');
    const aShade = gl.getAttribLocation(w, 'aShade');

    for (const chunk of this.chunks.values()) {
      if (!chunk) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.buffer);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 24, 12);
      gl.enableVertexAttribArray(aShade);
      gl.vertexAttribPointer(aShade, 1, gl.FLOAT, false, 24, 20);
      gl.drawArrays(gl.TRIANGLES, 0, chunk.count);
    }

    // Selection wireframe
    if (target) this.drawWireBox(target.x, target.y, target.z, vp);

    // Water
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.waterProgram);
    const wp = this.waterProgram;
    gl.uniformMatrix4fv(gl.getUniformLocation(wp, 'uVP'), false, vp);
    gl.uniform1f(gl.getUniformLocation(wp, 'uLevel'), waterLevel);
    gl.uniform1f(gl.getUniformLocation(wp, 'uTime'), time);
    gl.uniform3fv(gl.getUniformLocation(wp, 'uDeep'), COLORS.waterDeep);
    gl.uniform3fv(gl.getUniformLocation(wp, 'uShallow'), COLORS.waterShallow);
    gl.uniform3fv(gl.getUniformLocation(wp, 'uCam'), eye);
    gl.uniform3fv(gl.getUniformLocation(wp, 'uFog'), COLORS.fog);
    const wPos = gl.getAttribLocation(wp, 'aXZ');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuffer);
    gl.enableVertexAttribArray(wPos);
    gl.vertexAttribPointer(wPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.waterIndexBuffer);
    gl.drawElements(gl.TRIANGLES, this.waterCount, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(wPos);

    // Glows: crystals, beacon beam, beacon core
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.spriteProgram);
    const sp = this.spriteProgram;
    gl.uniformMatrix4fv(gl.getUniformLocation(sp, 'uVP'), false, vp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glowTexture);
    gl.uniform1i(gl.getUniformLocation(sp, 'uTex'), 0);
    const cornerLoc = gl.getAttribLocation(sp, 'aCorner');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    gl.enableVertexAttribArray(cornerLoc);
    gl.vertexAttribPointer(cornerLoc, 2, gl.FLOAT, false, 0, 0);
    const right = [Math.cos(camera.yaw), 0, Math.sin(camera.yaw)];
    const up = [0, 1, 0];
    const pulse = 0.86 + Math.sin(time * 2.2) * 0.14;

    for (const crystal of crystals) {
      if (crystal.taken) continue;
      this.drawSprite(sp, [crystal.x + 0.5, crystal.y + 0.5, crystal.z + 0.5], [2.6 * pulse, 2.6 * pulse], [0.44, 1.0, 0.9], 0.6, right, up);
    }
    if (beacon && beacon.lit) {
      gl.bindTexture(gl.TEXTURE_2D, this.beamTexture);
      const base = [beacon.x + 0.5, beacon.y + 0.5, beacon.z + 0.5];
      const beamUp = [0, 1, 0];
      for (let i = 0; i < 2; i++) {
        const angle = time * 0.35 + i * Math.PI / 2;
        const dirR = [Math.cos(angle), 0, Math.sin(angle)];
        this.drawSprite(sp, [base[0], base[1] + 18, base[2]], [1.7, 36], [1.0, 0.9, 0.62], 0.8, dirR, beamUp);
      }
      gl.bindTexture(gl.TEXTURE_2D, this.glowTexture);
      this.drawSprite(sp, [base[0], base[1] + 1.4, base[2]], [7 * pulse, 7 * pulse], [1.0, 0.86, 0.5], 0.95, right, up);
    }
    gl.disableVertexAttribArray(cornerLoc);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    if (underwater) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.lineProgram);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.lineProgram, 'uVP'), false, mat4Identity());
      gl.uniform4f(gl.getUniformLocation(this.lineProgram, 'uColor'), 0.03, 0.36, 0.44, 0.32);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
      const lp = gl.getAttribLocation(this.lineProgram, 'aPos');
      gl.enableVertexAttribArray(lp);
      gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
      gl.disableVertexAttribArray(lp);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
    }
  }

  project(vp, point) {
    const x = point[0], y = point[1], z = point[2];
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.0001) return [0, 0, 0];
    return [cx / cw, cy / cw, 1];
  }

  drawSprite(sp, center, size, color, alpha, right, up) {
    const gl = this.gl;
    gl.uniform3fv(gl.getUniformLocation(sp, 'uCenter'), center);
    gl.uniform2fv(gl.getUniformLocation(sp, 'uSize'), size);
    gl.uniform3fv(gl.getUniformLocation(sp, 'uRight'), right);
    gl.uniform3fv(gl.getUniformLocation(sp, 'uUp'), up);
    gl.uniform3fv(gl.getUniformLocation(sp, 'uColor'), color);
    gl.uniform1f(gl.getUniformLocation(sp, 'uAlpha'), alpha);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
  }

  drawWireBox(x, y, z, vp) {
    const gl = this.gl;
    const e = 0.003;
    const a = [x - e, y - e, z - e], b = [x + 1 + e, y + 1 + e, z + 1 + e];
    const lines = [
      [a[0], a[1], a[2], b[0], a[1], a[2]], [b[0], a[1], a[2], b[0], a[1], b[2]],
      [b[0], a[1], b[2], a[0], a[1], b[2]], [a[0], a[1], b[2], a[0], a[1], a[2]],
      [a[0], b[1], a[2], b[0], b[1], a[2]], [b[0], b[1], a[2], b[0], b[1], b[2]],
      [b[0], b[1], b[2], a[0], b[1], b[2]], [a[0], b[1], b[2], a[0], b[1], a[2]],
      [a[0], a[1], a[2], a[0], b[1], a[2]], [b[0], a[1], a[2], b[0], b[1], a[2]],
      [b[0], a[1], b[2], b[0], b[1], b[2]], [a[0], a[1], b[2], a[0], b[1], b[2]],
    ];
    const verts = [];
    for (const l of lines) verts.push(...l);
    gl.useProgram(this.lineProgram);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.lineProgram, 'uVP'), false, vp);
    gl.uniform4f(gl.getUniformLocation(this.lineProgram, 'uColor'), 1, 1, 1, 0.75);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    const loc = gl.getAttribLocation(this.lineProgram, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, verts.length / 3);
    gl.disableVertexAttribArray(loc);
  }
}

export { BLOCKS };
