// Emberfall Wilds — the game itself: loop, day/night cycle, weather, gathering,
// combat, building placement, particles and the demo scenes used for screenshots.
import { World, WORLD_W, WORLD_H } from './world.js';
import { Player } from './player.js';
import { Wolf, Deer } from './creatures.js';
import { RECIPES, canAfford, craftBlockReason, payCost, applyInstantRecipe, nearCampfire } from './crafting.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { sfx, ensureAudio, toggleMute, startFireCrackle, stopFireCrackle } from './audio.js';
import { clamp, dist, smoothstep } from './utils.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const nightCanvas = document.createElement('canvas');
nightCanvas.width = 1280;
nightCanvas.height = 800;
const VIEW_W = 1280;
const VIEW_H = 800;

const DAY_LENGTH = 240; // seconds per full day/night cycle
const NIGHT_START = 0.58; // fraction of the cycle when night falls
const NIGHT_END = 0.96; // fraction when dawn breaks

const params = new URLSearchParams(location.search);
const DEMO = params.get('demo'); // 'day' | 'build' | 'night' | 'craft' — staged scenes

const hud = new Hud();
const input = new Input(canvas);

const game = {
  state: 'title', // 'title' | 'playing' | 'over'
  world: new World(20261130),
  player: null,
  wolves: [],
  deer: [],
  particles: [],
  floats: [], // floating pickup text
  rain: [],
  timeOfDay: 0.22, // 0..1 through the cycle; 0.22 = morning
  day: 1,
  wasNight: false,
  kills: 0,
  gathered: 0,
  raining: false,
  rainTimer: 40,
  placing: null, // recipe being placed, or null
  placingValid: false,
  harvestTimer: 0,
  spawnTimer: 0,
  elapsed: 0,
  muted: false,
};

function newPlayer() {
  return new Player(WORLD_W / 2, WORLD_H / 2 + 40);
}

game.player = newPlayer();

function spawnDeer(n) {
  for (let i = 0; i < n; i++) {
    const spot = game.world.randomLandSpot(300);
    game.deer.push(new Deer(spot.x, spot.y));
  }
}

function spawnWolves(n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 480 + Math.random() * 220;
    const x = clamp(game.player.x + Math.cos(a) * d, 40, WORLD_W - 40);
    const y = clamp(game.player.y + Math.sin(a) * d, 40, WORLD_H - 40);
    game.wolves.push(new Wolf(x, y));
  }
  if (n > 0) {
    hud.message(`🌙 Night falls — ${n} ember ${n === 1 ? 'wolf' : 'wolves'} stalk the dark!`, 'bad');
    sfx.growl();
  }
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (0.4 + Math.random() * 0.6) * speed;
    game.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3,
    });
  }
}

function floatText(x, y, text, color) {
  game.floats.push({ x, y, text, color: color || '#ffd98a', life: 1.2 });
}

function daylightAt(t) {
  // 1 in full day, 0 in deep night, smooth dawn/dusk.
  if (t < 0.5) return 1 - smoothstep(0.5, NIGHT_START, t);
  if (t < NIGHT_END) return 0;
  return smoothstep(NIGHT_END, 1.0, t);
}

function timeName(t, daylight) {
  if (t < 0.08) return 'Dawn';
  if (t < 0.32) return 'Morning';
  if (t < 0.5) return 'Afternoon';
  if (t < NIGHT_START) return 'Dusk';
  if (t < 0.8) return 'Night';
  if (t < NIGHT_END) return 'Deep Night';
  return 'Dawn';
}

// ---- gathering & combat ----

