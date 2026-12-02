// Extraction missions: open maps with cover, rising threat, timed bosses,
// supply drops, and extraction beacons. Loot rides in a backpack that is only
// kept if you extract.
const EXTRACT_OPEN_AT = 45;     // seconds before beacons come online
const EXTRACT_HOLD = 6;         // seconds to stand in a beacon
const FIRST_BOSS_AT = 150;      // 2:30
const BOSS_EVERY = 180;         // then every 3 minutes
const SUPPLY_EVERY = 35;
const ENEMY_CAP = 60;

// ---------- map generation ----------
function genMission(zone, tier) {
  const W = 84, H = 64;
  const seed = (Math.random() * 1e6) | 0;
  const R = mulberry(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const t = new Uint8Array(W * H).fill(1);
  const idx = (x, y) => y * W + x;
  const setW = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) t[idx(x, y)] = 0; };
  // wavy border
  for (let x = 0; x < W; x++) {
    const top = 3 + Math.round(Math.sin(x * 0.3) * 1 + R() * 1.2), bot = 3 + Math.round(Math.cos(x * 0.27) * 1 + R() * 1.2);
    for (let y = 0; y < top; y++) setW(x, y);
    for (let y = H - bot; y < H; y++) setW(x, y);
  }
  for (let y = 0; y < H; y++) {
    const l = 3 + Math.round(Math.sin(y * 0.33) + R()), r = 3 + Math.round(Math.cos(y * 0.29) + R());
    for (let x = 0; x < l; x++) setW(x, y);
    for (let x = W - r; x < W; x++) setW(x, y);
  }
  const start = { cx: W >> 1, cy: H - 9 };
  // extraction beacons: spread across the far side and flanks
  const extracts = [
    { x: ri(9, 22), y: ri(8, 16) },
    { x: ri(W - 23, W - 10), y: ri(8, 16) },
    { x: R() < 0.5 ? ri(8, 12) : W - ri(9, 13), y: ri(30, 40) },
  ];
  const clearOf = (x, y) => Math.hypot(x - start.cx, y - start.cy) > 7 && extracts.every(e => Math.hypot(x - e.x, y - e.y) > 6);
  const block = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (clearOf(i, j)) setW(i, j); };
  // cover: blocks, low walls, L-shapes, pillar groups
  for (let n = 0; n < 70; n++) {
    const x = ri(5, W - 9), y = ri(5, H - 9), k = R();
    if (k < 0.3) block(x, y, ri(2, 4), ri(2, 3));
    else if (k < 0.55) { if (R() < 0.5) block(x, y, ri(4, 7), 1); else block(x, y, 1, ri(3, 5)); }
    else if (k < 0.75) { block(x, y, ri(3, 5), 1); block(x, y, 1, ri(3, 4)); }
    else if (k < 0.9) { block(x, y, 1, 2); block(x + 3, y, 1, 2); block(x, y + 3, 1, 2); block(x + 3, y + 3, 1, 2); }
    else block(x, y, ri(4, 6), ri(3, 4)); // big ruin
  }
  // flood fill from start; seal unreachable pockets
  const reach = new Uint8Array(W * H);
  const q = [idx(start.cx, start.cy)]; reach[q[0]] = 1;
  while (q.length) {
    const k = q.pop(), x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = idx(nx, ny); if (!reach[nk] && t[nk]) { reach[nk] = 1; q.push(nk); }
    }
  }
  for (let k = 0; k < W * H; k++) if (!reach[k]) t[k] = 0;
  const open = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && t[idx(x, y)] === 1;
  const roomy = (x, y) => open(x, y) && open(x + 1, y) && open(x - 1, y) && open(x, y + 1) && open(x, y - 1);

  // loot caches
  const chests = [];
  for (let tries = 0; tries < 400 && chests.length < 12; tries++) {
    const x = ri(4, W - 5), y = ri(4, H - 5);
    if (!roomy(x, y) || Math.hypot(x - start.cx, y - start.cy) < 12 || chests.some(c => Math.hypot(c.x - x, c.y - y) < 8)) continue;
    chests.push({ x, y, open: false });
  }
  // initial packs (dormant until you get close)
  const spawns = [];
  for (let tries = 0; tries < 300 && spawns.length < 30; tries++) {
    const x = ri(5, W - 6), y = ri(5, H - 6);
    if (!roomy(x, y) || Math.hypot(x - start.cx, y - start.cy) < 18) continue;
    const type = pick(zone.enemies), n = rndi(3, 5), champion = R() < 0.1;
    for (let i = 0; i < n; i++) { const ex = x + rndi(-2, 2), ey = y + rndi(-2, 2); if (open(ex, ey)) spawns.push({ type: R() < 0.7 ? type : pick(zone.special), x: ex, y: ey, champion }); }
    if (R() < 0.25) spawns.push({ type: zone.brute, x, y });
  }
  // wall lights and decorative props
  const torches = [], props = [], lights = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (t[idx(x, y)] === 0 && t[idx(x, y + 1)] === 1 && t[idx(x - 1, y)] === 0 && R() < 0.06) torches.push({ x, y });
  }
  const kinds = WORLD_STYLE[zone.id].props;
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (t[idx(x, y)] !== 1 || R() > 0.045) continue;
    if (!clearOf(x, y) || chests.some(c => c.x === x && c.y === y)) continue;
    const kind = kinds[(R() * kinds.length) | 0];
    props.push({ x, y, kind });
    if (PROP_LIGHT_HD[kind]) lights.push({ x: x * TILE + 8, y: y * TILE + 6, color: PROP_LIGHT_HD[kind], r: 50 });
  }
  for (const e of extracts) { e.px = e.x * TILE + 8; e.py = e.y * TILE + 8; e.r = 26; }
  return { w: W, h: H, t, start, chests, torches, props, lights, zone, floor: seed, seen: new Uint8Array(W * H).fill(1), extracts, spawns, tier };
}

