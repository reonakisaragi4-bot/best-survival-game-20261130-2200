// Emberfall Wilds — the valley: terrain, trees, rocks, berry bushes and the
// structures the player builds. All drawn procedurally on canvas; no images.
import { clamp, mulberry32, noise2, pick } from './utils.js';

export const TILE = 48;
export const WORLD_COLS = 64;
export const WORLD_ROWS = 64;
export const WORLD_W = WORLD_COLS * TILE;
export const WORLD_H = WORLD_ROWS * TILE;

// Terrain codes.
export const GRASS = 0;
export const WATER = 1;
export const SAND = 2;

// A gatherable / buildable thing standing in the world.
export class Prop {
  constructor(kind, x, y) {
    this.kind = kind; // 'tree' | 'rock' | 'bush' | 'tuft' | 'flower' | 'campfire' | 'wall'
    this.x = x;
    this.y = y;
    this.hp = kind === 'tree' ? 3 : kind === 'rock' ? 3 : 1;
    this.maxHp = this.hp;
    this.radius = kind === 'tree' ? 16 : kind === 'rock' ? 20 : kind === 'wall' ? 22 : 14;
    this.solid = kind === 'tree' || kind === 'rock' || kind === 'wall';
    this.regrow = 0; // berry bushes regrow after being picked
    this.phase = Math.random() * Math.PI * 2;
    this.lit = kind === 'campfire'; // campfires burn
    this.wallHp = kind === 'wall' ? 60 : 0;
  }
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
    this.variation = new Float32Array(WORLD_COLS * WORLD_ROWS);
    this.props = [];
    this.time = 0;
    this.generateTerrain();
    this.scatterProps();
  }

  tileAt(col, row) {
    if (col < 0 || row < 0 || col >= WORLD_COLS || row >= WORLD_ROWS) return WATER;
    return this.tiles[row * WORLD_COLS + col];
  }

  tileAtPx(x, y) {
    return this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  isWaterAt(x, y) {
    return this.tileAtPx(x, y) === WATER;
  }

  generateTerrain() {
    const rng = this.rng;
    // Two ponds, placed away from the centre spawn.
    const ponds = [];
    for (let i = 0; i < 2; i++) {
      ponds.push({
        cx: 8 + rng() * (WORLD_COLS - 16),
        cy: 8 + rng() * (WORLD_ROWS - 16),
        rx: 4 + rng() * 3,
        ry: 3 + rng() * 2.5,
      });
    }
    for (let row = 0; row < WORLD_ROWS; row++) {
      for (let col = 0; col < WORLD_COLS; col++) {
        let t = GRASS;
        for (const p of ponds) {
          const dx = (col - p.cx) / p.rx, dy = (row - p.cy) / p.ry;
          const d = dx * dx + dy * dy;
          if (d < 1) { t = WATER; break; }
          if (d < 1.45) { t = SAND; break; }
        }
        this.tiles[row * WORLD_COLS + col] = t;
        this.variation[row * WORLD_COLS + col] = noise2(this.seed, col, row);
      }
    }
  }

  randomLandSpot(minDistFromCenter) {
    const rng = this.rng;
    for (let tries = 0; tries < 60; tries++) {
      const x = (4 + rng() * (WORLD_COLS - 8)) * TILE;
      const y = (4 + rng() * (WORLD_ROWS - 8)) * TILE;
      if (this.isWaterAt(x, y)) continue;
      if (minDistFromCenter && Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < minDistFromCenter) continue;
      return { x, y };
    }
    return { x: WORLD_W / 2 + 120, y: WORLD_H / 2 };
  }

  scatterProps() {
    const rng = this.rng;
    const kinds = [
      ['tree', 150], ['rock', 55], ['bush', 46], ['tuft', 90], ['flower', 70],
    ];
    for (const [kind, count] of kinds) {
      for (let i = 0; i < count; i++) {
        const spot = this.randomLandSpot(220);
        const p = new Prop(kind, spot.x, spot.y);
        if (kind === 'tree') p.hue = pick(rng, ['#2e6b2a', '#357a2e', '#2a5f33']);
        if (kind === 'flower') p.petal = pick(rng, ['#e86a92', '#f2c14e', '#c77dff', '#ffffff']);
        this.props.push(p);
      }
    }
  }

  addStructure(kind, x, y) {
    const p = new Prop(kind, x, y);
    this.props.push(p);
    return p;
  }

  nearestProp(x, y, kinds, maxDist) {
    let best = null, bestD = maxDist;
    for (const p of this.props) {
      if (!kinds.includes(p.kind)) continue;
      if (p.kind === 'bush' && p.regrow > 0) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  // A circle may not pass through water or a solid prop.
  blockedAt(x, y, radius) {
    if (this.isWaterAt(x, y)) return true;
    for (const p of this.props) {
      if (!p.solid) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < p.radius + radius - 4) return true;
    }
    return false;
  }

  update(dt) {
    this.time += dt;
    for (const p of this.props) {
      if (p.kind === 'bush' && p.regrow > 0) p.regrow -= dt;
    }
  }

  // ---- drawing ----
  drawGround(ctx, camX, camY, viewW, viewH, daylight, rain) {
    const col0 = Math.max(0, Math.floor(camX / TILE));
    const row0 = Math.max(0, Math.floor(camY / TILE));
    const col1 = Math.min(WORLD_COLS - 1, Math.ceil((camX + viewW) / TILE));
    const row1 = Math.min(WORLD_ROWS - 1, Math.ceil((camY + viewH) / TILE));
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const i = row * WORLD_COLS + col;
        const v = this.variation[i];
        const px = col * TILE - camX, py = row * TILE - camY;
        const t = this.tiles[i];
        if (t === WATER) {
          const wave = Math.sin(this.time * 1.4 + col * 0.9 + row * 0.6) * 6;
          ctx.fillStyle = `rgb(${38 + wave}, ${92 + wave}, ${138 + wave})`;
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.fillRect(px + ((col * 13 + row * 7) % TILE), py + 10, 18, 2);
        } else if (t === SAND) {
          ctx.fillStyle = `rgb(${196 + v * 14}, ${176 + v * 12}, ${120 + v * 10})`;
          ctx.fillRect(px, py, TILE, TILE);
        } else {
          ctx.fillStyle = `rgb(${74 + v * 26}, ${122 + v * 26}, ${52 + v * 18})`;
          ctx.fillRect(px, py, TILE, TILE);
          // Specks of darker grass.
          if (v > 0.72) {
            ctx.fillStyle = 'rgba(20,60,20,0.35)';
            ctx.fillRect(px + 8 + (v * 20 | 0), py + 12, 5, 9);
            ctx.fillRect(px + 26, py + 28, 4, 8);
          }
        }
      }
    }
    // Soft vignette of dusk over the whole view is applied by the renderer.
    void daylight; void rain;
  }

  drawProp(ctx, p, camX, camY, daylight, t) {
    const x = p.x - camX, y = p.y - camY;
    const sway = Math.sin(t * 1.1 + p.phase) * 2;
    if (p.kind === 'tree') {
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(x - 4, y - 6, 8, 22);
      ctx.fillStyle = p.hue;
      ctx.beginPath();
      ctx.moveTo(x + sway, y - 58);
      ctx.lineTo(x - 20, y - 12);
      ctx.lineTo(x + 20, y - 12);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + sway, y - 74);
      ctx.lineTo(x - 14, y - 38);
      ctx.lineTo(x + 14, y - 38);
      ctx.closePath(); ctx.fill();
      if (p.hp < p.maxHp) this.drawHpBar(ctx, x, y - 84, p.hp / p.maxHp);
    } else if (p.kind === 'rock') {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.ellipse(x, y - 6, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath();
      ctx.ellipse(x - 5, y - 10, 11, 7, -0.3, 0, Math.PI * 2);
      ctx.fill();
      if (p.hp < p.maxHp) this.drawHpBar(ctx, x, y - 28, p.hp / p.maxHp);
    } else if (p.kind === 'bush') {
      if (p.regrow > 0) {
        ctx.fillStyle = '#3f7a35';
        ctx.beginPath(); ctx.ellipse(x, y - 4, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath(); ctx.ellipse(x, y - 6, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d43d5e';
        for (let i = 0; i < 5; i++) {
          const a = p.phase + i * 1.26;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 10, y - 8 + Math.sin(a) * 6, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (p.kind === 'tuft') {
      ctx.strokeStyle = '#c9a94e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(x + i * 5, y);
        ctx.quadraticCurveTo(x + i * 6 + sway, y - 12, x + i * 8 + sway, y - 18);
      }
      ctx.stroke();
    } else if (p.kind === 'flower') {
      ctx.strokeStyle = '#3f7a35';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 12); ctx.stroke();
      ctx.fillStyle = p.petal;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.256 + p.phase;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 5, y - 14 + Math.sin(a) * 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(x, y - 14, 2.6, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'campfire') {
      // Stone ring.
      ctx.fillStyle = '#8d8d94';
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 15, y - 2 + Math.sin(a) * 7, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Logs.
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x + 9, y - 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y + 2); ctx.stroke();
      // Flame.
      const flick = Math.sin(t * 9 + p.phase) * 3 + Math.sin(t * 17) * 1.5;
      ctx.fillStyle = '#ff7a1e';
      ctx.beginPath();
      ctx.moveTo(x, y - 26 - flick);
      ctx.quadraticCurveTo(x + 9, y - 12, x + 5, y - 4);
      ctx.quadraticCurveTo(x, y - 8, x - 5, y - 4);
      ctx.quadraticCurveTo(x - 9, y - 12, x, y - 26 - flick);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(x, y - 18 - flick * 0.6);
      ctx.quadraticCurveTo(x + 5, y - 8, x, y - 4);
      ctx.quadraticCurveTo(x - 5, y - 8, x, y - 18 - flick * 0.6);
      ctx.fill();
    } else if (p.kind === 'wall') {
      ctx.fillStyle = '#8a6b3f';
      ctx.fillRect(x - 22, y - 30, 44, 30);
      ctx.fillStyle = '#6b4a2a';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 22 + i * 11, y - 30, 2, 30);
      ctx.fillStyle = '#a8845a';
      ctx.fillRect(x - 24, y - 34, 48, 6);
      if (p.wallHp < 60) this.drawHpBar(ctx, x, y - 40, p.wallHp / 60);
    }
    void daylight;
  }

  drawHpBar(ctx, x, y, frac) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 14, y, 28, 5);
    ctx.fillStyle = '#7ed957';
    ctx.fillRect(x - 13, y + 1, 26 * clamp(frac, 0, 1), 3);
  }
}
