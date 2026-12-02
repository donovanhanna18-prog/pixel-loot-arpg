// Procedural pixel-art sprites. Every sprite is defined as a small character map
// plus a palette, then baked into an offscreen canvas.

const TEMPLATES = {
  human: [[
    '................',
    '......oooo......',
    '.....ohhhho.....',
    '....ohhhhhho....',
    '....osesseso....',
    '....oossssoo....',
    '...occaaaacco...',
    '..ocaaabbaaaco..',
    '..osaaabbaaaso..',
    '..osaabbbbaaso..',
    '...oaaaddaaao...',
    '....ollllllo....',
    '....oll..llo....',
    '....off..ffo....',
    '....ooo..ooo....',
    '................'],[
    '................',
    '......oooo......',
    '.....ohhhho.....',
    '....ohhhhhho....',
    '....osesseso....',
    '....oossssoo....',
    '...occaaaacco...',
    '..ocaaabbaaaco..',
    '..osaaabbaaaso..',
    '..osaabbbbaaso..',
    '...oaaaddaaao...',
    '....ollllllo....',
    '...oll....llo...',
    '...off....ffo...',
    '...ooo....ooo...',
    '................']],
  robe: [[
    '................',
    '......oooo......',
    '.....ohhhho.....',
    '....ohhhhhho....',
    '....ohesseho....',
    '....ohssssho....',
    '...occaaaacco...',
    '..ocaaabbaaaco..',
    '..osaaabbaaaso..',
    '..osaabbbbaaso..',
    '...oaaaddaaao...',
    '...oaaabbaaao...',
    '...oaaabbaaao...',
    '..oaaabaabaaao..',
    '..oooooooooooo..',
    '................'],[
    '................',
    '......oooo......',
    '.....ohhhho.....',
    '....ohhhhhho....',
    '....ohesseho....',
    '....ohssssho....',
    '...occaaaacco...',
    '..ocaaabbaaaco..',
    '..osaaabbaaaso..',
    '..osaabbbbaaso..',
    '...oaaaddaaao...',
    '...oaaabbaaao...',
    '...oaaabbaaao...',
    '..oaabaaaabaao..',
    '..oooooooooooo..',
    '................']],
  slime: [[
    '................',
    '................',
    '................',
    '................',
    '......oooo......',
    '....oohhggoo....',
    '...ohhggggggo...',
    '..ohgggggggggo..',
    '..oggeggggeggo..',
    '.ogggeggggeggdo.',
    '.ogggggggggggdo.',
    '.oggggggggggddo.',
    '.odggggggggdddo.',
    '..odddddddddoo..',
    '...oooooooooo...',
    '................'],[
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....oooooo.....',
    '...oohhgggggoo..',
    '..ohggeggggegdo.',
    '.ogggeggggeggdo.',
    '.ogggggggggggdo.',
    '.oggggggggggddo.',
    'odggggggggggdddo',
    'oddddddddddddddo',
    '.oooooooooooooo.',
    '................']],
  bat: [[
    '................',
    '................',
    '................',
    'o..............o',
    'oo....o..o....oo',
    'ogo...oooo...ogo',
    'oggo.oggggo.oggo',
    'ogggogeggegogggo',
    'oggggggggggggggo',
    '.ogg.oggggo.ggo.',
    '..o...oggo...o..',
    '.......oo.......',
    '................',
    '................',
    '................',
    '................'],[
    '................',
    '................',
    '................',
    '................',
    '................',
    '......o..o......',
    '......oooo......',
    '..ooooggggoooo..',
    '.ogggggeegggggo.',
    'oggggggggggggggo',
    'ogo.ogggggo..ogo',
    'oo...oggo.....oo',
    'o.....oo.......o',
    '................',
    '................',
    '................']],
  drone: [[
    '................',
    '................',
    '..oooo....oooo..',
    '.occcco..occcco.',
    '..oooo....oooo..',
    '....o......o....',
    '....oooooooo....',
    '...oaaaaaaaao...',
    '..oaabbbbbbaao..',
    '..oabeeeeeebao..',
    '..oaabbbbbbaao..',
    '...oaaaaaaaao...',
    '....oobbbboo....',
    '.....o....o.....',
    '................',
    '................'],[
    '................',
    '................',
    '.oooooo..oooooo.',
    '..occo....occo..',
    '...oo......oo...',
    '....o......o....',
    '....oooooooo....',
    '...oaaaaaaaao...',
    '..oaabbbbbbaao..',
    '..oabeeeeeebao..',
    '..oaabbbbbbaao..',
    '...oaaaaaaaao...',
    '....oobbbboo....',
    '.....o....o.....',
    '................',
    '................']],
};

