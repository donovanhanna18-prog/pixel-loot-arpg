// Item generation, affix tiers, upgrades, crafting, scoring and tooltips.
let ITEM_UID = 1;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[(Math.random() * arr.length) | 0];
function weighted(entries) { // [[value, weight]]
  let t = 0; for (const e of entries) t += e[1];
  let r = Math.random() * t;
  for (const e of entries) { r -= e[1]; if (r <= 0) return e[0]; }
  return entries[entries.length - 1][0];
}

function rollRarity(magicFind = 0, bonus = 0, minRarity = 0) {
  const ents = RARITIES.filter(r => r.id >= minRarity).map(r => [r.id, r.id === 0 ? r.w : r.w * (1 + magicFind) * (1 + bonus * r.id)]);
  return weighted(ents);
}

function rollType() { return weighted(ITEM_TYPES.map(t => [t, TYPE_WEIGHT[t]])); }

// T1 (best) .. T5. Item level shifts the odds toward better tiers.
function rollTier(ilvl) {
  const k = Math.min(40, ilvl);
  return weighted([[1, 1 + k * 0.25], [2, 5 + k * 0.4], [3, 14 + k * 0.4], [4, 30], [5, Math.max(6, 40 - k)]]);
}
function rollAffixValue(a, ilvl, rarity, tier) {
  return Math.max(1, Math.round(rnd(a.min, a.max) * (1 + ilvl * a.scale) * RARITIES[rarity].mult * AFFIX_TIERS[tier].m));
}

// Upgrade level (+0..+10) boosts every number on the item by 10% per level.
function iv(it, v) { return Math.round(v * (1 + 0.1 * (it.plus || 0))); }

function legendaryName(it) {
  const p = LEGENDARY_POWERS.find(x => x.id === it.legendary);
  if (it.rarity === 5) return `${p.prefix} ${pick(RARE_A)}${pick(RARE_B).toLowerCase()} ${it.baseName}`;
  return `${p.prefix} ${it.baseName}`;
}

function makeItem(heroKey, ilvl, rarity, type) {
  type = type || rollType();
  const R = RARITIES[rarity];
  const hero = HEROES[heroKey];
  const it = { uid: ITEM_UID++, type, ilvl, rarity, affixes: [], hero: heroKey, plus: 0 };
  if (type === 'weapon') {
    const min = Math.max(2, Math.round((3 + ilvl * 2.0) * R.mult * rnd(0.85, 1.12)));
    it.dmgMin = min; it.dmgMax = Math.round(min * rnd(1.4, 1.8) + 2);
    it.baseName = pick(hero.weaponNames);
    it.icon = hero.weapon;
  } else if (['helm', 'chest', 'gloves', 'boots'].includes(type)) {
    const f = type === 'chest' ? 1.5 : type === 'helm' ? 1.1 : 0.8;
    it.armor = Math.max(1, Math.round((2 + ilvl * 1.3) * f * R.mult * rnd(0.85, 1.15)));
    it.baseName = pick(BASE_NAMES[type]);
    it.icon = ICON_FOR[type];
  } else {
    it.baseName = pick(BASE_NAMES[type]);
    it.icon = ICON_FOR[type];
  }
  const imp = BASE_IMPLICIT[it.baseName];
  if (imp) it.implicit = { stat: imp[0], value: Math.max(1, Math.round(imp[1] * (1 + ilvl * 0.03))) };
  it.metal = ['#9a9ca6', '#b8c4dc', '#d8c27a', '#c9a8e8', '#ffcf8a', '#ff9ab4'][rarity];

  let n = rndi(R.affixes[0], R.affixes[1]);
  if ((type === 'ring' || type === 'amulet') && n < 1) n = 1;
  addAffixes(it, n, hero);
  if (rarity >= 4) {
    const p = pick(LEGENDARY_POWERS);
    it.legendary = p.id;
    if (rarity === 5) it.legendary2 = pick(LEGENDARY_POWERS.filter(x => x.id !== p.id)).id;
    it.name = legendaryName(it);
  } else if (rarity === 0) {
    it.name = it.baseName;
  } else if (rarity === 1) {
    const pre = it.affixes[0] ? MAGIC_PREFIX[it.affixes[0].stat] + ' ' : '';
    it.name = pre + it.baseName;
  } else {
    it.name = `${pick(RARE_A)}${pick(RARE_B).toLowerCase()} ${it.baseName}`;
  }
  return it;
}

