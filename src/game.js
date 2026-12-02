// Core game: state, combat, AI, rendering.
const VW = 640, VH = 360;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const lightCv = document.createElement('canvas'); lightCv.width = VW; lightCv.height = VH;
const lctx = lightCv.getContext('2d');

const MAX_SKILL_RANK = 10;

let P = null;   // persistent save data
let G = null;   // live run state
let S = null;   // derived stats

// ---------------- stats ----------------
function computeStats() {
  const h = HEROES[P.hero];
  const s = { str: 0, dex: 0, int: 0, vit: 0, hp: 0, armor: 0, flatDmg: 0, dmgPct: 0, atkSpd: 0, crit: 0, critDmg: 0,
    statusChance: 0, statusDmg: 0, moveSpd: 0, cdr: 0, lifeOnHit: 0, hpRegen: 0, goldFind: 0, magicFind: 0, legend: new Set() };
  for (const k of ['str', 'dex', 'int', 'vit']) s[k] = h.base[k] + P.alloc[k] + (k === h.main ? P.level - 1 : 0) + (k === 'vit' ? Math.floor((P.level - 1) / 2) : 0);
  let wMin = 2, wMax = 4;
  for (const slot of EQUIP_SLOTS) {
    const it = P.equip[slot]; if (!it) continue;
    if (it.dmgMin) { wMin = iv(it, it.dmgMin); wMax = iv(it, it.dmgMax); }
    if (it.armor) s.armor += iv(it, it.armor);
    for (const a of it.affixes) s[a.stat] += iv(it, a.value);
    if (it.implicit) s[it.implicit.stat] += iv(it, it.implicit.value);
    if (it.legendary) s.legend.add(it.legendary);
    if (it.legendary2) s.legend.add(it.legendary2);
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
    xp: d.xp * m.xp * (opts.champion ? 3 : 1), alpha: 1, jumpH: 0 };
  const L = e.look, LS = L.S || (L.kind === 'chibi' ? 1.25 : L.kind === 'bat' ? 1 : 1.15);
  e.hgt = L.kind === 'chibi' ? 34 * LS : L.kind === 'slime' ? 17 * LS : L.kind === 'bat' ? 22 : 22 * LS;
  e.fly = L.kind === 'bat' || L.kind === 'drone';
  G.enemies.push(e);
  return e;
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
  if (e.shield) {
    if (!(e.immT > G.time)) { e.immT = G.time + 0.6; floatText(e.x, e.y - e.hgt - 4, 'SHIELDED', '#7cf4ff'); }
    return;
  }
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
  P.kills = (P.kills || 0) + 1; P.stats.kills++; G.rs.kills++;
  if (e.champion) G.rs.elites++;
  burst(e.x, e.y - 6, e.color, 10 * e.scale, 80); burst(e.x, e.y - 6, '#ffffff', 4 * e.scale, 60, 0.3);
  gainXp(Math.round(e.xp));
  if (!e.noLoot) dropLoot(e);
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
    G.rs.bosses++; P.stats.bossKills++; G.shake = 0.6;
    burst(e.x, e.y, '#ffe066', 60, 140, 1.2); ring(e.x, e.y, 80, '#ffe066', 0.8);
    if (e.pylons) for (const p of e.pylons) if (p.hp > 0) { p.noLoot = true; killEnemy(p); }
    saveGame();
  }
}

function gainXp(n) {
  P.xp += n; G.rs.xp += n;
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
  G.dead = true; G.deadT = 0; G.player.hp = 0;
  burst(G.player.x, G.player.y - 6, '#ff4b5c', 40, 100, 1);
  notify('YOU WERE DOWNED', '#ff4b5c');
}

