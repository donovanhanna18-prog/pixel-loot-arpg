// Game data: zones, heroes, skills, enemies, loot tables.

const TILE = 16;

const ZONES = [
  { id: 'crypt', ambient: '#e4dcf4', name: 'BLOSSOM RUINS', dark: 0.72, light: '#ffb060',
    tiles: { style: 'stone', floor: '#3a3646', floor2: '#2c2937', detail: '#56506a', wall: '#5a5470', wall2: '#3e3950', top: '#17151f' },
    enemies: ['slime', 'bat', 'skeleton', 'archer'], special: ['blossombomb', 'ruinknight', 'blossomwitch'], brute: 'ghoul', boss: 'colossus' },
  { id: 'neon', ambient: '#c8bff0', name: 'NEON METROPOLIS', dark: 0.55, light: '#40e0ff',
    tiles: { style: 'grid', floor: '#222636', floor2: '#2f3a55', detail: '#35f0ff', wall: '#2a2840', wall2: '#ff4fd8', top: '#0c0d16' },
    enemies: ['thug', 'drone', 'gunner', 'thug'], special: ['voltdrone', 'biker', 'holomortar'], brute: 'cyborg', boss: 'overlord' },
  { id: 'caves', ambient: '#c4e8ea', name: 'CRYSTAL LAGOON', dark: 0.7, light: '#7dffb0',
    tiles: { style: 'cave', floor: '#2b3a36', floor2: '#22302c', detail: '#4fd08a', wall: '#4b5a4f', wall2: '#37443b', top: '#121a16' },
    enemies: ['bogslime', 'cavebat', 'shaman', 'bogslime'], special: ['pufferspore', 'reefbrute', 'tidecaller'], brute: 'troll', boss: 'gloommother' },
  { id: 'void', ambient: '#d4cef4', name: 'STARLIGHT STATION', dark: 0.62, light: '#b98cff',
    tiles: { style: 'plate', floor: '#2a2f3d', floor2: '#1f2330', detail: '#8f7bff', wall: '#44506a', wall2: '#313a4f', top: '#0d0f1a' },
    enemies: ['voidslime', 'drone', 'android', 'android'], special: ['novamite', 'phaselancer', 'starmortar'], brute: 'mech', boss: 'sentinel' },
];
function zoneForFloor(f) { return ZONES[Math.floor((f - 1) / 5) % ZONES.length]; }
function isBossFloor(f) { return f % 5 === 0; }

// ---------- Heroes ----------
const HEROES = {
  hexweaver: {
    name: 'HEXWEAVER', main: 'int',
    blurb: 'Ranged spellcaster. Every hit can inflict burn, poison, chill or shock. Stack ailments, then detonate them.',
    template: 'robe',
    pal: { o: '#0b0910', h: '#5b2a86', s: '#c9a07a', e: '#7dfcff', a: '#3a2d6b', b: '#2a1f4f', c: '#9b3fd1', d: '#e0b440', l: '#2a1f4f', f: '#1a1426' },
    base: { str: 4, dex: 6, int: 12, vit: 6 },
    baseStatus: 0.25,
    attack: { kind: 'bolt', interval: 0.5, range: 175, speed: 210, mult: 1.0 },
    weapon: 'staff', weaponNames: ['Staff', 'Wand', 'Scepter', 'Rod'],
    skills: [
      { name: 'PLAGUE ORB', key: '1', cd: 5, color: '#7dff5a', unlock: 1,
        desc: 'Slow orb that pulses poison clouds, always poisoning.' },
      { name: 'FROST NOVA', key: '2', cd: 8, color: '#8fe3ff', unlock: 3,
        desc: 'Icy blast around you. Double chill freezes enemies solid.' },
      { name: 'CATACLYSM', key: '3', cd: 14, color: '#ff7a3d', unlock: 6,
        desc: 'Detonate all ailments nearby. +100% damage per ailment on the target.' },
    ],
  },
  gunblade: {
    name: 'GUNBLADE', main: 'str',
    blurb: 'Hybrid fighter. Slashes enemies up close and fires a sidearm at range. Fast, aggressive, combo-driven.',
    template: 'human',
    pal: { o: '#0b0910', h: '#e8e8f0', s: '#d8a47f', e: '#1a1a2a', a: '#24505e', b: '#173640', c: '#e0343f', d: '#c9c9d6', l: '#22263a', f: '#3a2a1e' },
    base: { str: 12, dex: 8, int: 3, vit: 8 },
    baseStatus: 0.05,
    attack: { kind: 'hybrid', interval: 0.42, meleeRange: 30, range: 180, speed: 300, mult: 1.0, gunMult: 0.6 },
    weapon: 'blade', weaponNames: ['Gunblade', 'Revolver Saber', 'Shotblade', 'Edge Carbine'],
    skills: [
      { name: 'RISING SLASH', key: '1', cd: 5, color: '#ffe066', unlock: 1,
        desc: 'Dash forward, cutting through every enemy in your path.' },
      { name: 'BULLET STORM', key: '2', cd: 9, color: '#ff9a3d', unlock: 3,
        desc: 'Unload a stream of rounds into nearby enemies while moving.' },
      { name: 'OVERDRIVE', key: '3', cd: 15, color: '#ff3d6e', unlock: 6,
        desc: 'Blink between up to 6 enemies striking each, then a shotgun finale.' },
    ],
  },
};

