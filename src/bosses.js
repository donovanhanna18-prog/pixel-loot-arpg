// Boss fight mechanics. Each boss has a kit of telegraphed moves plus a
// signature phase mechanic (shield pylons, splitting, gravity novas).
const BOSS_KITS = {
  colossus:    ['slam', 'ring', 'spiral', 'charge', 'summon', 'slam'],
  overlord:    ['laser', 'missiles', 'ring', 'charge', 'laser', 'summon'],
  gloommother: ['puddles', 'bubbles', 'leap', 'summon', 'ring', 'puddles'],
  sentinel:    ['teleport', 'spiral', 'gravity', 'starfall', 'teleport', 'ring'],
};
const BOSS_MOVE_NAME = { slam: 'Ground Slam', ring: 'Bone Ring', spiral: 'Spiral Storm', charge: 'Charge', summon: 'Summon',
  laser: 'Laser Sweep', missiles: 'Homing Missiles', puddles: 'Gloom Puddles', bubbles: 'Bubble Wave', leap: 'Crushing Leap',
  teleport: 'Phase Shift', gravity: 'Gravity Well', starfall: 'Starfall' };

function bossInit(e) {
  e.kit = BOSS_KITS[e.type] || BOSS_KITS.colossus;
  e.kitI = 0; e.castCd = 2.2; e.cast = null; e.spA = 0;
  e.marks = { shield66: false, shield33: false, split: false };
}

function updateBoss(e, dt, d, nx, ny, spd) {
  const pl = G.player;
  if (!e.kit) bossInit(e);
  const enraged = e.hp < e.maxHp * 0.4;
  if (enraged && !e.enraged) { e.enraged = true; notify(`${e.d.name} IS ENRAGED`, '#ff4b5c'); burst(e.x, e.y - e.hgt / 2, '#ff4b5c', 30, 120, 0.8); }

  // signature phase mechanics
  if (e.type === 'overlord') {
    if (!e.marks.shield66 && e.hp < e.maxHp * 0.66) { e.marks.shield66 = true; raiseShield(e); }
    if (!e.marks.shield33 && e.hp < e.maxHp * 0.33) { e.marks.shield33 = true; raiseShield(e); }
  }
  if (e.type === 'gloommother' && !e.marks.split && e.hp < e.maxHp * 0.5) {
    e.marks.split = true;
    notify('THE GLOOM MOTHER SPLITS!', '#d09aff'); G.shake = 0.4;
    for (let k = 0; k < 2; k++) {
      const a = k * Math.PI + Math.random();
      const m = spawnEnemy('gloomling', e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 40, { alerted: true });
      burst(m.x, m.y, '#d09aff', 20, 90);
    }
  }
  if (e.shield) {
    e.pylons = e.pylons.filter(p => p.hp > 0);
    if (!e.pylons.length) {
      e.shield = false; e.stun = 2.2;
      notify('SHIELD DOWN! HIT IT NOW', '#7cf4ff'); ring(e.x, e.y, 60, '#7cf4ff', 0.6); burst(e.x, e.y - 10, '#7cf4ff', 30, 120);
    } else {
      e.castCd -= dt;
      if (e.castCd <= 0) { e.castCd = 2.2; bossRing(e, 14, 80); }
      return;
    }
  }

  if (e.charge) return; // handled by the shared charge code
  if (e.cast) { tickCast(e, dt, enraged); return; }

  // approach, melee swipe when close
  if (d > 46) chase(e, nx, ny, spd * 0.85, dt);
  else if (e.atkCd <= 0) { e.atkCd = 1.2; e.windup = 0.45; }

  e.castCd -= dt * (enraged ? 1.45 : 1);
  if (e.castCd > 0 || e.windup > 0) return;
  const move = e.kit[e.kitI++ % e.kit.length];
  startCast(e, move, enraged);
}

function raiseShield(e) {
  e.shield = true; e.pylons = []; e.cast = null; e.charge = null;
  notify('SHIELD UP: DESTROY THE PYLONS', '#7cf4ff');
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI * 2 + Math.random() * 0.4;
    let x = e.x + Math.cos(a) * 80, y = e.y + Math.sin(a) * 80;
    if (isSolid(G.map, x, y)) { const p = randomOpenPoint(e.x, e.y, 50, 110); if (p) { x = p.x; y = p.y; } }
    const p = spawnEnemy('pylon', x, y, { alerted: true });
    p.maxHp = p.hp = e.maxHp * 0.05;
    e.pylons.push(p);
    G.fx.push({ k: 'bolt', x0: e.x, y0: e.y - 20, x1: x, y1: y - 10, t: 0.4, color: '#7cf4ff' });
  }
}