// ---------------- loot drops ----------------
function goldAmount(mult = 1) { return Math.max(1, Math.round(rnd(2, 6) * (1 + G.floor * 0.6) * (1 + S.gf) * mult)); }
function dropLoot(e) {
  const th = G.threat || 0;
  if (e.d.ai === 'pylon') return;
  const gold = () => G.drops.push(mkDrop(e.x, e.y, { kind: 'gold', amount: goldAmount() }));
  if (Math.random() < (e.boss ? 1 : 0.4)) gold();
  if (e.boss) for (let i = 0; i < 8; i++) gold();
  if (Math.random() < (e.boss ? 0.8 : 0.04)) G.drops.push(mkDrop(e.x, e.y, { kind: 'potion' }));
  // crafting materials
  if (e.boss) { G.drops.push(mkDrop(e.x, e.y, { kind: 'mat', mat: 'cores', amount: 1 + (Math.random() < 0.3 ? 1 : 0) })); G.drops.push(mkDrop(e.x, e.y, { kind: 'mat', mat: 'shards', amount: rndi(3, 6) })); }
  else if (e.champion || e.d.ai === 'brute') { if (Math.random() < 0.5) G.drops.push(mkDrop(e.x, e.y, { kind: 'mat', mat: Math.random() < 0.3 ? 'shards' : 'dust', amount: rndi(1, 3) })); }
  else if (Math.random() < 0.06) G.drops.push(mkDrop(e.x, e.y, { kind: 'mat', mat: 'dust', amount: 1 }));
  let n = 0, bonus = th * 0.08, minR = 0;
  if (e.boss) { n = 6; bonus += 1.6; minR = 2; }
  else if (e.d.ai === 'brute') { n = Math.random() < 0.6 ? 1 : 2; bonus += 0.5; }
  else if (e.champion) { n = Math.random() < 0.5 ? 1 : 0; bonus += 0.6; }
  else n = Math.random() < 0.1 + Math.min(0.06, th * 0.01) ? 1 : 0;
  for (let i = 0; i < n; i++) spawnItem(e.x, e.y, bonus, i === 0 ? minR : Math.min(minR, 1));
  if (e.boss && Math.random() < 0.35) spawnItem(e.x, e.y, bonus, 4);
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
  if (G.dead) { G.deadT += dt; if (G.deadT > 1.6) endRaid(false); return; }
  updateMission(dt);
  if (G.ended) return;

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

  // loot caches and supply drops
  for (const c of G.map.chests) {
    if (c.open) continue;
    if (c.t !== undefined) c.t += dt;
    if (Math.hypot(c.x * TILE + 8 - pl.x, c.y * TILE + 8 - pl.y) < 16) {
      c.open = true; G.rs.caches++;
      const cx = c.x * TILE + 8, cy = c.y * TILE + 12;
      burst(cx, cy, '#ffd84a', 16, 70); ring(cx, cy, 24, '#ffd84a', 0.4);
      const n = c.supply ? rndi(2, 3) : rndi(1, 2);
      const bonus = (c.supply ? 0.9 : 0.4) + (G.threat || 0) * 0.1;
      for (let i = 0; i < n; i++) spawnItem(cx, cy, bonus, c.supply && i === 0 ? 2 : 0);
      for (let i = 0; i < 3; i++) G.drops.push(mkDrop(cx, cy, { kind: 'gold', amount: goldAmount(1.4) }));
      G.drops.push(mkDrop(cx, cy, { kind: 'mat', mat: c.supply ? 'shards' : 'dust', amount: c.supply ? rndi(1, 3) : rndi(2, 4) }));
      if (c.supply || Math.random() < 0.3) G.drops.push(mkDrop(cx, cy, { kind: 'potion' }));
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
    if (p.home) {
      const want = Math.atan2(pl.y - 6 - p.y, pl.x - p.x), cur = Math.atan2(p.vy, p.vx);
      let da = ((want - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const na = cur + Math.max(-p.home * dt, Math.min(p.home * dt, da));
      p.vx = Math.cos(na) * p.spd; p.vy = Math.sin(na) * p.spd;
      if (Math.random() < 0.6) G.fx.push({ k: 'p', x: p.x, y: p.y, vx: -p.vx * 0.2, vy: -p.vy * 0.2, t: 0.35, color: '#ffd0f0', g: 0 });
    }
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
    if (e.charge) {
      const c = e.charge; c.t -= dt;
      const before = { x: e.x, y: e.y };
      moveEnt(e, c.x * (c.spd || 260) * dt, c.y * (c.spd || 260) * dt);
      if (Math.random() < 0.7) G.fx.push({ k: 'puff', x: e.x + rnd(-4, 4), y: e.y, r: 4, t: 0.35, max: 0.35 });
      if (Math.hypot(pl.x - e.x, pl.y - e.y) < e.r + pl.r + 4 && !c.hit) { c.hit = true; hurtPlayer(e.dmg * (c.mult || 1.3), e); }
      if (c.t <= 0 || (Math.abs(e.x - before.x) + Math.abs(e.y - before.y) < 0.5)) { e.charge = null; if (e.ai === 'charger') e.stun = 0.6; }
      continue;
    }
    if (e.ai === 'pylon') {
      e.atkCd -= dt;
      if (e.atkCd <= 0) { e.atkCd = rnd(1.6, 2.4); if (lineOfSight(G.map, e.x, e.y, pl.x, pl.y) && d < 260) enemyShoot(e, Math.atan2(pl.y - 6 - (e.y - e.hgt / 2), dx), 90, '#7cf4ff'); }
      continue;
    }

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
        if (e.ai === 'bomber') {
          ring(e.x, e.y, 34, '#ff7a3d', 0.35); burst(e.x, e.y - 4, '#ffb060', 24, 120, 0.6); burst(e.x, e.y - 4, e.color, 12, 90); G.shake = Math.max(G.shake, 0.2);
          if (Math.hypot(pl.x - e.x, pl.y - e.y) < 34) hurtPlayer(e.dmg * 1.6, null);
          e.xp *= 0.5; e.noLoot = Math.random() < 0.7; killEnemy(e);
          continue;
        } else if (e.ai === 'charger') {
          e.charge = { t: 0.5, x: Math.cos(e.chA), y: Math.sin(e.chA), spd: 280, mult: 1.4 };
          e.atkCd = rnd(2.2, 3);
          continue;
        } else if (e.ai === 'brute') {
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
        chase(e, mx, my, spd, dt);
      } else if (e.atkCd <= 0) e.windup = e.ai === 'fast' ? 0.18 : 0.35;
    } else if (e.ai === 'bomber') {
      if (d > reach + 6) chase(e, nx, ny, spd * 1.1, dt);
      else { e.windup = 0.6; G.hazards.push({ owner: 'tele', x: e.x, y: e.y, r: 34, t: 0.6, max: 0.6, follow: e }); }
    } else if (e.ai === 'charger') {
      const los = lineOfSight(G.map, e.x, e.y, pl.x, pl.y);
      if (e.atkCd <= 0 && los && d < 150) {
        e.chA = Math.atan2(dy, dx); e.windup = 0.7;
        G.hazards.push({ owner: 'tele', x: e.x, y: e.y, r: e.r + 4, t: 0.7, max: 0.7, follow: e, line: { a: e.chA, len: 150 } });
      } else if (d > reach) chase(e, nx, ny, spd, dt);
      else if (e.atkCd <= 0) e.windup = 0.35;
    } else if (e.ai === 'mortar') {
      if (d < 110) chase(e, -nx, -ny, spd, dt);
      else if (d > 190) chase(e, nx, ny, spd, dt);
      if (e.atkCd <= 0 && d < 260) {
        e.atkCd = rnd(2.6, 3.4);
        const tx = pl.x + rnd(-12, 12), ty = pl.y + rnd(-10, 10);
        G.hazards.push({ owner: 'e', x: tx, y: ty, r: 24, t: 1.15, max: 1.15, dmg: e.dmg * 1.2, src: e });
        G.fx.push({ k: 'lob', x0: e.x, y0: e.y - e.hgt * 0.7, x1: tx, y1: ty, t: 1.15, max: 1.15, color: e.d.proj || '#ffb060' });
      }
    } else if (e.ai === 'ranged') {
      const los = lineOfSight(G.map, e.x, e.y, pl.x, pl.y);
      if (d < 70) chase(e, -nx, -ny, spd, dt);
      else if (d > 130 || !los) chase(e, nx, ny, spd, dt);
      else moveEnt(e, -ny * spd * 0.5 * Math.sign(Math.sin(e.anim * 0.3)), nx * spd * 0.5 * Math.sign(Math.sin(e.anim * 0.3)));
      if (e.atkCd <= 0 && los && d < 200) { e.atkCd = rnd(1.6, 2.4); enemyShoot(e, Math.atan2(pl.y - 6 - (e.y - e.hgt / 2), dx)); }
    } else if (e.ai === 'brute') {
      if (d > 30) chase(e, nx, ny, spd, dt);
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

function updateHazards(dt) {
  const pl = G.player;
  for (const h of G.hazards) {
    h.t -= dt;
    if (h.follow) { h.x = h.follow.x; h.y = h.follow.y - (h.owner === 'beam' ? h.follow.hgt * 0.45 : 0); if (h.follow.hp <= 0 || h.follow.shield) h.t = 0; }
    if (h.owner === 'beam') {
      h.warm -= dt;
      if (h.warm <= 0) h.a += h.va * dt;
      // beams are stopped by cover
      let L = 0; const ca = Math.cos(h.a), sa = Math.sin(h.a);
      while (L < h.len && !isSolid(G.map, h.x + ca * L, h.y + 8 + sa * L)) L += 5;
      h.cur = L;
      if (h.warm <= 0) {
        h.tick -= dt;
        const px = pl.x - h.x, py = pl.y - 6 - h.y, along = px * ca + py * sa, perp = Math.abs(-px * sa + py * ca);
        if (along > 0 && along < L && perp < h.w + pl.r && h.tick <= 0) { h.tick = 0.3; hurtPlayer(h.dmg, null); }
        if (Math.random() < 0.8) G.fx.push({ k: 'p', x: h.x + ca * L, y: h.y + sa * L, vx: rnd(-40, 40), vy: rnd(-40, 40), t: 0.3, color: '#ff9ae0', g: 0 });
      }
      continue;
    }
    if (h.owner === 'pud') {
      h.tick -= dt;
      if (h.tick <= 0 && Math.hypot(pl.x - h.x, pl.y - h.y) < h.r) { h.tick = 0.45; hurtPlayer(h.dmg, null); }
      if (Math.random() < 0.08) G.fx.push({ k: 'p', x: h.x + rnd(-h.r, h.r) * 0.7, y: h.y + rnd(-h.r, h.r) * 0.4, vx: 0, vy: -12, t: 0.6, color: '#c89aff', g: 0 });
      continue;
    }
    if (h.owner === 'lob') {
      if (h.t <= 0) { burst(h.x, h.y, '#b07aff', 10, 60); G.hazards.push({ owner: 'pud', x: h.x, y: h.y, r: h.r, t: 7, max: 7, tick: 0, dmg: h.dmg }); }
      continue;
    }
    if (h.fire) {
      h.tick -= dt;
      if (h.tick <= 0) { h.tick = 0.3; for (const e of enemiesInRadius(h.x, h.y, h.r)) hitEnemy(e, rollHit(0.2), { noProc: true, status: 'burn', statusForce: true, kb: 0, color: '#ff9a5a' }); }
      if (Math.random() < 0.3) G.fx.push({ k: 'p', x: h.x + rnd(-4, 4), y: h.y, vx: 0, vy: -20, t: 0.4, color: Math.random() < 0.5 ? '#ff7a3d' : '#ffe066', g: 0 });
      continue;
    }
    if (h.owner === 'e' && h.t <= 0) {
      const col = h.star ? '#b98cff' : h.pull ? '#d0b8ff' : '#ff4b5c';
      ring(h.x, h.y, h.r, col, 0.3); burst(h.x, h.y, h.star ? '#e0d0ff' : '#ff7a3d', h.pull ? 40 : 14, h.pull ? 160 : 90); G.shake = Math.max(G.shake, h.pull ? 0.4 : 0.18);
      if (Math.hypot(pl.x - h.x, pl.y - h.y) < h.r) hurtPlayer(h.dmg, h.src);
    }
  }
  G.hazards = G.hazards.filter(h => h.t > 0);
  if (G.hazards.length > 160) G.hazards.splice(0, G.hazards.length - 160);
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
    if (d.dropped) { if (dd > 24) d.dropped = false; else continue; }
    if ((d.kind === 'gold' || d.kind === 'mat') && dd < 40) { d.x += (pl.x - d.x) * dt * 8; d.y += (pl.y - d.y) * dt * 8; }
    if (dd < 12) {
      if (d.kind === 'gold') { G.raidGold += d.amount; d.done = true; floatText(pl.x, pl.y - 22, '+' + d.amount + 'G', '#ffd84a'); }
      else if (d.kind === 'mat') { G.raidMats[d.mat] += d.amount; d.done = true; floatText(pl.x, pl.y - 22, `+${d.amount} ${MATS[d.mat].name}`, MATS[d.mat].color); }
      else if (d.kind === 'potion') { if (P.potions < 5) { P.potions++; d.done = true; floatText(pl.x, pl.y - 22, 'POTION', '#ff4b5c'); } }
      else if (d.kind === 'item') {
        if (addToPack(d.item)) { d.done = true; floatText(pl.x, pl.y - 22, d.item.name.slice(0, 18), RARITIES[d.item.rarity].color); UI.refreshIfOpen(); }
        else if (!d.warned || G.time - d.warned > 3) { d.warned = G.time; floatText(pl.x, pl.y - 22, 'PACK FULL', '#ff4b5c'); }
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
  if (G.map) updateAmbient(dt);
  const pl = G.player;
  if (pl && pl.moving && !G.dead) {
    pl.puffT = (pl.puffT || 0) - dt;
    if (pl.puffT <= 0) { pl.puffT = 0.16; G.fx.push({ k: 'puff', x: pl.x + rnd(-3, 3), y: pl.y + 1, r: 3, t: 0.4, max: 0.4 }); }
  }
}

// ---------------- render ----------------
const RS = 2; // screen pixels per world unit
const smallCv = document.createElement('canvas'); smallCv.width = 320; smallCv.height = 180;
const sctx = smallCv.getContext('2d');
const blurCv = document.createElement('canvas'); blurCv.width = VW * RS; blurCv.height = VH * RS;
const bctx = blurCv.getContext('2d');
const vignette = (() => {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(VW / 2, VH / 2, VH * 0.45, VW / 2, VH / 2, VW * 0.65);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,10,70,0.32)');
  x.fillStyle = g; x.fillRect(0, 0, VW, VH);
  return c;
})();

function torchStyle(zone, t) {
  if (zone.id === 'neon') return { color: (t.x + t.y) % 2 ? '#ff7ad8' : '#6ff0ff', kind: 'neon' };
  if (zone.id === 'void') return { color: '#c0a8ff', kind: 'lamp' };
  if (zone.id === 'caves') return { color: '#7ff0d8', kind: 'crystal' };
  return { color: '#ffc070', kind: 'lantern' };
}

function drawExtract(ex, x, y, T) {
  const on = G.extractOpen, col = on ? '#7dffb0' : '#a8a8c8';
  ctx.fillStyle = on ? 'rgba(125,255,176,0.22)' : 'rgba(120,120,160,0.18)'; ctx.beginPath(); ctx.ellipse(x, y, ex.r, ex.r * 0.6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -T * 20;
  ctx.beginPath(); ctx.ellipse(x, y, ex.r, ex.r * 0.6, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#e8e4ff'; ctx.beginPath(); ctx.roundRect(x - 7, y - 4, 14, 7, 3); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y - 4, 5, 2.4, 0, 0, 7); ctx.fill();
  if (on) for (let i = 0; i < 3; i++) { const k = (T * 0.8 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#b8ffd0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, ex.r * k, ex.r * 0.6 * k, 0, 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1;
}

function drawChest(x, y, open, supply) {
  if (supply) { ctx.save(); ctx.translate(x, y); ctx.scale(1.35, 1.35); ctx.translate(-x, -y); }
  ctx.fillStyle = 'rgba(50,20,90,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 7, 9, 3, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(0, y - 6, 0, y + 7);
  g.addColorStop(0, '#f0b878'); g.addColorStop(1, '#b8743e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 8, y - 3, 16, 10, 2.5); ctx.fill();
  if (open) {
    ctx.fillStyle = '#5a2a18'; ctx.beginPath(); ctx.roundRect(x - 7, y - 4, 14, 3, 1); ctx.fill();
    ctx.fillStyle = '#e8a868'; ctx.beginPath(); ctx.roundRect(x - 8, y - 11, 16, 6, 3); ctx.fill();
  } else {
    ctx.fillStyle = '#f6c48a'; ctx.beginPath(); ctx.roundRect(x - 8, y - 8, 16, 7, [4, 4, 1, 1]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x - 6, y - 7, 12, 1);
  }
  ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.roundRect(x - 2, y - 3, 4, 5, 1); ctx.fill();
  ctx.fillStyle = '#e0a830'; ctx.fillRect(x - 8, y - 2, 16, 1.2);
  if (supply) { ctx.fillStyle = '#7cf4ff'; ctx.fillRect(x - 8, y + 2, 16, 1.5); ctx.restore(); }
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (!G || !G.map) { ctx.fillStyle = '#1a1230'; ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
  const pl = G.player, Z = G.map.zone, T = G.time, ST = WORLD_STYLE[Z.id];
  ctx.fillStyle = ST.top[0]; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(RS, 0, 0, RS, 0, 0);
  let cx = G.cam.x, cy = G.cam.y;
  if (G.shake > 0) { cx += rnd(-2, 2); cy += rnd(-2, 2); }
  cx = Math.round(cx * RS) / RS; cy = Math.round(cy * RS) / RS;
  const sx = Math.max(0, cx), sy = Math.max(0, cy);
  const sw = Math.min(VW, G.map.w * TILE - sx), sh = Math.min(VH, G.map.h * TILE - sy);
  ctx.drawImage(G.mapCanvas, sx * WR, sy * WR, sw * WR, sh * WR, sx - cx, sy - cy, sw, sh);
  const onScreen = (x, y, m = 40) => x > cx - m && x < cx + VW + m && y > cy - m && y < cy + VH + m;

  // extraction beacons
  for (const ex of G.map.extracts) if (onScreen(ex.px, ex.py, 60)) drawExtract(ex, ex.px - cx, ex.py - cy, T);
  // wall fixtures (base)
  for (const t of G.map.torches) {
    const x = t.x * TILE + 8 - cx, y = t.y * TILE + 4 - cy;
    if (x < -20 || x > VW + 20 || y < -30 || y > VH + 20) continue;
    const st = torchStyle(Z, t);
    if (st.kind === 'lantern') { ctx.fillStyle = '#6a5a7a'; ctx.fillRect(x - 0.5, y - 6, 1, 4); ctx.fillStyle = '#ffe2a8'; ctx.beginPath(); ctx.roundRect(x - 3, y - 2, 6, 7, 2); ctx.fill(); ctx.fillStyle = '#6a5a7a'; ctx.fillRect(x - 3.5, y - 3, 7, 1.5); }
    else if (st.kind === 'neon') { ctx.strokeStyle = st.color; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x - 5, y - 4, 10, 8, 3); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 0.5, 4, 1); }
    else if (st.kind === 'lamp') { ctx.fillStyle = '#e8e4ff'; ctx.beginPath(); ctx.roundRect(x - 4, y - 1, 8, 4, 2); ctx.fill(); }
    else { ctx.fillStyle = st.color; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 3, y + 1); ctx.lineTo(x, y + 4); ctx.lineTo(x - 3, y + 1); ctx.fill(); }
  }
  // chests
  for (const c of G.map.chests) {
    const x = c.x * TILE + 8 - cx, y = c.y * TILE + 8 - cy;
    if (x < -20 || x > VW + 20 || y < -20 || y > VH + 20) continue;
    if (c.supply && !c.open) { const drop = Math.max(0, 1 - (c.t || 0) / 0.6); ctx.save(); ctx.translate(0, -drop * 120); drawChest(x, y, false, true); ctx.restore(); }
    else drawChest(x, y, c.open, c.supply);
  }
  // hazards (ground)
  for (const h of G.hazards) {
    if (h.fire) { ctx.fillStyle = 'rgba(255,150,60,0.35)'; ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, 6, 3, 0, 0, 7); ctx.fill(); continue; }
    if (h.owner === 'beam') continue;
    if (h.owner === 'pud') {
      const a = Math.min(1, h.t * 1.5, (h.max - h.t) * 4);
      ctx.globalAlpha = 0.75 * a;
      const g = ctx.createRadialGradient(h.x - cx, h.y - cy, 2, h.x - cx, h.y - cy, h.r);
      g.addColorStop(0, '#d8a8ff'); g.addColorStop(0.7, '#9a5fd0'); g.addColorStop(1, 'rgba(120,60,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r, h.r * 0.6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 3; i++) { const bx = h.x - cx + Math.sin(T * 2 + i * 2 + h.x) * h.r * 0.5, by = h.y - cy + Math.cos(T * 1.7 + i * 3) * h.r * 0.25; ctx.beginPath(); ctx.arc(bx, by, 1.6 + Math.sin(T * 5 + i) * 0.6, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1; continue;
    }
    const k = 1 - h.t / h.max;
    if (h.pull) {
      ctx.strokeStyle = 'rgba(200,170,255,0.8)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { const r = h.r * (1 - ((T * 1.5 + i / 3) % 1)); ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, r, r * 0.6, 0, 0, 7); ctx.stroke(); }
    }
    if (h.line) {
      ctx.fillStyle = 'rgba(255,70,110,0.2)';
      ctx.save(); ctx.translate(h.x - cx, h.y - cy); ctx.rotate(h.line.a); ctx.beginPath(); ctx.roundRect(0, -h.r * 0.6, h.line.len, h.r * 1.2, 6); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,70,110,0.18)'; ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r, h.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,90,0.35)'; ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r * k, h.r * 0.6 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff6a8a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(h.x - cx, h.y - cy, h.r, h.r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // drops
  for (const d of G.drops) {
    if (!onScreen(d.x, d.y)) continue;
    const x = d.x - cx, y = d.y - cy - d.z;
    ctx.fillStyle = 'rgba(50,20,90,0.25)'; ctx.beginPath(); ctx.ellipse(d.x - cx, d.y - cy + 1, 5, 2, 0, 0, 7); ctx.fill();
    if (d.kind === 'gold') {
      const sq = Math.abs(Math.cos(T * 5 + d.x));
      ctx.fillStyle = '#d89a20'; ctx.beginPath(); ctx.ellipse(x, y - 3, 3.2 * sq + 0.6, 3.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.ellipse(x - 0.4, y - 3.4, 2.4 * sq + 0.3, 2.4, 0, 0, 7); ctx.fill();
    } else if (d.kind === 'mat') {
      const col = MATS[d.mat].color, bob = Math.sin(T * 4 + d.x) * 1.2;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 10 + bob); ctx.lineTo(x + 4, y - 5 + bob); ctx.lineTo(x, y + bob); ctx.lineTo(x - 4, y - 5 + bob); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(x, y - 9 + bob); ctx.lineTo(x + 1.5, y - 5 + bob); ctx.lineTo(x, y - 3 + bob); ctx.fill();
    } else if (d.kind === 'potion') {
      ctx.imageSmoothingEnabled = false; ctx.drawImage(getIcon('potion', '#ff4b5c'), x - 6, y - 12); ctx.imageSmoothingEnabled = true;
    } else {
      const R = RARITIES[d.item.rarity], bob = Math.sin(T * 3 + d.x) * 1.5;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(getIcon(d.item.icon, R.color, d.item.metal), x - 6, y - 13 + bob);
      ctx.imageSmoothingEnabled = true;
    }
  }

  // dust puffs and ghosts under actors
  for (const f of G.fx) if (f.k === 'puff') { const k = f.t / f.max; ctx.fillStyle = `rgba(255,255,255,${0.45 * k})`; ctx.beginPath(); ctx.ellipse(f.x - cx, f.y - cy, f.r * (1.6 - k), f.r * 0.6 * (1.6 - k), 0, 0, 7); ctx.fill(); }
  for (const f of G.fx) if (f.k === 'ghost') drawGhost(f, cx, cy);
  const ents = [];
  for (const e of G.enemies) if (onScreen(e.x, e.y, 80)) ents.push(e);
  ents.push(pl);
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) { if (e === pl) drawPlayer(cx, cy); else drawEnemy(e, cx, cy); }
  // projectiles core
  for (const p of G.projs) {
    const x = p.x - cx, y = p.y - cy;
    if (p.bullet) { const l = Math.hypot(p.vx, p.vy); ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx / l * 8, y - p.vy / l * 8); ctx.stroke(); }
    else { const r = p.big || p.bubble ? 6 : p.missile ? 4 : 3.5; const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, p.color); g.addColorStop(1, shade(p.color, -0.3)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  }

  // ---- soft colored lighting (multiply) ----
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
  lctx.fillStyle = Z.ambient; lctx.fillRect(0, 0, VW, VH);
  // drifting cloud shadows
  if (Z.id !== 'void') {
    lctx.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 3; i++) {
      const wx = ((T * 9 + i * 420) % (VW + 500)) - 250 - (cx % 500) * 0.2, wy = 60 + i * 110 + Math.sin(T * 0.2 + i) * 30;
      lctx.globalAlpha = 0.55; lctx.drawImage(getGlow('#9088b8'), wx - 160, wy - 90, 320, 180);
    }
  }
  lctx.globalCompositeOperation = 'lighter';
  const light = (x, y, r, color, a = 1) => {
    if (x < -r || y < -r || x > VW + r || y > VH + r) return;
    lctx.globalAlpha = a; lctx.drawImage(getGlow(color), x - r, y - r, r * 2, r * 2);
  };
  light(pl.x - cx, pl.y - 10 - cy, 150, '#fff4e0', 0.45);
  for (const t of G.map.torches) { const st = torchStyle(Z, t); light(t.x * TILE + 8 - cx, t.y * TILE + 10 - cy, 80 + Math.sin(T * 6 + t.x) * 4, st.color, 0.5); }
  for (const L of G.map.lights) light(L.x - cx, L.y - cy, L.r + Math.sin(T * 3 + L.x) * 3, L.color, 0.45);
  for (const p of G.projs) light(p.x - cx, p.y - cy, p.big ? 60 : 30, p.color, 0.6);
  for (const f of G.fx) if (f.k === 'ring') light(f.x - cx, f.y - cy, f.r * 1.6, f.color, 0.6 * f.t / f.max + 0.2);
  for (const h of G.hazards) if (h.fire) light(h.x - cx, h.y - cy, 24, '#ff9a5d', 0.5); else light(h.x - cx, h.y - cy, h.r * 1.4, '#ff5d7a', 0.35);
  for (const ex of G.map.extracts) light(ex.px - cx, ex.py - cy, 90, G.extractOpen ? '#7dffb0' : '#a0a0c0', G.extractOpen ? 0.8 : 0.3);
  for (const c of G.map.chests) if (c.supply && !c.open) light(c.x * TILE + 8 - cx, c.y * TILE + 8 - cy, 60, '#ffd84a', 0.6);
  for (const h of G.hazards) if (h.owner === 'beam' && h.warm <= 0) light(h.x + Math.cos(h.a) * h.cur / 2 - cx, h.y + Math.sin(h.a) * h.cur / 2 - cy, h.cur * 0.6, '#ff6ad0', 0.5);
  for (const d of G.drops) if (d.kind === 'item' && d.item.rarity >= 1) light(d.x - cx, d.y - cy, 18 + d.item.rarity * 6, RARITIES[d.item.rarity].color, 0.6);
  lctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lightCv, 0, 0, VW, VH);

  // ---- additive glow pass ----
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, color, a = 1) => { ctx.globalAlpha = a; ctx.drawImage(getGlow(color), x - r, y - r, r * 2, r * 2); };
  for (const t of G.map.torches) {
    const x = t.x * TILE + 8 - cx, y = t.y * TILE + 5 - cy;
    if (x < -20 || x > VW + 20 || y < -30 || y > VH + 20) continue;
    const st = torchStyle(Z, t);
    glow(x, y + 1, 12 + Math.sin(T * 8 + t.x), st.color, 0.55);
  }
  for (const L of G.map.lights) { const x = L.x - cx, y = L.y - cy; if (x > -20 && y > -20 && x < VW + 20 && y < VH + 20) glow(x, y - 6, 10, L.color, 0.3 + 0.1 * Math.sin(T * 3 + L.x)); }
  for (const d of G.drops) {
    if (d.kind !== 'item' || !onScreen(d.x, d.y)) continue;
    const R = RARITIES[d.item.rarity], x = d.x - cx, y = d.y - cy;
    if (d.item.rarity >= 2) { const g = ctx.createLinearGradient(0, y - 70, 0, y); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, R.color); ctx.globalAlpha = 0.35 + Math.sin(T * 4) * 0.1; ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 3, y - 70, 6, 66, 3); ctx.fill(); }
    glow(x, y - 7, 9 + d.item.rarity * 2, R.color, 0.5);
    if ((T * 3 + d.x | 0) % 7 === 0) glow(x + Math.sin(d.x) * 5, y - 10, 3, '#ffffff', 0.8);
  }
  for (const p of G.projs) glow(p.x - cx, p.y - cy, p.big || p.bubble ? 16 : p.bullet ? 6 : 10, p.color, 0.7);
  // extraction pillars of light
  if (G.extractOpen) for (const ex of G.map.extracts) {
    const x = ex.px - cx, y = ex.py - cy; if (x < -60 || x > VW + 60) continue;
    const g = ctx.createLinearGradient(0, y - 180, 0, y); g.addColorStop(0, 'rgba(125,255,176,0)'); g.addColorStop(1, 'rgba(125,255,176,0.55)');
    ctx.globalAlpha = 0.6 + Math.sin(T * 3) * 0.15; ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 14, y - 180, 28, 180, 10); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x - 3, y - 180, 6, 180);
  }
  for (const c of G.map.chests) if (c.supply && !c.open) {
    const x = c.x * TILE + 8 - cx, y = c.y * TILE + 8 - cy; if (x < -20 || x > VW + 20) continue;
    const g = ctx.createLinearGradient(0, y - 120, 0, y); g.addColorStop(0, 'rgba(255,216,74,0)'); g.addColorStop(1, 'rgba(255,216,74,0.6)');
    ctx.globalAlpha = 0.5; ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 5, y - 120, 10, 118, 5); ctx.fill();
  }
  // laser beams
  for (const h of G.hazards) if (h.owner === 'beam') {
    const x0 = h.x - cx, y0 = h.y - cy, x1 = x0 + Math.cos(h.a) * h.cur, y1 = y0 + Math.sin(h.a) * h.cur;
    ctx.lineCap = 'round';
    if (h.warm > 0) { ctx.globalAlpha = 0.5 + Math.sin(T * 30) * 0.3; ctx.strokeStyle = '#ff6ad0'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); continue; }
    ctx.globalAlpha = 0.85; ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = h.w * 2 + Math.sin(T * 40) * 1.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = h.w * 0.7; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    glow(x1, y1, 16, '#ff4fd8', 0.9);
  }
  for (const e of ents) if (e !== pl) {
    if (e.st.burn > 0) glow(e.x - cx, e.y - e.hgt * 0.4 - cy, 10, '#ff9a5d', 0.35);
    if (e.st.shock > 0 && (T * 12 | 0) % 3 === 0) glow(e.x - cx, e.y - e.hgt * 0.5 - cy, 10, '#fff26b', 0.45);
    if (e.windup > 0) glow(e.x - cx, e.y - e.hgt * 0.5 - cy, 14, '#ff5d7a', 0.45);
  }
  ctx.globalAlpha = 1;
  for (const f of G.fx) drawFx(f, cx, cy);
  if (S.legend.has('orbit')) for (let k = 0; k < 2; k++) {
    const ox = pl.x + Math.cos(pl.orbitA + k * Math.PI) * 26 - cx, oy = pl.y - 8 + Math.sin(pl.orbitA + k * Math.PI) * 26 - cy;
    glow(ox, oy, 8, '#ff9a3f', 0.9); ctx.globalAlpha = 1; ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(ox, oy, 2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // ambient particles (petals, bubbles, sparkles, motes)
  drawAmbient(cx, cy);

  // ---- post: bloom + depth of field ----
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.imageSmoothingEnabled = true;
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 320, 180);
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.22;
  ctx.drawImage(smallCv, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  bctx.globalCompositeOperation = 'source-over'; bctx.clearRect(0, 0, blurCv.width, blurCv.height);
  bctx.imageSmoothingEnabled = true; bctx.drawImage(smallCv, 0, 0, blurCv.width, blurCv.height);
  bctx.globalCompositeOperation = 'destination-in';
  const mg = bctx.createLinearGradient(0, 0, 0, blurCv.height);
  mg.addColorStop(0, 'rgba(0,0,0,0.95)'); mg.addColorStop(0.22, 'rgba(0,0,0,0)'); mg.addColorStop(0.8, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,0.9)');
  bctx.fillStyle = mg; bctx.fillRect(0, 0, blurCv.width, blurCv.height);
  ctx.drawImage(blurCv, 0, 0);
  ctx.setTransform(RS, 0, 0, RS, 0, 0);
  ctx.drawImage(vignette, 0, 0);

  // telegraph outlines & enemy bars (crisp, on top)
  for (const e of ents) if (e !== pl) drawEnemyUI(e, cx, cy);
  for (const ex of G.map.extracts) {
    if (!onScreen(ex.px, ex.py, 40)) continue;
    const lbl = G.extractOpen ? 'EXTRACT' : 'OFFLINE';
    drawTextO(ctx, lbl, ex.px - cx - textWidth(lbl) / 2, ex.py - cy + 14, G.extractOpen ? '#b8ffd0' : '#c0c0d8');
  }
  if (G.extractT > 0) {
    const k = G.extractT / EXTRACT_HOLD, x = pl.x - cx, y = pl.y - cy - 30;
    ctx.strokeStyle = 'rgba(30,14,60,0.8)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 10, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
    const tl = (EXTRACT_HOLD - G.extractT).toFixed(1);
    drawTextO(ctx, tl, x - textWidth(tl) / 2, y - 5, '#ffffff');
  }
  for (const d of G.drops) {
    if (d.kind !== 'item' || !onScreen(d.x, d.y)) continue;
    if (Math.hypot(pl.x - d.x, pl.y - d.y) < 60 || d.item.rarity >= 3) {
      const nm = d.item.name, R = RARITIES[d.item.rarity];
      drawTextO(ctx, nm, d.x - cx - textWidth(nm) / 2, d.y - cy - 28, R.color);
    }
  }
  // floating text (pop in)
  for (const t of G.texts) {
    const pop = 1 + Math.max(0, t.t - 0.72) * 3.5;
    const s = (t.big ? 1.7 : 1.05) * pop;
    ctx.globalAlpha = Math.min(1, t.t * 3);
    drawTextO(ctx, t.text, t.x - cx - textWidth(t.text, s) / 2, t.y - cy, t.color, s);
  }
  ctx.globalAlpha = 1;
  if (pl.hurt > 0) { ctx.fillStyle = `rgba(255,60,100,${pl.hurt * 0.6})`; ctx.fillRect(0, 0, VW, VH); }
  drawHUD();
}

// ---------- ambient particles ----------
function updateAmbient(dt) {
  if (!G.amb) G.amb = [];
  const kind = WORLD_STYLE[G.map.zone.id].particle;
  const rate = kind === 'petal' ? 8 : kind === 'bubble' ? 10 : kind === 'sparkle' ? 12 : 10;
  G.ambAcc = (G.ambAcc || 0) + dt * rate;
  while (G.ambAcc > 1 && G.amb.length < 140) {
    G.ambAcc--;
    const x = G.cam.x + rnd(-40, VW + 40), y = G.cam.y + rnd(-40, VH + 40);
    const p = { kind, x, y, t: 0, life: rnd(4, 8), rot: rnd(0, 6), vr: rnd(-2, 2), s: rnd(0.7, 1.3) };
    if (kind === 'petal') { p.y = G.cam.y + rnd(-40, VH * 0.6); p.vx = rnd(10, 25); p.vy = rnd(10, 20); p.col = pick(['#ffb0d0', '#ff8ec0', '#ffd6e8', '#ffffff']); }
    else if (kind === 'bubble') { p.y = G.cam.y + rnd(VH * 0.3, VH + 30); p.vx = rnd(-3, 3); p.vy = rnd(-14, -6); }
    else if (kind === 'sparkle') { p.vx = rnd(-4, 4); p.vy = rnd(-6, -2); p.col = pick(['#ff9ae0', '#7cf4ff', '#ffe07a']); p.life = rnd(1.5, 3); }
    else { p.vx = rnd(-5, 5); p.vy = rnd(-5, 5); p.col = pick(['#ffffff', '#c8b8ff', '#b8f4ff']); }
    G.amb.push(p);
  }
  for (const p of G.amb) { p.t += dt; p.x += (p.vx + Math.sin(p.t * 1.7 + p.rot) * 8) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
  G.amb = G.amb.filter(p => p.t < p.life);
}
function drawAmbient(cx, cy) {
  if (!G.amb) return;
  for (const p of G.amb) {
    const a = Math.min(1, p.t * 2, (p.life - p.t) * 1.5);
    const x = p.x - cx, y = p.y - cy;
    if (x < -10 || y < -10 || x > VW + 10 || y > VH + 10) continue;
    ctx.globalAlpha = a;
    if (p.kind === 'petal') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(1, Math.abs(Math.cos(p.t * 3 + p.rot)) * 0.8 + 0.2);
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(0, 0, 3 * p.s, 1.8 * p.s, 0, 0, 7); ctx.fill(); ctx.restore();
    } else if (p.kind === 'bubble') {
      ctx.strokeStyle = 'rgba(220,255,250,0.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x, y, 2.5 * p.s, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1.2 * p.s, y - 1.4 * p.s, 1, 1);
    } else if (p.kind === 'sparkle') {
      const s = (1 + Math.sin(p.t * 8)) * 1.6 * p.s;
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(x, y - s * 1.6); ctx.lineTo(x + s * 0.4, y); ctx.lineTo(x, y + s * 1.6); ctx.lineTo(x - s * 0.4, y); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - s * 1.6, y); ctx.lineTo(x, y + s * 0.4); ctx.lineTo(x + s * 1.6, y); ctx.lineTo(x, y - s * 0.4); ctx.fill();
    } else {
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(x, y, 1.1 * p.s, 0, 7); ctx.fill();
      ctx.globalAlpha = a * 0.3; ctx.beginPath(); ctx.arc(x, y, 3 * p.s, 0, 7); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function heroActor() { return getActor('hero_' + P.hero, HERO_LOOKS[P.hero]); }

function drawActorImg(img, A, x, y, flip, sx = 1, sy = 1, lift = 0, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y - lift);
  ctx.scale(flip ? -sx : sx, sy);
  ctx.drawImage(img, -A.w / 2, -A.meta.feet, A.w, A.h);
  ctx.restore();
}

function drawGhost(f, cx, cy) {
  const A = heroActor();
  drawActorImg(A.fwalk[1], A, f.x - cx, f.y - cy, f.flip, 1.1, 0.95, 0, Math.min(0.5, f.t * 2.5));
}

function drawPlayer(cx, cy) {
  const pl = G.player, A = heroActor();
  const x = pl.x - cx, y = pl.y - cy;
  const flip = Math.cos(pl.aim) < 0;
  const attacking = pl.atkAnim > 0;
  const flashOn = pl.hurt > 0.1 || (pl.iframes > 0 && pl.dashT <= 0 && !pl.rush && !pl.od && (G.time * 20 | 0) % 2);
  let frames, fr;
  if (attacking) { frames = flashOn ? A.fatk : A.atk; fr = 0; }
  else if (pl.moving) { frames = flashOn ? A.fwalk : A.walk; fr = (pl.anim | 0) % 4; }
  else { frames = flashOn ? A.fidle : A.idle; fr = (G.time * 2 | 0) % 2; }
  // squash & stretch
  let sx = 1, sy = 1, lift = 0;
  if (pl.moving) { const ph = pl.anim * Math.PI / 2; lift = Math.abs(Math.sin(ph)) * 2.2; sy = 1 + Math.cos(ph * 2) * 0.05; sx = 1 / sy; }
  else { sy = 1 + Math.sin(G.time * 4) * 0.03; sx = 1 / sy; }
  if (attacking) { const k = pl.atkAnim / 0.18; sx *= 1 + 0.1 * k; sy *= 1 - 0.08 * k; }
  if (pl.dashT > 0 || pl.rush) { sx *= 1.18; sy *= 0.86; }
  if (pl.hurt > 0) { sx *= 1.1; sy *= 0.9; }
  // soft shadow
  ctx.fillStyle = 'rgba(50,20,90,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, 8 - lift * 0.6, 3, 0, 0, 7); ctx.fill();
  const meta = attacking ? A.atkMeta : A.meta;
  const hx = x + (flip ? -1 : 1) * (meta.hand[0] - A.w / 2) * sx, hy = y - lift - (A.meta.feet - meta.hand[1]) * sy;
  const aimUp = Math.sin(pl.aim) < -0.5;
  if (aimUp) drawWeapon(hx, hy, flip);
  drawActorImg(frames[fr], A, x, y, flip, sx, sy, lift);
  if (!aimUp) drawWeapon(hx, hy, flip);
}

function drawWeapon(hx, hy, flip) {
  const pl = G.player;
  const img = makeWeapon(P.hero === 'hexweaver' ? 'staff' : 'blade');
  let a = pl.aim;
  if (P.hero === 'gunblade' && pl.atkAnim > 0) a += pl.swing * (pl.atkAnim / 0.18 - 0.5) * 2.4;
  if (P.hero === 'hexweaver' && pl.atkAnim <= 0 && !pl.moving) a = flip ? Math.PI + 0.9 + Math.sin(G.time * 2) * 0.05 : -0.9 - Math.sin(G.time * 2) * 0.05;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(a);
  if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, -4, -img.height / 2);
  ctx.imageSmoothingEnabled = true;
  ctx.restore();
}

function drawEnemy(e, cx, cy) {
  const x = e.x - cx, y = e.y - cy;
  const A = e.spr, L = e.look;
  const flash = e.flash > 0 || (e.windup > 0 && (G.time * 16 | 0) % 2);
  let frames, fr;
  const active = e.alerted || e.wx || e.wy;
  if (e.windup > 0) { frames = flash ? A.fatk : A.atk; fr = 0; }
  else if (active) { frames = flash ? A.fwalk : A.walk; fr = (e.anim * (e.fly ? 1.5 : 1) | 0) % 4; }
  else { frames = flash ? A.fidle : A.idle; fr = (e.anim * 0.4 | 0) % 2; }
  const frozen = e.st.freeze > 0 || e.stun > 0;
  if (frozen) fr = 0;
  let sx = 1, sy = 1, lift = 0;
  if (!frozen) {
    if (L.kind === 'slime') { const j = Math.sin(e.anim * 1.6); sy = 1 + j * 0.12; sx = 1 - j * 0.1; if (active) lift = Math.max(0, Math.sin(e.anim * 0.8)) * 4; }
    else if (e.fly) { lift = 8 * e.scale + Math.sin(e.anim) * 2.5; sy = 1 + Math.sin(e.anim * 2) * 0.05; }
    else if (active) { const ph = e.anim * 0.9; lift = Math.abs(Math.sin(ph)) * 1.8 * e.scale; sy = 1 + Math.cos(ph * 2) * 0.04; sx = 1 / sy; }
    else { sy = 1 + Math.sin(e.anim * 0.7) * 0.03; sx = 1 / sy; }
    if (e.windup > 0) { sx *= 1.12; sy *= 0.9; }
    if (e.flash > 0) { sx *= 1.14; sy *= 0.86; }
  }
  lift += e.jumpH || 0;
  e.hover = -lift;
  const sh = 1 - Math.min(0.6, (e.jumpH || 0) / 100);
  ctx.fillStyle = 'rgba(50,20,90,0.26)'; ctx.beginPath(); ctx.ellipse(x, y, e.r * 1.2 * sh, e.r * 0.45 * sh, 0, 0, 7); ctx.fill();
  if (e.d.ai === 'pylon') { ctx.fillStyle = '#5a6a9a'; ctx.beginPath(); ctx.roundRect(x - 5, y - 10, 10, 10, 3); ctx.fill(); }
  if (e.champion) { ctx.strokeStyle = (G.time * 6 | 0) % 2 ? '#6f9cff' : '#bcd4ff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, e.r + 4, (e.r + 4) * 0.45, 0, 0, Math.PI * 2); ctx.stroke(); }
  drawActorImg(frames[fr], A, x, y, G.player.x < e.x, sx, sy, lift, e.alpha ?? 1);
  if (e.shield) {
    const r = e.r + 10, by = y - e.hgt * 0.5 - lift;
    const g = ctx.createRadialGradient(x - r * 0.3, by - r * 0.3, 2, x, by, r + 4);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.7, 'rgba(124,244,255,0.18)'); g.addColorStop(1, 'rgba(124,244,255,0.55)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, by, r + 4, e.hgt * 0.6 + 4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(200,250,255,${0.6 + Math.sin(G.time * 6) * 0.3})`; ctx.lineWidth = 1.2; ctx.stroke();
    if (e.pylons) for (const p of e.pylons) if (p.hp > 0 && (G.time * 10 | 0) % 3) G.fx.push({ k: 'bolt', x0: p.x, y0: p.y - 10, x1: e.x, y1: e.y - e.hgt * 0.5, t: 0.05, color: '#7cf4ff' });
  }
  if (e.st.freeze > 0) { ctx.globalAlpha = 0.4; ctx.fillStyle = '#d8f6ff'; ctx.beginPath(); ctx.roundRect(x - e.r - 3, y - e.hgt - lift, e.r * 2 + 6, e.hgt, 5); ctx.fill(); ctx.globalAlpha = 1; }
  if (e.st.poison > 0 && Math.random() < 0.15) G.fx.push({ k: 'p', x: e.x + rnd(-5, 5), y: e.y - e.hgt * 0.6, vx: 0, vy: -15, t: 0.5, color: '#9aff7a' });
}

function drawEnemyUI(e, cx, cy) {
  const x = e.x - cx, y = e.y - cy;
  const top = y - e.hgt + (e.hover || 0) - 5;
  if (!e.boss && (e.hp < e.maxHp || e.champion)) {
    const w = Math.max(18, e.r * 2.6), bx = x - w / 2;
    ctx.fillStyle = 'rgba(40,20,70,0.85)'; ctx.beginPath(); ctx.roundRect(bx - 1, top - 1, w + 2, 5, 2.5); ctx.fill();
    ctx.fillStyle = e.champion ? '#6f9cff' : '#ff5d7a'; ctx.beginPath(); ctx.roundRect(bx, top, Math.max(1, w * e.hp / e.maxHp), 3, 1.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(bx + 1, top, Math.max(0, w * e.hp / e.maxHp - 2), 1);
  }
  let px = x - 8;
  for (const k of STATUS_KEYS) if (e.st[k] > 0) { ctx.fillStyle = '#2a1848'; ctx.beginPath(); ctx.arc(px + 1.5, top - 5, 2.6, 0, 7); ctx.fill(); ctx.fillStyle = STATUS[k].color; ctx.beginPath(); ctx.arc(px + 1.5, top - 5, 1.8, 0, 7); ctx.fill(); px += 6; }
}

function drawFx(f, cx, cy) {
  if (f.k === 'p') { ctx.globalAlpha = Math.min(1, f.t * 3); ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x - cx, f.y - cy, 1.3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  else if (f.k === 'ring') {
    const k = 1 - f.t / f.max, r = f.r0 + (f.r - f.r0) * k;
    ctx.globalAlpha = 1 - k * 0.7;
    ctx.strokeStyle = f.color; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(f.x - cx, f.y - cy, r, r * 0.6, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(f.x - cx, f.y - cy, r, r * 0.6, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  else if (f.k === 'slash') {
    const k = 1 - f.t / f.max;
    const span = 2.4, start = f.a - span / 2 * f.sw, end = start + span * Math.min(1, k * 1.6) * f.sw;
    const x = f.x - cx, y = f.y - cy;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.85);
    ctx.globalAlpha = 0.6 * (1 - k * 0.5); ctx.strokeStyle = f.color; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, f.r - 3, Math.min(start, end), Math.max(start, end)); ctx.stroke();
    ctx.globalAlpha = 1 - k * 0.5; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, f.r, Math.min(start, end), Math.max(start, end)); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  else if (f.k === 'spark') {
    const k = f.t / f.max, s = f.s * k * 1.3, x = f.x - cx, y = f.y - cy;
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.25, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.25, y); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y + s * 0.25); ctx.lineTo(x + s, y); ctx.lineTo(x, y - s * 0.25); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 1.6 * k + 0.5, 0, 7); ctx.fill();
  }
  else if (f.k === 'bolt') {
    let x0 = f.x0 - cx, y0 = f.y0 - cy; const x1 = f.x1 - cx, y1 = f.y1 - cy;
    ctx.lineCap = 'round';
    for (let i = 1; i <= 5; i++) {
      const nx = i === 5 ? x1 : x0 + (x1 - x0) / (6 - i) + rnd(-5, 5), ny = i === 5 ? y1 : y0 + (y1 - y0) / (6 - i) + rnd(-5, 5);
      ctx.strokeStyle = f.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(nx, ny); ctx.stroke();
      x0 = nx; y0 = ny;
    }
  }
  else if (f.k === 'lob') {
    const k = 1 - f.t / f.max, x = f.x0 + (f.x1 - f.x0) * k - cx, y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * 60 - cy;
    ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.4, 0, 7); ctx.fill();
  }
  else if (f.k === 'flash') { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x - cx, f.y - cy, 3.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f.x - cx, f.y - cy, 1.8, 0, 7); ctx.fill(); }
}

function drawBar(x, y, w, h, k, col, back = '#2a1848') {
  k = Math.max(0, Math.min(1, k));
  ctx.fillStyle = 'rgba(30,14,60,0.9)'; ctx.beginPath(); ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, (h + 3) / 2); ctx.fill();
  ctx.fillStyle = back; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  if (k > 0) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.2));
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * k), h, h / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.roundRect(x + h / 2, y + 1, Math.max(0, w * k - h), Math.max(1, h * 0.25), 1); ctx.fill();
  }
}

