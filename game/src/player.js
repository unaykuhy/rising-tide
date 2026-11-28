// First-person body: look-relative walking, gravity and jumping on land, and swimming in the tide.
// Final verified build: the body is an axis-aligned box, and collides() is the only collision test.
import { PLAYER } from './config.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false, inWater: false };
  const player = { body, walkPhase: 0, inWater: false };

  function spawn(point) {
    body.x = point.x;
    body.y = point.y;
    body.z = point.z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.yaw = point.yaw;
    body.pitch = -0.06;
    body.onGround = true;
    player.walkPhase = 0;
  }

  function collides(px, py, pz) {
    const halfW = PLAYER.width / 2;
    const halfD = PLAYER.depth / 2;
    const x0 = Math.floor(px - halfW + 1e-4);
    const x1 = Math.floor(px + halfW - 1e-4);
    const y0 = Math.floor(py + 1e-4);
    const y1 = Math.floor(py + PLAYER.height - 1e-4);
    const z0 = Math.floor(pz - halfD + 1e-4);
    const z1 = Math.floor(pz + halfD - 1e-4);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          if (world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function moveAxis(axis, delta) {
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.1));
    const slice = delta / steps;
    for (let i = 0; i < steps; i++) {
      const nx = axis === 'x' ? body.x + slice : body.x;
      const ny = axis === 'y' ? body.y + slice : body.y;
      const nz = axis === 'z' ? body.z + slice : body.z;
      if (!collides(nx, ny, nz)) {
        body.x = nx;
        body.y = ny;
        body.z = nz;
      } else {
        return true;
      }
    }
    return false;
  }

  function overlaps(cx, cy, cz) {
    const halfW = PLAYER.width / 2;
    const halfD = PLAYER.depth / 2;
    return cx + 1 > body.x - halfW && cx < body.x + halfW
      && cy + 1 > body.y && cy < body.y + PLAYER.height
      && cz + 1 > body.z - halfD && cz < body.z + halfD;
  }

  function update(dt, controls, waterLevel) {
    player.inWater = waterLevel > body.y + 0.45;

    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    let forward = 0, strafe = 0;
    if (controls.forward) forward += 1;
    if (controls.backward) forward -= 1;
    if (controls.right) strafe += 1;
    if (controls.left) strafe -= 1;
    const length = Math.hypot(forward, strafe) || 1;
    // yaw 0 looks down -Z in the rendered camera, so forward is (-sin, -cos).
    const wishX = (-sin * forward + cos * strafe) / length;
    const wishZ = (-cos * forward - sin * strafe) / length;
    const speed = player.inWater ? PLAYER.swimSpeed : PLAYER.speed;
    const grip = player.inWater ? 7 : 14;
    body.vx += (wishX * speed - body.vx) * Math.min(1, grip * dt);
    body.vz += (wishZ * speed - body.vz) * Math.min(1, grip * dt);

    if (player.inWater) {
      const shallow = waterLevel - body.y < 1.25;
      if (controls.jump && body.onGround && shallow) {
        body.vy = PLAYER.jump * 0.78;
      } else {
        const target = controls.jump ? PLAYER.swimUp : controls.dive ? -PLAYER.swimDown : -PLAYER.swimSink;
        body.vy += (target - body.vy) * Math.min(1, 5 * dt);
      }
    } else {
      if (controls.jump && body.onGround) body.vy = PLAYER.jump;
      body.vy -= PLAYER.gravity * dt;
      if (body.vy < -38) body.vy = -38;
    }

    // A one block step up, so walking onto a beach or a low step does not need a jump.
    const targetX = body.x + body.vx * dt;
    const targetZ = body.z + body.vz * dt;
    if ((body.onGround || player.inWater) && collides(targetX, body.y, targetZ)
      && !collides(targetX, body.y + PLAYER.step, targetZ)
      && !collides(body.x, body.y + PLAYER.step, body.z)) {
      body.y += PLAYER.step;
    }

    const startX = body.x, startZ = body.z;
    const hitX = moveAxis('x', body.vx * dt);
    if (hitX) body.vx = 0;
    const hitZ = moveAxis('z', body.vz * dt);
    if (hitZ) body.vz = 0;
    const travelled = Math.hypot(body.x - startX, body.z - startZ);
    if (travelled > 0.001) player.walkPhase += travelled * 2.4;

    // Vertical move.
    body.onGround = false;
    const falling = body.vy < 0;
    const blockedY = moveAxis('y', body.vy * dt);
    if (blockedY) {
      if (falling) {
        body.y = Math.floor(body.y + 0.0001);
        body.onGround = true;
      }
      body.vy = 0;
    }

    // Keep the body inside the world's sides.
    const halfW = PLAYER.width / 2;
    if (body.x < halfW) body.x = halfW;
    if (body.x > world.width - halfW) body.x = world.width - halfW;
    if (body.z < halfW) body.z = halfW;
    if (body.z > world.depth - halfW) body.z = world.depth - halfW;

  }

  return { body, player, spawn, update, overlaps, collides };
}
