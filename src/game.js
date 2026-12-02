// Core game: state, combat, AI, rendering.
const VW = 640, VH = 360;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const lightCv = document.createElement('canvas'); lightCv.width = VW; lightCv.height = VH;
const lctx = lightCv.getContext('2d');

const SAVE_KEY = 'shattered_depths_save_v1';
const BAG_SIZE = 30;
const MAX_SKILL_RANK = 10;

let P = null;   // persistent save data
let G = null;   // live run state
let S = null;   // derived stats

// ---------------- persistence ----------------
function newSave(heroKey) {
  const h = HEROES[heroKey];
  const p = { hero: heroKey, level: 1, xp: 0, alloc: { str: 0, dex: 0, int: 0, vit: 0 }, statPts: 0, skillPts: 0,
    skillRanks: [1, 1, 1], inv: new Array(BAG_SIZE).fill(null), equip: {}, gold: 0, potions: 3, floor: 1, deepest: 1, auto: false, kills: 0 };
  p.equip.weapon = makeItem(heroKey, 1, 0, 'weapon');
  p.equip.chest = makeItem(heroKey, 1, 0, 'chest');
  return p;
}
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(P)); } catch (e) {} }
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && HEROES[s.hero]) {
      for (const k of [...s.inv, ...Object.values(s.equip)]) if (k && k.uid >= ITEM_UID) ITEM_UID = k.uid + 1;
      return s;
    }
  } catch (e) {}
  return null;
}

// ---------------- stats ----------------
function computeStats() {
  const h = HEROES[P.hero];
  const s = { str: 0, dex: 0, int: 0, vit: 0, hp: 0, armor: 0, flatDmg: 0, dmgPct: 0, atkSpd: 0, crit: 0, critDmg: 0,
    statusChance: 0, statusDmg: 0, moveSpd: 0, cdr: 0, lifeOnHit: 0, hpRegen: 0, goldFind: 0, magicFind: 0, legend: new Set() };
  for (const k of ['str', 'dex', 'int', 'vit']) s[k] = h.base[k] + P.alloc[k] + (k === h.main ? P.level - 1 : 0) + (k === 'vit' ? Math.floor((P.level - 1) / 2) : 0);
  let wMin = 2, wMax = 4;
  for (const slot of EQUIP_SLOTS) {
    const it = P.equip[slot]; if (!it) continue;
    if (it.dmgMin) { wMin = it.dmgMin; wMax = it.dmgMax; }
    if (it.armor) s.armor += it.armor;
    for (const a of it.affixes) s[a.stat] += a.value;
    if (it.legendary) s.legend.add(it.legendary);
  }
  const main = s[h.main];
  s.maxHp = Math.round(60 + s.vit * 6 + P.level * 10 + s.hp);
  s.armor += Math.floor(s.str * 0.3);
  s.dmgMin = wMin + s.flatDmg; s.dmgMax = wMax + s.flatDmg;
  s.dmgMult = 1 + main / 100 + s.dmgPct / 100;
  s.atkMult = 1 + s.atkSpd / 100;
  s.critC = Math.min(0.75, 0.05 + s.dex * 0.001 + s.crit / 100);
  s.critM = 1.5 + s.critDmg / 100;
  s.statusC = Math.min(0.9, h.baseStatus + s.statusChance / 100 + (P.hero === 'hexweaver' ? s.int * 0.0008 : 0));
  s.statusM = 1 + s.statusDmg / 100;
  s.speed = 74 * (1 + s.moveSpd / 100);
  s.cdrM = 1 - Math.min(0.5, s.cdr / 100 + s.int * 0.0006);
  s.gf = s.goldFind / 100; s.mf = s.magicFind / 100;
  s.avgHit = Math.round((s.dmgMin + s.dmgMax) / 2 * s.dmgMult);
  S = s;
  if (G && G.player) G.player.hp = Math.min(G.player.hp, S.maxHp);
  return s;
}

// ---------------- floor setup ----------------
function floorMults(f) {
  const k = f - 1;
  return { hp: 1 + 0.38 * k + 0.02 * k * k, dmg: 1 + 0.2 * k + 0.006 * k * k, xp: 1 + 0.25 * k };
}

function spawnEnemy(type, x, y, opts = {}) {
  const d = ENEMIES[type];
  const m = floorMults(G.floor);
  const scale = d.scale || 1;
  let hp = d.hp * m.hp * (d.ai === 'boss' ? 1.8 : 1), dmg = d.dmg * m.dmg * 1.3;
  if (opts.champion) { hp *= 2.6; dmg *= 1.3; }
  const e = { type, d, x, y, r: d.r, hp, maxHp: hp, dmg, spd: d.spd * (opts.champion ? 1.15 : 1), ai: d.ai, scale,
    spr: getActor(type, ENEMY_LOOKS[type]), look: ENEMY_LOOKS[type], color: ENEMY_LOOKS[type].body || ENEMY_LOOKS[type].outfit, atkCd: rnd(0.5, 1.5), windup: 0, champion: !!opts.champion, boss: d.ai === 'boss',
    st: {}, flash: 0, kx: 0, ky: 0, alerted: !!opts.alerted, wT: 0, wx: 0, wy: 0, anim: Math.random() * 10, phase: 0, phaseT: 2, stun: 0,
    xp: d.xp * m.xp * (opts.champion ? 3 : 1) };
  const L = e.look, LS = L.S || (L.kind === 'chibi' ? 1.25 : L.kind === 'bat' ? 1 : 1.15);
  e.hgt = L.kind === 'chibi' ? 34 * LS : L.kind === 'slime' ? 17 * LS : L.kind === 'bat' ? 22 : 22 * LS;
  e.fly = L.kind === 'bat' || L.kind === 'drone';
  G.enemies.push(e);
  return e;
}

function enterFloor(f) {
  G.floor = f; P.floor = f; P.deepest = Math.max(P.deepest, f);
  G.map = genFloor(f);
  G.mapCanvas = renderMap(G.map);
  G.tiles = makeTiles(G.map.zone);
  if (G.map.stairsOpen) drawStairs();
  G.notes = [];
  G.enemies = []; G.projs = []; G.fx = []; G.texts = []; G.drops = []; G.hazards = []; G.bossRef = null;
  for (const s of G.map.spawns) {
    const e = spawnEnemy(s.type, s.x * TILE + 8 + rnd(-3, 3), s.y * TILE + 8 + rnd(-3, 3), { champion: s.champion });
    if (s.boss) G.bossRef = e;
  }
  const pl = G.player;
  pl.x = G.map.start.cx * TILE + 8; pl.y = G.map.start.cy * TILE + 8;
  G.cam.x = pl.x - VW / 2; G.cam.y = pl.y - VH / 2;
  G.mini = document.createElement('canvas'); G.mini.width = G.map.w; G.mini.height = G.map.h;
  G.miniCtx = G.mini.getContext('2d');
  notify(`FLOOR ${f}  ${G.map.zone.name}`, '#9fe8ff');
  if (isBossFloor(f)) notify(`BOSS: ${ENEMIES[G.map.zone.boss].name}`, '#ff4b5c');
  saveGame();
}

function drawStairs() {
  const c = G.mapCanvas.getContext('2d');
  c.drawImage(G.tiles.stairs, G.map.stairs.x * TILE, G.map.stairs.y * TILE);
}

function startRun(save) {
  P = save;
  G = { player: { x: 0, y: 0, r: 5, hp: 1, face: { x: 1, y: 0 }, aim: 0, atkT: 0, atkAnim: 0, dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 },
      iframes: 0, skillCd: [0, 0, 0], skillMax: [1, 1, 1], hurt: 0, anim: 0, moving: false, potCd: 0, frenzy: 0, frenzyT: 0, regenAcc: 0,
      rush: null, storm: null, od: null, orbitA: 0, swing: 1 },
    cam: { x: 0, y: 0 }, shake: 0, time: 0, notes: [], paused: false, showMap: true, dead: false, saveT: 0, fade: 0, seenT: 0 };
  computeStats();
  G.player.hp = S.maxHp;
  enterFloor(P.floor);
}

// ---------------- helpers ----------------
function notify(text, color = '#fff') { G.notes.push({ text, color, t: 2.6 }); if (G.notes.length > 4) G.notes.shift(); }
function floatText(x, y, text, color, big = false) { G.texts.push({ x, y, text: String(text), color, t: 0.9, vy: -28, big }); }
function burst(x, y, color, n = 8, spd = 60, life = 0.5) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = rnd(spd * 0.3, spd);
    G.fx.push({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: rnd(life * 0.5, life), color, g: 0 });
  }
}
function ring(x, y, r, color, t = 0.35) { G.fx.push({ k: 'ring', x, y, r0: 2, r, t, max: t, color }); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function moveEnt(e, dx, dy) {
  const r = e.r * 0.8;
  const map = G.map;
  const nx = e.x + dx;
  if (!isSolid(map, nx - r, e.y - r) && !isSolid(map, nx + r, e.y - r) && !isSolid(map, nx - r, e.y + r) && !isSolid(map, nx + r, e.y + r)) e.x = nx;
  const ny = e.y + dy;
  if (!isSolid(map, e.x - r, ny - r) && !isSolid(map, e.x + r, ny - r) && !isSolid(map, e.x - r, ny + r) && !isSolid(map, e.x + r, ny + r)) e.y = ny;
}

function nearestEnemy(x, y, range, needLos = true, exclude = null) {
  let best = null, bd = range;
  for (const e of G.enemies) {
    if (e.hp <= 0 || e === exclude || (exclude && exclude.has && exclude.has(e))) continue;
    const d = Math.hypot(e.x - x, e.y - y) - e.r;
    if (d < bd && (!needLos || lineOfSight(G.map, x, y, e.x, e.y))) { bd = d; best = e; }
  }
  return best;
}
function enemiesInRadius(x, y, r) { return G.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - x, e.y - y) < r + e.r); }

function skillRankMult(i) { return 1 + 0.25 * (P.skillRanks[i] - 1); }
function skillCdFor(i) { const sk = HEROES[P.hero].skills[i]; return sk.cd * (1 - 0.05 * (P.skillRanks[i] - 1)) * S.cdrM; }

// ---------------- damage ----------------
function rollHit(mult = 1, extraCrit = 0) {
  let dmg = rnd(S.dmgMin, S.dmgMax) * S.dmgMult * mult;
  const crit = Math.random() < S.critC + extraCrit;
  if (crit) dmg *= S.critM;
  return { dmg, crit };
}