// Random open point between minD and maxD world units from (px,py).
function randomOpenPoint(px, py, minD, maxD, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const a = Math.random() * Math.PI * 2, d = rnd(minD, maxD);
    const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
    if (!isSolid(G.map, x, y) && !isSolid(G.map, x - 10, y) && !isSolid(G.map, x + 10, y) && !isSolid(G.map, x, y - 10) && !isSolid(G.map, x, y + 10)) return { x, y };
  }
  return null;
}

// ---------- mission lifecycle ----------
function missionFloor(zone, tier) { return 1 + (tier - 1) * 4 + ZONES.indexOf(zone); }

function startMission(zoneId, tier) {
  const zone = ZONES.find(z => z.id === zoneId) || ZONES[0];
  G = { player: { x: 0, y: 0, r: 5, hp: 1, face: { x: 0, y: -1 }, aim: 0, atkT: 0, atkAnim: 0, dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 },
      iframes: 1.5, skillCd: [0, 0, 0], skillMax: [1, 1, 1], hurt: 0, anim: 0, moving: false, potCd: 0, frenzy: 0, frenzyT: 0, regenAcc: 0,
      rush: null, storm: null, od: null, orbitA: 0, swing: 1 },
    cam: { x: 0, y: 0 }, shake: 0, time: 0, notes: [], paused: false, showMap: true, dead: false, deadT: 0, ended: false, saveT: 0,
    zone, tier, raidT: 0, baseFloor: missionFloor(zone, tier), pack: new Array(PACK_SIZE).fill(null), raidGold: 0,
    raidMats: { dust: 0, shards: 0, cores: 0 }, rs: { kills: 0, bosses: 0, elites: 0, caches: 0, xp: 0 },
    nextWave: 6, nextBoss: FIRST_BOSS_AT, nextSupply: SUPPLY_EVERY, bossWarn: 0, extractT: 0, extractOpen: false, threat: 0 };
  G.floor = G.baseFloor;
  computeStats();
  G.player.hp = S.maxHp;
  G.map = genMission(zone, tier);
  G.mapCanvas = renderMapHD(G.map);
  G.amb = []; G.enemies = []; G.projs = []; G.fx = []; G.texts = []; G.drops = []; G.hazards = []; G.bossRef = null;
  for (const s of G.map.spawns) spawnEnemy(s.type, s.x * TILE + 8 + rnd(-3, 3), s.y * TILE + 8 + rnd(-3, 3), { champion: s.champion });
  const pl = G.player;
  pl.x = G.map.start.cx * TILE + 8; pl.y = G.map.start.cy * TILE + 8;
  G.cam.x = pl.x - VW / 2; G.cam.y = pl.y - VH / 2;
  // full minimap (open maps have no fog)
  G.mini = document.createElement('canvas'); G.mini.width = G.map.w; G.mini.height = G.map.h;
  G.miniCtx = G.mini.getContext('2d');
  for (let y = 0; y < G.map.h; y++) for (let x = 0; x < G.map.w; x++) {
    G.miniCtx.fillStyle = G.map.t[y * G.map.w + x] ? 'rgba(255,255,255,0.7)' : 'rgba(40,20,90,0.5)';
    G.miniCtx.fillRect(x, y, 1, 1);
  }
  P.last = { zone: zone.id, tier };
  P.stats.raids++;
  saveGame();
  notify(`${zone.name}  TIER ${tier}`, '#9fe8ff');
  notify('Extraction opens at 0:45', '#b8ffcf');
}