function gatherTick(dt) {
  const p = game.player;
  if (!p.target || p.target.hp <= 0) { p.target = null; game.harvestTimer = 0; return; }
  const prop = p.target;
  const d = dist(p.x, p.y, prop.x, prop.y);
  if (d > 74) {
    // Walk up to it.
    p.moveToward(prop.x, prop.y, dt, game.world);
    return;
  }
  game.harvestTimer -= dt;
  if (game.harvestTimer > 0) return;
  game.harvestTimer = 0.5;
  p.startSwing();
  prop.hp -= 1;
  if (prop.kind === 'tree') {
    sfx.chop();
    burst(prop.x, prop.y - 10, '#c9a94e', 5, 90);
  } else if (prop.kind === 'rock') {
    sfx.rockHit();
    burst(prop.x, prop.y - 6, '#b9b9c0', 5, 90);
  } else {
    sfx.pickup();
  }
  if (prop.hp <= 0) {
    if (prop.kind === 'tree') {
      p.add('wood', 2);
      game.gathered += 2;
      floatText(prop.x, prop.y - 40, '+2 Wood');
      hud.message('Chopped a pine — +2 wood.', 'good');
      game.world.props = game.world.props.filter((q) => q !== prop);
      burst(prop.x, prop.y - 10, '#8a6b3f', 12, 140);
    } else if (prop.kind === 'rock') {
      p.add('stone', 2);
      game.gathered += 2;
      floatText(prop.x, prop.y - 30, '+2 Stone');
      hud.message('Cracked a boulder — +2 stone.', 'good');
      game.world.props = game.world.props.filter((q) => q !== prop);
      burst(prop.x, prop.y - 6, '#8d8d94', 12, 140);
    } else if (prop.kind === 'bush') {
      p.add('berries', 3);
      game.gathered += 3;
      floatText(prop.x, prop.y - 30, '+3 Berries');
      hud.message('Picked a berry bush — +3 berries. It will regrow.', 'good');
      prop.regrow = 90;
      prop.hp = 1;
    } else if (prop.kind === 'tuft') {
      p.add('fiber', 2);
      game.gathered += 2;
      floatText(prop.x, prop.y - 24, '+2 Fiber');
      hud.message('Cut dry grass — +2 fiber.', 'good');
      game.world.props = game.world.props.filter((q) => q !== prop);
    }
    p.target = null;
    hud.setInventory(p.inv);
  }
}

function attackTick(dt) {
  const p = game.player;
  if (!p.attackTarget || p.attackTarget.dead) { p.attackTarget = null; return; }
  const w = p.attackTarget;
  const d = dist(p.x, p.y, w.x, w.y);
  if (d > p.axeReach + 10) {
    p.moveToward(w.x, w.y, dt, game.world);
    return;
  }
  if (p.swingTimer <= 0) {
    p.startSwing();
    sfx.chop();
    w.hurt(p.axeDamage);
    burst(w.x, w.y - 8, '#ff6a4a', 7, 120);
    floatText(w.x, w.y - 30, `-${p.axeDamage}`, '#ff9a7a');
    if (w.dead) {
      game.kills += 1;
      p.add('meat', 2);
      game.gathered += 2;
      floatText(w.x, w.y - 44, '+2 Meat', '#e8b98a');
      hud.message('Wolf driven off — +2 meat. Cook it at a campfire!', 'good');
      sfx.wolfDie();
      hud.setInventory(p.inv);
      p.attackTarget = null;
    }
  }
}

function handleClick(click) {
  const p = game.player;
  if (game.state !== 'playing' || p.dead) return;
  ensureAudio();
  const wx = click.x + game.camX;
  const wy = click.y + game.camY;

  // Placement mode: click sets the structure down.
  if (game.placing) {
    if (game.placingValid) {
      const recipe = game.placing;
      payCost(p, recipe);
      const prop = game.world.addStructure(recipe.kind, wx, wy);
      if (recipe.kind === 'campfire') {
        hud.message('Campfire lit! Its glow keeps the wolves at bay.', 'good');
        startFireCrackle();
      } else {
        hud.message('Wooden wall raised.', 'good');
      }
      sfx.build();
      burst(wx, wy - 10, '#ffb347', 10, 120);
      game.placing = null;
      hud.setInventory(p.inv);
      hud.refreshCraft(p, game.world);
    } else {
      hud.message('Cannot build there — too close to something, or in the water.', 'bad');
    }
    return;
  }

  // Click a wolf to attack it.
  let bestWolf = null, bestD = 320;
  for (const w of game.wolves) {
    if (w.dead) continue;
    const d = dist(wx, wy, w.x, w.y);
    if (d < bestD) { bestWolf = w; bestD = d; }
  }
  if (bestWolf && bestD < 60) {
    p.attackTarget = bestWolf;
    p.target = null;
    return;
  }
  // Click a resource to gather it.
  const prop = game.world.nearestProp(wx, wy, ['tree', 'rock', 'bush', 'tuft'], 60);
  if (prop) {
    p.target = prop;
    p.attackTarget = null;
    return;
  }
  // Otherwise walk toward the click.
  p.target = null;
  p.attackTarget = null;
  p.walkDest = { x: wx, y: wy };
}

