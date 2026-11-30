// Emberfall Wilds — the HUD: health and hunger bars, the inventory strip,
// the crafting panel, the message log, and the title / game-over screens.
import { RECIPES, ITEM_ICONS, ITEM_NAMES, costText, craftBlockReason } from './crafting.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.onCraft = null; // callback(recipeId)
    this.onStart = null;
    this.onRestart = null;
    this.craftOpen = false;
    this.messages = [];
    $('start-btn').addEventListener('click', () => { if (this.onStart) this.onStart(); });
    $('restart-btn').addEventListener('click', () => { if (this.onRestart) this.onRestart(); });
  }

  showGame() {
    $('title-screen').classList.add('hidden');
    $('gameover-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
  }

  showGameOver(days, kills, gathered) {
    $('hud').classList.add('hidden');
    $('craft-panel').classList.add('hidden');
    $('gameover-stats').innerHTML =
      `You survived <b>${days} day${days === 1 ? '' : 's'}</b> in the wilds.<br>` +
      `Wolves driven off: <b>${kills}</b> · Resources gathered: <b>${gathered}</b>`;
    $('gameover-screen').classList.remove('hidden');
  }

  setDay(day, timeName, weatherName) {
    $('day-label').textContent = `Day ${day}`;
    $('time-label').textContent = timeName;
    $('weather-label').textContent = weatherName;
  }

  setBars(hp, maxHp, hunger, maxHunger) {
    $('health-fill').style.width = `${(hp / maxHp) * 100}%`;
    $('hunger-fill').style.width = `${(hunger / maxHunger) * 100}%`;
    $('health-num').textContent = String(Math.ceil(hp));
    $('hunger-num').textContent = String(Math.ceil(hunger));
  }

  setInventory(inv) {
    const el = $('inventory');
    el.innerHTML = '';
    for (const [item, count] of Object.entries(inv)) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML =
        `<div class="icon">${ITEM_ICONS[item]}</div>` +
        `<div class="name">${ITEM_NAMES[item]}</div>` +
        `<div class="count">${count}</div>`;
      el.appendChild(slot);
    }
  }

  toggleCraft(player, world) {
    this.craftOpen = !this.craftOpen;
    $('craft-panel').classList.toggle('hidden', !this.craftOpen);
    if (this.craftOpen) this.refreshCraft(player, world);
  }

  closeCraft() {
    this.craftOpen = false;
    $('craft-panel').classList.add('hidden');
  }

  refreshCraft(player, world) {
    if (!this.craftOpen) return;
    const list = $('craft-list');
    list.innerHTML = '';
    for (const recipe of RECIPES) {
      const blocked = craftBlockReason(player, recipe, world);
      const row = document.createElement('div');
      row.className = 'craft-item';
      const body = document.createElement('div');
      body.className = 'c-body';
      body.innerHTML =
        `<div class="c-name">${recipe.icon} ${recipe.name}</div>` +
        `<div class="c-desc">${recipe.desc}</div>` +
        `<div class="c-cost">${costText(recipe.cost)}${blocked ? ' — ' + blocked : ''}</div>`;
      const btn = document.createElement('button');
      btn.textContent = recipe.place ? 'Place' : 'Craft';
      btn.disabled = blocked !== null;
      btn.addEventListener('click', () => { if (this.onCraft) this.onCraft(recipe.id); });
      row.appendChild(document.createElement('div')).className = 'c-icon';
      row.appendChild(body);
      row.appendChild(btn);
      list.appendChild(row);
    }
  }

  message(text, kind) {
    const el = $('messages');
    const div = document.createElement('div');
    if (kind) div.className = kind;
    div.textContent = text;
    el.appendChild(div);
    this.messages.push(div);
    while (this.messages.length > 5) {
      const old = this.messages.shift();
      old.remove();
    }
    window.setTimeout(() => {
      const i = this.messages.indexOf(div);
      if (i >= 0) this.messages.splice(i, 1);
      div.remove();
    }, 6000);
  }
}