function threatLevel() { return 1 + Math.floor(G.raidT / 60); }

function updateMission(dt) {
  const pl = G.player;
  G.raidT += dt;
  G.threat = G.raidT / 60;
  G.floor = G.baseFloor + Math.floor(G.raidT / 45);
  P.stats.peakThreat = Math.max(P.stats.peakThreat, threatLevel());

  // waves: faster, bigger and nastier the longer you stay
  G.nextWave -= dt;
  let alive = 0; for (const e of G.enemies) if (e.alerted) alive++;
  if (G.nextWave <= 0) {
    G.nextWave = Math.max(2.2, 9 - G.raidT / 25);
    if (alive < ENEMY_CAP) spawnWave();
  }
  // bosses
  if (!G.bossRef || G.bossRef.hp <= 0) {
    if (G.bossRef && G.bossRef.hp <= 0) G.bossRef = null;
    if (G.raidT >= G.nextBoss - 4 && !G.bossWarn) { G.bossWarn = 1; notify('BOSS INCOMING', '#ff4b5c'); G.shake = 0.3; }
    if (G.raidT >= G.nextBoss) {
      G.bossWarn = 0;
      const n = Math.round((G.nextBoss - FIRST_BOSS_AT) / BOSS_EVERY);
      const type = n === 0 ? G.zone.boss : (Math.random() < 0.5 ? G.zone.boss : pick(ZONES.filter(z => z !== G.zone)).boss);
      const p = randomOpenPoint(pl.x, pl.y, 150, 230) || randomOpenPoint(pl.x, pl.y, 60, 300, 200) || { x: pl.x, y: pl.y - 80 };
      const b = spawnEnemy(type, p.x, p.y, { alerted: true });
      G.bossRef = b; G.nextBoss += BOSS_EVERY;
      ring(p.x, p.y, 70, '#ff4b5c', 0.8); burst(p.x, p.y, '#ff4b5c', 40, 140, 1);
      notify(`${b.d.name} APPEARS`, '#ff4b5c');
    }
  } else if (G.raidT >= G.nextBoss) G.nextBoss += 20; // one boss at a time

  // supply caches
  G.nextSupply -= dt;
  if (G.nextSupply <= 0) {
    G.nextSupply = SUPPLY_EVERY;
    const waiting = G.map.chests.filter(c => c.supply && !c.open).length;
    const p = waiting < 3 ? randomOpenPoint(pl.x, pl.y, 160, 420) : null;
    if (p) {
      G.map.chests.push({ x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE), open: false, supply: true, t: 0 });
      notify('SUPPLY CACHE DROPPED', '#ffd84a');
    }
  }

  // extraction
  if (!G.extractOpen && G.raidT >= EXTRACT_OPEN_AT) { G.extractOpen = true; notify('EXTRACTION ONLINE', '#7dffb0'); }
  let inZone = null;
  if (G.extractOpen) for (const e of G.map.extracts) if (Math.hypot(pl.x - e.px, pl.y - e.py) < e.r) inZone = e;
  if (inZone) {
    G.extractT += dt; G.extractAt = inZone;
    if (Math.random() < 0.5) G.fx.push({ k: 'p', x: inZone.px + rnd(-20, 20), y: inZone.py + rnd(-6, 6), vx: 0, vy: -40, t: 0.8, color: '#b8ffd0', g: 0 });
    if (G.extractT >= EXTRACT_HOLD) endRaid(true);
  } else G.extractT = Math.max(0, G.extractT - dt * 2);
}