// opts: status (key or 'random'), statusForce, noProc, color, kb
function hitEnemy(e, hit, opts = {}) {
  if (e.hp <= 0) return;
  let dmg = hit.dmg;
  if (e.st.shock > 0) dmg *= 1.25;
  if (e.st.freeze > 0) dmg *= 1.15;
  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg; e.flash = 0.1;
  G.fx.push({ k: 'spark', x: e.x + rnd(-3, 3), y: e.y - e.hgt * 0.5 + rnd(-3, 3), t: 0.14, max: 0.14, s: hit.crit ? 9 : 5, color: opts.color && opts.color !== '#ffffff' ? opts.color : (hit.crit ? '#ffe066' : '#ffffff') });
  if (!e.boss) {
    const a = Math.atan2(e.y - G.player.y, e.x - G.player.x), kb = (opts.kb ?? 40) / (e.scale * e.scale);
    e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb;
  }
  e.alerted = true;
  floatText(e.x + rnd(-4, 4), e.y - e.hgt + 4, dmg, hit.crit ? '#ffe066' : (opts.color || '#ffffff'), hit.crit);
  if (S.lifeOnHit && !opts.noProc) healPlayer(S.lifeOnHit, false);
  // status
  if (opts.status) {
    const chance = opts.statusForce ? 1 : S.statusC;
    if (Math.random() < chance) {
      const kind = opts.status === 'random' ? pick(STATUS_KEYS) : opts.status;
      applyStatus(e, kind, dmg);
    }
  }
  if (!opts.noProc && S.legend.has('chain') && Math.random() < 0.2) chainLightning(e, 3, 0.8);
  if (e.hp <= 0) killEnemy(e);
}

function applyStatus(e, kind, base) {
  const st = e.st;
  const m = S.statusM;
  if (kind === 'burn') { st.burn = 3; st.burnD = Math.max(st.burnD || 0, base * 0.4 * m); }
  else if (kind === 'poison') { st.poison = 4; st.poisonN = Math.min(5, (st.poisonN || 0) + 1); st.poisonD = Math.max(st.poisonD || 0, base * 0.16 * m); }
  else if (kind === 'chill') {
    st.chill = 2.5; st.chillN = (st.chillN || 0) + 1;
    if (st.chillN >= 3) { st.freeze = e.boss ? 0.5 : 1.4; st.chillN = 0; floatText(e.x, e.y - e.hgt - 4, 'FROZEN', STATUS.chill.color); burst(e.x, e.y - 6, '#cff6ff', 8, 50); }
  }
  else if (kind === 'shock') {
    const fresh = !(st.shock > 0);
    st.shock = 3;
    if (fresh) { const n = nearestEnemy(e.x, e.y, 60, false, new Set([e])); if (n) { lightning(e.x, e.y - 6, n.x, n.y - 6); hitEnemy(n, { dmg: base * 0.35 * m, crit: false }, { noProc: true, color: STATUS.shock.color, kb: 0 }); } }
  }
  st.tick = st.tick || 0;
}

function lightning(x0, y0, x1, y1) { G.fx.push({ k: 'bolt', x0, y0, x1, y1, t: 0.15, color: '#fff26b' }); }
function chainLightning(from, n, mult) {
  const hitSet = new Set([from]); let cur = from;
  for (let i = 0; i < n; i++) {
    const nx = nearestEnemy(cur.x, cur.y, 80, false, hitSet); if (!nx) break;
    lightning(cur.x, cur.y - 6, nx.x, nx.y - 6); hitSet.add(nx);
    const h = rollHit(mult); hitEnemy(nx, h, { noProc: true, color: '#fff26b', status: 'shock', kb: 0 });
    cur = nx;
  }
}

function killEnemy(e) {
  e.hp = 0;
  const pl = G.player;
  P.kills = (P.kills || 0) + 1;
  burst(e.x, e.y - 6, e.color, 10 * e.scale, 80); burst(e.x, e.y - 6, '#ffffff', 4 * e.scale, 60, 0.3);
  gainXp(Math.round(e.xp));
  dropLoot(e);
  if (S.legend.has('nova') && Math.random() < 0.35) {
    ring(e.x, e.y, 34, '#ff7a3d'); burst(e.x, e.y, '#ff7a3d', 14, 90);
    for (const o of enemiesInRadius(e.x, e.y, 34)) hitEnemy(o, rollHit(1.2), { noProc: true, status: 'burn', color: '#ff9a5a' });
  }
  if (S.legend.has('vamp')) healPlayer(S.maxHp * 0.03, false);
  if (S.legend.has('frenzy')) { pl.frenzy = Math.min(8, pl.frenzy + 1); pl.frenzyT = 4; }
  if (S.legend.has('plague')) {
    const n = nearestEnemy(e.x, e.y, 70, false, new Set([e]));
    if (n) for (const k of STATUS_KEYS) if (e.st[k] > 0) applyStatus(n, k, (e.st.burnD || e.st.poisonD || 10) * 2);
  }
  if (e.boss) {
    notify('BOSS DEFEATED!', '#ffe066');
    G.map.stairsOpen = true; drawStairs(); G.shake = 0.6;
    burst(e.x, e.y, '#ffe066', 60, 140, 1.2);
    G.enemies.forEach(o => { if (o !== e && o.hp > 0) killEnemy(o); });
  }
}

function gainXp(n) {
  P.xp += n;
  while (P.xp >= xpForLevel(P.level)) {
    P.xp -= xpForLevel(P.level);
    P.level++; P.statPts += 5; P.skillPts += 1;
    computeStats(); G.player.hp = S.maxHp;
    notify(`LEVEL ${P.level}!`, '#ffe066');
    const unl = HEROES[P.hero].skills.find(s => s.unlock === P.level);
    if (unl) notify(`NEW SKILL: ${unl.name}`, unl.color);
    ring(G.player.x, G.player.y, 40, '#ffe066', 0.6); burst(G.player.x, G.player.y - 8, '#ffe066', 24, 90, 0.8);
    saveGame();
  }
}

function healPlayer(n, show = true) {
  const pl = G.player; const before = pl.hp;
  pl.hp = Math.min(S.maxHp, pl.hp + n);
  if (show && pl.hp > before) floatText(pl.x, pl.y - 20, '+' + Math.round(pl.hp - before), '#5f5');
}

function hurtPlayer(dmg, src) {
  const pl = G.player;
  if (pl.iframes > 0 || G.dead) return;
  const red = Math.min(0.75, S.armor / (S.armor + 30 + 14 * G.floor));
  dmg = Math.max(1, Math.round(dmg * (1 - red) * rnd(0.9, 1.1)));
  pl.hp -= dmg; pl.hurt = 0.2; G.shake = Math.max(G.shake, 0.15);
  floatText(pl.x, pl.y - 18, '-' + dmg, '#ff4b5c');
  if (src && S.legend.has('thorns') && src.hp > 0) hitEnemy(src, rollHit(2), { noProc: true, color: '#c45cff' });
  if (pl.hp <= 0) playerDie();
}

function playerDie() {
  G.dead = true; G.player.hp = 0;
  const lost = Math.floor(P.gold * 0.1); P.gold -= lost;
  burst(G.player.x, G.player.y - 6, '#ff4b5c', 40, 100, 1);
  saveGame();
  UI.showDeath(lost);
}
function respawn() {
  G.dead = false; const pl = G.player;
  pl.hp = S.maxHp; pl.x = G.map.start.cx * TILE + 8; pl.y = G.map.start.cy * TILE + 8; pl.iframes = 2;
  G.projs = []; G.hazards = [];
  for (const e of G.enemies) { e.alerted = false; }
}

// ---------------- loot drops ----------------
function dropLoot(e) {
  const f = G.floor;
  const gold = () => G.drops.push(mkDrop(e.x, e.y, { kind: 'gold', amount: Math.max(1, Math.round(rnd(2, 6) * (1 + f * 0.6) * (1 + S.gf))) }));
  if (Math.random() < (e.boss ? 1 : 0.4)) gold();
  if (e.boss) for (let i = 0; i < 6; i++) gold();
  if (Math.random() < (e.boss ? 0.6 : 0.05)) G.drops.push(mkDrop(e.x, e.y, { kind: 'potion' }));
  let n = 0, bonus = 0, minR = 0;
  if (e.boss) { n = 5; bonus = 1.5; minR = 2; }
  else if (e.d.ai === 'brute') { n = Math.random() < 0.6 ? 1 : 2; bonus = 0.5; }
  else if (e.champion) { n = Math.random() < 0.45 ? 1 : 0; bonus = 0.6; }
  else n = Math.random() < 0.11 ? 1 : 0;
  for (let i = 0; i < n; i++) spawnItem(e.x, e.y, bonus, i === 0 ? minR : Math.min(minR, 1));
}
function spawnItem(x, y, bonus = 0, minR = 0) {
  const r = rollRarity(S.mf, bonus, minR);
  const it = makeItem(P.hero, G.floor + (Math.random() < 0.2 ? 1 : 0), r);
  G.drops.push(mkDrop(x, y, { kind: 'item', item: it }));
  if (r >= 3) notify(`${RARITIES[r].name.toUpperCase()} DROP!`, RARITIES[r].color);
}
function mkDrop(x, y, o) {
  const a = Math.random() * Math.PI * 2, v = rnd(20, 55);
  return Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 0, vz: 70, t: 0 }, o);
}
function addToBag(it) {
  const i = P.inv.indexOf(null);
  if (i < 0) return false;
  P.inv[i] = it; return true;
}

// ---------------- player actions ----------------
function aimAt(target) {
  const pl = G.player;
  if (target) { pl.aim = Math.atan2(target.y - 6 - (pl.y - 6), target.x - pl.x); }
  else pl.aim = Math.atan2(pl.face.y, pl.face.x);
  return { x: Math.cos(pl.aim), y: Math.sin(pl.aim) };
}

function firePlayerProj(o) {
  G.projs.push(Object.assign({ owner: 'p', r: 3, life: 1.2, pierce: 0, hit: new Set(), color: '#c9a8ff', trail: 0 }, o));
}

