// Emberfall Wilds — the survivor: movement, gathering swings, axe attacks,
// hunger and health. Drawn as a little hooded wanderer with a backpack.
import { clamp, dist } from './utils.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 15;
    this.speed = 175;
    this.facing = 1; // 1 right, -1 left
    this.walkPhase = 0;
    this.moving = false;
    this.hp = 100;
    this.maxHp = 100;
    this.hunger = 100;
    this.maxHunger = 100;
    this.inv = { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0 };
    this.hasSpear = false;
    this.swingTimer = 0; // axe swing cooldown
    this.swingAnim = 0; // swing animation progress
    this.hurtTimer = 0; // red flash after taking damage
    this.target = null; // prop being gathered, or null
    this.attackTarget = null; // wolf being attacked
    this.dead = false;
  }

  add(item, n) {
    this.inv[item] = (this.inv[item] || 0) + n;
  }

  take(item, n) {
    if ((this.inv[item] || 0) < n) return false;
    this.inv[item] -= n;
    return true;
  }

  has(item, n) {
    return (this.inv[item] || 0) >= n;
  }

  // Move with collision against water and solid props. Returns true if moved.
  move(dx, dy, dt, world) {
    if (this.dead) return false;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) { this.moving = false; return false; }
    dx /= len; dy /= len;
    const nx = this.x + dx * this.speed * dt;
    const ny = this.y + dy * this.speed * dt;
    // Try full move, then each axis separately so the player slides along walls.
    if (!world.blockedAt(nx, ny, this.radius)) {
      this.x = nx; this.y = ny;
    } else if (!world.blockedAt(nx, this.y, this.radius)) {
      this.x = nx;
    } else if (!world.blockedAt(this.x, ny, this.radius)) {
      this.y = ny;
    } else {
      this.moving = false;
      return false;
    }
    this.x = clamp(this.x, 24, world.WORLD_W - 24);
    this.y = clamp(this.y, 24, world.WORLD_H - 24);
    if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
    this.walkPhase += dt * 10;
    this.moving = true;
    return true;
  }

  // Walk toward a point (used when clicking a resource to gather it).
  moveToward(tx, ty, dt, world) {
    const d = dist(this.x, this.y, tx, ty);
    if (d < 4) return true;
    return this.move(tx - this.x, ty - this.y, dt, world);
  }

  startSwing() {
    if (this.swingTimer > 0 || this.dead) return false;
    this.swingTimer = 0.38;
    this.swingAnim = 0.38;
    return true;
  }

  get axeDamage() {
    return this.hasSpear ? 18 : 10;
  }

  get axeReach() {
    return this.hasSpear ? 84 : 66;
  }

  hurt(amount) {
    if (this.dead || this.hurtTimer > 0.25) return;
    this.hp -= amount;
    this.hurtTimer = 0.6;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
    }
  }

  eatBerries() {
    if (!this.has('berries', 1) || this.hunger >= this.maxHunger) return false;
    this.take('berries', 1);
    this.hunger = clamp(this.hunger + 22, 0, this.maxHunger);
    this.hp = clamp(this.hp + 4, 0, this.maxHp);
    return true;
  }

  eatMeat(cooked) {
    if (!this.has('meat', 1)) return false;
    this.take('meat', 1);
    if (cooked) {
      this.hunger = clamp(this.hunger + 30, 0, this.maxHunger);
      this.hp = clamp(this.hp + 8, 0, this.maxHp);
    } else {
      this.hunger = clamp(this.hunger + 10, 0, this.maxHunger);
      this.hp = clamp(this.hp - 5, 0, this.maxHp);
    }
    return true;
  }

  update(dt) {
    if (this.swingTimer > 0) this.swingTimer -= dt;
    if (this.swingAnim > 0) this.swingAnim -= dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    // Hunger drains; starving hurts. Well-fed slowly heals.
    if (!this.dead) {
      this.hunger = clamp(this.hunger - dt * 0.55, 0, this.maxHunger);
      if (this.hunger <= 0) this.hp = clamp(this.hp - dt * 2.2, 0, this.maxHp);
      else if (this.hunger > 55 && this.hp > 0) this.hp = clamp(this.hp + dt * 1.1, 0, this.maxHp);
      if (this.hp <= 0) { this.hp = 0; this.dead = true; }
    }
  }

  draw(ctx, camX, camY, t) {
    const x = this.x - camX, y = this.y - camY;
    const bob = this.moving ? Math.sin(this.walkPhase) * 2 : Math.sin(t * 2) * 0.8;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(x, y + 12, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Legs.
    const legSwing = this.moving ? Math.sin(this.walkPhase) * 5 : 0;
    ctx.fillStyle = '#4a3626';
    ctx.fillRect(x - 8 + legSwing, y - 2, 6, 14);
    ctx.fillRect(x + 2 - legSwing, y - 2, 6, 14);
    // Body — rust-red tunic.
    ctx.fillStyle = this.hurtTimer > 0 && Math.floor(t * 12) % 2 === 0 ? '#ff5a3c' : '#b8452a';
    ctx.beginPath();
    ctx.ellipse(x, y - 12 + bob * 0.3, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Backpack.
    ctx.fillStyle = '#7a5a2e';
    ctx.fillRect(x - 15 * this.facing - 4, y - 22 + bob * 0.3, 8, 12);
    // Head + hood.
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath(); ctx.arc(x, y - 32 + bob * 0.3, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.arc(x, y - 33 + bob * 0.3, 11, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 33 + bob * 0.3);
    ctx.quadraticCurveTo(x, y - 48 + bob * 0.3, x + 11, y - 33 + bob * 0.3);
    ctx.closePath(); ctx.fill();
    // Axe, swung when attacking.
    const swing = this.swingAnim > 0 ? Math.sin((1 - this.swingAnim / 0.38) * Math.PI) : 0;
    const armAngle = -0.6 + swing * 2.2;
    const ax = x + this.facing * 12;
    const ay = y - 14 + bob * 0.3;
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + Math.cos(armAngle) * this.facing * 16, ay + Math.sin(armAngle) * 16);
    ctx.stroke();
    ctx.fillStyle = '#b9c0c8';
    ctx.beginPath();
    ctx.arc(ax + Math.cos(armAngle) * this.facing * 18, ay + Math.sin(armAngle) * 18, 6, 0, Math.PI * 2);
    ctx.fill();
    if (this.hasSpear) {
      ctx.strokeStyle = '#8a6b3f'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - this.facing * 14, y - 26);
      ctx.lineTo(x + this.facing * 18, y + 6);
      ctx.stroke();
    }
  }
}