function spawnWave() {
  const pl = G.player, z = G.zone, th = G.threat;
  const p = randomOpenPoint(pl.x, pl.y, 330, 430) || randomOpenPoint(pl.x, pl.y, 260, 470);
  if (!p) return;
  const n = Math.min(9, 2 + Math.floor(th * 1.5) + rndi(0, 2));
  const eliteChance = Math.min(0.5, 0.05 + th * 0.06);
  const champion = Math.random() < eliteChance;
  const main = Math.random() < 0.3 + th * 0.05 ? pick(z.special) : pick(z.enemies);
  ring(p.x, p.y, 30, '#c45cff', 0.6); burst(p.x, p.y, '#c45cff', 16, 80, 0.7);
  let alive = 0; for (const e of G.enemies) if (e.alerted) alive++;
  for (let i = 0; i < n && alive++ < ENEMY_CAP; i++) {
    const x = p.x + rnd(-24, 24), y = p.y + rnd(-24, 24);
    if (isSolid(G.map, x, y)) continue;
    spawnEnemy(Math.random() < 0.6 ? main : pick(Math.random() < 0.5 ? z.enemies : z.special), x, y, { alerted: true, champion: champion && i < 3 });
  }
  if (Math.random() < 0.1 + th * 0.06) spawnEnemy(z.brute, p.x, p.y, { alerted: true, champion: th > 4 && Math.random() < 0.3 });
}

function addToPack(it) {
  const i = G.pack.indexOf(null);
  if (i < 0) return false;
  G.pack[i] = it; return true;
}

// Finish the raid. success = extracted; otherwise the backpack and raid gold are lost.
function endRaid(success) {
  if (G.ended) return;
  G.ended = true; G.paused = true;
  const items = G.pack.filter(Boolean);
  const sum = { success, zone: G.zone, tier: G.tier, time: G.raidT, kills: G.rs.kills, bosses: G.rs.bosses, elites: G.rs.elites,
    caches: G.rs.caches, xp: G.rs.xp, items, gold: G.raidGold, mats: Object.assign({}, G.raidMats), overflow: 0, unlocked: null, level: P.level };
  const st = P.stats;
  st.longestRaid = Math.max(st.longestRaid, Math.round(G.raidT));
  if (success) {
    st.extracts++;
    for (const it of items) {
      if (!stashAdd(P, it)) { const v = salvageValue(it); for (const k in v) P.mats[k] += v[k]; sum.overflow++; }
      if (it.rarity === 4) st.legendaries++;
      if (it.rarity === 5) st.mythics++;
    }
    st.itemsExtracted += items.length;
    P.gold += G.raidGold; st.goldEarned += G.raidGold;
    for (const k in G.raidMats) P.mats[k] += G.raidMats[k];
    const u = P.unlocked[G.zone.id];
    if (G.tier >= u && u < MAX_TIER) { P.unlocked[G.zone.id] = u + 1; sum.unlocked = u + 1; }
  } else st.deaths++;
  recordRaid(P, { at: Date.now(), zone: G.zone.id, tier: G.tier, time: Math.round(G.raidT), result: success ? 'extracted' : 'lost',
    kills: G.rs.kills, bosses: G.rs.bosses, items: items.length, best: items.reduce((m, it) => Math.max(m, it.rarity), -1), gold: G.raidGold });
  saveGame();
  UI.close();
  UI.showSummary(sum);
}

function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