function basicAttack() {
  const pl = G.player, H = HEROES[P.hero], A = H.attack;
  const target = nearestEnemy(pl.x, pl.y, A.range, true);
  const dir = aimAt(target);
  pl.atkT = A.interval / (S.atkMult + pl.frenzy * 0.06);
  pl.atkAnim = 0.18; pl.swing = -pl.swing;
  if (P.hero === 'hexweaver') {
    const kind = pick(STATUS_KEYS);
    firePlayerProj({ x: pl.x + dir.x * 8, y: pl.y - 7 + dir.y * 8, vx: dir.x * A.speed, vy: dir.y * A.speed, mult: A.mult, status: kind, color: STATUS[kind].color, glow: true });
  } else {
    const inMelee = target && dist(target, pl) - target.r <= A.meleeRange;
    if (inMelee || !target) {
      G.fx.push({ k: 'slash', x: pl.x, y: pl.y - 6, a: pl.aim, r: A.meleeRange, t: 0.14, max: 0.14, color: '#ffffff', sw: pl.swing });
      for (const e of G.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - pl.x, dy = e.y - pl.y, d = Math.hypot(dx, dy) - e.r;
        if (d > A.meleeRange) continue;
        let da = Math.abs(((Math.atan2(dy, dx) - pl.aim) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (da < 1.15 || d < 6) hitEnemy(e, rollHit(A.mult), { status: 'burn', kb: 60 });
      }
    } else {
      G.fx.push({ k: 'flash', x: pl.x + dir.x * 10, y: pl.y - 7 + dir.y * 10, t: 0.06, color: '#ffe066' });
      firePlayerProj({ x: pl.x + dir.x * 10, y: pl.y - 7 + dir.y * 10, vx: dir.x * A.speed, vy: dir.y * A.speed, mult: A.gunMult, status: 'shock', color: '#ffe066', r: 2, life: 0.7, bullet: true });
    }
  }
}

function castSkill(i) {
  const H = HEROES[P.hero], sk = H.skills[i], pl = G.player;
  if (P.level < sk.unlock) { floatText(pl.x, pl.y - 22, `LV ${sk.unlock}`, '#888'); return false; }
  if (pl.skillCd[i] > 0) return false;
  const m = skillRankMult(i);
  const target = nearestEnemy(pl.x, pl.y, 200, true);
  const dir = aimAt(target);
  if (P.hero === 'hexweaver') {
    if (i === 0) {
      firePlayerProj({ x: pl.x + dir.x * 8, y: pl.y - 7, vx: dir.x * 70, vy: dir.y * 70, r: 6, life: 2.6, pierce: 99, mult: 0, orb: { every: 0.35, t: 0, r: 30, mult: 0.55 * m }, color: '#7dff5a', glow: true, big: true });
    } else if (i === 1) {
      ring(pl.x, pl.y, 72, '#8fe3ff', 0.4); ring(pl.x, pl.y, 50, '#ffffff', 0.3);
      burst(pl.x, pl.y - 4, '#cff6ff', 30, 140, 0.6);
      for (const e of enemiesInRadius(pl.x, pl.y, 72)) {
        hitEnemy(e, rollHit(1.5 * m), { kb: 80, color: '#8fe3ff' });
        if (e.hp > 0) { applyStatus(e, 'chill', 10); applyStatus(e, 'chill', 10); applyStatus(e, 'chill', 10); }
      }
      G.shake = 0.15;
    } else {
      const cx = target ? target.x : pl.x + dir.x * 60, cy = target ? target.y : pl.y + dir.y * 60;
      ring(cx, cy, 64, '#ff7a3d', 0.5); ring(cx, cy, 40, '#ffe066', 0.4);
      burst(cx, cy - 4, '#ff7a3d', 40, 160, 0.8); burst(cx, cy - 4, '#c45cff', 20, 100, 0.8);
      for (const e of enemiesInRadius(cx, cy, 64)) {
        let n = 0;
        for (const k of STATUS_KEYS) if (e.st[k] > 0) n++;
        if (e.st.freeze > 0) n++;
        if (n) floatText(e.x, e.y - e.hgt - 6, `X${n + 1}`, '#ff7a3d');
        hitEnemy(e, rollHit(2.2 * m * (1 + n)), { kb: 90, status: 'random' });
      }
      G.shake = 0.35;
    }
  } else {
    if (i === 0) {
      const mv = Input.move();
      const d = (mv.x || mv.y) && !target ? mv : dir;
      pl.rush = { t: 0.2, dx: d.x, dy: d.y, hit: new Set(), m };
      pl.iframes = Math.max(pl.iframes, 0.25);
    } else if (i === 1) {
      pl.storm = { t: 2.0, tick: 0, m };
    } else {
      const list = enemiesInRadius(pl.x, pl.y, 170).filter(e => lineOfSight(G.map, pl.x, pl.y, e.x, e.y)).sort((a, b) => dist(a, pl) - dist(b, pl)).slice(0, 6);
      pl.od = { list, i: 0, t: 0, m };
      pl.iframes = Math.max(pl.iframes, 0.12 * list.length + 0.4);
    }
  }
  let cd = skillCdFor(i);
  if (S.legend.has('echo') && Math.random() < 0.25) { cd = 0.3; floatText(pl.x, pl.y - 24, 'ECHO!', '#c45cff'); }
  pl.skillCd[i] = cd; pl.skillMax[i] = cd;
  return true;
}

function doDash() {
  const pl = G.player;
  if (pl.dashCd > 0) return;
  const mv = Input.move();
  const d = (mv.x || mv.y) ? mv : pl.face;
  const m = Math.hypot(d.x, d.y) || 1;
  pl.dashDir = { x: d.x / m, y: d.y / m };
  pl.dashT = 0.16; pl.dashCd = 0.9; pl.iframes = Math.max(pl.iframes, 0.26);
  burst(pl.x, pl.y, '#9fe8ff', 6, 40, 0.3);
}

function usePotion() {
  const pl = G.player;
  if (pl.potCd > 0 || P.potions <= 0 || pl.hp >= S.maxHp) return;
  P.potions--; pl.potCd = 5;
  healPlayer(S.maxHp * 0.45);
  burst(pl.x, pl.y - 8, '#ff4b5c', 14, 50, 0.6);
}

// ---------------- update ----------------
function update(dt) {
  if (!G) return;
  // menu / toggles
  if (Input.take('inv')) UI.toggle('inv');
  if (Input.take('char')) UI.toggle('char');
  if (Input.take('map')) G.showMap = !G.showMap;
  if (Input.take('auto')) { P.auto = !P.auto; notify(P.auto ? 'AUTO BATTLE ON' : 'AUTO BATTLE OFF', '#9fe8ff'); }
  Input.take('esc');
  if (!G || G.paused) return;
  G.time += dt;
  const pl = G.player;

  updateEffects(dt);
  if (G.dead) return;

  // timers
  pl.atkT -= dt; pl.dashCd -= dt; pl.iframes -= dt; pl.hurt -= dt; pl.potCd -= dt; pl.atkAnim -= dt;
  for (let i = 0; i < 3; i++) pl.skillCd[i] = Math.max(0, pl.skillCd[i] - dt);
  if (pl.frenzyT > 0) { pl.frenzyT -= dt; if (pl.frenzyT <= 0) pl.frenzy = 0; }
  pl.regenAcc += dt;
  if (pl.regenAcc >= 1) { pl.regenAcc -= 1; if (S.hpRegen) healPlayer(S.hpRegen, false); }

  // movement
  const mv = Input.move();
  pl.moving = !!(mv.x || mv.y);
  if (pl.moving) { pl.face = { x: mv.x, y: mv.y }; pl.anim += dt * 8; }
  let spd = S.speed * (pl.storm ? 0.75 : 1);
  if (pl.od) { updateOverdrive(dt); }
  else if (pl.rush) {
    const r = pl.rush; r.t -= dt;
    moveEnt(pl, r.dx * 420 * dt, r.dy * 420 * dt);
    burst(pl.x, pl.y - 6, '#ffe066', 1, 20, 0.25);
    for (const e of G.enemies) if (e.hp > 0 && !r.hit.has(e) && dist(e, pl) < e.r + 14) { r.hit.add(e); hitEnemy(e, rollHit(2.2 * r.m), { status: 'burn', kb: 80 }); }
    if (r.t <= 0) { pl.rush = null; G.fx.push({ k: 'slash', x: pl.x, y: pl.y - 6, a: Math.atan2(r.dy, r.dx), r: 28, t: 0.16, max: 0.16, color: '#ffe066', sw: 1 }); }
  } else if (pl.dashT > 0) {
    pl.dashT -= dt;
    moveEnt(pl, pl.dashDir.x * 330 * dt, pl.dashDir.y * 330 * dt);
    G.fx.push({ k: 'ghost', x: pl.x, y: pl.y, t: 0.18, flip: Math.cos(pl.aim) < 0 });
    if (S.legend.has('dashfire')) G.hazards.push({ owner: 'p', x: pl.x, y: pl.y, r: 10, t: 2, tick: 0, fire: true });
  } else if (pl.moving) {
    moveEnt(pl, mv.x * spd * dt, mv.y * spd * dt);
  }

  // combat input
  const wantAttack = Input.attackHeld() || Input.take('attack') || (P.auto && nearestEnemy(pl.x, pl.y, HEROES[P.hero].attack.range, true));
  if (wantAttack && pl.atkT <= 0 && !pl.rush && !pl.od) basicAttack();
  for (let i = 0; i < 3; i++) if (Input.take('skill' + i)) castSkill(i);
  if (P.auto) for (let i = 0; i < 3; i++) if (pl.skillCd[i] <= 0 && P.level >= HEROES[P.hero].skills[i].unlock && nearestEnemy(pl.x, pl.y, 90, true)) { castSkill(i); break; }
  if (Input.take('dash')) doDash();
  if (Input.take('potion')) usePotion();
  if (!pl.moving && pl.atkAnim <= 0 && !wantAttack) { /* idle */ }

  // bullet storm
  if (pl.storm) {
    pl.storm.t -= dt; pl.storm.tick -= dt;
    if (pl.storm.tick <= 0) {
      pl.storm.tick = 0.08;
      const tg = nearestEnemy(pl.x, pl.y, 210, true);
      const d = aimAt(tg);
      const a = pl.aim + rnd(-0.12, 0.12);
      firePlayerProj({ x: pl.x + d.x * 10, y: pl.y - 7 + d.y * 10, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, mult: 0.5 * pl.storm.m, status: 'shock', color: '#ff9a3d', r: 2, life: 0.7, bullet: true });
      G.fx.push({ k: 'flash', x: pl.x + d.x * 10, y: pl.y - 7 + d.y * 10, t: 0.05, color: '#ffe066' });
    }
    if (pl.storm.t <= 0) pl.storm = null;
  }

  // orbit legendary
  if (S.legend.has('orbit')) {
    pl.orbitA += dt * 4;
    for (let k = 0; k < 2; k++) {
      const ox = pl.x + Math.cos(pl.orbitA + k * Math.PI) * 26, oy = pl.y - 6 + Math.sin(pl.orbitA + k * Math.PI) * 26;
      for (const e of G.enemies) if (e.hp > 0 && Math.hypot(e.x - ox, e.y - 6 - oy) < e.r + 5 && !(e.orbT > G.time)) { e.orbT = G.time + 0.4; hitEnemy(e, rollHit(0.4), { noProc: true, kb: 20, color: '#ffcf8a' }); }
    }
  }

  updateProjectiles(dt);
  updateEnemies(dt);
  updateHazards(dt);
  updateDrops(dt);

  // chests
  for (const c of G.map.chests) {
    if (c.open) continue;
    if (Math.hypot(c.x * TILE + 8 - pl.x, c.y * TILE + 8 - pl.y) < 16) {
      c.open = true;
      const cx = c.x * TILE + 8, cy = c.y * TILE + 12;
      burst(cx, cy, '#ffd84a', 16, 70);
      const n = rndi(1, 3);
      for (let i = 0; i < n; i++) spawnItem(cx, cy, 0.4);
      for (let i = 0; i < 3; i++) G.drops.push(mkDrop(cx, cy, { kind: 'gold', amount: Math.round(rnd(3, 8) * (1 + G.floor * 0.6) * (1 + S.gf)) }));
    }
  }

  // stairs
  if (G.map.stairsOpen && Math.hypot(G.map.stairs.x * TILE + 8 - pl.x, G.map.stairs.y * TILE + 8 - pl.y) < 9) {
    enterFloor(G.floor + 1);
  }

  // fog of war
  G.seenT -= dt;
  if (G.seenT <= 0) {
    G.seenT = 0.15;
    const tx = Math.floor(pl.x / TILE), ty = Math.floor(pl.y / TILE), R = 9;
    const m = G.map, mc = G.miniCtx;
    for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      const k = y * m.w + x;
      if (m.seen[k]) continue;
      if ((x - tx) ** 2 + (y - ty) ** 2 > R * R) continue;
      m.seen[k] = 1;
      mc.fillStyle = m.t[k] ? 'rgba(190,180,220,0.55)' : 'rgba(60,50,80,0.5)';
      mc.fillRect(x, y, 1, 1);
    }
  }

  // camera
  const tx = pl.x - VW / 2, ty = pl.y - 8 - VH / 2;
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 8);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 8);
  G.cam.x = Math.max(0, Math.min(G.map.w * TILE - VW, G.cam.x));
  G.cam.y = Math.max(0, Math.min(G.map.h * TILE - VH, G.cam.y));

  G.saveT += dt;
  if (G.saveT > 15) { G.saveT = 0; saveGame(); }
}