// ---------- Status effects ----------
const STATUS = {
  burn:   { color: '#ff7a3d', label: 'BURN' },
  poison: { color: '#7dff5a', label: 'POISON' },
  chill:  { color: '#8fe3ff', label: 'CHILL' },
  shock:  { color: '#fff26b', label: 'SHOCK' },
};
const STATUS_KEYS = Object.keys(STATUS);

// ---------- Enemies ----------
// ai: melee | fast | ranged | brute | boss
const ENEMIES = {
  slime:    { name: 'Crypt Ooze', ai: 'melee', hp: 22, dmg: 6, spd: 30, r: 6, xp: 6, tpl: 'slime', pal: { o: '#0b0910', g: '#5ccf5a', h: '#b4ff9a', d: '#2f7a3a', e: '#0b0910' } },
  bat:      { name: 'Gravewing', ai: 'fast', hp: 12, dmg: 4, spd: 62, r: 5, xp: 5, tpl: 'bat', pal: { o: '#0b0910', g: '#6b4a8f', e: '#ff4b5c' } },
  skeleton: { name: 'Bone Knight', ai: 'melee', hp: 32, dmg: 8, spd: 38, r: 6, xp: 9, tpl: 'human', pal: { o: '#0b0910', h: '#e8e4d0', s: '#e8e4d0', e: '#ff4b5c', a: '#cfcab4', b: '#8f8a76', c: '#5a5470', d: '#6b5a3a', l: '#bdb8a2', f: '#6b6656' } },
  archer:   { name: 'Bone Archer', ai: 'ranged', hp: 22, dmg: 7, spd: 34, r: 6, xp: 10, tpl: 'human', proj: '#e8e4d0', pal: { o: '#0b0910', h: '#3a5a3a', s: '#e8e4d0', e: '#7dff5a', a: '#4a6a3a', b: '#2f4a2a', c: '#2f4a2a', d: '#6b5a3a', l: '#bdb8a2', f: '#6b6656' } },
  ghoul:    { name: 'Crypt Ghoul', ai: 'brute', hp: 110, dmg: 16, spd: 26, r: 11, xp: 32, tpl: 'human', scale: 2, pal: { o: '#0b0910', h: '#3d5c3a', s: '#7fa878', e: '#ffec5a', a: '#4f6e4a', b: '#2f4a2c', c: '#6b2a2a', d: '#3a2a1e', l: '#3d5c3a', f: '#2a1f16' } },
  colossus: { name: 'BONE COLOSSUS', ai: 'boss', hp: 900, dmg: 18, spd: 30, r: 18, xp: 420, tpl: 'human', scale: 3, proj: '#e8e4d0', pal: { o: '#0b0910', h: '#f5f0dc', s: '#f5f0dc', e: '#ff2b3c', a: '#dcd6be', b: '#9a947c', c: '#8a1f2a', d: '#c9a040', l: '#cfcab4', f: '#7a7462' } },

  thug:     { name: 'Street Brawler', ai: 'melee', hp: 30, dmg: 8, spd: 40, r: 6, xp: 9, tpl: 'human', pal: { o: '#0b0910', h: '#ff4fd8', s: '#c98f6a', e: '#0b0910', a: '#2b2b3f', b: '#1b1b2a', c: '#ff4fd8', d: '#888', l: '#3a3f75', f: '#111' } },
  drone:    { name: 'Hunter Drone', ai: 'fast', hp: 14, dmg: 5, spd: 66, r: 5, xp: 6, tpl: 'drone', pal: { o: '#0b0910', a: '#8a93a8', b: '#4b5368', c: '#35f0ff', e: '#ff3d3d' } },
  gunner:   { name: 'Neon Gunner', ai: 'ranged', hp: 24, dmg: 7, spd: 36, r: 6, xp: 10, tpl: 'human', proj: '#35f0ff', pal: { o: '#0b0910', h: '#111', s: '#c98f6a', e: '#35f0ff', a: '#1f6f86', b: '#0f3a4a', c: '#35f0ff', d: '#ccc', l: '#1b1b2a', f: '#111' } },
  cyborg:   { name: 'Chrome Enforcer', ai: 'brute', hp: 120, dmg: 17, spd: 28, r: 11, xp: 34, tpl: 'human', scale: 2, pal: { o: '#0b0910', h: '#9aa3b8', s: '#bfc7d8', e: '#ff3d3d', a: '#7a8399', b: '#4b5368', c: '#ff4fd8', d: '#35f0ff', l: '#4b5368', f: '#2a2f3d' } },
  overlord: { name: 'MECH OVERLORD', ai: 'boss', hp: 1000, dmg: 20, spd: 32, r: 18, xp: 480, tpl: 'drone', scale: 3, proj: '#ff4fd8', pal: { o: '#0b0910', a: '#b8c0d4', b: '#5a6278', c: '#ff4fd8', e: '#ff2b3c' } },

  bogslime: { name: 'Bog Slime', ai: 'melee', hp: 26, dmg: 7, spd: 30, r: 6, xp: 7, tpl: 'slime', pal: { o: '#0b0910', g: '#3fa0b0', h: '#9af0ff', d: '#1f5a6a', e: '#0b0910' } },
  cavebat:  { name: 'Cave Shrieker', ai: 'fast', hp: 14, dmg: 5, spd: 64, r: 5, xp: 6, tpl: 'bat', pal: { o: '#0b0910', g: '#7a5a3a', e: '#ffe066' } },
  shaman:   { name: 'Spore Shaman', ai: 'ranged', hp: 26, dmg: 8, spd: 32, r: 6, xp: 11, tpl: 'robe', proj: '#7dffb0', pal: { o: '#0b0910', h: '#a0522d', s: '#7fa878', e: '#ffe066', a: '#5a7a3a', b: '#3a5a2a', c: '#d0a040', d: '#d0a040', l: '#3a5a2a', f: '#2a1f16' } },
  troll:    { name: 'Deep Troll', ai: 'brute', hp: 130, dmg: 18, spd: 26, r: 11, xp: 36, tpl: 'human', scale: 2, pal: { o: '#0b0910', h: '#5a4a3a', s: '#6a8a7a', e: '#ff7a3d', a: '#5a4a3a', b: '#3a2f24', c: '#3a2f24', d: '#8a6a3a', l: '#4a5a4a', f: '#2a1f16' } },
  gloommother: { name: 'GLOOM MOTHER', ai: 'boss', hp: 1100, dmg: 21, spd: 28, r: 20, xp: 520, tpl: 'slime', scale: 3, proj: '#7dffb0', pal: { o: '#0b0910', g: '#7a3fb0', h: '#d09aff', d: '#3f1f6a', e: '#ffe066' } },

  voidslime: { name: 'Void Ooze', ai: 'melee', hp: 28, dmg: 8, spd: 32, r: 6, xp: 8, tpl: 'slime', pal: { o: '#0b0910', g: '#8f5bff', h: '#d6c2ff', d: '#4a2a9a', e: '#35f0ff' } },
  android:  { name: 'Rogue Android', ai: 'ranged', hp: 28, dmg: 8, spd: 38, r: 6, xp: 11, tpl: 'human', proj: '#b98cff', pal: { o: '#0b0910', h: '#d0d6e8', s: '#d0d6e8', e: '#b98cff', a: '#8a93a8', b: '#5a6278', c: '#b98cff', d: '#35f0ff', l: '#5a6278', f: '#2a2f3d' } },
  mech:     { name: 'Siege Walker', ai: 'brute', hp: 140, dmg: 19, spd: 26, r: 11, xp: 38, tpl: 'human', scale: 2, pal: { o: '#0b0910', h: '#44506a', s: '#8a93a8', e: '#ff3d3d', a: '#5a6a8a', b: '#313a4f', c: '#ffb020', d: '#ffb020', l: '#313a4f', f: '#1a1f2a' } },
  sentinel: { name: 'VOID SENTINEL', ai: 'boss', hp: 1200, dmg: 22, spd: 34, r: 18, xp: 560, tpl: 'drone', scale: 3, proj: '#b98cff', pal: { o: '#0b0910', a: '#3a2f6a', b: '#1f1840', c: '#b98cff', e: '#35f0ff' } },

  // special archetypes: bomber (runs in and explodes), charger (telegraphed lunge), mortar (lobbed ground blasts)
  blossombomb: { name: 'Petal Bomb', ai: 'bomber', hp: 16, dmg: 15, spd: 60, r: 6, xp: 8 },
  ruinknight:  { name: 'Ruin Lancer', ai: 'charger', hp: 48, dmg: 12, spd: 34, r: 7, xp: 14 },
  blossomwitch:{ name: 'Bloom Witch', ai: 'mortar', hp: 30, dmg: 11, spd: 30, r: 6, xp: 13, proj: '#ff8ec8' },
  voltdrone:   { name: 'Volt Drone', ai: 'bomber', hp: 16, dmg: 16, spd: 66, r: 6, xp: 8 },
  biker:       { name: 'Chrome Rider', ai: 'charger', hp: 50, dmg: 13, spd: 38, r: 7, xp: 14 },
  holomortar:  { name: 'Holo Bombardier', ai: 'mortar', hp: 32, dmg: 11, spd: 30, r: 6, xp: 13, proj: '#ff9a3d' },
  pufferspore: { name: 'Puff Spore', ai: 'bomber', hp: 18, dmg: 16, spd: 56, r: 6, xp: 8 },
  reefbrute:   { name: 'Reef Charger', ai: 'charger', hp: 56, dmg: 13, spd: 32, r: 8, xp: 15 },
  tidecaller:  { name: 'Tide Caller', ai: 'mortar', hp: 32, dmg: 12, spd: 30, r: 6, xp: 13, proj: '#8ff0ff' },
  novamite:    { name: 'Nova Mite', ai: 'bomber', hp: 18, dmg: 17, spd: 64, r: 6, xp: 9 },
  phaselancer: { name: 'Phase Lancer', ai: 'charger', hp: 54, dmg: 14, spd: 36, r: 7, xp: 15 },
  starmortar:  { name: 'Star Mortar', ai: 'mortar', hp: 34, dmg: 12, spd: 30, r: 6, xp: 14, proj: '#ffe066' },
  gloomling:   { name: 'Gloomling', ai: 'melee', hp: 160, dmg: 15, spd: 40, r: 11, xp: 45 },
  pylon:       { name: 'Shield Pylon', ai: 'pylon', hp: 150, dmg: 0, spd: 0, r: 7, xp: 12 },
};