// ---- crafting ----

hud.onCraft = (recipeId) => {
  const p = game.player;
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || game.state !== 'playing') return;
  const blocked = craftBlockReason(p, recipe, game.world);
  if (blocked) { hud.message(blocked + '.', 'bad'); return; }
  ensureAudio();
  if (recipe.place) {
    game.placing = recipe;
    hud.message(`Placing ${recipe.name} — click a clear spot near you. Right-click or Esc to cancel.`, '');
    sfx.click();
    return;
  }
  payCost(p, recipe);
  const msg = applyInstantRecipe(p, recipe);
  hud.message(msg, 'good');
  sfx.craft();
  hud.setInventory(p.inv);
  hud.refreshCraft(p, game.world);
};

hud.onStart = () => {
  ensureAudio();
  startGame();
};

hud.onRestart = () => {
  ensureAudio();
  startGame();
};

input.onKey = (code) => {
  if (code === 'KeyM') {
    game.muted = toggleMute();
    hud.message(game.muted ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (game.state === 'over' && (code === 'KeyR' || code === 'Enter')) { startGame(); return; }
  if (game.state === 'title' && (code === 'Enter' || code === 'Space')) { startGame(); return; }
  if (game.state !== 'playing') return;
  if (code === 'KeyC') { hud.toggleCraft(game.player, game.world); sfx.click(); }
  if (code === 'KeyE') {
    if (game.player.eatBerries()) {
      sfx.eat();
      hud.message('Ate berries. +22 hunger.', 'good');
      hud.setInventory(game.player.inv);
      hud.setBars(game.player.hp, game.player.maxHp, game.player.hunger, game.player.maxHunger);
    } else {
      hud.message('No berries to eat — or already full.', 'bad');
    }
  }
  if (code === 'Space') {
    // Swing at the nearest wolf in reach, else a harmless practice swing.
    const p = game.player;
    let best = null, bestD = p.axeReach + 14;
    for (const w of game.wolves) {
      if (w.dead) continue;
      const d = dist(p.x, p.y, w.x, w.y);
      if (d < bestD) { best = w; bestD = d; }
    }
    if (best) {
      p.attackTarget = best;
      p.target = null;
    } else if (p.startSwing()) {
      sfx.chop();
    }
  }
  if (code === 'Escape') game.placing = null;
};

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  game.placing = null;
});

// ---- game flow ----

function startGame() {
  game.world = new World(20261130);
  game.player = newPlayer();
  game.wolves = [];
  game.deer = [];
  game.particles = [];
  game.floats = [];
  game.timeOfDay = 0.22;
  game.day = 1;
  game.wasNight = false;
  game.kills = 0;
  game.gathered = 0;
  game.raining = false;
  game.rainTimer = 30 + Math.random() * 40;
  game.placing = null;
  game.state = 'playing';
  spawnDeer(4);
  hud.showGame();
  hud.setInventory(game.player.inv);
  hud.setBars(100, 100, 100, 100);
  hud.message('Day 1 — gather wood, stone and berries before dark.', '');
  stopFireCrackle();
  applyDemoScene();
}

