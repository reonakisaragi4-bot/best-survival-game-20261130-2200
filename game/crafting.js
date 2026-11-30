// Emberfall Wilds — crafting and building: recipes, costs, placement rules,
// and the trade-offs (spend wood to stay warm, spend stone to stay safe).
import { dist } from './utils.js';

export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    icon: '🔥',
    desc: 'Warm light. Wolves keep their distance. Cook meat nearby.',
    cost: { wood: 5, stone: 3 },
    place: true,
    kind: 'campfire',
  },
  {
    id: 'wall',
    name: 'Wooden Wall',
    icon: '🪵',
    desc: 'A sturdy barrier. Wolves must go around it.',
    cost: { wood: 4 },
    place: true,
    kind: 'wall',
  },
  {
    id: 'spear',
    name: 'Wooden Spear',
    icon: '🗡️',
    desc: 'Longer reach, harder hits. One per survivor.',
    cost: { wood: 3, stone: 2 },
    place: false,
    once: true,
  },
  {
    id: 'bandage',
    name: 'Fiber Bandage',
    icon: '🩹',
    desc: 'Woven fiber. Restores 25 health right away.',
    cost: { fiber: 2 },
    place: false,
  },
  {
    id: 'cook',
    name: 'Cook Meat',
    icon: '🍖',
    desc: 'Roast wolf meat at a campfire. Filling and safe.',
    cost: { meat: 1 },
    place: false,
    needsFire: true,
  },
];

export const ITEM_NAMES = {
  wood: 'Wood',
  stone: 'Stone',
  berries: 'Berries',
  fiber: 'Fiber',
  meat: 'Meat',
};

export const ITEM_ICONS = {
  wood: '🪵',
  stone: '🪨',
  berries: '🫐',
  fiber: '🌾',
  meat: '🍖',
};

export function costText(cost) {
  return Object.entries(cost)
    .map(([item, n]) => `${n} ${ITEM_NAMES[item]}`)
    .join(' + ');
}

export function canAfford(player, recipe) {
  return Object.entries(recipe.cost).every(([item, n]) => player.has(item, n));
}

export function nearCampfire(player, world) {
  for (const p of world.props) {
    if (p.kind === 'campfire' && dist(player.x, player.y, p.x, p.y) < 200) return true;
  }
  return false;
}

// Returns a reason string when the recipe cannot be used, or null when it can.
export function craftBlockReason(player, recipe, world) {
  if (recipe.once && player.hasSpear) return 'Already crafted';
  if (recipe.needsFire && !nearCampfire(player, world)) return 'Needs a campfire nearby';
  if (!canAfford(player, recipe)) return 'Not enough resources';
  return null;
}

export function payCost(player, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) player.take(item, n);
}

// Apply an instant (non-placed) recipe. Returns a message for the log.
export function applyInstantRecipe(player, recipe) {
  if (recipe.id === 'spear') {
    player.hasSpear = true;
    return 'You haft a wooden spear — longer reach, harder hits!';
  }
  if (recipe.id === 'bandage') {
    player.hp = Math.min(player.maxHp, player.hp + 25);
    return 'You bind your wounds. +25 health.';
  }
  if (recipe.id === 'cook') {
    player.hunger = Math.min(player.maxHunger, player.hunger + 30);
    player.hp = Math.min(player.maxHp, player.hp + 8);
    return 'Roasted meat, eaten hot. +30 hunger, +8 health.';
  }
  return 'Crafted.';
}