// ---------- Loot ----------
const RARITIES = [
  { id: 0, name: 'Common',    color: '#d8d8d8', affixes: [0, 0], mult: 1.0,  w: 58 },
  { id: 1, name: 'Magic',     color: '#4f8cff', affixes: [1, 2], mult: 1.1,  w: 28 },
  { id: 2, name: 'Rare',      color: '#ffd84a', affixes: [3, 4], mult: 1.25, w: 10 },
  { id: 3, name: 'Epic',      color: '#c45cff', affixes: [4, 5], mult: 1.45, w: 3.2 },
  { id: 4, name: 'Legendary', color: '#ff8a1f', affixes: [4, 5], mult: 1.7,  w: 0.8 },
  { id: 5, name: 'Mythic',    color: '#ff3d6e', affixes: [5, 6], mult: 2.0,  w: 0.12 },
];
// Affix tiers: T1 is the best roll. Higher item level makes better tiers likelier.
const AFFIX_TIERS = [null, { m: 1.6, c: '#ff3d6e' }, { m: 1.35, c: '#ff8a1f' }, { m: 1.15, c: '#ffd84a' }, { m: 1.0, c: '#8cf' }, { m: 0.85, c: '#aab' }];
// Implicit bonus that comes with each base item, whatever its rarity.
const BASE_IMPLICIT = {
  Hood: ['statusChance', 3], Helm: ['armor', 4], Visor: ['crit', 2], Crown: ['cdr', 3], Circlet: ['int', 3],
  Tunic: ['moveSpd', 2], Coat: ['hpRegen', 1], Mail: ['armor', 6], Plate: ['hp', 14], 'Exo-Vest': ['cdr', 3],
  Wraps: ['atkSpd', 3], Gloves: ['crit', 2], Gauntlets: ['flatDmg', 2], Grips: ['lifeOnHit', 1],
  Sandals: ['moveSpd', 4], Boots: ['armor', 3], Greaves: ['hp', 10], Striders: ['moveSpd', 5],
  Band: ['magicFind', 6], Ring: ['dmgPct', 3], Loop: ['atkSpd', 3], Signet: ['critDmg', 8],
  Charm: ['statusDmg', 8], Amulet: ['dmgPct', 4], Pendant: ['hp', 12], Talisman: ['statusChance', 4],
  Staff: ['dmgPct', 5], Wand: ['atkSpd', 5], Scepter: ['statusChance', 4], Rod: ['statusDmg', 10],
  Gunblade: ['critDmg', 10], 'Revolver Saber': ['atkSpd', 5], Shotblade: ['flatDmg', 3], 'Edge Carbine': ['crit', 3],
};
// Crafting materials
const MATS = {
  dust:   { name: 'Glimmer Dust', color: '#bfe8ff' },
  shards: { name: 'Prism Shards', color: '#c45cff' },
  cores:  { name: 'Star Cores',   color: '#ff3d6e' },
};
const STASH_SIZE = 120;
const PACK_SIZE = 16;
const MAX_PLUS = 10;
const MAX_TIER = 10;
const EQUIP_SLOTS = ['weapon', 'helm', 'chest', 'gloves', 'boots', 'ring1', 'ring2', 'amulet'];
const SLOT_LABEL = { weapon: 'WPN', helm: 'HELM', chest: 'BODY', gloves: 'HAND', boots: 'FEET', ring1: 'RING', ring2: 'RING', amulet: 'NECK' };
const ITEM_TYPES = ['weapon', 'helm', 'chest', 'gloves', 'boots', 'ring', 'amulet'];
const TYPE_WEIGHT = { weapon: 3, helm: 2, chest: 2, gloves: 2, boots: 2, ring: 2, amulet: 1.2 };
const BASE_NAMES = {
  helm: ['Hood', 'Helm', 'Visor', 'Crown', 'Circlet'],
  chest: ['Tunic', 'Coat', 'Mail', 'Plate', 'Exo-Vest'],
  gloves: ['Wraps', 'Gloves', 'Gauntlets', 'Grips'],
  boots: ['Sandals', 'Boots', 'Greaves', 'Striders'],
  ring: ['Band', 'Ring', 'Loop', 'Signet'],
  amulet: ['Charm', 'Amulet', 'Pendant', 'Talisman'],
};
const ICON_FOR = { helm: 'helm', chest: 'chest', gloves: 'gloves', boots: 'boots', ring: 'ring', amulet: 'amulet' };

