// Detailed tiles and props per zone, painted with the PB painter.
function jitter(hex, amt, rnd) {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + (rnd() - 0.5) * amt * 40, s, l * (1 + (rnd() - 0.5) * amt));
}

function makeTiles(zone) {
  const id = 'tiles2|' + zone.id;
  if (spriteCache.has(id)) return spriteCache.get(id);
  const T = zone.tiles;
  const r = mulberry(zone.id.charCodeAt(0) * 131 + zone.id.length);
  const F = ramp(T.floor), Wl = ramp(T.wall), D = ramp(T.detail);
  const tile = fn => { const p = new PB(16, 16); fn(p); return p.canvas(); };
  const fillAll = (p, col) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, col); };
  const speck = (p, n, cols) => { for (let i = 0; i < n; i++) p.set((r() * 16) | 0, (r() * 16) | 0, cols[(r() * cols.length) | 0]); };
  // a bevelled block (stone, plate, brick)
  const block = (p, x0, y0, w, h, base, gapCol) => {
    const R = ramp(base);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      let c = R[2];
      if (y === y0 || x === x0) c = R[3];
      if (y === y0 + h - 1 || x === x0 + w - 1) c = R[1];
      if (y === y0 && x === x0) c = R[4];
      p.set(x, y, c);
    }
    if (gapCol) { for (let x = x0; x < x0 + w; x++) p.set(x, y0 + h, gapCol); for (let y = y0; y <= y0 + h; y++) p.set(x0 + w, y, gapCol); }
  };

  const floors = [], facesLo = [], facesHi = [];
  let top;
  if (T.style === 'stone') {
    for (let v = 0; v < 6; v++) floors.push(tile(p => {
      fillAll(p, F[0]);
      if (v === 5) block(p, 0, 0, 15, 15, jitter(T.floor, 0.12, r), F[0]);
      else for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) block(p, x, y, 7, 7, jitter(T.floor, 0.16, r), F[0]);
      speck(p, 10, [F[1], F[3]]);
      if (v === 1) { let x = 3, y = 2; for (let i = 0; i < 9; i++) { p.set(x, y, F[0]); x += r() < 0.5 ? 1 : 0; y++; } }
      if (v === 2) for (let i = 0; i < 7; i++) p.set(2 + ((r() * 5) | 0), 10 + ((r() * 4) | 0), i % 2 ? '#4f7a3a' : '#6f9a4a');
      if (v === 3) { p.ellipse(11, 11, 2.2, 1.4, T.floor, { flat: 1 }); p.set(10, 10, F[3]); }
    }));
    for (let v = 0; v < 3; v++) facesLo.push(tile(p => {
      fillAll(p, Wl[0]);
      for (let row = 0; row < 3; row++) { const off = row % 2 ? 4 : 0; for (let k = -1; k < 3; k++) block(p, off + k * 8, row * 5, 7, 4, jitter(T.wall, 0.18, r), Wl[0]); }
      for (let x = 0; x < 16; x++) { p.set(x, 15, Wl[0]); p.set(x, 14, Wl[1]); }
      if (v === 1) for (let i = 0; i < 6; i++) p.set(3 + i, 6 + (i % 2), '#4f7a3a');
      if (v === 2) { p.set(5, 3, Wl[0]); p.set(6, 4, Wl[0]); p.set(6, 5, Wl[0]); p.set(7, 6, Wl[0]); }
    }));
    for (let v = 0; v < 2; v++) facesHi.push(tile(p => {
      fillAll(p, Wl[0]);
      for (let row = 0; row < 3; row++) { const off = row % 2 ? 0 : 4; for (let k = -1; k < 3; k++) block(p, off + k * 8, 3 + row * 5, 7, 4, jitter(T.wall, 0.18, r), Wl[0]); }
      for (let x = 0; x < 16; x++) { p.set(x, 0, Wl[4]); p.set(x, 1, Wl[3]); p.set(x, 2, Wl[1]); }
      if (v === 1) for (let i = 0; i < 5; i++) p.set(9 + (i % 2), 3 + i, '#4f7a3a');
    }));
  } else if (T.style === 'grid') {
    for (let v = 0; v < 6; v++) floors.push(tile(p => {
      fillAll(p, F[2]);
      speck(p, 34, [F[1], F[3], F[1]]);
      if (v === 1) { for (let x = 3; x < 13; x++) { p.set(x, 7, '#e8d070'); p.set(x, 8, '#c8b050'); } }
      if (v === 2) { p.ellipse(8, 8, 5, 3.6, '#3a4058', { cap: 3 }); for (let x = 4; x < 13; x += 2) p.set(x, 8, '#22263a'); }
      if (v === 3) { p.ellipse(8, 9, 6, 3, '#151a2a', { flat: 2 }); p.set(5, 8, '#ff4fd8'); p.set(9, 9, '#35f0ff'); p.set(11, 10, '#ff4fd8'); p.set(7, 10, '#35f0ff'); }
      if (v === 4) { for (let x = 0; x < 16; x++) p.set(x, 0, F[3]); for (let y = 0; y < 16; y++) p.set(0, y, F[3]); }
    }));
    const win = () => [['#ffd27a', '#fff0b8'], ['#35f0ff', '#c8fbff'], ['#ff4fd8', '#ffc0f0'], ['#1a1d2e', '#2a2f48'], ['#1a1d2e', '#2a2f48']][(r() * 5) | 0];
    for (let v = 0; v < 3; v++) facesLo.push(tile(p => {
      fillAll(p, Wl[1]);
      block(p, 0, 0, 16, 16, T.wall);
      if (v === 0) { p.rect(2, 3, 12, 9, '#141828', { flat: 2 }); p.line(3, 10, 8, 4, '#2f3a58'); p.line(6, 11, 12, 4, '#2f3a58'); for (let x = 2; x < 14; x++) p.set(x, 2, v % 2 ? '#35f0ff' : '#ff4fd8'); }
      if (v === 1) { p.rect(5, 4, 6, 12, '#2a2236', { cap: 3 }); p.set(9, 10, '#ffd84a'); for (let x = 4; x < 12; x++) p.set(x, 3, '#35f0ff'); }
      if (v === 2) { p.rect(2, 4, 5, 6, '#141828', { flat: 2 }); p.rect(9, 4, 5, 6, '#141828', { flat: 2 }); for (let x = 1; x < 15; x++) p.set(x, 12, '#ff4fd8'); }
      for (let x = 0; x < 16; x++) p.set(x, 15, Wl[0]);
    }));
    for (let v = 0; v < 3; v++) facesHi.push(tile(p => {
      fillAll(p, Wl[1]);
      block(p, 0, 0, 16, 16, T.wall);
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) { const [a, b] = win(); p.rect(2 + k * 7, 4 + j * 6, 5, 4, a, { flat: 2 }); p.set(2 + k * 7, 4 + j * 6, b); p.set(3 + k * 7, 4 + j * 6, b); }
      for (let x = 0; x < 16; x++) { p.set(x, 0, Wl[4]); p.set(x, 1, Wl[3]); }
      if (v === 2) for (let y = 3; y < 15; y++) p.set(14, y, '#ff4fd8');
    }));
  } else if (T.style === 'cave') {
    for (let v = 0; v < 6; v++) floors.push(tile(p => {
      fillAll(p, F[2]);
      for (let i = 0; i < 5; i++) p.ellipse(r() * 16, r() * 16, 2 + r() * 3, 1.5 + r() * 2, jitter(T.floor, 0.2, r), { flat: r() < 0.5 ? 1 : 3 });
      speck(p, 14, [F[1], F[3]]);
      if (v === 1) for (let i = 0; i < 3; i++) p.ellipse(3 + r() * 10, 3 + r() * 10, 1.4, 1.1, '#6a7a70', { cap: 4 });
      if (v === 2) for (let i = 0; i < 10; i++) p.set(4 + ((r() * 8) | 0), 4 + ((r() * 8) | 0), r() < 0.5 ? '#3f9a5a' : '#5fc07a');
      if (v === 3) { p.ellipse(8, 9, 5, 2.6, '#1f5a6a', { flat: 2 }); p.set(6, 8, '#9af0ff'); p.set(9, 9, '#5fd0e0'); }
    }));
    const rocks = (p, y0, y1) => { for (let i = 0; i < 7; i++) p.ellipse(r() * 16, y0 + r() * (y1 - y0), 3 + r() * 3, 2.5 + r() * 2, jitter(T.wall, 0.2, r), { cap: 3 }); };
    for (let v = 0; v < 3; v++) facesLo.push(tile(p => { fillAll(p, Wl[1]); rocks(p, 2, 14); for (let x = 0; x < 16; x++) p.set(x, 15, Wl[0]); if (v === 2) { p.ellipse(10, 8, 1.6, 2.4, '#8fd0ff', { cap: 4 }); } }));
    for (let v = 0; v < 2; v++) facesHi.push(tile(p => {
      fillAll(p, Wl[1]); rocks(p, 3, 15);
      for (let x = 0; x < 16; x++) { p.set(x, 0, '#3f9a5a'); p.set(x, 1, r() < 0.6 ? '#2f7a4a' : Wl[3]); if (r() < 0.25) { p.set(x, 2, '#2f7a4a'); p.set(x, 3, '#2f7a4a'); } }
    }));
  } else {
    for (let v = 0; v < 6; v++) floors.push(tile(p => {
      fillAll(p, F[0]);
      for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) block(p, x, y, 7, 7, jitter(T.floor, 0.06, r), F[0]);
      for (const [x, y] of [[1, 1], [6, 1], [1, 6], [6, 6]]) { p.set(x, y, F[4]); p.set(x + 8, y + 8, F[4]); }
      if (v === 1) for (let x = 0; x < 16; x++) for (let y = 13; y < 16; y++) p.set(x, y, ((x + y) >> 1) % 2 ? '#ffcc33' : '#1a1a1a');
      if (v === 2) { for (let x = 2; x < 14; x++) { p.set(x, 7, D[3]); p.set(x, 8, D[4]); } }
      if (v === 3) for (let y = 2; y < 14; y += 2) for (let x = 2; x < 14; x++) p.set(x, y, F[0]);
    }));
    for (let v = 0; v < 3; v++) facesLo.push(tile(p => {
      fillAll(p, Wl[0]);
      block(p, 0, 0, 7, 15, T.wall, Wl[0]); block(p, 8, 0, 7, 15, T.wall, Wl[0]);
      p.rect(0, 9, 16, 3, '#5a6278', { vert: true, cap: 4 });
      if (v === 1) { p.set(3, 3, '#ff4b5c'); p.set(4, 3, '#ff4b5c'); }
      if (v === 2) { p.rect(9, 2, 5, 4, '#141828', { flat: 2 }); p.set(10, 3, '#35f0ff'); p.set(11, 4, '#35f0ff'); p.set(12, 3, '#35f0ff'); }
    }));
    for (let v = 0; v < 2; v++) facesHi.push(tile(p => {
      fillAll(p, Wl[0]);
      block(p, 0, 2, 16, 13, T.wall);
      for (let x = 0; x < 16; x++) { p.set(x, 0, Wl[4]); p.set(x, 1, Wl[3]); }
      for (let y = 5; y < 13; y += 2) for (let x = 3; x < 13; x++) p.set(x, y, Wl[0]);
      if (v === 1) { p.rect(4, 5, 8, 7, '#141828', { flat: 2 }); for (let x = 5; x < 11; x++) p.set(x, 8 + (x % 3 === 0 ? -1 : 0), D[4]); }
    }));
  }
  top = tile(p => {
    const R = ramp(T.top);
    fillAll(p, R[2]);
    speck(p, 12, [R[1], R[3]]);
  });
  const stairs = tile(p => {
    fillAll(p, '#05040a');
    for (let i = 0; i < 5; i++) for (let x = i; x < 16 - i; x++) { p.set(x, 2 + i * 3, ramp(T.floor)[Math.max(0, 3 - i)]); p.set(x, 3 + i * 3, ramp(T.floor)[Math.max(0, 2 - i)]); }
    for (let y = 0; y < 16; y++) { p.set(0, y, D[3]); p.set(15, y, D[3]); }
    for (let x = 0; x < 16; x++) p.set(x, 0, D[4]);
  });
  const res = { floors, facesLo, facesHi, top, stairs };
  spriteCache.set(id, res);
  return res;
}

