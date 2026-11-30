// Emberfall Wilds — the creatures: ember wolves that hunt at night, and
// shy valley deer that wander by day and flee from danger.
import { clamp, dist } from './utils.js';

export class Wolf {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 16;
    this.hp = 30;
    this.maxHp = 30;
    this.speed = 132;
    this.damage = 8;
    this.attackCooldown = 0;
    this.biteTimer = 0;
    this.walkPhase = Math.random() * 6;
    this.facing = 1;
    this.hurtFlash = 0;
    this.howlTimer = 2 + Math.random() * 6;
    this.dead = false;
  }

  update(dt, player, world, fires) {
    if (this.dead) return;
    this.walkPhase += dt * 9;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.biteTimer > 0) this.biteTimer -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    this.howlTimer -= dt;

    const d = dist(this.x, this.y, player.x, player.y);
    // Wolves will not step into a campfire's glow unless the player is inside it.
    let tx = player.x, ty = player.y;
    for (const f of fires) {
      const fd = dist(this.x, this.y, f.x, f.y);
      const pd = dist(player.x, player.y, f.x, f.y);
      if (fd < 150 && pd > 150) {
        // Circle the fire instead of charging through it.
        const a = Math.atan2(this.y - f.y, this.x - f.x);
        tx = f.x + Math.cos(a + 0.6) * 170;
        ty = f.y + Math.sin(a + 0.6) * 170;
      }
    }
    const td = dist(this.x, this.y, tx, ty);
    if (td > 4) {
      const nx = this.x + ((tx - this.x) / td) * this.speed * dt;
      const ny = this.y + ((ty - this.y) / td) * this.speed * dt;
      if (!world.blockedAt(nx, ny, this.radius)) { this.x = nx; this.y = ny; }
      else if (!world.blockedAt(nx, this.y, this.radius)) this.x = nx;
      else if (!world.blockedAt(this.x, ny, this.radius)) this.y = ny;
      this.facing = tx > this.x ? 1 : -1;
    }
    // Bite when close.
    if (d < this.radius + player.radius + 6 && this.attackCooldown <= 0 && !player.dead) {
      this.attackCooldown = 1.1;
      this.biteTimer = 0.35;
      player.hurt(this.damage);
      return 'bite';
    }
    return null;
  }

  hurt(amount) {
    this.hp -= amount;
    this.hurtFlash = 0.25;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
  }

  draw(ctx, camX, camY, t) {
    const x = this.x - camX, y = this.y - camY;
    const bob = Math.sin(this.walkPhase) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(x, y + 10, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    const body = this.hurtFlash > 0 ? '#c9c9c9' : '#5a5a66';
    // Tail.
    ctx.strokeStyle = body; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - this.facing * 16, y - 6);
    ctx.quadraticCurveTo(x - this.facing * 26, y - 12 + bob, x - this.facing * 22, y - 2);
    ctx.stroke();
    // Body.
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(x, y - 6 + bob * 0.4, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Head.
    const hx = x + this.facing * 18, hy = y - 12 + bob * 0.4;
    ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 6); ctx.lineTo(hx - 8, hy - 15); ctx.lineTo(hx - 1, hy - 8);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy - 8); ctx.lineTo(hx + 5, hy - 16); ctx.lineTo(hx + 8, hy - 6);
    ctx.closePath(); ctx.fill();
    // Snout + glowing ember eyes.
    ctx.fillStyle = '#3c3c46';
    ctx.beginPath(); ctx.ellipse(hx + this.facing * 8, hy + 2, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5a1e';
    ctx.beginPath(); ctx.arc(hx + this.facing * 3, hy - 2, 1.8, 0, Math.PI * 2); ctx.fill();
    // Legs.
    ctx.strokeStyle = '#454550'; ctx.lineWidth = 4;
    const lp = Math.sin(this.walkPhase) * 4;
    ctx.beginPath(); ctx.moveTo(x - 10, y + 2); ctx.lineTo(x - 10 + lp, y + 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 10, y + 2); ctx.lineTo(x + 10 - lp, y + 10); ctx.stroke();
    if (this.hp < this.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 14, y - 30, 28, 5);
      ctx.fillStyle = '#ff6a4a';
      ctx.fillRect(x - 13, y - 29, 26 * clamp(this.hp / this.maxHp, 0, 1), 3);
    }
    void t;
  }
}

export class Deer {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 14;
    this.speed = 70;
    this.wanderTimer = 0;
    this.dirX = 0;
    this.dirY = 0;
    this.walkPhase = Math.random() * 6;
    this.facing = 1;
    this.fleeing = false;
  }

  update(dt, player, wolves, world) {
    this.walkPhase += dt * 6;
    this.wanderTimer -= dt;
    let fx = 0, fy = 0;
    const pd = dist(this.x, this.y, player.x, player.y);
    if (pd < 130) { fx = this.x - player.x; fy = this.y - player.y; this.fleeing = true; }
    for (const w of wolves) {
      if (!w.dead && dist(this.x, this.y, w.x, w.y) < 160) {
        fx += this.x - w.x; fy += this.y - w.y; this.fleeing = true;
      }
    }
    if (this.fleeing) {
      const l = Math.hypot(fx, fy) || 1;
      const nx = this.x + (fx / l) * this.speed * 1.7 * dt;
      const ny = this.y + (fy / l) * this.speed * 1.7 * dt;
      if (!world.blockedAt(nx, ny, this.radius)) { this.x = nx; this.y = ny; }
      this.facing = fx > 0 ? 1 : -1;
      if (pd > 260) this.fleeing = false;
      return;
    }
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 2 + Math.random() * 4;
      const a = Math.random() * Math.PI * 2;
      this.dirX = Math.cos(a); this.dirY = Math.sin(a);
    }
    const nx = this.x + this.dirX * this.speed * 0.4 * dt;
    const ny = this.y + this.dirY * this.speed * 0.4 * dt;
    if (!world.blockedAt(nx, ny, this.radius)) { this.x = nx; this.y = ny; }
    if (this.dirX !== 0) this.facing = this.dirX > 0 ? 1 : -1;
  }

  draw(ctx, camX, camY) {
    const x = this.x - camX, y = this.y - camY;
    const bob = Math.sin(this.walkPhase) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 10, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a9805a';
    ctx.beginPath(); ctx.ellipse(x, y - 6 + bob * 0.4, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
    const hx = x + this.facing * 14, hy = y - 16 + bob * 0.4;
    ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx - 3, hy - 6); ctx.lineTo(hx - 5, hy - 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + 3, hy - 6); ctx.lineTo(hx + 5, hy - 13); ctx.stroke();
    ctx.fillStyle = '#2c2018';
    ctx.beginPath(); ctx.arc(hx + this.facing * 3, hy - 1, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6b45'; ctx.lineWidth = 3;
    const lp = Math.sin(this.walkPhase) * 3;
    ctx.beginPath(); ctx.moveTo(x - 8, y + 2); ctx.lineTo(x - 8 + lp, y + 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + 8 - lp, y + 10); ctx.stroke();
  }
}