// stat: key, label fmt, roll range, ilvl scaling, pct?, allowed types
const AFFIXES = [
  { stat: 'str', label: v => `+${v} Strength`, min: 2, max: 5, scale: 0.28, types: 'all' },
  { stat: 'dex', label: v => `+${v} Dexterity`, min: 2, max: 5, scale: 0.28, types: 'all' },
  { stat: 'int', label: v => `+${v} Intellect`, min: 2, max: 5, scale: 0.28, types: 'all' },
  { stat: 'vit', label: v => `+${v} Vitality`, min: 2, max: 5, scale: 0.28, types: 'all' },
  { stat: 'hp', label: v => `+${v} Max Life`, min: 8, max: 18, scale: 0.3, types: ['helm', 'chest', 'boots', 'amulet', 'ring'] },
  { stat: 'armor', label: v => `+${v} Armor`, min: 3, max: 8, scale: 0.3, types: ['helm', 'chest', 'gloves', 'boots'] },
  { stat: 'flatDmg', label: v => `+${v} Damage`, min: 1, max: 3, scale: 0.26, types: ['weapon', 'ring', 'amulet', 'gloves'] },
  { stat: 'dmgPct', label: v => `+${v}% Damage`, min: 4, max: 10, scale: 0.02, pct: true, types: ['weapon', 'amulet', 'ring', 'gloves'] },
  { stat: 'atkSpd', label: v => `+${v}% Attack Speed`, min: 3, max: 8, scale: 0.01, pct: true, types: ['weapon', 'gloves', 'ring'] },
  { stat: 'crit', label: v => `+${v}% Crit Chance`, min: 2, max: 5, scale: 0.01, pct: true, types: ['helm', 'gloves', 'ring', 'amulet'] },
  { stat: 'critDmg', label: v => `+${v}% Crit Damage`, min: 8, max: 20, scale: 0.02, pct: true, types: ['weapon', 'amulet', 'ring', 'gloves'] },
  { stat: 'statusChance', label: v => `+${v}% Status Chance`, min: 3, max: 8, scale: 0.01, pct: true, types: ['weapon', 'helm', 'amulet', 'ring', 'gloves'] },
  { stat: 'statusDmg', label: v => `+${v}% Status Damage`, min: 8, max: 20, scale: 0.02, pct: true, types: ['weapon', 'chest', 'amulet', 'ring'] },
  { stat: 'moveSpd', label: v => `+${v}% Move Speed`, min: 3, max: 8, scale: 0.005, pct: true, types: ['boots', 'amulet'] },
  { stat: 'cdr', label: v => `+${v}% Cooldown Reduction`, min: 3, max: 7, scale: 0.01, pct: true, types: ['helm', 'amulet', 'ring', 'chest'] },
  { stat: 'lifeOnHit', label: v => `+${v} Life per Hit`, min: 1, max: 3, scale: 0.2, types: ['weapon', 'ring', 'gloves'] },
  { stat: 'hpRegen', label: v => `+${v} Life Regen/s`, min: 1, max: 2, scale: 0.18, types: ['chest', 'helm', 'amulet'] },
  { stat: 'goldFind', label: v => `+${v}% Gold Find`, min: 8, max: 20, scale: 0.02, pct: true, types: ['helm', 'chest', 'gloves', 'boots', 'ring', 'amulet'] },
  { stat: 'magicFind', label: v => `+${v}% Magic Find`, min: 5, max: 15, scale: 0.02, pct: true, types: ['ring', 'amulet', 'helm', 'boots'] },
];

