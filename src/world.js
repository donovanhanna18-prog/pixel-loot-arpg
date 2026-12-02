// Bright, rounded "HD" environment renderer. Draws the map at 2x resolution with
// smooth vector shapes: soft pavers, bubbly foliage, glossy walls and props.
const WR = 2;            // map canvas resolution multiplier
const T2 = TILE * WR;    // 32px per tile on the map canvas

const WORLD_STYLE = {
  crypt: { floor: ['#e2d3bd', '#d6c5ad', '#eadcc6'], grout: '#b9a68e', ground: '#8fcf72',
    face: ['#b9acd6', '#8c7db4'], brick: '#a898c8', rim: '#d8cff0', top: ['#4f9f5c', '#5fb86a', '#78cc74'], dots: ['#ff9ec8', '#ffd6e8', '#ffb0d8'],
    props: ['flowers', 'flowers', 'rock', 'lantern', 'mushroom', 'grass', 'grass', 'stump'], particle: 'petal' },
  neon: { floor: ['#a9b2e6', '#9aa3dc', '#b6bef0'], grout: '#7d85c4', ground: null,
    face: ['#f2b3dc', '#c88ad8'], brick: '#e6a4d6', rim: '#ffe0f4', top: ['#5c5fa8', '#6a6eb8', '#7a7ec8'], dots: ['#7cf4ff', '#ffe07a'],
    props: ['planter', 'lamp', 'bench', 'cone', 'vending', 'planter'], particle: 'sparkle' },
  caves: { floor: ['#9ee0cf', '#8fd4c2', '#ace9da'], grout: '#6fb7a6', ground: '#6fd0a8',
    face: ['#7fb4d0', '#5a86ad'], brick: '#72a6c6', rim: '#b8e6f4', top: ['#2f8f78', '#3aa688', '#52bf9a'], dots: ['#c8fff0', '#ffe9a8'],
    props: ['crystal', 'mushroom', 'shell', 'rock', 'grass', 'crystal'], particle: 'bubble' },
  void: { floor: ['#e2e0f6', '#d6d3f0', '#ebe9fb'], grout: '#b6b0e2', ground: null,
    face: ['#c6bff0', '#9a90d8'], brick: '#b6aee8', rim: '#f2efff', top: ['#2c2460', '#342a70', '#3e3482'], dots: ['#ffffff', '#b8f4ff'],
    props: ['console', 'pod', 'crate', 'beacon', 'pod'], particle: 'mote' },
};
const PROP_LIGHT_HD = { lantern: '#ffc070', lamp: '#ff9ae0', vending: '#7cf4ff', crystal: '#8ff0ff', mushroom: '#b0ffd0', beacon: '#c8a8ff', console: '#7cf4ff' };

function rr(x, c, X, Y, w, h, r) { c.beginPath(); c.roundRect(X, Y, w, h, r); }

