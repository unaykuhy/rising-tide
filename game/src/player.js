// First-person movement in a block world: AABB collision, jumping, swimming
// and the one number the whole run hangs on — how high you have climbed.

import { PLAYER } from './config.js';

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.pos = [spawn[0], spawn[1], spawn[2]];
    this.vel = [0, 0, 0];
    this.yaw = spawn[3] ?? 0;
    this.pitch = spawn[4] ?? 0;
    this.maxY = this.pos[1];
    this.onGround = false;
    this.inWater = false;
    this.swimming = false;
    this.bob = 0;
  }

  eyePosition() {
    const bobY = this.onGround ? Math.sin(this.bob * 9) * 0.028 : 0;
    return [this.pos[0], this.pos[1] + PLAYER.eye + bobY, this.pos[2]];
  }

  lookDir() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    return [sy * cp, sp, -cy * cp];
  }

  collidesAt(x, y, z) {
    const w = PLAYER.width / 2;
    const h = PLAYER.height;
    const eps = 0.001;
    const x0 = Math.floor(x - w + eps), x1 = Math.floor(x + w - eps);
    const y0 = Math.floor(y + eps), y1 = Math.floor(y + h - eps);
    const z0 = Math.floor(z - w + eps), z1 = Math.floor(z + w - eps);
    for (let by = y0; by <= y1; by++) {
      for (let bz = z0; bz <= z1; bz++) {
        for (let bx = x0; bx <= x1; bx++) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  update(dt, controls, waterLevel) {
    const w = PLAYER.width / 2;
    const h = PLAYER.height;
    const feetInWater = waterLevel > this.pos[1] + 0.08;
    // Knee-deep water already lets you push off the bottom, so a player who
    // wades into a flooded beach can swim up instead of walking the seabed.
    const chestInWater = waterLevel > this.pos[1] + 0.5;
    this.inWater = feetInWater;
    this.swimming = chestInWater;

    let fx = 0, fz = 0;
    if (controls.forward) fz += 1;
    if (controls.back) fz -= 1;
    if (controls.left) fx -= 1;
    if (controls.right) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const speed = this.swimming ? PLAYER.swim : PLAYER.walk;
    const wishX = (fx * cy + fz * sy) * speed;
    const wishZ = (fz * cy - fx * sy) * speed;

    const accel = this.onGround ? 14 : this.swimming ? 8 : 5;
    this.vel[0] += (wishX - this.vel[0]) * Math.min(1, accel * dt);
    this.vel[2] += (wishZ - this.vel[2]) * Math.min(1, accel * dt);

    if (this.swimming) {
      const lift = controls.up ? PLAYER.swimUp : 0;
      const sink = controls.down ? -PLAYER.swimUp * 0.8 : -1.1;
      this.vel[1] += ((lift + sink) - this.vel[1]) * Math.min(1, 7 * dt);
    } else {
      this.vel[1] -= PLAYER.gravity * dt;
      if (controls.up && this.onGround) {
        this.vel[1] = PLAYER.jump;
        this.onGround = false;
      }
    }
    this.vel[1] = Math.max(-38, Math.min(38, this.vel[1]));

    // Horizontal movement, resolved one axis at a time against the voxels.
    const nextX = this.pos[0] + this.vel[0] * dt;
    if (!this.collidesAt(nextX, this.pos[1], this.pos[2])) {
      this.pos[0] = nextX;
    } else {
      this.vel[0] = 0;
    }
    const nextZ = this.pos[2] + this.vel[2] * dt;
    if (!this.collidesAt(this.pos[0], this.pos[1], nextZ)) {
      this.pos[2] = nextZ;
    } else {
      this.vel[2] = 0;
    }

    const nextY = this.pos[1] + this.vel[1] * dt;
    this.onGround = false;
    if (!this.collidesAt(this.pos[0], nextY, this.pos[2])) {
      this.pos[1] = nextY;
    } else {
      if (this.vel[1] < 0) {
        this.pos[1] = Math.floor(nextY) + 1;
        this.onGround = true;
      } else {
        this.pos[1] = Math.floor(nextY + h) - h - 0.002;
      }
      this.vel[1] = 0;
    }

    // Nudge out of a block if a place or a rising tide trapped the body, but
    // never climb more than one block doing it.
    let guard = 0;
    const trappedAt = this.pos[1];
    while (this.collidesAt(this.pos[0], this.pos[1], this.pos[2]) && guard++ < 4) {
      this.pos[1] += 0.25;
      if (this.pos[1] - trappedAt > 1.01) break;
    }

    this.pos[0] = Math.max(1.2, Math.min(this.world.size - 1.2, this.pos[0]));
    this.pos[2] = Math.max(1.2, Math.min(this.world.size - 1.2, this.pos[2]));
    if (this.pos[1] < -6) this.pos[1] = this.world.surfaceY(this.pos[0], this.pos[2]);

    this.maxY = Math.max(this.maxY, this.pos[1]);
    if (this.onGround && Math.hypot(this.vel[0], this.vel[2]) > 0.4) {
      this.bob += dt;
    } else {
      this.bob = 0;
    }
  }

  height() {
    return this.maxY;
  }
}