// ---------- props ----------
const PROPS = {
  crypt: ['skull', 'bones', 'rubble', 'candles', 'urn', 'bones', 'rubble'],
  neon: ['cone', 'trash', 'crate', 'hydrant', 'barrel', 'trash'],
  caves: ['mushroom', 'crystal', 'rocks', 'fern', 'rocks', 'mushroom'],
  void: ['crate', 'barrel', 'floorlight', 'console', 'cables', 'crate'],
};
const PROP_LIGHT = { candles: '#ffb060', mushroom: '#7dffb0', crystal: '#8fd0ff', floorlight: '#b98cff', console: '#35f0ff', hydrant: null };

function makeProp(kind) {
  const id = 'prop|' + kind;
  if (spriteCache.has(id)) return spriteCache.get(id);
  const p = new PB(16, 16);
  switch (kind) {
    case 'skull': p.ellipse(8, 10, 3.6, 3.2, '#e8e2c8', { cap: 4 }); p.rect(6, 12, 4, 2, '#d8d2b8', { cap: 3 }); p.set(7, 10, '#140c18'); p.set(9, 10, '#140c18'); p.set(8, 13, '#140c18'); break;
    case 'bones': p.limb(3, 12, 12, 10, 1, '#e8e2c8', { cap: 4 }); p.limb(5, 9, 11, 13, 0.9, '#d8d2b8', { cap: 3 }); p.ellipse(3, 12, 1.5, 1.5, '#e8e2c8'); p.ellipse(12, 10, 1.5, 1.5, '#e8e2c8'); break;
    case 'rubble': for (let i = 0; i < 4; i++) p.ellipse(4 + i * 2.5, 11 + (i % 2), 2.2 - i * 0.2, 1.8, '#6a647a', { cap: 4 }); break;
    case 'candles': for (const [x, h] of [[5, 5], [8, 7], [11, 4]]) { p.rect(x - 1, 14 - h, 2, h, '#efe6d0', { cap: 3 }); p.set(x, 13 - h, '#ffe066'); p.set(x, 12 - h, '#ff9a3d'); } p.ellipse(8, 14, 5, 1.2, '#d8cfb0', { flat: 2 }); break;
    case 'urn': p.ellipse(8, 10, 3.6, 4, '#8a5a3a', { cap: 4 }); p.rect(6, 4, 4, 2, '#6a4028', { cap: 3 }); p.rect(5, 9, 6, 1, '#d0a040', { flat: 3 }); break;
    case 'cone': p.poly([[8, 4], [11, 13], [5, 13]], '#ff7a1f', { gradX: [3, 1] }); p.rect(6, 9, 4, 1, '#ffffff', { flat: 2 }); p.rect(4, 13, 8, 2, '#3a3a44', { flat: 2 }); break;
    case 'trash': p.ellipse(8, 11, 4.5, 3.8, '#2a2a36', { cap: 4 }); p.ellipse(11, 12, 3, 2.6, '#3a3a4a', { cap: 4 }); p.set(7, 7, '#5a5a6a'); break;
    case 'crate': p.rect(3, 5, 10, 9, '#8a6a3a', { cap: 3 }); p.line(3, 5, 12, 13, '#5a4020'); p.line(12, 5, 3, 13, '#5a4020'); p.rect(3, 5, 10, 1, '#b08850', { flat: 3 }); break;
    case 'hydrant': p.rect(6, 6, 4, 8, '#d0303a', { cap: 4 }); p.ellipse(8, 6, 2.4, 1.6, '#e04050', { cap: 4 }); p.rect(4, 8, 8, 2, '#b02030', { cap: 3 }); break;
    case 'barrel': p.rect(4, 4, 8, 10, '#3a6a8a', { cap: 4 }); p.rect(4, 6, 8, 1, '#22303a', { flat: 2 }); p.rect(4, 11, 8, 1, '#22303a', { flat: 2 }); p.ellipse(8, 4, 4, 1.2, '#4a7a9a', { flat: 3 }); break;
    case 'mushroom': for (const [x, y, s] of [[6, 10, 1], [10, 12, 0.7], [11, 8, 0.8]]) { p.rect(x - 0.6, y, 1.4, 3 * s + 1, '#d8e8d0', { flat: 3 }); p.ellipse(x, y, 3 * s, 1.8 * s, '#3fe08a', { cap: 4 }); } break;
    case 'crystal': p.poly([[8, 2], [11, 12], [5, 12]], '#8fd0ff', { gradX: [4, 1] }); p.poly([[4, 6], [6, 13], [2, 13]], '#b98cff', { gradX: [4, 1] }); p.poly([[12, 7], [14, 13], [10, 13]], '#8fd0ff', { gradX: [4, 2] }); break;
    case 'rocks': p.ellipse(6, 11, 3.5, 2.8, '#5a6a60', { cap: 4 }); p.ellipse(11, 12, 2.6, 2, '#4a5a50', { cap: 4 }); break;
    case 'fern': for (let k = -2; k <= 2; k++) p.limb(8, 14, 8 + k * 3, 6 + Math.abs(k), 0.8, '#3f9a5a', { cap: 4 }); break;
    case 'floorlight': p.rect(3, 9, 10, 4, '#2a2f3d', { cap: 3 }); p.rect(4, 10, 8, 2, '#b98cff', { flat: 4 }); break;
    case 'console': p.rect(3, 6, 10, 8, '#44506a', { cap: 3 }); p.rect(4, 7, 8, 4, '#141828', { flat: 2 }); p.set(5, 8, '#35f0ff'); p.set(6, 9, '#35f0ff'); p.set(8, 8, '#35f0ff'); p.set(10, 9, '#ff4b5c'); break;
    case 'cables': p.limb(1, 12, 6, 10, 0.8, '#2a2a3a', { cap: 3 }); p.limb(6, 10, 15, 13, 0.8, '#2a2a3a', { cap: 3 }); p.limb(2, 14, 14, 11, 0.7, '#ffb020', { cap: 3 }); break;
  }
  p.outline();
  const c = p.canvas();
  spriteCache.set(id, c);
  return c;
}

// Weapon sprites held by heroes (drawn rotated at the hand).
function makeWeapon(kind) {
  const id = 'weapon|' + kind;
  if (spriteCache.has(id)) return spriteCache.get(id);
  let p;
  if (kind === 'staff') {
    p = new PB(22, 9);
    p.rect(0, 3.5, 16, 2, '#7a4a2a', { cap: 3 });
    p.poly([[14, 1], [18, 4.5], [14, 8]], '#e6b84a', { gradX: [3, 1] });
    p.ellipse(18.5, 4.5, 2.8, 2.8, '#7dfcff', { cap: 4 });
  } else {
    p = new PB(24, 9);
    p.rect(0, 3, 5, 3, '#33333f', { cap: 3 });
    p.rect(4, 1, 2, 7, '#e0343f', { cap: 4 });
    p.poly([[6, 2.5], [21, 3], [23, 4.5], [21, 6], [6, 6.5]], '#dfe8f5', { grad: [4, 1] });
    p.rect(6, 6, 7, 2, '#3a3f55', { cap: 3 });
    p.set(13, 7, '#ffe066');
  }
  p.outline();
  const c = p.canvas();
  spriteCache.set(id, c);
  return c;
}