const LEGENDARY_POWERS = [
  { id: 'nova', prefix: 'Emberheart', text: 'Kills have a 35% chance to explode for 120% damage.' },
  { id: 'chain', prefix: 'Stormcaller', text: 'Attacks have a 20% chance to chain lightning to 3 enemies.' },
  { id: 'vamp', prefix: 'Gravewhisper', text: 'Kills heal you for 3% of Max Life.' },
  { id: 'dashfire', prefix: 'Cinderstep', text: 'Dashing leaves a burning trail.' },
  { id: 'echo', prefix: 'Chronoshard', text: 'Skills have a 25% chance to not go on cooldown.' },
  { id: 'thorns', prefix: 'Spitebrand', text: 'When hit, retaliate for 200% damage.' },
  { id: 'frenzy', prefix: 'Bloodrush', text: 'Kills grant +6% attack speed for 4s (stacks 8x).' },
  { id: 'orbit', prefix: 'Halo-Forged', text: 'Two orbiting blades cut enemies near you.' },
  { id: 'plague', prefix: 'Rotbloom', text: 'Ailments spread to a nearby enemy when the target dies.' },
];

const MAGIC_PREFIX = { str: 'Mighty', dex: 'Nimble', int: 'Arcane', vit: 'Stalwart', hp: 'Hale', armor: 'Ironclad', flatDmg: 'Cruel', dmgPct: 'Savage', atkSpd: 'Swift', crit: 'Keen', critDmg: 'Brutal', statusChance: 'Hexed', statusDmg: 'Virulent', moveSpd: 'Fleet', cdr: 'Timeless', lifeOnHit: 'Leeching', hpRegen: 'Mending', goldFind: 'Gilded', magicFind: 'Lucky' };
const RARE_A = ['Grim', 'Doom', 'Storm', 'Neon', 'Ash', 'Blood', 'Hex', 'Void', 'Iron', 'Ghost', 'Rune', 'Chrome', 'Dread', 'Star', 'Night'];
const RARE_B = ['Fang', 'Song', 'Bite', 'Shell', 'Ward', 'Grasp', 'Spark', 'Veil', 'Mark', 'Coil', 'Thorn', 'Call', 'Shard', 'Pulse', 'Howl'];