const ICONS = {
  staff: ['........oo..','.......oggo.','.......oggo.','......owoo..','.....owo....','....owo.....','...owo......','..owo.......','.owo........','owo.........','oo..........','............'],
  blade: ['..........oo','.........omo','........omo.','.......omo..','......omo...','.....omo....','..oooomo....','..odgdo.....','...owo......','..owo.......','.owo........','.oo.........'],
  helm:  ['............','...oooooo...','..ommmmmmo..','.ommmgmmmmo.','.ommmmmmmmo.','.ommdddddmo.','.omdo..odmo.','.omdo..odmo.','.omdo..odmo.','..oo....oo..','............','............'],
  chest: ['............','.oo......oo.','ommoooooommo','ommmmmmmmmmo','.oommgmmmoo.','..ommmmmmo..','..ommdmmmo..','..ommmmmmo..','..ommmmmmo..','..oddddddo..','...oooooo...','............'],
  gloves:['............','...o.o.o....','..omomomo...','..omomomo.o.','..ommmmmoomo','..ommmmmmmo.','..ommmmmmo..','..oddddddo..','..ogmmmmgo..','..oooooooo..','............','............'],
  boots: ['............','...ooooo....','...ommmo....','...ommmo....','...ommmo....','...ommmo....','...ommmooo..','...ommmmmmo.','..oddddddddo','..oooooooooo','............','............'],
  ring:  ['............','....oooo....','...oggggo...','....oooo....','...ommmmo...','..omo..omo..','..om....mo..','..om....mo..','..omo..omo..','...ommmmo...','....oooo....','............'],
  amulet:['..o......o..','..o......o..','...o....o...','...o....o...','....o..o....','.....oo.....','....oooo....','...omggmo...','...oggggo...','...omggmo...','....oooo....','............'],
  potion:['............','....oooo....','.....ww.....','....owwo....','...oggggo...','..oggwgggo..','..oggggggo..','..oggggggo..','...oggggo...','....oooo....','............','............'],
};

const spriteCache = new Map();

function bake(rows, pal, scale = 1, flash = false) {
  const h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = h * scale;
  const x = c.getContext('2d');
  for (let j = 0; j < h; j++) {
    const row = rows[j];
    for (let i = 0; i < w; i++) {
      const ch = row[i];
      if (!ch || ch === '.') continue;
      const col = flash ? (ch === 'o' ? '#ffffff' : '#ffffff') : (pal[ch] || '#f0f');
      if (!col || col === 'none') continue;
      x.fillStyle = col;
      x.fillRect(i * scale, j * scale, scale, scale);
    }
  }
  return c;
}

// Returns { frames:[canvas,canvas], flash:[canvas,canvas], w, h }
function getSprite(key, template, pal, scale = 1) {
  const id = key + '|' + scale;
  if (spriteCache.has(id)) return spriteCache.get(id);
  const t = TEMPLATES[template];
  const s = {
    frames: t.map(r => bake(r, pal, scale)),
    flash: t.map(r => bake(r, pal, scale, true)),
    w: 16 * scale, h: 16 * scale,
  };
  spriteCache.set(id, s);
  return s;
}

function getIcon(type, rarityColor, metal = '#b8bcc8') {
  const id = 'icon|' + type + '|' + rarityColor + '|' + metal;
  if (spriteCache.has(id)) return spriteCache.get(id);
  const pal = { o: '#0b0910', m: metal, d: shade(metal, -0.35), w: '#8a5a2b', g: rarityColor };
  const c = bake(ICONS[type], pal, 1);
  spriteCache.set(id, c);
  return c;
}

function shade(hex, amt) {
  let n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
}