function affixPool(type) { return AFFIXES.filter(a => a.types === 'all' || a.types.includes(type)); }
function addAffixes(it, n, hero) {
  const pool = affixPool(it.type);
  const used = new Set(it.affixes.map(a => a.stat));
  for (let i = 0; i < n && pool.length > used.size; i++) {
    let a;
    if (it.affixes.length === 0 && Math.random() < 0.45) a = AFFIXES.find(x => x.stat === hero.main);
    if (!a || used.has(a.stat)) { do { a = pick(pool); } while (used.has(a.stat)); }
    used.add(a.stat);
    const tier = rollTier(it.ilvl);
    it.affixes.push({ stat: a.stat, value: rollAffixValue(a, it.ilvl, it.rarity, tier), tier });
  }
}

function sellValue(it) { return Math.round((4 + it.ilvl * 2) * (1 + it.rarity * it.rarity * 1.2) * (1 + (it.plus || 0) * 0.15)); }

function slotFor(it) {
  if (it.type === 'ring') return 'ring1';
  return it.type;
}

// ---------- crafting ----------
function salvageValue(it) {
  const r = it.rarity, p = it.plus || 0;
  return {
    dust: 2 + r * 3 + Math.floor(it.ilvl / 4) + p * 2,
    shards: r >= 2 ? (r - 1) * 2 + Math.floor(p / 2) : 0,
    cores: r >= 4 ? (r === 5 ? 3 : 1) : 0,
  };
}
function upgradeCost(it) {
  const p = it.plus || 0;
  return {
    gold: Math.round(30 * Math.pow(p + 1, 1.8) * (1 + it.rarity * 0.5)),
    dust: 4 * (p + 1),
    shards: p >= 4 ? (p - 3) * (it.rarity >= 4 ? 2 : 1) : 0,
    chance: p < 5 ? 1 : [0.85, 0.7, 0.55, 0.4, 0.3][p - 5],
  };
}
function reforgeCost(it) { return { gold: 60 + it.ilvl * 8, shards: 1 + it.rarity }; }
const ASCEND_COST = { cores: 5, gold: 2500 };
function canAfford(P, c) {
  return (P.gold >= (c.gold || 0)) && (P.mats.dust >= (c.dust || 0)) && (P.mats.shards >= (c.shards || 0)) && (P.mats.cores >= (c.cores || 0));
}
function pay(P, c) { P.gold -= c.gold || 0; P.mats.dust -= c.dust || 0; P.mats.shards -= c.shards || 0; P.mats.cores -= c.cores || 0; }

// returns 'ok' | 'fail'
function upgradeItem(it) {
  const c = upgradeCost(it);
  if (Math.random() < c.chance) { it.plus = (it.plus || 0) + 1; return 'ok'; }
  return 'fail';
}
// Re-rolls the value and tier of every affix, keeping which stats they are.
function reforgeItem(it) {
  for (const a of it.affixes) {
    const def = AFFIXES.find(x => x.stat === a.stat);
    a.tier = rollTier(it.ilvl);
    a.value = rollAffixValue(def, it.ilvl, it.rarity, a.tier);
  }
}
// Legendary -> Mythic: second legendary power, one extra affix, Mythic multiplier on base numbers.
function ascendItem(it) {
  if (it.rarity !== 4) return false;
  const k = RARITIES[5].mult / RARITIES[4].mult;
  it.rarity = 5; it.metal = '#ff9ab4';
  if (it.dmgMin) { it.dmgMin = Math.round(it.dmgMin * k); it.dmgMax = Math.round(it.dmgMax * k); }
  if (it.armor) it.armor = Math.round(it.armor * k);
  for (const a of it.affixes) a.value = Math.round(a.value * k);
  it.legendary2 = pick(LEGENDARY_POWERS.filter(x => x.id !== it.legendary)).id;
  addAffixes(it, 1, HEROES[it.hero]);
  it.name = legendaryName(it);
  return true;
}

