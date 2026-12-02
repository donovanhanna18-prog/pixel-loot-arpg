// 3x5 bitmap font, drawn pixel-by-pixel for a crisp 16-bit look.
const FONT = (() => {
  const g = {
    '0':'111101101101111','1':'010110010010111','2':'111001111100111','3':'111001111001111','4':'101101111001001',
    '5':'111100111001111','6':'111100111101111','7':'111001010010010','8':'111101111101111','9':'111101111001111',
    A:'010101111101101',B:'110101110101110',C:'011100100100011',D:'110101101101110',E:'111100110100111',
    F:'111100110100100',G:'011100101101011',H:'101101111101101',I:'111010010010111',J:'001001001101010',
    K:'101101110101101',L:'100100100100111',M:'101111111101101',N:'110101101101101',O:'010101101101010',
    P:'110101110100100',Q:'010101101110011',R:'110101110101101',S:'011100010001110',T:'111010010010010',
    U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010',
    Z:'111001010100111','!':'010010010000010','+':'000010111010000','-':'000000111000000','%':'101001010100101',
    '.':'000000000000010',':':'000010000010000','/':'001001010100100',' ':'000000000000000','x':'000101010101000',
    '?':'111001011000010','(':'010100100100010',')':'010001001001010',"'":'010010000000000',',':'000000000010100',
  };
  const out = {};
  for (const k in g) out[k] = g[k].split('').map(Number);
  return out;
})();

// Draw text at pixel position. scale = pixel size. Returns width.
var drawText = function (ctx, str, x, y, color = '#fff', scale = 1, shadow = '#000') {
  str = String(str).toUpperCase();
  x = Math.round(x); y = Math.round(y);
  const pass = (ox, oy, col) => {
    ctx.fillStyle = col;
    let cx = x + ox;
    for (const ch of str) {
      const gl = FONT[ch] || FONT['?'];
      for (let i = 0; i < 15; i++) if (gl[i]) ctx.fillRect(cx + (i % 3) * scale, y + oy + ((i / 3) | 0) * scale, scale, scale);
      cx += 4 * scale;
    }
  };
  if (shadow) { pass(scale, scale, shadow); }
  pass(0, 0, color);
  return str.length * 4 * scale;
}
var textWidth = function (str, scale = 1) { return String(str).length * 4 * scale - scale; };

// ---- Smooth rounded font (overrides the bitmap font for the HD look) ----
const UI_FONT = "'Fredoka', 'Baloo 2', 'Trebuchet MS', system-ui, sans-serif";
const _measure = document.createElement('canvas').getContext('2d');
function fontFor(scale) { return `600 ${Math.round(7 * scale + 2)}px ${UI_FONT}`; }
drawText = function (c, str, x, y, color = '#fff', scale = 1, shadow = '#000') {
  str = String(str);
  c.font = fontFor(scale); c.textBaseline = 'top'; c.textAlign = 'left';
  if (shadow) { c.fillStyle = shadow; c.fillText(str, x + 0.6 * scale, y + 0.8 * scale); }
  c.fillStyle = color; c.fillText(str, x, y);
  return c.measureText(str).width;
};
textWidth = function (str, scale = 1) { _measure.font = fontFor(scale); return _measure.measureText(String(str)).width; };
function drawTextO(c, str, x, y, color, scale = 1, outline = '#2a1848') {
  str = String(str);
  c.font = fontFor(scale); c.textBaseline = 'top'; c.textAlign = 'left';
  c.lineJoin = 'round'; c.lineWidth = 2.2 * Math.max(1, scale * 0.8); c.strokeStyle = outline;
  c.strokeText(str, x, y);
  c.fillStyle = color; c.fillText(str, x, y);
}