function applyDemoScene() {
  // Staged starting states for screenshots (?demo=...). The game is fully
  // playable from any of them; they only pre-arrange what the camera sees.
  if (!DEMO) return;
  const p = game.player;
  const w = game.world;
  // Find a buildable land spot near (x, y): never water, never on a prop.
  const landNear = (x, y) => {
    for (let r = 0; r <= 320; r += 40) {
      for (let a = 0; a < 8; a++) {
        const nx = x + Math.cos((a / 8) * Math.PI * 2) * r;
        const ny = y + Math.sin((a / 8) * Math.PI * 2) * r;
        if (!w.isWaterAt(nx, ny) && !w.blockedAt(nx, ny, 24)) return { x: nx, y: ny };
      }
    }
    return { x, y };
  };
  if (DEMO === 'day') {
    game.timeOfDay = 0.3;
    p.add('wood', 2); p.add('stone', 1); p.add('berries', 2);
    // Stand beside a berry bush and a pine so the shot reads "gathering".
    const bush = w.nearestProp(p.x, p.y, ['bush'], 500);
    if (bush) { p.x = bush.x - 70; p.y = bush.y + 30; p.target = bush; }
  } else if (DEMO === 'build') {
    game.timeOfDay = 0.36;
    p.add('wood', 8); p.add('stone', 6); p.add('berries', 4); p.add('fiber', 3);
    const fireSpot = landNear(p.x + 110, p.y - 50);
    w.addStructure('campfire', fireSpot.x, fireSpot.y);
    const wall1 = landNear(fireSpot.x + 90, fireSpot.y + 40);
    const wall2 = landNear(fireSpot.x + 90, fireSpot.y - 70);
    w.addStructure('wall', wall1.x, wall1.y);
    w.addStructure('wall', wall2.x, wall2.y);
    // Stand by the fire, chopping the nearest pine.
    p.x = fireSpot.x - 110; p.y = fireSpot.y + 40;
    const tree = w.nearestProp(fireSpot.x, fireSpot.y, ['tree'], 500);
    if (tree) p.target = tree;
    startFireCrackle();
  } else if (DEMO === 'night') {
    game.timeOfDay = 0.72;
    p.add('wood', 6); p.add('stone', 4); p.add('berries', 2); p.add('meat', 1);
    const fireSpot = landNear(p.x + 110, p.y - 50);
    w.addStructure('campfire', fireSpot.x, fireSpot.y);
    spawnWolves(3);
    // Pull two wolves close to the player so the threat is on screen.
    if (game.wolves[0]) { game.wolves[0].x = p.x + 170; game.wolves[0].y = p.y + 60; }
    if (game.wolves[1]) { game.wolves[1].x = p.x - 210; game.wolves[1].y = p.y - 90; }
    // Already night: don't let the update loop spawn a second pack.
    game.wasNight = true;
    startFireCrackle();
  } else if (DEMO === 'craft') {
    game.timeOfDay = 0.42;
    p.add('wood', 9); p.add('stone', 7); p.add('berries', 5); p.add('fiber', 4); p.add('meat', 2);
    const fireSpot = landNear(p.x + 120, p.y - 60);
    w.addStructure('campfire', fireSpot.x, fireSpot.y);
    hud.toggleCraft(p, w);
    startFireCrackle();
  }
  hud.setInventory(p.inv);
}

// ---- update ----