function updateOverdrive(dt) {
  const pl = G.player, od = pl.od;
  od.t -= dt;
  if (od.t > 0) return;
  od.t = 0.12;
  while (od.i < od.list.length && od.list[od.i].hp <= 0) od.i++;
  if (od.i < od.list.length) {
    const e = od.list[od.i++];
    const a = Math.random() * Math.PI * 2;
    G.fx.push({ k: 'ghost', x: pl.x, y: pl.y, t: 0.25, flip: Math.cos(pl.aim) < 0 });
    const nx = e.x + Math.cos(a) * (e.r + 8), ny = e.y + Math.sin(a) * (e.r + 8);
    if (!isSolid(G.map, nx, ny)) { pl.x = nx; pl.y = ny; }
    aimAt(e); pl.swing = -pl.swing;
    G.fx.push({ k: 'slash', x: pl.x, y: pl.y - 6, a: pl.aim, r: 30, t: 0.14, max: 0.14, color: '#ff3d6e', sw: pl.swing });
    hitEnemy(e, rollHit(2.6 * od.m, 0.3), { status: 'burn', kb: 50 });
    G.shake = 0.08;
  } else {
    // shotgun finale
    const tg = nearestEnemy(pl.x, pl.y, 200, true); aimAt(tg);
    for (let k = -4; k <= 4; k++) {
      const a = pl.aim + k * 0.09;
      firePlayerProj({ x: pl.x, y: pl.y - 7, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, mult: 0.8 * od.m, status: 'shock', color: '#ff3d6e', r: 2, life: 0.45, bullet: true, pierce: 1 });
    }
    G.shake = 0.2; pl.od = null;
  }
}

function updateProjectiles(dt) {
  const pl = G.player;
  for (const p of G.projs) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.glow && Math.random() < 0.5) G.fx.push({ k: 'p', x: p.x, y: p.y, vx: rnd(-10, 10), vy: rnd(-10, 10), t: 0.25, color: p.color, g: 0 });
    if (isSolid(G.map, p.x, p.y + 6)) { p.life = 0; burst(p.x, p.y, p.color, 4, 30, 0.25); continue; }
    if (p.owner === 'p') {
      if (p.orb) {
        p.orb.t -= dt;
        if (p.orb.t <= 0) {
          p.orb.t = p.orb.every;
          ring(p.x, p.y + 6, p.orb.r, '#7dff5a', 0.3);
          for (const e of enemiesInRadius(p.x, p.y + 6, p.orb.r)) hitEnemy(e, rollHit(p.orb.mult), { status: 'poison', statusForce: true, kb: 5, color: '#b4ff9a' });
        }
        continue;
      }
      for (const e of G.enemies) {
        if (e.hp <= 0 || p.hit.has(e)) continue;
        if (Math.hypot(e.x - p.x, e.y - e.hgt / 2 + 2 - p.y) < e.r + p.r + 2) {
          p.hit.add(e);
          hitEnemy(e, rollHit(p.mult), { status: p.status, kb: p.bullet ? 25 : 40 });
          burst(p.x, p.y, p.color, 4, 40, 0.25);
          if (p.pierce-- <= 0) { p.life = 0; break; }
        }
      }
    } else {
      if (Math.hypot(pl.x - p.x, pl.y - 6 - p.y) < pl.r + p.r + 1) { hurtPlayer(p.dmg, null); p.life = 0; burst(p.x, p.y, p.color, 5, 40, 0.25); }
    }
  }
  G.projs = G.projs.filter(p => p.life > 0);
}

function enemyShoot(e, angle, speed = 120, color) {
  G.projs.push({ owner: 'e', x: e.x, y: e.y - e.hgt / 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 3, life: 3, dmg: e.dmg * 0.9, color: color || e.d.proj || '#ff4b5c', glow: true });
}

function updateEnemies(dt) {
  const pl = G.player;
  for (const e of G.enemies) {
    if (e.hp <= 0) continue;
    const dx = pl.x - e.x, dy = pl.y - e.y, d = Math.hypot(dx, dy);
    if (d > 520 && !e.boss) continue; // dormant far away
    e.flash -= dt; e.anim += dt * 6;
    // statuses
    const st = e.st;
    for (const k of ['burn', 'poison', 'chill', 'shock', 'freeze']) if (st[k] > 0) st[k] -= dt;
    if (st.chill <= 0) st.chillN = 0;
    if (st.poison <= 0) st.poisonN = 0;
    st.tick = (st.tick || 0) - dt;
    if (st.tick <= 0 && (st.burn > 0 || st.poison > 0)) {
      st.tick = 0.5;
      let dot = 0;
      if (st.burn > 0) { dot += st.burnD * 0.5; burst(e.x, e.y - 6, '#ff7a3d', 2, 20, 0.4); }
      if (st.poison > 0) { dot += st.poisonD * st.poisonN * 0.5; burst(e.x, e.y - 4, '#7dff5a', 2, 15, 0.4); }
      dot = Math.max(1, Math.round(dot));
      e.hp -= dot;
      floatText(e.x + rnd(-6, 6), e.y - e.hgt, dot, st.burn > 0 ? '#ff9a5a' : '#9aff7a');
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    // knockback
    if (e.kx || e.ky) { moveEnt(e, e.kx * dt * 8, e.ky * dt * 8); e.kx *= 0.8; e.ky *= 0.8; if (Math.abs(e.kx) + Math.abs(e.ky) < 1) e.kx = e.ky = 0; }
    if (st.freeze > 0 || e.stun > 0) { e.stun -= dt; continue; }
    const slow = st.chill > 0 ? 0.55 : 1;

    if (!e.alerted) {
      if (d < 150 && lineOfSight(G.map, e.x, e.y, pl.x, pl.y)) {
        e.alerted = true;
        for (const o of G.enemies) if (!o.alerted && Math.hypot(o.x - e.x, o.y - e.y) < 90) o.alerted = true;
      } else {
        e.wT -= dt;
        if (e.wT <= 0) { e.wT = rnd(1, 3); const a = Math.random() * Math.PI * 2; e.wx = Math.cos(a); e.wy = Math.sin(a); if (Math.random() < 0.4) e.wx = e.wy = 0; }
        moveEnt(e, e.wx * e.spd * 0.3 * dt, e.wy * e.spd * 0.3 * dt);
        continue;
      }
    }
    e.atkCd -= dt;
    const nx = dx / (d || 1), ny = dy / (d || 1);
    const reach = e.r + pl.r + 4;
    const spd = e.spd * slow * dt;

    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        if (e.ai === 'brute') {
          ring(e.x, e.y, 36, '#ff4b5c', 0.25); burst(e.x, e.y, '#bba', 14, 80); G.shake = 0.15;
          if (Math.hypot(pl.x - e.x, pl.y - e.y) < 36) hurtPlayer(e.dmg, e);
        } else if (d < reach + 10) hurtPlayer(e.dmg, e);
        e.atkCd = e.ai === 'brute' ? 2.2 : (e.ai === 'fast' ? 0.9 : 1.2);
      }
      continue;
    }

    if (e.ai === 'melee' || e.ai === 'fast') {
      if (d > reach) {
        let mx = nx, my = ny;
        if (e.ai === 'fast') { const s = Math.sin(e.anim * 0.8) * 0.7; mx = nx - ny * s; my = ny + nx * s; }
        moveEnt(e, mx * spd, my * spd);
      } else if (e.atkCd <= 0) e.windup = e.ai === 'fast' ? 0.18 : 0.35;
    } else if (e.ai === 'ranged') {
      const los = lineOfSight(G.map, e.x, e.y, pl.x, pl.y);
      if (d < 70) moveEnt(e, -nx * spd, -ny * spd);
      else if (d > 130 || !los) moveEnt(e, nx * spd, ny * spd);
      else moveEnt(e, -ny * spd * 0.5 * Math.sign(Math.sin(e.anim * 0.3)), nx * spd * 0.5 * Math.sign(Math.sin(e.anim * 0.3)));
      if (e.atkCd <= 0 && los && d < 200) { e.atkCd = rnd(1.6, 2.4); enemyShoot(e, Math.atan2(pl.y - 6 - (e.y - e.hgt / 2), dx)); }
    } else if (e.ai === 'brute') {
      if (d > 30) moveEnt(e, nx * spd, ny * spd);
      if (d < 40 && e.atkCd <= 0) { e.windup = 0.7; G.hazards.push({ owner: 'tele', x: e.x, y: e.y, r: 36, t: 0.7, max: 0.7, follow: e }); }
    } else if (e.ai === 'boss') {
      updateBoss(e, dt, d, nx, ny, spd);
    }
  }
  // separation
  const live = G.enemies.filter(e => e.hp > 0 && Math.abs(e.x - pl.x) < 300 && Math.abs(e.y - pl.y) < 220);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
    if (d < m && d > 0.01) {
      const push = (m - d) / 2 * 0.5;
      moveEnt(a, -dx / d * push, -dy / d * push); moveEnt(b, dx / d * push, dy / d * push);
    }
  }
  G.enemies = G.enemies.filter(e => e.hp > 0);
}

