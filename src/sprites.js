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