function panel(x, y, w, h, r = 8) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(74,50,140,0.86)'); g.addColorStop(1, 'rgba(40,24,90,0.86)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.roundRect(x + 3, y + 2, w - 6, h * 0.35, r * 0.7); ctx.fill();
}

const skillIconCache = {};
function skillIcon(key, color) {
  const id = key + color;
  if (skillIconCache[id]) return skillIconCache[id];
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const x = c.getContext('2d'); x.scale(2, 2); x.lineCap = 'round'; x.lineJoin = 'round';
  const star = (cx, cy, r1, r2, n, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r2 : r1; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); };
  switch (key) {
    case 'hexweaver0': blob(x, 12, 12, 7, 7, color); blob(x, 5, 6, 2.4, 2.4, color); blob(x, 19, 7, 2, 2, color); blob(x, 6, 19, 2, 2, color); break;
    case 'hexweaver1': x.strokeStyle = '#ffffff'; x.lineWidth = 2.2; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; x.beginPath(); x.moveTo(12 - Math.cos(a) * 9, 12 - Math.sin(a) * 9); x.lineTo(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9); x.stroke(); } blob(x, 12, 12, 3, 3, color); break;
    case 'hexweaver2': star(12, 12, 11, 4.5, 8, color); star(12, 12, 6, 2.5, 8, '#fff3a0'); break;
    case 'gunblade0': x.strokeStyle = '#ffffff'; x.lineWidth = 3.5; x.beginPath(); x.arc(12, 14, 9, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.strokeStyle = color; x.lineWidth = 1.5; x.beginPath(); x.arc(12, 14, 9, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); break;
    case 'gunblade1': for (let k = 0; k < 3; k++) { x.fillStyle = color; x.beginPath(); x.roundRect(4 + k * 6, 8 + k * 2, 4.5, 11, 2); x.fill(); x.fillStyle = '#fff3a0'; x.beginPath(); x.roundRect(4 + k * 6, 5 + k * 2, 4.5, 4, 2); x.fill(); } break;
    case 'gunblade2': star(12, 12, 11, 5, 5, color); star(12, 12, 5, 2.4, 5, '#ffffff'); break;
    case 'atk': x.strokeStyle = '#f2f4ff'; x.lineWidth = 3.2; x.beginPath(); x.moveTo(5, 19); x.lineTo(18, 6); x.stroke(); x.strokeStyle = '#e0b040'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(4, 15); x.lineTo(9, 20); x.stroke(); break;
    case 'dash': x.fillStyle = color; for (let k = 0; k < 3; k++) { x.globalAlpha = 0.5 + k * 0.25; x.beginPath(); x.moveTo(3 + k * 6, 5); x.lineTo(10 + k * 6, 12); x.lineTo(3 + k * 6, 19); x.lineTo(6 + k * 6, 12); x.fill(); } x.globalAlpha = 1; break;
    case 'pot': blob(x, 12, 15, 7, 7, color); x.fillStyle = '#e8ecf8'; x.beginPath(); x.roundRect(9, 3, 6, 6, 2); x.fill(); break;
  }
  return (skillIconCache[id] = c);
}