function bossRing(e, n, speed, off = 0, color) { for (let k = 0; k < n; k++) enemyShoot(e, k / n * Math.PI * 2 + off, speed, color); }

function startCast(e, move, enraged) {
  const pl = G.player;
  e.castCd = 2.4;
  floatText(e.x, e.y - e.hgt - 10, BOSS_MOVE_NAME[move], '#ffd0dc', true);
  const c = { move, t: 0, step: 0 };
  switch (move) {
    case 'slam': {
      const n = enraged ? 5 : 3;
      for (let k = 0; k < n; k++) {
        const lead = k === 0 ? 0 : 1;
        const tx = pl.x + (lead ? rnd(-50, 50) : 0), ty = pl.y + (lead ? rnd(-40, 40) : 0);
        G.hazards.push({ owner: 'e', x: tx, y: ty, r: 32, t: 1.0 + k * 0.18, max: 1.0 + k * 0.18, dmg: e.dmg * 1.5, src: e });
      }
      c.dur = 0.6; break;
    }
    case 'ring': c.dur = enraged ? 0.9 : 0.3; bossRing(e, enraged ? 20 : 14, 95, G.time); break;
    case 'spiral': c.dur = enraged ? 2.8 : 2.2; break;
    case 'charge': {
      const a = Math.atan2(pl.y - e.y, pl.x - e.x);
      c.a = a; c.dur = 0.65;
      G.hazards.push({ owner: 'tele', x: e.x, y: e.y, r: e.r + 6, t: 0.65, max: 0.65, follow: e, line: { a, len: 170 } });
      break;
    }
    case 'summon': {
      const z = G.zone;
      for (let k = 0; k < (enraged ? 5 : 3); k++) {
        const p = randomOpenPoint(e.x, e.y, 25, 60); if (!p) continue;
        const m = spawnEnemy(Math.random() < 0.5 ? pick(z.special) : pick(z.enemies), p.x, p.y, { alerted: true });
        m.xp *= 0.3; burst(m.x, m.y, '#c45cff', 10, 50);
      }
      c.dur = 0.5; break;
    }
    case 'laser': {
      const a = Math.atan2(pl.y - e.y, pl.x - e.x) - (enraged ? 1.2 : 0.9);
      G.hazards.push({ owner: 'beam', x: e.x, y: e.y - e.hgt * 0.45, a, va: enraged ? 0.95 : 0.75, len: 300, w: 7, warm: 0.8, t: 3.2, max: 3.2, follow: e, dmg: e.dmg * 0.55, tick: 0, src: e });
      if (enraged) G.hazards.push({ owner: 'beam', x: e.x, y: e.y - e.hgt * 0.45, a: a + Math.PI, va: 0.95, len: 300, w: 7, warm: 0.8, t: 3.2, max: 3.2, follow: e, dmg: e.dmg * 0.55, tick: 0, src: e });
      c.dur = 3.2; break;
    }
    case 'missiles': c.dur = 1.4; break;
    case 'puddles': {
      for (let k = 0; k < (enraged ? 6 : 4); k++) {
        const tx = pl.x + (k ? rnd(-70, 70) : 0), ty = pl.y + (k ? rnd(-50, 50) : 0);
        G.hazards.push({ owner: 'lob', x: tx, y: ty, r: 24, t: 0.9, max: 0.9, then: 'puddle', dmg: e.dmg * 0.3, src: e });
        G.fx.push({ k: 'lob', x0: e.x, y0: e.y - e.hgt * 0.6, x1: tx, y1: ty, t: 0.9, max: 0.9, color: '#b07aff' });
      }
      c.dur = 0.8; break;
    }
    case 'bubbles': c.dur = 1.2; break;
    case 'leap': {
      c.tx = pl.x; c.ty = pl.y; c.dur = 1.1; c.ox = e.x; c.oy = e.y;
      G.hazards.push({ owner: 'e', x: c.tx, y: c.ty, r: 44, t: 1.1, max: 1.1, dmg: e.dmg * 1.7, src: e });
      break;
    }
    case 'teleport': c.dur = 0.9; break;
    case 'gravity': {
      c.dur = 1.6;
      G.hazards.push({ owner: 'e', x: e.x, y: e.y, r: 74, t: 1.6, max: 1.6, dmg: e.dmg * 2, src: e, follow: e, pull: true });
      break;
    }
    case 'starfall': c.dur = 1.8; break;
  }
  e.cast = c;
}