function updateBoss(e, dt, d, nx, ny, spd) {
  const pl = G.player;
  const enraged = e.hp < e.maxHp * 0.5;
  e.phaseT -= dt * (enraged ? 1.4 : 1);
  if (e.charge) {
    e.charge.t -= dt;
    moveEnt(e, e.charge.x * 260 * dt, e.charge.y * 260 * dt);
    if (Math.hypot(pl.x - e.x, pl.y - e.y) < e.r + pl.r + 2 && !e.charge.hit) { e.charge.hit = true; hurtPlayer(e.dmg * 1.3, e); }
    if (e.charge.t <= 0) e.charge = null;
    return;
  }
  if (d > 40) moveEnt(e, nx * spd * 0.8, ny * spd * 0.8);
  else if (e.atkCd <= 0) { e.atkCd = 1.2; e.windup = 0.4; }
  if (e.phaseT > 0) return;
  e.phase = (e.phase + 1) % 4;
  e.phaseT = 2.6;
  if (e.phase === 0) {
    for (let k = 0; k < (enraged ? 3 : 2); k++) {
      const tx = pl.x + rnd(-20, 20) * k, ty = pl.y + rnd(-20, 20) * k;
      G.hazards.push({ owner: 'e', x: tx, y: ty, r: 30, t: 1.0 + k * 0.2, max: 1.0 + k * 0.2, dmg: e.dmg * 1.4, src: e });
    }
  } else if (e.phase === 1) {
    const n = enraged ? 18 : 12;
    for (let k = 0; k < n; k++) enemyShoot(e, k / n * Math.PI * 2 + G.time, 95);
    if (enraged) setTimeout(() => { if (e.hp > 0 && G) for (let k = 0; k < n; k++) enemyShoot(e, (k + 0.5) / n * Math.PI * 2 + G.time, 95); }, 450);
  } else if (e.phase === 2) {
    const zone = G.map.zone;
    for (let k = 0; k < (enraged ? 4 : 3); k++) {
      const a = Math.random() * Math.PI * 2;
      const m = spawnEnemy(pick(zone.enemies), e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30, { alerted: true });
      m.xp *= 0.3;
      burst(m.x, m.y, '#c45cff', 10, 50);
    }
  } else {
    const a = Math.atan2(pl.y - e.y, pl.x - e.x);
    G.hazards.push({ owner: 'tele', x: e.x, y: e.y, r: e.r + 6, t: 0.5, max: 0.5, follow: e, line: { a, len: 140 } });
    setTimeout(() => { if (e.hp > 0 && G) e.charge = { t: 0.55, x: Math.cos(a), y: Math.sin(a) }; }, 500);
  }
}

function updateHazards(dt) {
  const pl = G.player;
  for (const h of G.hazards) {
    h.t -= dt;
    if (h.follow) { h.x = h.follow.x; h.y = h.follow.y; if (h.follow.hp <= 0) h.t = 0; }
    if (h.fire) {
      h.tick -= dt;
      if (h.tick <= 0) { h.tick = 0.3; for (const e of enemiesInRadius(h.x, h.y, h.r)) hitEnemy(e, rollHit(0.2), { noProc: true, status: 'burn', statusForce: true, kb: 0, color: '#ff9a5a' }); }
      if (Math.random() < 0.3) G.fx.push({ k: 'p', x: h.x + rnd(-4, 4), y: h.y, vx: 0, vy: -20, t: 0.4, color: Math.random() < 0.5 ? '#ff7a3d' : '#ffe066', g: 0 });
      continue;
    }
    if (h.owner === 'e' && h.t <= 0) {
      ring(h.x, h.y, h.r, '#ff4b5c', 0.3); burst(h.x, h.y, '#ff7a3d', 14, 90); G.shake = Math.max(G.shake, 0.18);
      if (Math.hypot(pl.x - h.x, pl.y - h.y) < h.r) hurtPlayer(h.dmg, h.src);
    }
  }
  G.hazards = G.hazards.filter(h => h.t > 0);
}

function updateDrops(dt) {
  const pl = G.player;
  for (const d of G.drops) {
    d.t += dt;
    if (d.z > 0 || d.vz > 0) { d.vz -= 260 * dt; d.z = Math.max(0, d.z + d.vz * dt); if (d.z === 0) d.vz = 0; }
    if (d.vx || d.vy) {
      const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
      if (!isSolid(G.map, nx, ny)) { d.x = nx; d.y = ny; } else { d.vx = d.vy = 0; }
      d.vx *= 0.9; d.vy *= 0.9; if (Math.abs(d.vx) + Math.abs(d.vy) < 2) d.vx = d.vy = 0;
    }
    if (d.t < 0.4) continue;
    const dd = Math.hypot(pl.x - d.x, pl.y - d.y);
    if (d.kind === 'gold' && dd < 40) { d.x += (pl.x - d.x) * dt * 8; d.y += (pl.y - d.y) * dt * 8; }
    if (dd < 12) {
      if (d.kind === 'gold') { P.gold += d.amount; d.done = true; floatText(pl.x, pl.y - 22, '+' + d.amount + 'G', '#ffd84a'); }
      else if (d.kind === 'potion') { if (P.potions < 5) { P.potions++; d.done = true; floatText(pl.x, pl.y - 22, 'POTION', '#ff4b5c'); } }
      else if (d.kind === 'item') {
        if (addToBag(d.item)) { d.done = true; floatText(pl.x, pl.y - 22, d.item.name.slice(0, 18), RARITIES[d.item.rarity].color); UI.refreshIfOpen(); }
        else if (!d.warned || G.time - d.warned > 3) { d.warned = G.time; floatText(pl.x, pl.y - 22, 'BAG FULL', '#ff4b5c'); }
      }
    }
  }
  G.drops = G.drops.filter(d => !d.done);
}

function updateEffects(dt) {
  for (const f of G.fx) { f.t -= dt; if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; } }
  G.fx = G.fx.filter(f => f.t > 0);
  if (G.fx.length > 600) G.fx.splice(0, G.fx.length - 600);
  for (const t of G.texts) { t.t -= dt; t.y += t.vy * dt; t.vy *= 0.94; }
  G.texts = G.texts.filter(t => t.t > 0);
  for (const n of G.notes) n.t -= dt;
  G.notes = G.notes.filter(n => n.t > 0);
  G.shake = Math.max(0, G.shake - dt);
}

// ---------------- render ----------------
const vignette = (() => {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,0,14,0.55)');
  x.fillStyle = g; x.fillRect(0, 0, VW, VH);
  return c;
})();

const chestCache = {};
function chestSprite(open) {
  if (chestCache[open]) return chestCache[open];
  const p = new PB(16, 16);
  p.rect(2, 7, 12, 7, '#8a5a2b', { cap: 3 });
  if (open) { p.rect(2, 4, 12, 3, '#1a0f08', { flat: 2 }); p.rect(2, 2, 12, 3, '#9a6a3b', { cap: 4 }); p.set(6, 6, '#ffd84a'); p.set(9, 5, '#ffe066'); }
  else { p.rect(2, 3, 12, 5, '#9a6a3b', { cap: 4 }); }
  p.rect(2, 7, 12, 1, '#d0a040', { flat: 3 });
  p.rect(7, 6, 2, 3, '#ffd84a', { cap: 4 });
  p.rect(2, 3, 1, 11, '#d0a040', { flat: 2 }); p.rect(13, 3, 1, 11, '#d0a040', { flat: 1 });
  p.outline();
  return (chestCache[open] = p.canvas());
}

function torchStyle(zone, t) {
  if (zone.id === 'neon') return { color: (t.x + t.y) % 2 ? '#ff4fd8' : '#35f0ff', kind: 'neon' };
  if (zone.id === 'void') return { color: '#b98cff', kind: 'lamp' };
  if (zone.id === 'caves') return { color: '#5fe0c0', kind: 'crystal' };
  return { color: '#ff9a40', kind: 'flame' };
}

function drawTextO(c, str, x, y, color, scale = 1, outline = '#0a0612') {
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(c, str, x + ox * scale, y + oy * scale, outline, scale, null);
  drawText(c, str, x, y, color, scale, null);
}