// Seeded RNG so tiles look consistent.
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tile set for a zone: floor variants, wall top, wall face.
function makeTiles(zone) {
  const id = 'tiles|' + zone.id;
  if (spriteCache.has(id)) return spriteCache.get(id);
  const T = zone.tiles;
  const rnd = mulberry(zone.id.length * 977 + 13);
  const mk = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 16; fn(c.getContext('2d')); return c; };
  const px = (x, X, Y, col) => { x.fillStyle = col; x.fillRect(X, Y, 1, 1); };

  const floors = [];
  for (let v = 0; v < 4; v++) {
    floors.push(mk(x => {
      x.fillStyle = T.floor; x.fillRect(0, 0, 16, 16);
      for (let i = 0; i < 26; i++) px(x, (rnd() * 16) | 0, (rnd() * 16) | 0, rnd() < 0.5 ? T.floor2 : shade(T.floor, 0.08));
      if (T.style === 'stone') {
        x.fillStyle = T.floor2; x.fillRect(0, 15, 16, 1); x.fillRect(15, 0, 1, 16);
        x.fillRect(0, 7, 8, 1); x.fillRect(7, 0, 1, 7);
        if (v === 3) { for (let i = 0; i < 5; i++) px(x, 4 + i, 10 + (i % 2), T.detail); }
      } else if (T.style === 'grid') {
        x.fillStyle = T.floor2; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16);
        if (v === 1) { x.fillStyle = T.detail; x.fillRect(4, 8, 8, 1); }
        if (v === 2) { x.fillStyle = T.detail; x.fillRect(7, 3, 1, 3); x.fillRect(7, 10, 1, 3); }
      } else if (T.style === 'cave') {
        if (v >= 2) for (let i = 0; i < 6; i++) px(x, 3 + ((rnd() * 10) | 0), 3 + ((rnd() * 10) | 0), T.detail);
        if (v === 3) { x.fillStyle = T.floor2; x.fillRect(5, 6, 4, 3); }
      } else if (T.style === 'plate') {
        x.fillStyle = T.floor2; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16); x.fillRect(0, 8, 16, 1);
        px(x, 2, 2, T.detail); px(x, 13, 2, T.detail); px(x, 2, 10, T.detail); px(x, 13, 10, T.detail);
        if (v === 3) { x.fillStyle = T.detail; x.fillRect(5, 12, 6, 2); }
      }
    }));
  }
  const top = mk(x => {
    x.fillStyle = T.top; x.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 10; i++) px(x, (rnd() * 16) | 0, (rnd() * 16) | 0, shade(T.top, 0.12));
  });
  const faces = [];
  for (let v = 0; v < 3; v++) faces.push(mk(x => {
    x.fillStyle = T.wall; x.fillRect(0, 0, 16, 16);
    if (T.style === 'stone' || T.style === 'cave') {
      x.fillStyle = T.wall2;
      for (let r = 0; r < 4; r++) {
        x.fillRect(0, r * 4 + 3, 16, 1);
        const off = (r % 2) * 4;
        for (let k = 0; k < 3; k++) x.fillRect((off + k * 8) % 16, r * 4, 1, 3);
      }
      if (T.style === 'cave') for (let i = 0; i < 6; i++) px(x, (rnd() * 16) | 0, (rnd() * 16) | 0, T.detail);
      if (v === 2) { x.fillStyle = T.detail; x.fillRect(3, 9, 2, 4); x.fillRect(11, 5, 1, 3); }
    } else if (T.style === 'grid') {
      x.fillStyle = T.wall2; x.fillRect(0, 0, 16, 2);
      const winCols = [T.detail, '#ff4fd8', '#3a3f55', '#ffe066'];
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
        x.fillStyle = winCols[(rnd() * winCols.length) | 0];
        x.fillRect(2 + k * 5, 4 + r * 6, 3, 4);
      }
    } else {
      x.fillStyle = T.wall2; x.fillRect(0, 0, 16, 2); x.fillRect(0, 14, 16, 2);
      x.fillRect(5, 2, 1, 12); x.fillRect(10, 2, 1, 12);
      if (v === 1) { x.fillStyle = T.detail; x.fillRect(7, 6, 2, 4); }
      if (v === 2) { x.fillStyle = '#ff4b5c'; x.fillRect(12, 4, 2, 1); }
    }
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 15, 16, 1);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, 0, 16, 1);
  }));
  const stairs = mk(x => {
    x.fillStyle = '#05040a'; x.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 5; i++) { x.fillStyle = shade(T.floor, 0.25 - i * 0.12); x.fillRect(i, 2 + i * 3, 16 - i * 2, 2); }
    x.fillStyle = T.detail; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16); x.fillRect(15, 0, 1, 16);
  });
  const res = { floors, top, faces, stairs };
  spriteCache.set(id, res);
  return res;
}

// Draw a 1px pixel line (Bresenham) — used for weapons and lightning.
function pixLine(ctx, x0, y0, x1, y1, col) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  ctx.fillStyle = col;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, n = 0;
  while (n++ < 400) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// Pixel circle outline (for telegraphs / rings)
function pixCircle(ctx, cx, cy, r, col) {
  ctx.fillStyle = col;
  cx |= 0; cy |= 0; r |= 0;
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    ctx.fillRect(cx + x, cy + y, 1, 1); ctx.fillRect(cx + y, cy + x, 1, 1);
    ctx.fillRect(cx - y, cy + x, 1, 1); ctx.fillRect(cx - x, cy + y, 1, 1);
    ctx.fillRect(cx - x, cy - y, 1, 1); ctx.fillRect(cx - y, cy - x, 1, 1);
    ctx.fillRect(cx + y, cy - x, 1, 1); ctx.fillRect(cx + x, cy - y, 1, 1);
    y++;
    if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
  }
}
