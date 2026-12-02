// Item generation, scoring and tooltips.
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

function makeItem(heroKey, ilvl, rarity, type) {
  type = type || rollType();
  const R = RARITIES[rarity];
  const hero = HEROES[heroKey];
  const it = { uid: ITEM_UID++, type, ilvl, rarity, affixes: [], hero: heroKey };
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
  // metal tint by tier
  it.metal = ['#9a9ca6', '#b8c4dc', '#d8c27a', '#c9a8e8', '#ffcf8a'][rarity];

  let n = rndi(R.affixes[0], R.affixes[1]);
  if ((type === 'ring' || type === 'amulet') && n < 1) n = 1;
  const pool = AFFIXES.filter(a => a.types === 'all' || a.types.includes(type));
  const used = new Set();
  // bias toward hero's main stat
  for (let i = 0; i < n && pool.length > used.size; i++) {
    let a;
    if (i === 0 && Math.random() < 0.45) a = AFFIXES.find(x => x.stat === hero.main);
    if (!a || used.has(a.stat)) { do { a = pick(pool); } while (used.has(a.stat)); }
    used.add(a.stat);
    const v = Math.max(1, Math.round(rnd(a.min, a.max) * (1 + ilvl * a.scale) * R.mult));
    it.affixes.push({ stat: a.stat, value: v });
  }
  if (rarity === 4) {
    const p = pick(LEGENDARY_POWERS);
    it.legendary = p.id;
    it.name = `${p.prefix} ${it.baseName}`;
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

function sellValue(it) { return Math.round((4 + it.ilvl * 2) * (1 + it.rarity * it.rarity * 1.2)); }

function slotFor(it) {
  if (it.type === 'ring') return 'ring1';
  return it.type;
}

const STAT_W = { str: 1, dex: 0.6, int: 1, vit: 0.7, hp: 0.15, armor: 0.5, flatDmg: 3, dmgPct: 1.5, atkSpd: 2, crit: 2.5, critDmg: 0.8, statusChance: 0.6, statusDmg: 0.3, moveSpd: 1, cdr: 2, lifeOnHit: 1, hpRegen: 0.8, goldFind: 0.15, magicFind: 0.3 };
function itemScore(it, heroKey) {
  if (!it) return 0;
  const hero = HEROES[heroKey];
  let s = 0;
  if (it.dmgMin) s += (it.dmgMin + it.dmgMax) / 2 * 3;
  if (it.armor) s += it.armor * 0.5;
  for (const a of it.affixes) {
    let w = STAT_W[a.stat] || 0.5;
    if (a.stat === 'str' || a.stat === 'int') w = a.stat === hero.main ? 1.2 : 0.25;
    if (heroKey === 'hexweaver' && a.stat === 'statusChance') w = 2.5;
    if (heroKey === 'hexweaver' && a.stat === 'statusDmg') w = 1.2;
    s += a.value * w;
  }
  if (it.legendary) s += 20;
  return s;
}

function affixLabel(a) {
  const def = AFFIXES.find(x => x.stat === a.stat);
  return def ? def.label(a.value) : a.stat;
}

function itemTooltipHTML(it, compare) {
  const R = RARITIES[it.rarity];
  let h = `<div class="nm" style="color:${R.color}">${it.name}</div>`;
  h += `<div class="ty">${R.name} ${it.type === 'weapon' ? 'Weapon' : it.type[0].toUpperCase() + it.type.slice(1)} &middot; iLvl ${it.ilvl}</div>`;
  if (it.dmgMin) h += `<div class="st">${it.dmgMin}-${it.dmgMax} Damage</div>`;
  if (it.armor) h += `<div class="st">${it.armor} Armor</div>`;
  for (const a of it.affixes) h += `<div class="af">${affixLabel(a)}</div>`;
  if (it.legendary) { const p = LEGENDARY_POWERS.find(x => x.id === it.legendary); h += `<div class="leg">&#9733; ${p.text}</div>`; }
  h += `<div class="ty">Sells for ${sellValue(it)} gold</div>`;
  if (compare !== undefined) {
    h += `<div class="cmp">`;
    if (!compare) h += `<span class="plus">Empty slot</span>`;
    else {
      const d = Math.round(itemScore(it, it.hero) - itemScore(compare, compare.hero));
      h += `vs equipped: <span class="${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : ''}${d} power</span>`;
      if (it.dmgMin && compare.dmgMin) {
        const dd = Math.round((it.dmgMin + it.dmgMax - compare.dmgMin - compare.dmgMax) / 2);
        h += `<br><span class="${dd >= 0 ? 'plus' : 'minus'}">${dd >= 0 ? '+' : ''}${dd} avg damage</span>`;
      }
      if (it.armor !== undefined && compare.armor !== undefined) {
        const dd = it.armor - compare.armor;
        h += `<br><span class="${dd >= 0 ? 'plus' : 'minus'}">${dd >= 0 ? '+' : ''}${dd} armor</span>`;
      }
    }
    h += `</div>`;
  }
  return h;
}