function xpForLevel(lv) { return Math.round(40 * Math.pow(lv, 1.6)); }

// ---------- Visual looks (procedurally painted, see paint.js) ----------
const HERO_LOOKS = {
  hexweaver: { kind: 'chibi', skin: '#eab896', hair: '#4a2a7a', hairStyle: 'hood', eye: '#56e8ff', outfit: '#3a2d6b', outfit2: '#8f3fd1', trim: '#e6b84a', boots: '#2a1f3a', extras: ['robe', 'scarf', 'emblem'], glow: '#7dfcff' },
  gunblade: { kind: 'chibi', skin: '#f0c4a4', hair: '#e8ecff', hairStyle: 'spiky', eye: '#e0343f', outfit: '#22566a', outfit2: '#163642', trim: '#e0343f', pants: '#2a2f48', boots: '#3a2a1e', glove: '#33333f', extras: ['scarf', 'coat'] },
};
const ENEMY_LOOKS = {
  slime: { kind: 'slime', body: '#5ccf5a' },
  bat: { kind: 'bat', body: '#6b4a8f', wing: '#4a2f6a', eye: '#ff4b5c' },
  skeleton: { kind: 'chibi', skin: '#e8e2c8', hairStyle: 'skull', eye: '#ff4b5c', outfit: '#7d7868', outfit2: '#5a5470', trim: '#8a6a3a', pants: '#c9c3a8', boots: '#5a5648', glove: '#e8e2c8', extras: ['ribs', 'pauldrons'] },
  archer: { kind: 'chibi', skin: '#e8e2c8', hairStyle: 'skull', eye: '#7dff5a', outfit: '#3f5f36', outfit2: '#2c4426', trim: '#8a6a3a', pants: '#c9c3a8', boots: '#4a4636', glove: '#e8e2c8', extras: ['ribs', 'cape'] },
  ghoul: { kind: 'chibi', S: 1.5, body: 'bulky', skin: '#86b07a', hairStyle: 'bald', eye: '#ffec5a', outfit: '#4a5e3e', outfit2: '#2f3f28', trim: '#6b2a2a', pants: '#3d4a34', boots: '#2a1f16', extras: ['horns'], hornColor: '#d8d0b0' },
  colossus: { kind: 'chibi', S: 2.4, body: 'bulky', skin: '#f2ecd4', hairStyle: 'skull', eye: '#ff2b3c', outfit: '#8a1f2a', outfit2: '#5a1018', trim: '#d4a83a', pants: '#cfc8ac', boots: '#6a6452', glove: '#f2ecd4', extras: ['ribs', 'pauldrons', 'crown', 'cape'] },
  thug: { kind: 'chibi', skin: '#c98f6a', hair: '#1a1a24', hairStyle: 'mohawk', eye: '#2a1a1a', outfit: '#2b2b44', outfit2: '#ff4fd8', trim: '#ff4fd8', pants: '#3a3f75', boots: '#16161e', glove: '#16161e', extras: ['coat'] },
  drone: { kind: 'drone', body: '#9aa3b8', trim: '#4b5368', eye: '#ff3d3d' },
  gunner: { kind: 'chibi', skin: '#c98f6a', hair: '#2a3a4a', hairStyle: 'helmet', eye: '#35f0ff', outfit: '#1f6f86', outfit2: '#0f3a4a', trim: '#b8c4d8', pants: '#1b1b2a', boots: '#111118', glove: '#111118', extras: ['visor', 'pauldrons'], glow: '#35f0ff' },
  cyborg: { kind: 'chibi', S: 1.5, body: 'bulky', skin: '#bfc7d8', hair: '#7a8399', hairStyle: 'helmet', eye: '#ff3d3d', outfit: '#5c6680', outfit2: '#ff4fd8', trim: '#9aa3b8', pants: '#3b4258', boots: '#22262f', glove: '#7a8399', extras: ['visor', 'pauldrons', 'emblem'], glow: '#ff3d3d' },
  overlord: { kind: 'drone', S: 3, body: '#b8c0d4', trim: '#ff4fd8', eye: '#ff2b3c', spikes: true },
  bogslime: { kind: 'slime', body: '#3fa0b0' },
  cavebat: { kind: 'bat', body: '#8a6a4a', wing: '#5a4030', eye: '#ffe066' },
  shaman: { kind: 'chibi', skin: '#86b07a', hair: '#8a5a2d', hairStyle: 'hood', eye: '#ffe066', outfit: '#4f6e34', outfit2: '#d0a040', trim: '#d0a040', boots: '#2a1f16', extras: ['robe', 'emblem'], glow: '#7dffb0' },
  troll: { kind: 'chibi', S: 1.6, body: 'bulky', skin: '#6f9484', hairStyle: 'bald', eye: '#ff7a3d', outfit: '#5a4a3a', outfit2: '#3a2f24', trim: '#8a6a3a', pants: '#4a5a4a', boots: '#2a1f16', extras: ['horns'], hornColor: '#b8a888' },
  gloommother: { kind: 'slime', S: 3, body: '#7a3fb0', crown: true },
  voidslime: { kind: 'slime', body: '#8f5bff' },
  android: { kind: 'chibi', skin: '#dfe4f0', hair: '#d0d6e8', hairStyle: 'helmet', eye: '#b98cff', outfit: '#8a93a8', outfit2: '#5a6278', trim: '#b98cff', pants: '#5a6278', boots: '#2a2f3d', glove: '#d0d6e8', extras: ['visor', 'antenna'], glow: '#b98cff' },
  mech: { kind: 'chibi', S: 1.6, body: 'bulky', skin: '#8a93a8', hair: '#5a6a8a', hairStyle: 'helmet', eye: '#ff3d3d', outfit: '#5a6a8a', outfit2: '#ffb020', trim: '#ffb020', pants: '#313a4f', boots: '#1a1f2a', glove: '#5a6a8a', extras: ['visor', 'pauldrons'], glow: '#ffb020' },
  sentinel: { kind: 'drone', S: 3, body: '#4a3f8a', trim: '#b98cff', eye: '#35f0ff', spikes: true },
  blossombomb: { kind: 'slime', body: '#ff8ec8' },
  ruinknight: { kind: 'chibi', S: 1.35, skin: '#e8e2c8', hair: '#b8a8d8', hairStyle: 'helmet', eye: '#ff6fae', outfit: '#8c7db4', outfit2: '#5a4a8a', trim: '#ffd34f', pants: '#6a5a8a', boots: '#3a2a4a', glove: '#b8a8d8', extras: ['pauldrons', 'cape'] },
  blossomwitch: { kind: 'chibi', skin: '#f0c4a4', hair: '#ff8ec8', hairStyle: 'hood', eye: '#ff4fa8', outfit: '#c45ca8', outfit2: '#7a2a6a', trim: '#ffd34f', boots: '#3a1a3a', extras: ['robe', 'emblem'], glow: '#ff8ec8' },
  voltdrone: { kind: 'drone', body: '#ffd84a', trim: '#5a4a20', eye: '#35f0ff' },
  biker: { kind: 'chibi', S: 1.35, skin: '#c98f6a', hair: '#ff4fd8', hairStyle: 'mohawk', eye: '#35f0ff', outfit: '#3a3f75', outfit2: '#35f0ff', trim: '#35f0ff', pants: '#22263a', boots: '#111118', glove: '#111118', extras: ['coat', 'visor'], glow: '#35f0ff' },
  holomortar: { kind: 'chibi', skin: '#bfc7d8', hair: '#5a6278', hairStyle: 'helmet', eye: '#ff9a3d', outfit: '#5c6680', outfit2: '#ff9a3d', trim: '#ff9a3d', pants: '#2b2b44', boots: '#16161e', glove: '#7a8399', extras: ['antenna', 'pauldrons'], glow: '#ff9a3d' },
  pufferspore: { kind: 'slime', body: '#ffd34f' },
  reefbrute: { kind: 'chibi', S: 1.35, body: 'bulky', skin: '#6fb7c6', hairStyle: 'bald', eye: '#ffe066', outfit: '#2f8f78', outfit2: '#1f5a4a', trim: '#ffc8b0', pants: '#3a5a6a', boots: '#1a2a2a', extras: ['horns'], hornColor: '#ffc8b0' },
  tidecaller: { kind: 'chibi', skin: '#9ee0cf', hair: '#2f8f78', hairStyle: 'hood', eye: '#8ff0ff', outfit: '#3a7aa8', outfit2: '#8ff0ff', trim: '#ffe9a8', boots: '#1a2a3a', extras: ['robe', 'scarf'], glow: '#8ff0ff' },
  novamite: { kind: 'slime', body: '#7cf4ff' },
  phaselancer: { kind: 'chibi', S: 1.35, skin: '#dfe4f0', hair: '#b98cff', hairStyle: 'helmet', eye: '#35f0ff', outfit: '#4a3f8a', outfit2: '#b98cff', trim: '#35f0ff', pants: '#2c2460', boots: '#1a1640', glove: '#d0d6e8', extras: ['visor', 'cape'], glow: '#b98cff' },
  starmortar: { kind: 'chibi', skin: '#dfe4f0', hair: '#d0d6e8', hairStyle: 'helmet', eye: '#ffe066', outfit: '#8a93a8', outfit2: '#ffe066', trim: '#ffe066', pants: '#5a6278', boots: '#2a2f3d', glove: '#d0d6e8', extras: ['antenna', 'emblem'], glow: '#ffe066' },
  gloomling: { kind: 'slime', S: 1.9, body: '#9a5fd0', crown: true },
  pylon: { kind: 'drone', body: '#7cf4ff', trim: '#2a3a6a', eye: '#ffffff' },
};