function renderMapHD(map) {
  const st = WORLD_STYLE[map.zone.id];
  const cv = document.createElement('canvas');
  cv.width = map.w * T2; cv.height = map.h * T2;
  const c = cv.getContext('2d');
  const R = mulberry(map.floor * 977 + 3);
  const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) ? 0 : map.t[ty * map.w + tx];
  const kind = (tx, ty) => {
    if (at(tx, ty) === 1) return 'floor';
    if (at(tx, ty + 1) === 1) return 'lo';
    if (at(tx, ty + 2) === 1 && at(tx, ty + 1) === 0) return 'hi';
    return 'top';
  };
  const pickc = a => a[(R() * a.length) | 0];

  // 1) backdrop (tops of walls): bubbly foliage / rooftops / space
  c.fillStyle = st.top[0]; c.fillRect(0, 0, cv.width, cv.height);
  if (map.zone.id === 'void') {
    for (let i = 0; i < map.w * map.h * 0.6; i++) { c.fillStyle = pickc(st.dots); c.globalAlpha = 0.3 + R() * 0.7; c.fillRect(R() * cv.width, R() * cv.height, 1 + (R() < 0.1), 1 + (R() < 0.1)); }
    c.globalAlpha = 1;
  }
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    if (kind(tx, ty) !== 'top') continue;
    const px = tx * T2, py = ty * T2;
    if (map.zone.id === 'void') continue;
    if (map.zone.id === 'neon') {
      c.fillStyle = pickc(st.top); rr(0, c, px + 1, py + 1, T2 - 2, T2 - 2, 5); c.fill();
      if (R() < 0.15) { c.fillStyle = '#4a4d90'; rr(0, c, px + 8, py + 8, 14, 10, 3); c.fill(); c.fillStyle = '#8a8ee0'; c.fillRect(px + 9, py + 9, 12, 2); }
      continue;
    }
    for (let k = 0; k < 3; k++) {
      const x = px + R() * T2, y = py + R() * T2, r = 9 + R() * 9;
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, st.top[2]); g.addColorStop(0.6, st.top[1]); g.addColorStop(1, st.top[0]);
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    if (R() < 0.3) for (let k = 0; k < 3; k++) { c.fillStyle = pickc(st.dots); c.beginPath(); c.arc(px + R() * T2, py + R() * T2, 1.5 + R() * 1.5, 0, 7); c.fill(); }
  }

  // 2) floors
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    if (at(tx, ty) !== 1) continue;
    const px = tx * T2, py = ty * T2;
    c.fillStyle = st.grout; c.fillRect(px, py, T2, T2);
    const split = map.zone.id === 'void' || map.zone.id === 'neon' ? 2 : (R() < 0.5 ? 1 : 2);
    const s = T2 / split;
    for (let j = 0; j < split; j++) for (let i = 0; i < split; i++) {
      const x = px + i * s + 1, y = py + j * s + 1, w = s - 2, h = s - 2;
      const base = pickc(st.floor);
      const g = c.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, shade(base, 0.12)); g.addColorStop(1, shade(base, -0.06));
      c.fillStyle = g; rr(0, c, x, y, w, h, split === 1 ? 6 : 4); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x + 3, y + 1, w - 6, 1.5);
    }
    if (map.zone.id === 'void' && R() < 0.12) { c.fillStyle = '#7cf4ff'; c.globalAlpha = 0.7; c.fillRect(px + 6, py + T2 / 2 - 1, T2 - 12, 2); c.globalAlpha = 1; }
    if (map.zone.id === 'neon' && R() < 0.08) { c.fillStyle = 'rgba(120,240,255,0.35)'; c.beginPath(); c.ellipse(px + 16, py + 18, 11, 5, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,150,230,0.5)'; c.fillRect(px + 10, py + 17, 5, 1); }
    // grass / moss creeping in near walls and at random
    const nearWall = !at(tx, ty - 1) || !at(tx - 1, ty) || !at(tx + 1, ty);
    if (st.ground && (nearWall ? R() < 0.7 : R() < 0.12)) {
      for (let k = 0; k < 5; k++) {
        const gx = px + R() * T2, gy = py + (nearWall && !at(tx, ty - 1) ? R() * 8 : R() * T2);
        c.fillStyle = shade(st.ground, (R() - 0.5) * 0.3); c.beginPath(); c.ellipse(gx, gy, 4 + R() * 4, 2.5 + R() * 2, 0, 0, 7); c.fill();
      }
    }
  }

  // 3) wall faces (two tiles tall, glossy gradient + rounded bricks + rim)
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const k = kind(tx, ty);
    if (k !== 'lo' && k !== 'hi') continue;
    const px = tx * T2, py = ty * T2;
    const g = c.createLinearGradient(0, py - (k === 'lo' ? T2 : 0), 0, py + T2);
    g.addColorStop(0, st.face[0]); g.addColorStop(1, st.face[1]);
    c.fillStyle = g; c.fillRect(px, py, T2, T2);
    if (map.zone.id === 'neon') {
      for (let wy = 0; wy < 2; wy++) for (let wx = 0; wx < 2; wx++) {
        const lit = R() < 0.6;
        c.fillStyle = lit ? pickc(['#fff3b0', '#9ff6ff', '#ffc6f0']) : '#7a66b0';
        rr(0, c, px + 4 + wx * 14, py + 5 + wy * 13, 10, 9, 3); c.fill();
        if (lit) { c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(px + 5 + wx * 14, py + 6 + wy * 13, 4, 2); }
      }
    } else if (map.zone.id === 'void') {
      c.fillStyle = 'rgba(255,255,255,0.25)'; rr(0, c, px + 3, py + 3, T2 - 6, T2 - 6, 6); c.fill();
      if (k === 'hi' && R() < 0.5) { c.fillStyle = '#1e1850'; rr(0, c, px + 6, py + 7, T2 - 12, 14, 5); c.fill(); for (let i = 0; i < 4; i++) { c.fillStyle = '#fff'; c.fillRect(px + 8 + R() * 16, py + 9 + R() * 10, 1, 1); } }
      if (k === 'lo') { c.fillStyle = '#7cf4ff'; c.fillRect(px, py + T2 - 6, T2, 2); }
    } else {
      for (let row = 0; row < 3; row++) {
        const off = (row + ty) % 2 ? T2 / 4 : 0;
        for (let b = -1; b < 2; b++) {
          const bx = px + off + b * T2 / 2 + 1, by = py + row * 11 + 1;
          c.fillStyle = shade(st.brick, (R() - 0.5) * 0.16);
          rr(0, c, bx, by, T2 / 2 - 2, 9, 4); c.save(); c.clip(new Path2D(`M${px} ${py}h${T2}v${T2}h${-T2}z`)); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(bx + 2, by + 1, T2 / 2 - 6, 1.5); c.restore();
        }
      }
    }
    // rim on the topmost face row
    if (k === 'hi' || (k === 'lo' && kind(tx, ty - 1) === 'top')) {
      c.fillStyle = st.rim; rr(0, c, px - 1, py - 3, T2 + 2, 7, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(px, py - 2, T2, 1.5);
      if (st.ground) for (let q = 0; q < 3; q++) {
        const x = px + 4 + q * 11 + R() * 4, r = 4 + R() * 3;
        c.fillStyle = pickc(st.top); c.beginPath(); c.arc(x, py - 2, r, 0, Math.PI * 2); c.fill();
        if (R() < 0.4) { c.fillStyle = pickc(st.top); c.beginPath(); c.ellipse(x, py + 4 + R() * 6, 2, 5, 0, 0, 7); c.fill(); }
        if (R() < 0.5) { c.fillStyle = pickc(st.dots); c.beginPath(); c.arc(x + 2, py - 4, 1.6, 0, 7); c.fill(); }
      }
    }
    if (k === 'lo') { c.fillStyle = 'rgba(40,20,80,0.25)'; c.fillRect(px, py + T2 - 4, T2, 4); }
  }

  // 4) soft ambient occlusion on floor edges
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    if (at(tx, ty) !== 1) continue;
    const px = tx * T2, py = ty * T2;
    if (!at(tx, ty - 1)) { const g = c.createLinearGradient(0, py, 0, py + 14); g.addColorStop(0, 'rgba(60,30,110,0.35)'); g.addColorStop(1, 'rgba(60,30,110,0)'); c.fillStyle = g; c.fillRect(px, py, T2, 14); }
    if (!at(tx - 1, ty)) { const g = c.createLinearGradient(px, 0, px + 8, 0); g.addColorStop(0, 'rgba(60,30,110,0.25)'); g.addColorStop(1, 'rgba(60,30,110,0)'); c.fillStyle = g; c.fillRect(px, py, 8, T2); }
    if (!at(tx + 1, ty)) { const g = c.createLinearGradient(px + T2, 0, px + T2 - 8, 0); g.addColorStop(0, 'rgba(60,30,110,0.25)'); g.addColorStop(1, 'rgba(60,30,110,0)'); c.fillStyle = g; c.fillRect(px + T2 - 8, py, 8, T2); }
  }

  // 5) props
  for (const pr of map.props) drawPropHD(c, pr.kind, pr.x * T2 + 16, pr.y * T2 + 24, R, st);
  return cv;
}