function tickCast(e, dt, enraged) {
  const c = e.cast, pl = G.player;
  c.t += dt;
  switch (c.move) {
    case 'ring':
      if (enraged && c.step === 0 && c.t > 0.45) { c.step = 1; bossRing(e, 20, 95, G.time + 0.16); }
      break;
    case 'spiral':
      c.acc = (c.acc || 0) + dt;
      while (c.acc > 0.08) { c.acc -= 0.08; e.spA += 0.33; const arms = enraged ? 3 : 2; for (let k = 0; k < arms; k++) enemyShoot(e, e.spA + k / arms * Math.PI * 2, 100); }
      break;
    case 'charge':
      if (c.t >= c.dur) { e.charge = { t: 0.55, x: Math.cos(c.a), y: Math.sin(c.a), spd: 270, mult: 1.4 }; }
      break;
    case 'missiles':
      c.acc = (c.acc || 0) + dt;
      if (c.acc > 0.22 && c.step < (enraged ? 7 : 5)) {
        c.acc = 0; c.step++;
        const a = Math.atan2(pl.y - e.y, pl.x - e.x) + rnd(-1.6, 1.6);
        G.projs.push({ owner: 'e', x: e.x, y: e.y - e.hgt / 2, vx: Math.cos(a) * 85, vy: Math.sin(a) * 85, r: 3.5, life: 4.5, dmg: e.dmg * 0.9, color: '#ff4fd8', glow: true, home: 2.0, spd: 95, missile: true });
      }
      break;
    case 'bubbles':
      if (c.step < 3 && c.t > c.step * 0.4) {
        c.step++;
        const n = enraged ? 12 : 9, off = c.step * 0.35;
        for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + off; G.projs.push({ owner: 'e', x: e.x, y: e.y - e.hgt / 2, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55, r: 6, life: 6, dmg: e.dmg * 0.8, color: '#d09aff', glow: true, bubble: true }); }
      }
      break;
    case 'leap': {
      const k = Math.min(1, c.t / c.dur);
      e.jumpH = Math.sin(k * Math.PI) * 70;
      e.x = c.ox + (c.tx - c.ox) * k; e.y = c.oy + (c.ty - c.oy) * k;
      if (k >= 1) { e.jumpH = 0; if (isSolid(G.map, e.x, e.y)) { e.x = c.ox; e.y = c.oy; } bossRing(e, enraged ? 14 : 10, 80); }
      break;
    }
    case 'teleport':
      if (c.step === 0) { e.alpha = Math.max(0, 1 - c.t / 0.35); if (c.t > 0.35) { c.step = 1; const p = randomOpenPoint(pl.x, pl.y, 70, 120); if (p) { e.x = p.x; e.y = p.y; } } }
      else { e.alpha = Math.min(1, (c.t - 0.35) / 0.25); if (c.step === 1 && c.t > 0.6) { c.step = 2; bossRing(e, enraged ? 18 : 12, 105, G.time, '#b98cff'); ring(e.x, e.y, 50, '#b98cff', 0.5); } }
      break;
    case 'gravity': {
      // pull the player toward the core; dash out before the nova
      const dx = e.x - pl.x, dy = e.y - pl.y, dd = Math.hypot(dx, dy);
      if (dd > 8 && dd < 220 && pl.dashT <= 0) moveEnt(pl, dx / dd * 52 * dt, dy / dd * 52 * dt);
      if (Math.random() < 0.6) { const a = Math.random() * 7; G.fx.push({ k: 'p', x: e.x + Math.cos(a) * 90, y: e.y + Math.sin(a) * 60, vx: -Math.cos(a) * 110, vy: -Math.sin(a) * 70, t: 0.7, color: '#b98cff', g: 0 }); }
      break;
    }
    case 'starfall':
      c.acc = (c.acc || 0) + dt;
      if (c.acc > 0.16 && c.step < (enraged ? 12 : 8)) {
        c.acc = 0; c.step++;
        const tx = pl.x + rnd(-60, 60), ty = pl.y + rnd(-45, 45);
        G.hazards.push({ owner: 'e', x: tx, y: ty, r: 20, t: 0.8, max: 0.8, dmg: e.dmg * 1.1, src: e, star: true });
      }
      break;
  }
  if (c.t >= c.dur) { e.cast = null; e.alpha = 1; }
}

// Shared "move toward a direction" with a simple unstick: if blocked by cover,
// slide sideways for a moment.
function chase(e, mx, my, spd, dt) {
  const ox = e.x, oy = e.y;
  if (e.detT > 0) { e.detT -= dt; mx = e.dvx; my = e.dvy; }
  moveEnt(e, mx * spd, my * spd);
  if (spd > 0 && Math.hypot(e.x - ox, e.y - oy) < spd * 0.3) {
    e.stuckT = (e.stuckT || 0) + dt;
    if (e.stuckT > 0.3) { e.stuckT = 0; const s = Math.random() < 0.5 ? 1 : -1; e.dvx = -my * s; e.dvy = mx * s; e.detT = 0.6; }
  } else e.stuckT = 0;
}