function render() {
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, VW, VH);
  if (!G || !G.map) return;
  const pl = G.player, Z = G.map.zone, T = G.time;
  let cx = Math.round(G.cam.x), cy = Math.round(G.cam.y);
  if (G.shake > 0) { cx += Math.round(rnd(-2, 2)); cy += Math.round(rnd(-2, 2)); }
  const sx = Math.max(0, cx), sy = Math.max(0, cy);
  const sw = Math.min(VW, G.mapCanvas.width - sx), sh = Math.min(VH, G.mapCanvas.height - sy);
  ctx.drawImage(G.mapCanvas, sx, sy, sw, sh, sx - cx, sy - cy, sw, sh);
  const onScreen = (x, y, m = 40) => x > cx - m && x < cx + VW + m && y > cy - m && y < cy + VH + m;

  // wall fixtures
  for (const t of G.map.torches) {
    const x = t.x * TILE + 8 - cx, y = t.y * TILE + 5 - cy;
    if (x < -20 || x > VW + 20 || y < -30 || y > VH + 20) continue;
    const st = torchStyle(Z, t);
    if (st.kind === 'flame') { ctx.fillStyle = '#2a1a10'; ctx.fillRect(x - 2, y + 3, 4, 2); ctx.fillStyle = '#4a3020'; ctx.fillRect(x - 1, y + 5, 2, 4); }
    else if (st.kind === 'neon') { ctx.fillStyle = '#10101a'; ctx.fillRect(x - 3, y - 4, 6, 13); }
    else if (st.kind === 'lamp') { ctx.fillStyle = '#22263a'; ctx.fillRect(x - 3, y, 6, 5); }
    else { ctx.fillStyle = '#2a3a34'; ctx.fillRect(x - 2, y + 4, 4, 3); }
  }
  // chests
  for (const c of G.map.chests) {
    const x = c.x * TILE - cx, y = c.y * TILE + 2 - cy;
    if (x < -20 || x > VW || y < -20 || y > VH) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 2, y + 13, 12, 2);
    ctx.drawImage(chestSprite(c.open), x, y);
  }
  // hazards (ground)
  for (const h of G.hazards) {
    if (h.fire) continue;
    const k = 1 - h.t / h.max;
    if (h.line) {
      ctx.fillStyle = 'rgba(255,60,80,0.22)';
      for (let i = 0; i < h.line.len; i += 3) ctx.fillRect(h.x + Math.cos(h.line.a) * i - cx - 4, h.y + Math.sin(h.line.a) * i - cy - 4, 8, 8);
    }
    ctx.fillStyle = 'rgba(255,40,70,0.18)';
    ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r, h.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,60,0.35)';
    ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r * k, h.r * 0.7 * k, 0, 0, Math.PI * 2); ctx.fill();
  }
  // drops
  for (const d of G.drops) {
    if (!onScreen(d.x, d.y)) continue;
    const x = Math.round(d.x - cx), y = Math.round(d.y - cy - d.z);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(Math.round(d.x - cx) - 4, Math.round(d.y - cy), 8, 2);
    if (d.kind === 'gold') {
      const f = (T * 8 + d.x) | 0;
      ctx.fillStyle = '#8a5a10'; ctx.fillRect(x - 2, y - 3, 5, 5);
      ctx.fillStyle = '#ffd84a'; ctx.fillRect(x - 2, y - 4, f % 4 === 0 ? 2 : 4, 4);
      ctx.fillStyle = '#fff6b0'; ctx.fillRect(x - 1, y - 4, 1, 1);
    } else if (d.kind === 'potion') {
      ctx.drawImage(getIcon('potion', '#ff4b5c'), x - 6, y - 12);
    } else {
      const R = RARITIES[d.item.rarity];
      ctx.drawImage(getIcon(d.item.icon, R.color, d.item.metal), x - 6, y - 12 + Math.round(Math.sin(T * 3 + d.x)));
    }
  }

  // entities (y-sorted)
  const ents = [];
  for (const e of G.enemies) if (onScreen(e.x, e.y, 80)) ents.push(e);
  ents.push(pl);
  ents.sort((a, b) => a.y - b.y);
  for (const f of G.fx) if (f.k === 'ghost') drawGhost(f, cx, cy);
  for (const e of ents) { if (e === pl) drawPlayer(cx, cy); else drawEnemy(e, cx, cy); }
  // projectiles core
  for (const p of G.projs) {
    const x = Math.round(p.x - cx), y = Math.round(p.y - cy);
    if (p.big) { ctx.fillStyle = ramp(p.color)[1]; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); ctx.fillStyle = p.color; ctx.fillRect(x - 3, y - 3, 6, 6); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, 2, 2); }
    else if (p.bullet) { const l = Math.hypot(p.vx, p.vy); pixLine(ctx, x, y, x - p.vx / l * 7, y - p.vy / l * 7, p.color); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 2, 1); }
    else { ctx.fillStyle = ramp(p.color)[0]; ctx.fillRect(x - 3, y - 3, 7, 7); ctx.fillStyle = p.color; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 2, 2); }
  }

  // ---- colored lighting (multiply) ----
  lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
  lctx.fillStyle = Z.ambient; lctx.fillRect(0, 0, VW, VH);
  lctx.globalCompositeOperation = 'lighter';
  const light = (x, y, r, color, a = 1) => {
    if (x < -r || y < -r || x > VW + r || y > VH + r) return;
    lctx.globalAlpha = a; lctx.drawImage(getGlow(color), x - r, y - r, r * 2, r * 2);
  };
  light(pl.x - cx, pl.y - 10 - cy, 170, '#fff0dc', 0.95);
  light(pl.x - cx, pl.y - 10 - cy, 70, '#ffffff', 0.5);
  for (const t of G.map.torches) { const st = torchStyle(Z, t); light(t.x * TILE + 8 - cx, t.y * TILE + 10 - cy, 96 + Math.sin(T * 9 + t.x) * 5, st.color, 0.85); }
  for (const L of G.map.lights) light(L.x - cx, L.y - cy, L.r + Math.sin(T * 3 + L.x) * 3, L.color, 0.7);
  for (const p of G.projs) light(p.x - cx, p.y - cy, p.big ? 60 : 30, p.color, 0.8);
  for (const f of G.fx) if (f.k === 'ring') light(f.x - cx, f.y - cy, f.r * 1.6, f.color, 0.7 * f.t / f.max + 0.2);
  for (const h of G.hazards) if (h.fire) light(h.x - cx, h.y - cy, 24, '#ff7a3d', 0.6); else light(h.x - cx, h.y - cy, h.r * 1.4, '#ff3d4a', 0.45);
  if (G.map.stairsOpen) light(G.map.stairs.x * TILE + 8 - cx, G.map.stairs.y * TILE + 8 - cy, 60, Z.tiles.detail, 0.9);
  for (const d of G.drops) if (d.kind === 'item' && d.item.rarity >= 1) light(d.x - cx, d.y - cy, 18 + d.item.rarity * 6, RARITIES[d.item.rarity].color, 0.7);
  for (const e of ents) if (e !== pl && (e.boss || e.champion)) light(e.x - cx, e.y - e.hgt / 2 - cy, e.boss ? 90 : 40, e.boss ? '#ff6070' : '#6f9cff', 0.5);
  for (const c of G.map.chests) if (!c.open) light(c.x * TILE + 8 - cx, c.y * TILE + 8 - cy, 26, '#ffd84a', 0.4);
  lctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lightCv, 0, 0);

  // ---- additive glow pass ----
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, color, a = 1) => { ctx.globalAlpha = a; ctx.drawImage(getGlow(color), Math.round(x - r), Math.round(y - r), r * 2, r * 2); };
  for (const t of G.map.torches) {
    const x = t.x * TILE + 8 - cx, y = t.y * TILE + 5 - cy;
    if (x < -20 || x > VW + 20 || y < -30 || y > VH + 20) continue;
    const st = torchStyle(Z, t);
    ctx.globalAlpha = 1;
    if (st.kind === 'flame') {
      const f = (T * 10 + t.x) | 0;
      ctx.fillStyle = '#c84a10'; ctx.fillRect(x - 2, y - 2 - (f % 2), 4, 5);
      ctx.fillStyle = '#ff9a2a'; ctx.fillRect(x - 1, y - 3 - (f % 3 === 0 ? 1 : 0), 3, 5);
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 1 + (f % 2), y, 1, 2);
      glow(x, y, 12, '#ff9a40', 0.6);
    } else if (st.kind === 'neon') {
      ctx.fillStyle = st.color; ctx.fillRect(x - 2, y - 3, 1, 11); ctx.fillRect(x + 1, y - 3, 1, 11); ctx.fillRect(x - 2, y - 3, 4, 1); ctx.fillRect(x - 2, y + 2, 4, 1);
      glow(x, y + 2, 14, st.color, 0.5 + 0.1 * Math.sin(T * 20 + t.x));
    } else if (st.kind === 'lamp') {
      ctx.fillStyle = st.color; ctx.fillRect(x - 2, y + 1, 4, 2); glow(x, y + 2, 10, st.color, 0.7);
    } else {
      ctx.fillStyle = st.color; ctx.fillRect(x - 1, y - 1, 3, 5); ctx.fillStyle = '#e0fff8'; ctx.fillRect(x, y, 1, 2); glow(x, y + 1, 10, st.color, 0.6);
    }
  }
  for (const L of G.map.lights) { const x = L.x - cx, y = L.y - cy; if (x > -20 && y > -20 && x < VW + 20 && y < VH + 20) glow(x, y - 2, 9, L.color, 0.35 + 0.1 * Math.sin(T * 3 + L.x)); }
  if (G.map.stairsOpen) {
    const sx2 = G.map.stairs.x * TILE + 8 - cx, sy2 = G.map.stairs.y * TILE + 8 - cy;
    glow(sx2, sy2, 16, Z.tiles.detail, 0.5 + 0.2 * Math.sin(T * 4));
    if (Math.random() < 0.3) G.fx.push({ k: 'p', x: G.map.stairs.x * TILE + rnd(2, 14), y: G.map.stairs.y * TILE + 12, vx: 0, vy: -25, t: 0.8, color: Z.tiles.detail });
  }
  for (const d of G.drops) {
    if (d.kind !== 'item' || !onScreen(d.x, d.y)) continue;
    const R = RARITIES[d.item.rarity], x = Math.round(d.x - cx), y = Math.round(d.y - cy);
    if (d.item.rarity >= 2) { ctx.globalAlpha = 0.35 + Math.sin(T * 4) * 0.1; ctx.fillStyle = R.color; ctx.fillRect(x - 1, y - 60, 3, 54); ctx.globalAlpha = 0.15; ctx.fillRect(x - 3, y - 60, 7, 54); }
    glow(x, y - 6, 8 + d.item.rarity * 2, R.color, 0.5);
  }
  for (const h of G.hazards) if (h.fire) glow(h.x - cx, h.y - cy - 2, 7, (T * 10 | 0) % 2 ? '#ff7a3d' : '#ffb040', 0.7);
  for (const p of G.projs) glow(p.x - cx, p.y - cy, p.big ? 16 : p.bullet ? 6 : 10, p.color, 0.8);
  for (const e of ents) if (e !== pl) {
    if (e.st.burn > 0) glow(e.x - cx, e.y - e.hgt * 0.4 - cy, 10, '#ff7a3d', 0.4);
    if (e.st.shock > 0 && (T * 12 | 0) % 3 === 0) glow(e.x - cx, e.y - e.hgt * 0.5 - cy, 10, '#fff26b', 0.5);
    if (e.windup > 0) glow(e.x - cx, e.y - e.hgt * 0.5 - cy, 12, '#ff3d4a', 0.5);
  }
  ctx.globalAlpha = 1;
  for (const f of G.fx) drawFx(f, cx, cy);
  if (S.legend.has('orbit')) for (let k = 0; k < 2; k++) {
    const ox = pl.x + Math.cos(pl.orbitA + k * Math.PI) * 26 - cx, oy = pl.y - 8 + Math.sin(pl.orbitA + k * Math.PI) * 26 - cy;
    ctx.fillStyle = '#ffcf8a'; ctx.fillRect(ox - 2, oy - 2, 4, 4); glow(ox, oy, 8, '#ff8a1f', 0.8);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // telegraph outlines on top so they read in the dark
  for (const h of G.hazards) if (!h.fire) pixCircle(ctx, h.x - cx, h.y - cy, h.r, (T * 10 | 0) % 2 ? '#ff4b5c' : '#ffb0a0');
  // enemy bars & status pips (unlit)
  for (const e of ents) if (e !== pl) drawEnemyUI(e, cx, cy);
  // item labels
  for (const d of G.drops) {
    if (d.kind !== 'item' || !onScreen(d.x, d.y)) continue;
    if (Math.hypot(pl.x - d.x, pl.y - d.y) < 60 || d.item.rarity >= 3) {
      const nm = d.item.name.toUpperCase().slice(0, 24), R = RARITIES[d.item.rarity];
      drawTextO(ctx, nm, Math.round(d.x - cx - textWidth(nm) / 2), Math.round(d.y - cy - 24), R.color);
    }
  }
  ctx.drawImage(vignette, 0, 0);

  // floating text
  for (const t of G.texts) {
    const s = t.big ? 2 : 1;
    ctx.globalAlpha = Math.min(1, t.t * 3);
    drawTextO(ctx, t.text, Math.round(t.x - cx - textWidth(t.text, s) / 2), Math.round(t.y - cy), t.color, s);
  }
  ctx.globalAlpha = 1;
  if (pl.hurt > 0) { ctx.fillStyle = `rgba(255,0,40,${pl.hurt * 0.8})`; ctx.fillRect(0, 0, VW, VH); }
  drawHUD();
}