let portraitCv = null, portraitKey = '';
function heroPortrait() {
  if (portraitKey === P.hero) return portraitCv;
  const A = heroActor();
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.drawImage(A.idle[0], 32 - A.meta.head[0] * 2.4, 36 - A.meta.head[1] * 2.4, A.w * 2.4, A.h * 2.4);
  portraitCv = c; portraitKey = P.hero;
  return c;
}

function drawHUD() {
  const pl = G.player, H = HEROES[P.hero];
  panel(6, 6, 184, 46, 12);
  // portrait bubble
  ctx.save(); ctx.beginPath(); ctx.arc(28, 29, 18, 0, 7); ctx.fillStyle = '#ffe8f4'; ctx.fill(); ctx.clip();
  ctx.drawImage(heroPortrait(), 10, 11, 36, 36); ctx.restore();
  ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(28, 29, 18, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ff6fae'; ctx.beginPath(); ctx.arc(42, 44, 7, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
  drawTextO(ctx, P.level, 42 - textWidth(P.level, 0.9) / 2, 39.5, '#ffffff', 0.9);
  drawBar(52, 13, 130, 9, pl.hp / S.maxHp, '#ff5d7a', '#3a1838');
  drawTextO(ctx, `${Math.ceil(pl.hp)} / ${S.maxHp}`, 58, 12.5, '#ffffff', 0.9);
  drawBar(52, 26, 130, 4, P.xp / xpForLevel(P.level), '#b48cff', '#2a1848');
  ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(57, 40, 3.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(56, 39, 1.3, 0, 7); ctx.fill();
  drawTextO(ctx, P.gold + G.raidGold, 63, 35, '#ffe680');
  blob(ctx, 112, 40, 3.8, 3.8, '#ff5d7a');
  drawTextO(ctx, 'x' + P.potions, 118, 35, '#ffc0d0');
  if (P.auto) drawTextO(ctx, 'AUTO', 150, 35, '#9ff6ff');
  if ((P.statPts || P.skillPts) && (G.time * 2 | 0) % 2) drawTextO(ctx, 'Points to spend! [C]', 10, 92, '#9aff8a');
  // raid info: zone, tier, timer, threat
  const ft = `${G.zone.name} · T${G.tier} · ${fmtTime(G.raidT)}`;
  const fw = textWidth(ft) + 20;
  panel(VW / 2 - fw / 2, 5, fw, 15, 7);
  drawTextO(ctx, ft, VW / 2 - textWidth(ft) / 2, 7, '#ffffff');
  const tl = threatLevel(), tk = (G.raidT % 60) / 60;
  const tcol = ['#7dffb0', '#ffe066', '#ff9a3d', '#ff5d7a', '#c45cff'][Math.min(4, tl - 1)];
  drawBar(VW / 2 - 40, 23, 80, 4, tk, tcol, '#2a1848');
  const tt = `THREAT ${tl}`;
  drawTextO(ctx, tt, VW / 2 - textWidth(tt, 0.85) / 2, 28, tcol, 0.85);
  // extraction / boss status line
  let status, scol = '#b8ffd0';
  if (G.extractT > 0) { status = `EXTRACTING... ${(EXTRACT_HOLD - G.extractT).toFixed(1)}s`; }
  else if (!G.extractOpen) { status = `Extraction opens in ${fmtTime(EXTRACT_OPEN_AT - G.raidT)}`; scol = '#d8ccff'; }
  else { status = 'Extraction online: stand in a green beacon'; }
  const nb = G.nextBoss - G.raidT;
  if (!(G.bossRef && G.bossRef.hp > 0) && nb < 30) { status = `Boss arrives in ${fmtTime(nb)}`; scol = '#ff8aa0'; }
  if (!(G.bossRef && G.bossRef.hp > 0 && G.bossRef.alerted)) drawTextO(ctx, status, VW / 2 - textWidth(status, 0.9) / 2, 38, scol, 0.9);
  const b = G.bossRef;
  if (b && b.hp > 0 && b.alerted) {
    panel(VW / 2 - 130, 36, 260, 26, 10);
    drawBar(VW / 2 - 120, 42, 240, 7, b.hp / b.maxHp, b.shield ? '#7cf4ff' : '#ff4d6a', '#3a1030');
    const bn = b.shield ? b.d.name + ' (SHIELDED)' : b.enraged ? b.d.name + ' (ENRAGED)' : b.d.name;
    drawTextO(ctx, bn, VW / 2 - textWidth(bn) / 2, 50, '#ffd0dc');
  }
  let ny = 70;
  for (const n of G.notes) {
    const pop = 1 + Math.max(0, n.t - 2.4) * 2;
    ctx.globalAlpha = Math.min(1, n.t * 2);
    drawTextO(ctx, n.text, VW / 2 - textWidth(n.text, 1.5 * pop) / 2, ny, n.color, 1.5 * pop, '#2a1040');
    ctx.globalAlpha = 1; ny += 18;
  }
  // backpack + raid loot (left, under the hero panel)
  const packN = G.pack.filter(Boolean).length;
  panel(6, 58, 120, 30, 9);
  drawTextO(ctx, `PACK ${packN}/${PACK_SIZE}`, 12, 61, packN >= PACK_SIZE ? '#ff8aa0' : '#ffffff', 0.9);
  drawTextO(ctx, `+${G.raidGold}G`, 76, 61, '#ffe680', 0.9);
  let mx0 = 12;
  for (const k of ['dust', 'shards', 'cores']) { ctx.fillStyle = MATS[k].color; ctx.beginPath(); ctx.moveTo(mx0 + 3, 73); ctx.lineTo(mx0 + 6, 77); ctx.lineTo(mx0 + 3, 81); ctx.lineTo(mx0, 77); ctx.fill(); drawTextO(ctx, G.raidMats[k], mx0 + 8, 72, '#ffffff', 0.85); mx0 += 36; }
  if (G.showMap) {
    const mw = G.map.w, mh = G.map.h, mx = VW - mw - 10, my = 10;
    panel(mx - 5, my - 5, mw + 10, mh + 10, 8);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(G.mini, mx, my); ctx.imageSmoothingEnabled = true;
    for (const ex of G.map.extracts) { ctx.fillStyle = G.extractOpen ? '#3fe08a' : '#8888aa'; ctx.beginPath(); ctx.arc(mx + ex.x + 0.5, my + ex.y + 0.5, 2.6 + (G.extractOpen ? Math.sin(G.time * 5) * 0.6 : 0), 0, 7); ctx.fill(); }
    for (const c of G.map.chests) if (!c.open) { ctx.fillStyle = c.supply ? '#ffb020' : '#e8c040'; const s2 = c.supply ? 2.4 : 1.5; ctx.fillRect(mx + c.x - s2 / 2, my + c.y - s2 / 2, s2, s2); }
    for (const e of G.enemies) if (e.alerted || e.boss) { ctx.fillStyle = e.boss ? '#ff2b5c' : '#ff7a9a'; const s2 = e.boss ? 3.5 : 1.2; ctx.fillRect(mx + e.x / TILE - s2 / 2, my + e.y / TILE - s2 / 2, s2, s2); }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx + pl.x / TILE, my + pl.y / TILE, 1.8 + Math.sin(G.time * 6) * 0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a1848'; ctx.lineWidth = 0.8; ctx.stroke();
  }
  if (!Input.touchMode) {
    const items = [
      { label: 'J', icon: 'atk', cd: Math.max(0, pl.atkT), max: 0.5, color: '#d8d8f0' },
      ...H.skills.map((sk, i) => ({ label: sk.key, icon: P.hero + i, cd: pl.skillCd[i], max: pl.skillMax[i], color: sk.color, locked: P.level < sk.unlock, unlock: sk.unlock })),
      { label: 'SPC', icon: 'dash', cd: Math.max(0, pl.dashCd), max: 0.9, color: '#9fe8ff' },
      { label: 'Q', icon: 'pot', cd: Math.max(0, pl.potCd), max: 5, color: '#ff5d7a' },
    ];
    const bw = 30, gap = 6, total = items.length * (bw + gap) - gap;
    let bx = VW / 2 - total / 2; const by = VH - 42;
    panel(bx - 8, by - 6, total + 16, 44, 14);
    for (const it of items) {
      const cxm = bx + bw / 2, cym = by + bw / 2;
      const g = ctx.createRadialGradient(cxm - 5, cym - 6, 2, cxm, cym, bw / 2);
      g.addColorStop(0, shade(it.color, 0.45)); g.addColorStop(1, shade(it.color, -0.35));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cxm, cym, bw / 2, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cxm, cym, bw / 2, 0, 7); ctx.stroke();
      ctx.globalAlpha = it.locked ? 0.35 : 1;
      ctx.drawImage(skillIcon(it.icon, it.color), cxm - 12, cym - 12, 24, 24);
      ctx.globalAlpha = 1;
      if (it.locked) drawTextO(ctx, 'Lv' + it.unlock, cxm - textWidth('Lv' + it.unlock) / 2, cym - 5, '#ffffff');
      else if (it.cd > 0 && it.max > 0) {
        const k = Math.min(1, it.cd / it.max);
        ctx.fillStyle = 'rgba(30,10,60,0.6)'; ctx.beginPath(); ctx.moveTo(cxm, cym); ctx.arc(cxm, cym, bw / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.fill();
        if (it.cd > 1) drawTextO(ctx, Math.ceil(it.cd), cxm - textWidth(String(Math.ceil(it.cd)), 1.5) / 2, cym - 7, '#ffffff', 1.5);
      }
      const lw = textWidth(it.label, 0.8);
      ctx.fillStyle = '#2a1848'; ctx.beginPath(); ctx.roundRect(cxm - lw / 2 - 3, by + bw - 4, lw + 6, 9, 4); ctx.fill();
      drawText(ctx, it.label, cxm - lw / 2, by + bw - 3.5, '#e8e0ff', 0.8, null);
      bx += bw + gap;
    }
  }
}