function update(dt) {
  const p = game.player;
  game.elapsed += dt;
  game.world.update(dt);

  // Clock.
  const prevTime = game.timeOfDay;
  game.timeOfDay += dt / DAY_LENGTH;
  if (game.timeOfDay >= 1) {
    game.timeOfDay -= 1;
    game.day += 1;
    hud.message(`☀️ Day ${game.day} dawns. You survived the night!`, 'good');
    sfx.dawn();
    for (const w of game.wolves) w.dead = true; // the pack melts away at dawn
    game.wolves = [];
  }
  const daylight = daylightAt(game.timeOfDay);
  const isNight = daylight < 0.25;
  if (isNight && !game.wasNight) {
    hud.message('🌙 Night falls — stay near your fire!', 'bad');
    sfx.dusk();
    spawnWolves(Math.min(2 + game.day, 5));
  }
  if (!isNight && game.wasNight) hud.message('☀️ Dawn breaks — the wolves are gone.', 'good');
  game.wasNight = isNight;

  // Weather: rain comes and goes.
  game.rainTimer -= dt;
  if (game.rainTimer <= 0) {
    game.raining = !game.raining;
    game.rainTimer = game.raining ? 18 + Math.random() * 22 : 45 + Math.random() * 60;
    if (game.raining) hud.message('🌧️ Rain rolls in over the valley.', '');
  }
  if (game.raining) {
    for (let i = 0; i < 3; i++) {
      game.rain.push({
        x: game.camX + Math.random() * VIEW_W,
        y: game.camY - 10,
        vx: -60, vy: 520,
      });
    }
  }
  for (const r of game.rain) { r.x += r.vx * dt; r.y += r.vy * dt; }
  game.rain = game.rain.filter((r) => r.y < game.camY + VIEW_H + 20);

  // Movement.
  const mx = input.moveX, my = input.moveY;
  if (mx !== 0 || my !== 0) {
    p.move(mx, my, dt, game.world);
    p.target = null;
    p.walkDest = null;
  } else if (p.walkDest) {
    const arrived = p.moveToward(p.walkDest.x, p.walkDest.y, dt, game.world);
    if (arrived || dist(p.x, p.y, p.walkDest.x, p.walkDest.y) < 10) p.walkDest = null;
  }

  // Clicks.
  for (const click of input.takeClicks()) handleClick(click);

  // Gathering / combat.
  if (p.target) gatherTick(dt);
  if (p.attackTarget) attackTick(dt);
  p.update(dt);

  // Creatures.
  const fires = game.world.props.filter((q) => q.kind === 'campfire');
  for (const w of game.wolves) {
    const ev = w.update(dt, p, game.world, fires);
    if (ev === 'bite') {
      sfx.hurt();
      burst(p.x, p.y - 10, '#ff6a4a', 6, 110);
      hud.message('A wolf bites you! Fight back or get to your fire.', 'bad');
      if (w.howlTimer <= 0) { sfx.growl(); w.howlTimer = 8; }
    }
  }
  game.wolves = game.wolves.filter((w) => !w.dead);
  for (const d of game.deer) d.update(dt, p, game.wolves, game.world);

  // Campfire crackle near the player.
  if (fires.some((f) => dist(p.x, p.y, f.x, f.y) < 260)) startFireCrackle();
  else stopFireCrackle();

  // Placement preview validity.
  if (game.placing) {
    const wx = input.mouseX + game.camX, wy = input.mouseY + game.camY;
    const near = dist(wx, wy, p.x, p.y) < 190;
    const blocked = game.world.blockedAt(wx, wy, 24) || game.world.isWaterAt(wx, wy);
    game.placingValid = near && !blocked;
  }

  // Particles and floating text.
  for (const pt of game.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt; pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const f of game.floats) { f.y -= 34 * dt; f.life -= dt; }
  game.floats = game.floats.filter((f) => f.life > 0);

  // HUD.
  hud.setDay(game.day, timeName(game.timeOfDay, daylight), game.raining ? '🌧️ Rain' : (isNight ? '🌙 Night' : '☀️ Clear'));
  hud.setBars(p.hp, p.maxHp, p.hunger, p.maxHunger);
  if (hud.craftOpen && Math.floor(game.elapsed * 2) !== Math.floor((game.elapsed - dt) * 2)) {
    hud.refreshCraft(p, game.world);
  }

  if (p.dead && game.state === 'playing') {
    game.state = 'over';
    stopFireCrackle();
    hud.showGameOver(game.day, game.kills, game.gathered);
  }
  void prevTime;
}

// ---- render ----