// ---------- scoring ----------
const STAT_W = { str: 1, dex: 0.6, int: 1, vit: 0.7, hp: 0.15, armor: 0.5, flatDmg: 3, dmgPct: 1.5, atkSpd: 2, crit: 2.5, critDmg: 0.8, statusChance: 0.6, statusDmg: 0.3, moveSpd: 1, cdr: 2, lifeOnHit: 1, hpRegen: 0.8, goldFind: 0.15, magicFind: 0.3 };
function statWeight(stat, heroKey) {
  const hero = HEROES[heroKey];
  let w = STAT_W[stat] || 0.5;
  if (stat === 'str' || stat === 'int') w = stat === hero.main ? 1.2 : 0.25;
  if (heroKey === 'hexweaver' && stat === 'statusChance') w = 2.5;
  if (heroKey === 'hexweaver' && stat === 'statusDmg') w = 1.2;
  return w;
}
function itemScore(it, heroKey) {
  if (!it) return 0;
  let s = 0;
  if (it.dmgMin) s += iv(it, it.dmgMin + it.dmgMax) / 2 * 3;
  if (it.armor) s += iv(it, it.armor) * 0.5;
  for (const a of it.affixes) s += iv(it, a.value) * statWeight(a.stat, heroKey);
  if (it.implicit) s += iv(it, it.implicit.value) * statWeight(it.implicit.stat, heroKey);
  if (it.legendary) s += 20;
  if (it.legendary2) s += 20;
  return s;
}
// Gear score shown in the hub: sum of equipped item power.
function gearScore(P) { let s = 0; for (const k of EQUIP_SLOTS) s += itemScore(P.equip[k], P.hero); return Math.round(s); }

function affixLabel(a, it) {
  const def = AFFIXES.find(x => x.stat === a.stat);
  const v = it ? iv(it, a.value) : a.value;
  return def ? def.label(v) : a.stat;
}

function itemTooltipHTML(it, compare) {
  const R = RARITIES[it.rarity];
  const plus = it.plus ? ` <span style="color:#9aff8a">+${it.plus}</span>` : '';
  let h = `<div class="nm" style="color:${R.color}">${it.name}${plus}</div>`;
  h += `<div class="ty">${R.name} ${it.type === 'weapon' ? 'Weapon' : it.type[0].toUpperCase() + it.type.slice(1)} &middot; iLvl ${it.ilvl} &middot; Power ${Math.round(itemScore(it, it.hero))}</div>`;
  if (it.dmgMin) h += `<div class="st">${iv(it, it.dmgMin)}-${iv(it, it.dmgMax)} Damage</div>`;
  if (it.armor) h += `<div class="st">${iv(it, it.armor)} Armor</div>`;
  if (it.implicit) h += `<div class="imp">${affixLabel(it.implicit, it)} <small>(base)</small></div>`;
  for (const a of it.affixes) {
    const T = AFFIX_TIERS[a.tier || 3];
    h += `<div class="af"><span class="tier" style="background:${T.c}">T${a.tier || 3}</span> ${affixLabel(a, it)}</div>`;
  }
  for (const id of [it.legendary, it.legendary2]) if (id) { const p = LEGENDARY_POWERS.find(x => x.id === id); h += `<div class="leg" style="color:${R.color}">&#9733; ${p.text}</div>`; }
  if (compare !== undefined) {
    h += `<div class="cmp">`;
    if (!compare) h += `<span class="plus">Empty slot</span>`;
    else {
      const d = Math.round(itemScore(it, it.hero) - itemScore(compare, compare.hero));
      h += `vs equipped: <span class="${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : ''}${d} power</span>`;
      if (it.dmgMin && compare.dmgMin) {
        const dd = Math.round((iv(it, it.dmgMin + it.dmgMax) - iv(compare, compare.dmgMin + compare.dmgMax)) / 2);
        h += `<br><span class="${dd >= 0 ? 'plus' : 'minus'}">${dd >= 0 ? '+' : ''}${dd} avg damage</span>`;
      }
      if (it.armor !== undefined && compare.armor !== undefined) {
        const dd = iv(it, it.armor) - iv(compare, compare.armor);
        h += `<br><span class="${dd >= 0 ? 'plus' : 'minus'}">${dd >= 0 ? '+' : ''}${dd} armor</span>`;
      }
    }
    h += `</div>`;
  }
  return h;
}