function drawShadow(x, y, w) {
  ctx.fillStyle = 'rgba(8,0,20,0.4)';
  const h = Math.max(3, Math.round(w * 0.3));
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
}

function heroActor() { return getActor('hero_' + P.hero, HERO_LOOKS[P.hero]); }

function drawGhost(f, cx, cy) {
  const A = heroActor();
  ctx.globalAlpha = Math.min(0.6, f.t * 2.5);
  const x = Math.round(f.x - cx), y = Math.round(f.y - cy);
  ctx.save();
  if (f.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
  ctx.drawImage(A.fwalk[1], x - A.w / 2, y - A.meta.feet);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPlayer(cx, cy) {
  const pl = G.player, A = heroActor();
  const x = Math.round(pl.x - cx), y = Math.round(pl.y - cy);
  drawShadow(x, y, 16);
  const flip = Math.cos(pl.aim) < 0;
  const attacking = pl.atkAnim > 0;
  let frames, fr;
  const flashOn = pl.hurt > 0.1 || (pl.iframes > 0 && pl.dashT <= 0 && !pl.rush && !pl.od && (G.time * 20 | 0) % 2);
  if (attacking) { frames = flashOn ? A.fatk : A.atk; fr = 0; }
  else if (pl.moving) { frames = flashOn ? A.fwalk : A.walk; fr = (pl.anim | 0) % 4; }
  else { frames = flashOn ? A.fidle : A.idle; fr = (G.time * 2 | 0) % 2; }
  const meta = attacking ? A.atkMeta : A.meta;
  const ox = x - A.w / 2, oy = y - A.meta.feet;
  // weapon behind body when aiming up
  const hx = flip ? x + (A.w / 2 - meta.hand[0]) : ox + meta.hand[0];
  const hy = oy + meta.hand[1];
  const aimUp = Math.sin(pl.aim) < -0.5;
  if (aimUp) drawWeapon(hx, hy, flip);
  ctx.save();
  if (flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
  ctx.drawImage(frames[fr], ox, oy);
  ctx.restore();
  if (!aimUp) drawWeapon(hx, hy, flip);
}

function drawWeapon(hx, hy, flip) {
  const pl = G.player;
  const img = makeWeapon(P.hero === 'hexweaver' ? 'staff' : 'blade');
  let a = pl.aim;
  if (P.hero === 'gunblade' && pl.atkAnim > 0) a += pl.swing * (pl.atkAnim / 0.18 - 0.5) * 2.4;
  if (P.hero === 'hexweaver' && pl.atkAnim <= 0 && !pl.moving) a = flip ? Math.PI + 0.9 : -0.9;
  ctx.save();
  ctx.translate(Math.round(hx), Math.round(hy));
  ctx.rotate(a);
  if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.drawImage(img, -4, -Math.floor(img.height / 2));
  ctx.restore();
}

function drawEnemy(e, cx, cy) {
  const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
  const A = e.spr;
  drawShadow(x, y, e.r * 2.2);
  if (e.champion) { ctx.strokeStyle = (G.time * 6 | 0) % 2 ? '#4f8cff' : '#9fc0ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, e.r + 4, (e.r + 4) * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
  const flash = e.flash > 0 || (e.windup > 0 && (G.time * 16 | 0) % 2);
  let frames, fr;
  if (e.windup > 0) { frames = flash ? A.fatk : A.atk; fr = 0; }
  else if (e.alerted || e.wx || e.wy) { frames = flash ? A.fwalk : A.walk; fr = (e.anim * (e.fly ? 1.5 : 1) | 0) % 4; }
  else { frames = flash ? A.fidle : A.idle; fr = (e.anim * 0.4 | 0) % 2; }
  if (e.st.freeze > 0 || e.stun > 0) fr = 0;
  const flip = G.player.x < e.x;
  const hover = e.fly ? Math.round(Math.sin(e.anim) * 2) - 8 * e.scale : 0;
  ctx.save();
  if (flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
  ctx.drawImage(frames[fr], x - A.w / 2, y - (A.meta && A.meta.feet ? A.meta.feet : A.h - 2) + hover);
  ctx.restore();
  e.hover = hover;
  if (e.st.freeze > 0) { ctx.globalAlpha = 0.45; ctx.fillStyle = '#bff0ff'; ctx.fillRect(x - e.r - 2, y - e.hgt + hover, e.r * 2 + 4, e.hgt); ctx.globalAlpha = 1; }
  if (e.st.poison > 0 && Math.random() < 0.15) G.fx.push({ k: 'p', x: e.x + rnd(-5, 5), y: e.y - e.hgt * 0.6, vx: 0, vy: -15, t: 0.5, color: '#7dff5a' });
}

function drawEnemyUI(e, cx, cy) {
  const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
  const top = y - e.hgt + (e.hover || 0) - 4;
  if (!e.boss && (e.hp < e.maxHp || e.champion)) {
    const w = Math.max(16, e.r * 2.4), bx = Math.round(x - w / 2);
    ctx.fillStyle = '#0a0612'; ctx.fillRect(bx - 1, top - 1, w + 2, 5);
    ctx.fillStyle = '#3a1020'; ctx.fillRect(bx, top, w, 3);
    ctx.fillStyle = e.champion ? '#4f8cff' : '#e03050'; ctx.fillRect(bx, top, Math.max(0, Math.round(w * e.hp / e.maxHp)), 3);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx, top, Math.max(0, Math.round(w * e.hp / e.maxHp)), 1);
  }
  let px = x - 8;
  for (const k of STATUS_KEYS) if (e.st[k] > 0) { ctx.fillStyle = '#0a0612'; ctx.fillRect(px - 1, top - 7, 5, 5); ctx.fillStyle = STATUS[k].color; ctx.fillRect(px, top - 6, 3, 3); px += 5; }
}

function drawFx(f, cx, cy) {
  if (f.k === 'p') { ctx.globalAlpha = Math.min(1, f.t * 3); ctx.fillStyle = f.color; ctx.fillRect(Math.round(f.x - cx), Math.round(f.y - cy), 2, 2); ctx.globalAlpha = 1; }
  else if (f.k === 'ring') {
    const k = 1 - f.t / f.max, r = f.r0 + (f.r - f.r0) * k;
    ctx.globalAlpha = 1 - k * 0.6;
    pixCircle(ctx, f.x - cx, f.y - cy, r, f.color); pixCircle(ctx, f.x - cx, f.y - cy, Math.max(1, r - 1), '#ffffff'); pixCircle(ctx, f.x - cx, f.y - cy, Math.max(1, r - 3), f.color);
    ctx.globalAlpha = 1;
  }
  else if (f.k === 'slash') {
    const k = 1 - f.t / f.max;
    const span = 2.4, start = f.a - span / 2 * f.sw, end = start + span * Math.min(1, k * 1.6) * f.sw;
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const a = start + (end - start) * i / steps, fade = i / steps;
      for (let rr = f.r - 7; rr <= f.r; rr += 1.5) {
        const edge = rr > f.r - 2.5;
        ctx.fillStyle = edge ? '#ffffff' : f.color;
        ctx.globalAlpha = (edge ? 1 : 0.55) * (0.3 + fade * 0.7) * (1 - k * 0.5);
        ctx.fillRect(Math.round(f.x - cx + Math.cos(a) * rr), Math.round(f.y - cy + Math.sin(a) * rr * 0.85), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }
  else if (f.k === 'spark') {
    const k = f.t / f.max, s = Math.round(f.s * k), x = Math.round(f.x - cx), y = Math.round(f.y - cy);
    ctx.fillStyle = f.color; ctx.fillRect(x - s, y, s * 2 + 1, 1); ctx.fillRect(x, y - s, 1, s * 2 + 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 3, 3);
    const d = Math.round(s * 0.5); ctx.fillStyle = f.color; ctx.fillRect(x - d, y - d, 1, 1); ctx.fillRect(x + d, y - d, 1, 1); ctx.fillRect(x - d, y + d, 1, 1); ctx.fillRect(x + d, y + d, 1, 1);
  }
  else if (f.k === 'bolt') {
    let x0 = f.x0 - cx, y0 = f.y0 - cy; const x1 = f.x1 - cx, y1 = f.y1 - cy;
    for (let i = 1; i <= 5; i++) {
      const nx = i === 5 ? x1 : x0 + (x1 - x0) / (6 - i) + rnd(-5, 5), ny = i === 5 ? y1 : y0 + (y1 - y0) / (6 - i) + rnd(-5, 5);
      pixLine(ctx, x0, y0, nx, ny, f.color); pixLine(ctx, x0 + 1, y0, nx + 1, ny, '#ffffff'); x0 = nx; y0 = ny;
    }
  }
  else if (f.k === 'flash') { ctx.fillStyle = f.color; ctx.fillRect(Math.round(f.x - cx) - 3, Math.round(f.y - cy) - 3, 6, 6); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(f.x - cx) - 1, Math.round(f.y - cy) - 1, 3, 3); }
}

function drawBar(x, y, w, h, k, col, back = '#1a1424') {
  k = Math.max(0, Math.min(1, k));
  ctx.fillStyle = '#0a0612'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
  const R = ramp(col), fw = Math.round(w * k);
  ctx.fillStyle = R[1]; ctx.fillRect(x, y, fw, h);
  ctx.fillStyle = R[2]; ctx.fillRect(x, y, fw, Math.max(1, h - 2));
  ctx.fillStyle = R[3]; ctx.fillRect(x, y, fw, Math.max(1, Math.floor(h / 3)));
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x, y, fw, 1);
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(12,8,24,0.78)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#3b3256'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = '#0a0612'; ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = '#8a7ab8'; ctx.fillRect(x + 1, y + 1, 2, 1);
}

const skillIconCache = {};
function skillIcon(key, color) {
  const id = key + color;
  if (skillIconCache[id]) return skillIconCache[id];
  const p = new PB(14, 14);
  switch (key) {
    case 'hexweaver0': p.ellipse(7, 7, 4.5, 4.5, color, { cap: 4 }); for (const [a, b] of [[3, 2], [11, 4], [4, 11]]) p.ellipse(a, b, 1.4, 1.4, color, { cap: 4 }); break;
    case 'hexweaver1': for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; p.line(7 - Math.cos(a) * 6, 7 - Math.sin(a) * 6, 7 + Math.cos(a) * 6, 7 + Math.sin(a) * 6, ramp(color)[3]); } p.ellipse(7, 7, 2, 2, '#ffffff', { flat: 2 }); break;
    case 'hexweaver2': for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; p.poly([[7, 7], [7 + Math.cos(a - 0.25) * 4, 7 + Math.sin(a - 0.25) * 4], [7 + Math.cos(a) * 7, 7 + Math.sin(a) * 7], [7 + Math.cos(a + 0.25) * 4, 7 + Math.sin(a + 0.25) * 4]], color, { flat: 3 }); } p.ellipse(7, 7, 2.5, 2.5, '#ffe066', { cap: 4 }); break;
    case 'gunblade0': p.poly([[2, 12], [12, 1], [13, 3], [4, 13]], color, { grad: [4, 2] }); p.line(1, 7, 6, 12, '#ffffff'); break;
    case 'gunblade1': for (let k = 0; k < 3; k++) { p.rect(2 + k * 4, 3 + k, 3, 7, color, { cap: 4 }); p.rect(2 + k * 4, 2 + k, 3, 2, '#ffe066', { flat: 3 }); } break;
    case 'gunblade2': p.poly([[7, 0], [9, 5], [14, 6], [10, 9], [11, 14], [7, 11], [3, 14], [4, 9], [0, 6], [5, 5]], color, { grad: [4, 1] }); break;
    case 'atk': p.poly([[2, 12], [11, 2], [12, 3], [3, 13]], '#e8ecf5', { grad: [4, 2] }); p.line(2, 8, 6, 12, '#c9a040'); break;
    case 'dash': for (let k = 0; k < 3; k++) p.poly([[1 + k * 4, 2], [5 + k * 4, 7], [1 + k * 4, 12], [3 + k * 4, 7]], color, { flat: 3 - (k === 2 ? 0 : 1) }); break;
    case 'pot': p.ellipse(7, 9, 4.5, 4.5, color, { cap: 4 }); p.rect(5, 1, 4, 4, '#d8e0f0', { cap: 3 }); break;
  }
  p.outline();
  return (skillIconCache[id] = p.canvas());
}

let portraitCv = null, portraitKey = '';
function heroPortrait() {
  if (portraitKey === P.hero) return portraitCv;
  const A = heroActor();
  const c = document.createElement('canvas'); c.width = c.height = 26;
  const x = c.getContext('2d');
  x.drawImage(A.idle[0], Math.round(13 - A.meta.head[0]), Math.round(15 - A.meta.head[1]));
  portraitCv = c; portraitKey = P.hero;
  return c;
}

function drawHUD() {
  const pl = G.player, H = HEROES[P.hero];
  // hero frame
  panel(6, 6, 176, 40);
  ctx.fillStyle = '#1a1430'; ctx.fillRect(10, 10, 30, 30);
  ctx.drawImage(heroPortrait(), 12, 12);
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(10, 10, 30, 1); ctx.fillRect(10, 39, 30, 1); ctx.fillRect(10, 10, 1, 30); ctx.fillRect(39, 10, 1, 30);
  ctx.fillStyle = '#0a0612'; ctx.fillRect(30, 32, 12, 9); drawText(ctx, P.level, 31 + (P.level < 10 ? 3 : 0), 34, '#ffe066', 1, null);
  drawBar(46, 11, 130, 10, pl.hp / S.maxHp, '#e83a50', '#2a0d18');
  for (let i = 1; i < 10; i++) { ctx.fillStyle = 'rgba(10,6,18,0.45)'; ctx.fillRect(46 + i * 13, 11, 1, 10); }
  drawTextO(ctx, `${Math.ceil(pl.hp)}/${S.maxHp}`, 50, 14, '#ffffff');
  drawBar(46, 24, 130, 4, P.xp / xpForLevel(P.level), '#a070ff', '#1a1030');
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(46, 33, 5, 5); ctx.fillStyle = '#fff6b0'; ctx.fillRect(46, 33, 2, 2);
  drawTextO(ctx, P.gold, 54, 33, '#ffd84a');
  ctx.drawImage(getIcon('potion', '#ff4b5c'), 100, 29);
  drawTextO(ctx, 'X' + P.potions, 113, 33, '#ff9aaa');
  if (P.auto) drawTextO(ctx, 'AUTO', 146, 33, '#9fe8ff');
  if ((P.statPts || P.skillPts) && (G.time * 2 | 0) % 2) drawTextO(ctx, 'POINTS TO SPEND [C]', 8, 50, '#7dff7a');
  // floor title
  const ft = `FLOOR ${G.floor}  ${G.map.zone.name}`;
  drawTextO(ctx, ft, Math.round(VW / 2 - textWidth(ft) / 2), 6, '#9fe8ff');
  // boss bar
  const b = G.bossRef;
  if (b && b.hp > 0 && b.alerted) {
    panel(VW / 2 - 124, 15, 248, 22);
    drawBar(VW / 2 - 118, 20, 236, 7, b.hp / b.maxHp, '#ff3d3d', '#2a0808');
    drawTextO(ctx, b.d.name, Math.round(VW / 2 - textWidth(b.d.name) / 2), 30, '#ffb0b0');
  }
  // notifications
  let ny = 60;
  for (const n of G.notes) {
    ctx.globalAlpha = Math.min(1, n.t * 2);
    drawTextO(ctx, n.text, Math.round(VW / 2 - textWidth(n.text, 2) / 2), ny, n.color, 2);
    ctx.globalAlpha = 1; ny += 16;
  }
  // minimap
  if (G.showMap) {
    const mw = G.map.w, mh = G.map.h, mx = VW - mw - 8, my = 8;
    panel(mx - 3, my - 3, mw + 6, mh + 6);
    ctx.drawImage(G.mini, mx, my);
    const s = G.map.stairs;
    if (G.map.stairsOpen && G.map.seen[s.y * mw + s.x]) { ctx.fillStyle = '#35f0ff'; ctx.fillRect(mx + s.x - 1, my + s.y - 1, 3, 3); }
    for (const c of G.map.chests) if (!c.open && G.map.seen[c.y * mw + c.x]) { ctx.fillStyle = '#ffd84a'; ctx.fillRect(mx + c.x, my + c.y, 1, 1); }
    for (const e of G.enemies) if (e.alerted && G.map.seen[(e.y / TILE | 0) * mw + (e.x / TILE | 0)]) { ctx.fillStyle = e.boss ? '#ff3d3d' : '#c04050'; ctx.fillRect(mx + (e.x / TILE | 0), my + (e.y / TILE | 0), e.boss ? 3 : 1, e.boss ? 3 : 1); }
    ctx.fillStyle = (G.time * 4 | 0) % 2 ? '#fff' : '#ffe066'; ctx.fillRect(mx + (pl.x / TILE | 0) - 1, my + (pl.y / TILE | 0) - 1, 3, 3);
  }
  // skill bar (desktop)
  if (!Input.touchMode) {
    const items = [
      { label: 'J', icon: 'atk', cd: Math.max(0, pl.atkT), max: 0.5, color: '#d0d0d0' },
      ...H.skills.map((sk, i) => ({ label: sk.key, icon: P.hero + i, cd: pl.skillCd[i], max: pl.skillMax[i], color: sk.color, locked: P.level < sk.unlock, unlock: sk.unlock })),
      { label: 'SPC', icon: 'dash', cd: Math.max(0, pl.dashCd), max: 0.9, color: '#9fe8ff' },
      { label: 'Q', icon: 'pot', cd: Math.max(0, pl.potCd), max: 5, color: '#ff4b5c' },
    ];
    const bw = 30, gap = 4, total = items.length * (bw + gap) - gap;
    let bx = Math.round(VW / 2 - total / 2); const by = VH - 40;
    panel(bx - 5, by - 5, total + 10, 42);
    for (const it of items) {
      ctx.fillStyle = '#0a0612'; ctx.fillRect(bx - 1, by - 1, bw + 2, bw + 2);
      ctx.fillStyle = ramp(it.color)[0]; ctx.fillRect(bx, by, bw, bw);
      ctx.fillStyle = ramp(it.color)[1]; ctx.fillRect(bx, by, bw, bw - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(bx, by, bw, 1);
      ctx.globalAlpha = it.locked ? 0.3 : 1;
      const ic = skillIcon(it.icon, it.color);
      ctx.drawImage(ic, bx + 8, by + 6);
      ctx.globalAlpha = 1;
      if (it.locked) drawTextO(ctx, 'LV' + it.unlock, bx + bw / 2 - textWidth('LV' + it.unlock) / 2, by + 12, '#aaa');
      if (it.cd > 0 && it.max > 0 && !it.locked) {
        const k = Math.min(1, it.cd / it.max);
        ctx.fillStyle = 'rgba(5,0,15,0.7)'; ctx.fillRect(bx, by + bw - Math.round(bw * k), bw, Math.round(bw * k));
        if (it.cd > 1) drawTextO(ctx, Math.ceil(it.cd), bx + bw / 2 - textWidth(String(Math.ceil(it.cd)), 2) / 2, by + 9, '#ffffff', 2);
      } else if (!it.locked && it.icon !== 'atk') { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(bx, by, bw, bw); }
      drawTextO(ctx, it.label, bx + bw - textWidth(it.label) - 1, by + bw + 1 - 6, '#cfc6ea');
      bx += bw + gap;
    }
  }
}