function blob(c, x, y, rx, ry, col, hl = true) {
  const g = c.createRadialGradient(x - rx * 0.35, y - ry * 0.45, Math.min(rx, ry) * 0.1, x, y, Math.max(rx, ry));
  g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.25));
  c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  if (hl) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(x - rx * 0.35, y - ry * 0.45, rx * 0.25, ry * 0.18, -0.4, 0, 7); c.fill(); }
}
function softShadow(c, x, y, w) { c.fillStyle = 'rgba(50,20,90,0.22)'; c.beginPath(); c.ellipse(x, y, w, w * 0.35, 0, 0, 7); c.fill(); }

function drawPropHD(c, kind, x, y, R, st) {
  switch (kind) {
    case 'flowers': for (let i = 0; i < 5; i++) { const fx = x + (R() - 0.5) * 20, fy = y + (R() - 0.5) * 10; c.strokeStyle = '#4f9f5c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(fx, fy + 6); c.lineTo(fx, fy); c.stroke(); const col = ['#ff8ec0', '#ffd34f', '#ffffff', '#b58cff'][(R() * 4) | 0]; for (let p = 0; p < 5; p++) { c.fillStyle = col; c.beginPath(); c.arc(fx + Math.cos(p * 1.26) * 2.5, fy + Math.sin(p * 1.26) * 2.5, 2, 0, 7); c.fill(); } c.fillStyle = '#ffe680'; c.beginPath(); c.arc(fx, fy, 1.4, 0, 7); c.fill(); } break;
    case 'grass': for (let i = 0; i < 7; i++) { const gx = x + (R() - 0.5) * 22; c.strokeStyle = shade(st.ground || '#6fd0a8', (R() - 0.5) * 0.3); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx, y + 4); c.quadraticCurveTo(gx + (R() - 0.5) * 6, y - 4, gx + (R() - 0.5) * 8, y - 8 - R() * 5); c.stroke(); } break;
    case 'rock': softShadow(c, x, y + 4, 11); blob(c, x - 3, y - 2, 9, 7, '#a9a4c4'); blob(c, x + 6, y + 1, 6, 5, '#9c96ba'); break;
    case 'stump': softShadow(c, x, y + 4, 10); c.fillStyle = '#9a6a48'; rr(0, c, x - 8, y - 8, 16, 12, 4); c.fill(); blob(c, x, y - 8, 8, 3.5, '#e0b888', false); c.strokeStyle = '#b88a60'; c.beginPath(); c.ellipse(x, y - 8, 4, 1.6, 0, 0, 7); c.stroke(); break;
    case 'lantern': softShadow(c, x, y + 4, 7); c.fillStyle = '#6a5a7a'; c.fillRect(x - 1.5, y - 18, 3, 20); rr(0, c, x - 6, y - 26, 12, 12, 4); c.fillStyle = '#ffd890'; c.fill(); c.fillStyle = '#6a5a7a'; c.fillRect(x - 7, y - 28, 14, 3); break;
    case 'mushroom': for (const [dx, s] of [[-6, 1], [5, 0.7], [0, 0.55]]) { c.fillStyle = '#f6f0e0'; rr(0, c, x + dx - 2 * s, y - 8 * s, 4 * s, 9 * s, 2); c.fill(); blob(c, x + dx, y - 9 * s, 8 * s, 5 * s, st.particle === 'bubble' ? '#6ff0c0' : '#ff7aa8'); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + dx + 2 * s, y - 11 * s, 1.4 * s, 0, 7); c.fill(); } break;
    case 'crystal': softShadow(c, x, y + 4, 10); for (const [dx, h, col] of [[-6, 14, '#9ff6ff'], [2, 22, '#b8a0ff'], [8, 12, '#9ff6ff']]) { c.fillStyle = col; c.beginPath(); c.moveTo(x + dx - 4, y + 2); c.lineTo(x + dx, y - h); c.lineTo(x + dx + 4, y + 2); c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.moveTo(x + dx - 1, y); c.lineTo(x + dx, y - h + 3); c.lineTo(x + dx + 1, y); c.fill(); } break;
    case 'shell': blob(c, x, y, 6, 4, '#ffc8b0'); c.strokeStyle = '#e09a88'; c.lineWidth = 1; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + i * 2.5, y - 3); c.stroke(); } break;
    case 'planter': softShadow(c, x, y + 4, 12); c.fillStyle = '#c8a0e0'; rr(0, c, x - 11, y - 6, 22, 10, 4); c.fill(); for (let i = 0; i < 4; i++) blob(c, x - 8 + i * 5.5, y - 9 - (i % 2) * 3, 6, 5.5, '#5fc07a'); break;
    case 'lamp': softShadow(c, x, y + 4, 6); c.fillStyle = '#5a5ea0'; c.fillRect(x - 1.5, y - 30, 3, 32); c.fillStyle = '#ffb0ea'; rr(0, c, x - 6, y - 34, 12, 6, 3); c.fill(); break;
    case 'bench': softShadow(c, x, y + 4, 14); c.fillStyle = '#e8a070'; rr(0, c, x - 13, y - 8, 26, 5, 2); c.fill(); rr(0, c, x - 13, y - 14, 26, 4, 2); c.fill(); c.fillStyle = '#5a5ea0'; c.fillRect(x - 11, y - 4, 2, 6); c.fillRect(x + 9, y - 4, 2, 6); break;
    case 'cone': softShadow(c, x, y + 4, 7); c.fillStyle = '#ff9a50'; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 6, y + 1); c.lineTo(x - 6, y + 1); c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 3.5, y - 7, 7, 2.5); break;
    case 'vending': softShadow(c, x, y + 4, 11); c.fillStyle = '#ff7ac8'; rr(0, c, x - 9, y - 26, 18, 28, 4); c.fill(); c.fillStyle = '#c8fbff'; rr(0, c, x - 6, y - 22, 9, 14, 2); c.fill(); for (let i = 0; i < 3; i++) { c.fillStyle = ['#ffe07a', '#7cf4ff', '#b8ff9a'][i]; c.fillRect(x - 5, y - 20 + i * 4, 7, 2); } break;
    case 'console': softShadow(c, x, y + 4, 11); c.fillStyle = '#b6aee8'; rr(0, c, x - 10, y - 14, 20, 16, 4); c.fill(); c.fillStyle = '#1e1850'; rr(0, c, x - 7, y - 11, 14, 8, 2); c.fill(); c.fillStyle = '#7cf4ff'; for (let i = 0; i < 4; i++) c.fillRect(x - 5 + i * 3, y - 9 + (i % 2) * 2, 2, 2); break;
    case 'pod': softShadow(c, x, y + 4, 9); c.fillStyle = '#d6d3f0'; rr(0, c, x - 8, y - 4, 16, 6, 3); c.fill(); blob(c, x, y - 10, 8, 8, '#b8f4ff'); blob(c, x - 2, y - 9, 4, 4, '#7fdc8a', false); break;
    case 'crate': softShadow(c, x, y + 4, 11); c.fillStyle = '#e0b070'; rr(0, c, x - 9, y - 14, 18, 16, 3); c.fill(); c.strokeStyle = '#b88a50'; c.lineWidth = 2; c.strokeRect(x - 7, y - 12, 14, 12); c.beginPath(); c.moveTo(x - 7, y - 12); c.lineTo(x + 7, y); c.stroke(); break;
    case 'beacon': softShadow(c, x, y + 4, 7); c.fillStyle = '#9a90d8'; rr(0, c, x - 5, y - 10, 10, 12, 3); c.fill(); blob(c, x, y - 13, 4, 4, '#d0b8ff'); break;
  }
}

// HD stairs: a glowing portal ring (drawn in-game, animated)
function drawPortal(ctx, x, y, t, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,20,80,0.35)'; ctx.beginPath(); ctx.ellipse(0, 2, 13, 5, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 12, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.8 - i * 0.2; ctx.beginPath(); ctx.ellipse(0, -i * 4 - ((t * 10) % 4), 12 - i * 2, 6 - i, 0, 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1;
  ctx.restore();
}