function render() {
  const p = game.player;
  const camX = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const camY = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  game.camX = camX;
  game.camY = camY;
  const t = game.elapsed;
  const daylight = daylightAt(game.timeOfDay);

  game.world.drawGround(ctx, camX, camY, VIEW_W, VIEW_H, daylight, game.raining);

  // Y-sorted draw: props, deer, wolves, player.
  const drawables = [];
  for (const prop of game.world.props) {
    if (prop.x < camX - 80 || prop.x > camX + VIEW_W + 80) continue;
    if (prop.y < camY - 100 || prop.y > camY + VIEW_H + 80) continue;
    drawables.push({ y: prop.y, draw: () => game.world.drawProp(ctx, prop, camX, camY, daylight, t) });
  }
  for (const d of game.deer) drawables.push({ y: d.y, draw: () => d.draw(ctx, camX, camY) });
  for (const w of game.wolves) drawables.push({ y: w.y, draw: () => w.draw(ctx, camX, camY, t) });
  drawables.push({ y: p.y, draw: () => p.draw(ctx, camX, camY, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Placement ghost.
  if (game.placing) {
    const wx = input.mouseX, wy = input.mouseY;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = game.placingValid ? '#7ed957' : '#ff5a3c';
    ctx.beginPath();
    ctx.arc(wx, wy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.placingValid ? `Click to place ${game.placing.name}` : 'Too far / blocked', wx, wy - 32);
  }

  // Particles.
  for (const pt of game.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - camX - pt.size / 2, pt.y - camY - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // Floating texts.
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - camX, f.y - camY);
  }
  ctx.globalAlpha = 1;

  // Campfire glow.
  for (const prop of game.world.props) {
    if (prop.kind !== 'campfire') continue;
    const gx = prop.x - camX, gy = prop.y - camY;
    const grad = ctx.createRadialGradient(gx, gy - 6, 10, gx, gy - 6, 210);
    grad.addColorStop(0, 'rgba(255,170,60,0.30)');
    grad.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 210, gy - 216, 420, 420);
  }

  // Rain streaks.
  if (game.raining) {
    ctx.strokeStyle = 'rgba(180,200,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of game.rain) {
      ctx.moveTo(r.x - camX, r.y - camY);
      ctx.lineTo(r.x - camX - 4, r.y - camY + 16);
    }
    ctx.stroke();
  }

  // Day/night overlay: dusk blue, then night dark with a lit circle round the player.
  // The overlay is punched on its own offscreen canvas so the holes erase only
  // the darkness, never the world drawn underneath.
  const darkness = (1 - daylight) * (game.raining ? 0.85 : 0.78);
  if (darkness > 0.02) {
    const nc = nightCanvas;
    const nctx = nc.getContext('2d');
    nctx.clearRect(0, 0, VIEW_W, VIEW_H);
    nctx.globalCompositeOperation = 'source-over';
    nctx.fillStyle = `rgba(8, 12, 38, ${darkness})`;
    nctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const lights = [{ x: p.x - camX, y: p.y - camY, r: 210 }];
    for (const prop of game.world.props) {
      if (prop.kind === 'campfire') lights.push({ x: prop.x - camX, y: prop.y - camY, r: 240 });
    }
    nctx.globalCompositeOperation = 'destination-out';
    for (const l of lights) {
      const grad = nctx.createRadialGradient(l.x, l.y, 20, l.x, l.y, l.r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = grad;
      nctx.beginPath(); nctx.arc(l.x, l.y, l.r, 0, Math.PI * 2); nctx.fill();
    }
    nctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(nc, 0, 0);
  }

  // Dusk tint.
  if (game.timeOfDay > 0.5 && game.timeOfDay < NIGHT_START) {
    ctx.fillStyle = 'rgba(255,120,40,0.08)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // Title / game-over dim is handled by the DOM overlays.
}

// ---- main loop ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === 'playing') update(dt);
  else if (game.state === 'title') {
    // Gentle idle scene behind the title: the valley at dawn.
    game.elapsed += dt;
    game.world.update(dt);
  }
  render();
  requestAnimationFrame(frame);
}

// Surface any page error for the screenshot harness to read.
window.addEventListener('error', (e) => {
  window.__gameErrors = window.__gameErrors || [];
  window.__gameErrors.push(String(e.message));
});

// Start on the title screen, or straight into a staged demo scene.
if (DEMO) {
  startGame();
} else {
  hud.setInventory(game.player.inv);
}
requestAnimationFrame(frame);
