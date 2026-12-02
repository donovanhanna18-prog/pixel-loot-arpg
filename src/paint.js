// Procedural "modern 16-bit" pixel painter: hue-shifted color ramps, shaded
// primitives lit from the top-left, colored outlines. Used to bake every
// character, enemy, prop and icon at load time.

const _rampCache = new Map();
function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const t = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
}
function hueToward(h, target, amt) {
  let d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), amt);
}
// 5-step ramp: [deep shadow, shadow, base, light, highlight]
function ramp(hex) {
  if (_rampCache.has(hex)) return _rampCache.get(hex);
  const [h, s, l] = hexToHsl(hex);
  const sat = s < 0.08 ? s : s;
  const out = [
    hslToHex(hueToward(h, 245, sat < 0.08 ? 0 : 22), Math.min(1, sat + 0.08), l * 0.48),
    hslToHex(hueToward(h, 245, sat < 0.08 ? 0 : 11), Math.min(1, sat + 0.04), l * 0.72),
    hex,
    hslToHex(hueToward(h, 55, sat < 0.08 ? 0 : 9), sat * 0.95, l + (1 - l) * 0.24),
    hslToHex(hueToward(h, 55, sat < 0.08 ? 0 : 16), sat * 0.8, l + (1 - l) * 0.5),
  ];
  _rampCache.set(hex, out);
  return out;
}
function outlineOf(hex) { const [h, s, l] = hexToHsl(hex); return hslToHex(hueToward(h, 260, 25), Math.min(1, s * 0.8 + 0.15), Math.min(0.3, l * 0.45)); }

const LIGHT = (() => { const v = [-0.55, -0.7, 0.55]; const m = Math.hypot(...v); return v.map(x => x / m); })();
function shadeIdx(nx, ny, nz, cap = 3, dim = 0) {
  const d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
  let i = d > 0.86 ? 4 : d > 0.55 ? 3 : d > 0.18 ? 2 : d > -0.22 ? 1 : 0;
  return Math.max(0, Math.min(cap, i) - dim);
}

class PB {
  constructor(w, h) { this.w = Math.ceil(w); this.h = Math.ceil(h); this.c = new Array(this.w * this.h).fill(null); this.meta = {}; }
  set(x, y, col) { x = Math.floor(x); y = Math.floor(y); if (!col || x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.c[y * this.w + x] = col; }
  get(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null; return this.c[y * this.w + x]; }
  ellipse(cx, cy, rx, ry, col, o = {}) {
    const R = typeof col === 'string' ? ramp(col) : col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      if (o.clip && !o.clip(x, y)) continue;
      if (o.flat !== undefined) { this.set(x, y, R[o.flat]); continue; }
      this.set(x, y, R[shadeIdx(nx, ny, Math.sqrt(1 - d2), o.cap ?? 3, o.dim || 0)]);
    }
  }
  rect(x0, y0, w, h, col, o = {}) {
    const R = typeof col === 'string' ? ramp(col) : col;
    for (let y = Math.floor(y0); y < Math.ceil(y0 + h); y++) for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x++) {
      if (o.clip && !o.clip(x, y)) continue;
      if (o.flat !== undefined) { this.set(x, y, R[o.flat]); continue; }
      const nx = ((x + 0.5 - x0) / w) * 2 - 1, ny = o.vert ? ((y + 0.5 - y0) / h) * 2 - 1 : ((y + 0.5 - y0) / h - 0.5) * 0.8;
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx * 0.85 - ny * ny * 0.4));
      this.set(x, y, R[shadeIdx(nx * 0.9, ny, nz, o.cap ?? 3, o.dim || 0)]);
    }
  }
  limb(x0, y0, x1, y1, r, col, o = {}) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let i = 0; i <= n; i++) { const k = i / n; this.ellipse(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r, r, col, o); }
  }
  poly(pts, col, o = {}) {
    const R = typeof col === 'string' ? ramp(col) : col;
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (const [x, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const yy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + (yy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
        if (o.clip && !o.clip(x, y)) continue;
        let idx = o.flat ?? 2;
        if (o.grad) { const t = (y - minY) / Math.max(1, maxY - minY); idx = Math.max(0, Math.min(4, Math.round(o.grad[0] + (o.grad[1] - o.grad[0]) * t))); }
        if (o.gradX) { const t = (x - minX) / Math.max(1, maxX - minX); idx = Math.max(0, Math.min(4, Math.round(o.gradX[0] + (o.gradX[1] - o.gradX[0]) * t))); }
        this.set(x, y, R[idx]);
      }
    }
  }
  line(x0, y0, x1, y1, color) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, color);
  }
  // Bevel shading for flat-filled art: lighten top/left edges, darken bottom/right.
  bevel() {
    const src = this.c.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = src[y * this.w + x]; if (!c) continue;
      const up = y > 0 ? src[(y - 1) * this.w + x] : null, lf = x > 0 ? src[y * this.w + x - 1] : null;
      const dn = y < this.h - 1 ? src[(y + 1) * this.w + x] : null, rt = x < this.w - 1 ? src[y * this.w + x + 1] : null;
      if (!up || !lf) this.c[y * this.w + x] = ramp(c)[3];
      else if (!dn || !rt) this.c[y * this.w + x] = ramp(c)[1];
    }
  }
  outline(color) {
    const src = this.c.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y * this.w + x]) continue;
      let n = null;
      if (y > 0 && src[(y - 1) * this.w + x]) n = src[(y - 1) * this.w + x];
      else if (y < this.h - 1 && src[(y + 1) * this.w + x]) n = src[(y + 1) * this.w + x];
      else if (x > 0 && src[y * this.w + x - 1]) n = src[y * this.w + x - 1];
      else if (x < this.w - 1 && src[y * this.w + x + 1]) n = src[y * this.w + x + 1];
      if (n) this.c[y * this.w + x] = color || outlineOf(n);
    }
  }
  canvas(flash = false) {
    const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
    const x = cv.getContext('2d');
    const img = x.createImageData(this.w, this.h);
    for (let i = 0; i < this.c.length; i++) {
      const c = this.c[i]; if (!c) continue;
      const n = flash ? 0xffffff : parseInt(c.slice(1, 7), 16);
      img.data[i * 4] = (n >> 16) & 255; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return cv;
  }
}

// ---------------- characters ----------------
// spec: { skin, hair, eye, outfit, outfit2, trim, pants, boots, hairStyle, extras:[], body, S }
function paintChibi(spec, pose) {
  const S = spec.S || 1;
  const W = 34 * S, H = 40 * S;
  const p = new PB(W, H);
  const g = p.h - 2;
  const cx = Math.floor(p.w / 2);
  const ex = new Set(spec.extras || []);
  const bulky = spec.body === 'bulky';
  const walk = pose.walk ?? -1;
  const legSwing = walk >= 0 ? [0, 2.2, 0, -2.2][walk] * S : 0;
  const bob = walk >= 0 ? [0, -1, 0, -1][walk] * S : (pose.idle ? 1 * S : 0);
  const armSwing = -legSwing;
  const hipY = g - 9 * S;
  const tY = g - 17.5 * S + bob;
  const bw = (bulky ? 14 : 9.5) * S;
  const shoulderY = tY + 2 * S;
  const headK = bulky ? 0.82 : 1;
  const hcX = cx + 0.5 * S, hcY = tY - 6.9 * S * headK;
  const rx = 9 * S * headK, ry = 8.3 * S * headK;
  const skin = ramp(spec.skin), hair = ramp(spec.hair || spec.outfit), out = ramp(spec.outfit), out2 = ramp(spec.outfit2 || spec.outfit);
  const trim = ramp(spec.trim || '#d0a040'), pants = ramp(spec.pants || spec.outfit2 || spec.outfit), boots = ramp(spec.boots || '#4a3020');

  // back hair / hood tail
  if (spec.hairStyle === 'long') p.ellipse(hcX - 3 * S, hcY + 4 * S, 5.2 * S, 7.5 * S, hair, { dim: 1 });
  if (spec.hairStyle === 'spiky') {
    for (let k = 0; k < 3; k++) p.poly([[hcX - 4 * S, hcY - 5 * S + k * 3 * S], [hcX - 13 * S + k * S, hcY - 6 * S + k * 4.5 * S], [hcX - 3 * S, hcY - 1 * S + k * 3 * S]], hair, { gradX: [1, 2] });
  }
  if (spec.hairStyle === 'ponytail') p.limb(hcX - 6 * S, hcY - 2 * S, hcX - 11 * S, hcY + 6 * S + bob, 2.2 * S, hair, { dim: 1 });
  // cape
  if (ex.has('cape')) {
    const sway = walk >= 0 ? [0, 1, 0, -1][walk] * S : 0;
    p.poly([[cx - bw / 2 + 1 * S, shoulderY - 1 * S], [cx + bw / 2 - 2 * S, shoulderY - 1 * S], [cx + 1 * S, g - 1.5 * S], [cx - bw / 2 - 5 * S - sway, g - 2.5 * S]], out2, { grad: [1, 0] });
  }
  // back arm
  const bax = cx - bw / 2 + 1 * S, bhx = bax - 0.5 * S + armSwing * 0.7, bhy = shoulderY + 6.5 * S;
  p.limb(bax, shoulderY, bhx, bhy, 1.7 * S, out, { dim: 1 });
  p.ellipse(bhx, bhy + 0.5 * S, 1.7 * S, 1.7 * S, spec.glove ? ramp(spec.glove) : skin, { dim: 1 });
  // legs / robe
  if (ex.has('robe')) {
    p.poly([[cx - bw / 2, hipY - 1 * S], [cx + bw / 2, hipY - 1 * S], [cx + bw / 2 + 2.5 * S + legSwing * 0.3, g], [cx - bw / 2 - 2.5 * S + legSwing * 0.3, g]], out, { gradX: [3, 1] });
    p.rect(cx - bw / 2 - 2.5 * S, g - 1.6 * S, bw + 5 * S, 1.6 * S, trim, { flat: 2 });
    p.ellipse(cx + 3 * S + legSwing * 0.5, g - 0.5 * S, 2.2 * S, 1.3 * S, boots);
  } else {
    const blx = cx - 2.2 * S * (bulky ? 1.6 : 1) - legSwing, flx = cx + 2 * S * (bulky ? 1.6 : 1) + legSwing;
    const lr = (bulky ? 2.6 : 1.9) * S;
    p.limb(blx, hipY, blx - legSwing * 0.2, g - 2 * S - (legSwing < 0 ? 1 : 0), lr, pants, { dim: 1 });
    p.ellipse(blx + 1 * S, g - 1.2 * S - (legSwing < 0 ? 1 : 0), 2.6 * S, 1.8 * S, boots, { dim: 1 });
    p.limb(flx, hipY, flx + legSwing * 0.2, g - 2 * S - (legSwing > 0 ? 1 : 0), lr, pants);
    p.ellipse(flx + 1 * S, g - 1.2 * S - (legSwing > 0 ? 1 : 0), 2.6 * S, 1.8 * S, boots);
  }
  // torso
  p.rect(cx - bw / 2, tY, bw, hipY - tY + 2 * S, out);
  if (ex.has('coat')) { p.rect(cx - bw / 2, tY + 1 * S, 2.5 * S, hipY - tY + 3 * S, out2, { dim: 0 }); p.rect(cx + bw / 2 - 2.5 * S, tY + 1 * S, 2.5 * S, hipY - tY + 3 * S, out2); }
  p.rect(cx - 1 * S, tY + 1 * S, 2.5 * S, hipY - tY - 1 * S, out2, { cap: 3 });
  p.rect(cx - bw / 2, hipY - 1 * S, bw, 2 * S, trim, { cap: 3 });
  p.set(cx + 0.5 * S, hipY - 0.5 * S, trim[4]);
  if (ex.has('ribs')) for (let k = 0; k < 3; k++) p.rect(cx - bw / 2 + 1.5 * S, tY + 2 * S + k * 2 * S, bw - 3 * S, 1, ramp(spec.skin)[3], { flat: 0 });
  if (ex.has('emblem')) { p.ellipse(cx + 1.5 * S, tY + 3.5 * S, 1.5 * S, 1.5 * S, spec.glow || trim[3], { cap: 4 }); }
  if (ex.has('pauldrons')) { p.ellipse(cx - bw / 2 + 0.5 * S, shoulderY - 0.5 * S, 3 * S, 2.4 * S, trim, { cap: 4 }); p.ellipse(cx + bw / 2 - 0.5 * S, shoulderY - 0.5 * S, 3 * S, 2.4 * S, trim, { cap: 4 }); }
  if (ex.has('scarf')) {
    p.ellipse(cx, tY + 0.3 * S, bw / 2 + 1 * S, 1.9 * S, trim);
    const sway = walk >= 0 ? [0, 1, 0, -1][walk] * S : 0;
    p.limb(cx - 3 * S, tY + 1 * S, cx - 9 * S - sway, tY + 5 * S + Math.abs(sway), 1.2 * S, trim, { dim: 1 });
  }
  // head
  const hs = spec.hairStyle;
  if (hs === 'hood') {
    p.ellipse(hcX - 0.5 * S, hcY - 0.3 * S, rx + 1.4 * S, ry + 1.2 * S, hair);
    p.poly([[hcX - rx, hcY - 2 * S], [hcX - rx - 5 * S, hcY + 4 * S], [hcX - rx + 2 * S, hcY + 3 * S]], hair, { flat: 1 });
    const inF = (x, y) => ((x + 0.5 - (hcX + 2 * S)) / (5.4 * S)) ** 2 + ((y + 0.5 - (hcY + 1.6 * S)) / (5 * S)) ** 2 <= 1;
    p.ellipse(hcX, hcY, rx, ry, skin, { clip: inF });
    p.ellipse(hcX + 2.4 * S, hcY + 1.4 * S, 4.4 * S, 4 * S, skin, { clip: inF, flat: 2 });
    p.ellipse(hcX + 2 * S, hcY - 2.6 * S, 5.6 * S, 1.6 * S, hair, { clip: inF, flat: 0 });
  } else {
    p.ellipse(hcX, hcY, rx, ry, hs === 'skull' ? ramp(spec.skin) : skin, { cap: 3 });
    if (hs !== 'skull') p.ellipse(hcX + 2.2 * S, hcY + 1 * S, rx * 0.62, ry * 0.62, skin, { flat: 2 });
    if (hs !== 'skull' && hs !== 'bald') {
      const capClip = hs === 'helmet' ? (x, y) => !(y > hcY - 1.2 * S && x > hcX - 3.6 * S) : (x, y) => !(y > hcY - 1.8 * S && x > hcX - 4.6 * S);
      p.ellipse(hcX - 0.4 * S, hcY - 1.3 * S, rx + 0.7 * S, ry * 0.9, hair, { clip: capClip, cap: hs === 'helmet' ? 4 : 3 });
      if (hs !== 'helmet') {
        for (let k = 0; k < 4; k++) {
          const bx = hcX - 3.2 * S + k * 2.5 * S;
          p.poly([[bx - 1.6 * S, hcY - 2.6 * S], [bx + 1.6 * S, hcY - 2.6 * S], [bx + 0.6 * S, hcY + (k % 2 ? 0.2 : 1.4) * S]], hair, { grad: [3, 1] });
        }
        p.limb(hcX + rx - 1.2 * S, hcY - 1 * S, hcX + rx - 1.6 * S, hcY + 3.5 * S, 1.1 * S, hair, { dim: 1 });
        if (hs === 'spiky') for (let k = 0; k < 3; k++) p.poly([[hcX - 4 * S + k * 3 * S, hcY - ry + 1 * S], [hcX - 1 * S + k * 3 * S, hcY - ry + 1 * S], [hcX - 3 * S + k * 3.6 * S, hcY - ry - 3 * S]], hair, { grad: [3, 2] });
        if (hs === 'mohawk') for (let k = 0; k < 4; k++) p.poly([[hcX - 5 * S + k * 2.5 * S, hcY - ry + 1.5 * S], [hcX - 3 * S + k * 2.5 * S, hcY - ry + 1.5 * S], [hcX - 4.5 * S + k * 2.6 * S, hcY - ry - 3.5 * S]], spec.trim, { grad: [3, 1] });
      }
    }
  }
  // face
  const visor = ex.has('visor');
  if (hs === 'skull') {
    for (const ox of [1, 4.5]) { p.ellipse(hcX + ox * S, hcY + 1 * S, 1.4 * S, 1.6 * S, '#140c18', { flat: 2 }); p.set(hcX + ox * S, hcY + 1 * S, spec.eye); }
    for (let k = 0; k < 4; k++) p.set(hcX + (1 + k * 1.2) * S, hcY + 4.5 * S, k % 2 ? '#140c18' : ramp(spec.skin)[4]);
  } else if (!visor) {
    const eyeH = Math.max(2, Math.round(2.8 * S)), eyeW = Math.max(2, Math.round(1.7 * S));
    const E = ramp(spec.eye);
    for (const [ox, w] of [[0.6, eyeW - (S > 1 ? 1 : 0)], [4.4, eyeW]]) {
      const x0 = Math.round(hcX + ox * S), y0 = Math.round(hcY + 0.2 * S);
      for (let yy = 0; yy < eyeH; yy++) for (let xx = 0; xx < w; xx++) p.set(x0 + xx, y0 + yy, yy === 0 ? '#1a1020' : (yy >= eyeH - 1 ? E[3] : E[1]));
      p.set(x0, y0 + 1, '#ffffff');
    }
    p.set(hcX + 3 * S, hcY + 4.4 * S, skin[0]);
    const blush = hslToHex(350, 0.7, 0.72);
    p.set(hcX + 6.2 * S, hcY + 3.2 * S, blush); p.set(hcX - 0.6 * S, hcY + 3.2 * S, blush);
  }
  if (visor) {
    const V = ramp(spec.glow || '#35f0ff');
    p.rect(hcX - 1 * S, hcY - 0.2 * S, rx + 1.2 * S, 2.6 * S, V, { flat: 3, clip: (x, y) => ((x + 0.5 - hcX) / (rx + 0.5)) ** 2 + ((y + 0.5 - hcY) / (ry + 0.5)) ** 2 <= 1 });
    p.rect(hcX + 1 * S, hcY + 0.2 * S, 4 * S, 1, V, { flat: 4 });
  }
  if (ex.has('horns')) for (const sx of [-1, 1]) p.poly([[hcX + sx * 3 * S - 1.5 * S, hcY - ry + 2 * S], [hcX + sx * 3 * S + 1.5 * S, hcY - ry + 2 * S], [hcX + sx * 6 * S, hcY - ry - 4 * S]], spec.hornColor || '#e8e0c8', { grad: [3, 1] });
  if (ex.has('crown')) {
    p.rect(hcX - 4 * S, hcY - ry - 0.5 * S, 8 * S, 2 * S, '#ffd84a', { cap: 4 });
    for (let k = 0; k < 3; k++) p.poly([[hcX - 4 * S + k * 3 * S, hcY - ry - 0.5 * S], [hcX - 2 * S + k * 3 * S, hcY - ry - 0.5 * S], [hcX - 3 * S + k * 3 * S, hcY - ry - 3.5 * S]], '#ffd84a', { flat: 3 });
    p.set(hcX, hcY - ry + 0.5 * S, '#ff3d6e');
  }
  if (ex.has('antenna')) { p.line(hcX - 3 * S, hcY - ry + 1 * S, hcX - 5 * S, hcY - ry - 4 * S, ramp(spec.hair)[1]); p.ellipse(hcX - 5 * S, hcY - ry - 4.5 * S, 1.2 * S, 1.2 * S, spec.glow || '#ff3d6e', { cap: 4 }); }
  // front arm
  const fax = cx + bw / 2 - 1 * S;
  let fhx, fhy;
  if (pose.atk) { fhx = fax + 6 * S; fhy = shoulderY + 1.5 * S; }
  else { fhx = fax + 0.6 * S - armSwing * 0.7; fhy = shoulderY + 6.5 * S; }
  p.limb(fax, shoulderY, fhx, fhy, 1.8 * S, out);
  if (ex.has('pauldrons')) p.ellipse(fax, shoulderY - 0.5 * S, 3 * S, 2.4 * S, trim, { cap: 4 });
  p.ellipse(fhx, fhy, 1.8 * S, 1.8 * S, spec.glove ? ramp(spec.glove) : skin);
  p.outline();
  p.meta = { hand: [fhx, fhy], head: [hcX, hcY], feet: g };
  return p;
}

function paintSlime(spec, f) {
  const S = spec.S || 1;
  const p = new PB(26 * S, 22 * S);
  const g = p.h - 2, cx = p.w / 2;
  const rx = (9.5 + (f ? 1.2 : 0)) * S, ry = (8 - (f ? 1.2 : 0)) * S;
  const cy = g - ry;
  p.ellipse(cx, cy, rx, ry, spec.body, { cap: 3 });
  p.ellipse(cx - 1 * S, cy + 2 * S, rx * 0.6, ry * 0.45, spec.body, { flat: 3 });
  p.ellipse(cx - 1.5 * S, cy + 1.5 * S, rx * 0.35, ry * 0.25, spec.body, { flat: 4 });
  for (let k = 0; k < 3; k++) p.ellipse(cx - 5 * S + k * 5 * S, g - 0.5 * S, 1.4 * S, 1.2 * S, spec.body, { dim: 2 });
  p.ellipse(cx - rx * 0.45, cy - ry * 0.45, 2 * S, 1.4 * S, '#ffffff', { flat: 2 });
  p.set(cx - rx * 0.2, cy - ry * 0.6, '#ffffff');
  for (const ox of [1.5, 5.5]) {
    p.ellipse(cx + ox * S, cy + 0.5 * S, 1.4 * S, 2 * S, '#140c18', { flat: 2 });
    p.set(cx + ox * S - 0.5 * S, cy - 0.5 * S, '#ffffff');
  }
  p.set(cx + 3.5 * S, cy + 3 * S, ramp(spec.body)[0]);
  if (spec.crown) {
    p.rect(cx - 4 * S, cy - ry - 1 * S, 8 * S, 2 * S, '#ffd84a', { cap: 4 });
    for (let k = 0; k < 3; k++) p.poly([[cx - 4 * S + k * 3 * S, cy - ry - 1 * S], [cx - 2 * S + k * 3 * S, cy - ry - 1 * S], [cx - 3 * S + k * 3 * S, cy - ry - 4 * S]], '#ffd84a', { flat: 3 });
  }
  p.outline();
  return p;
}

function paintBat(spec, f) {
  const S = spec.S || 1;
  const p = new PB(32 * S, 22 * S);
  const cx = p.w / 2, cy = p.h / 2 + 1 * S;
  const W = ramp(spec.wing || spec.body);
  for (const sx of [-1, 1]) {
    const pts = f === 0
      ? [[cx + sx * 3 * S, cy - 2 * S], [cx + sx * 15 * S, cy - 8 * S], [cx + sx * 13 * S, cy + 1 * S], [cx + sx * 9 * S, cy - 1 * S], [cx + sx * 7 * S, cy + 3 * S], [cx + sx * 3 * S, cy + 2 * S]]
      : [[cx + sx * 3 * S, cy - 1 * S], [cx + sx * 15 * S, cy + 5 * S], [cx + sx * 11 * S, cy + 7 * S], [cx + sx * 8 * S, cy + 4 * S], [cx + sx * 6 * S, cy + 7 * S], [cx + sx * 3 * S, cy + 3 * S]];
    p.poly(pts, W, { grad: [2, 0] });
    p.line(cx + sx * 3 * S, cy - 1 * S, pts[1][0], pts[1][1], W[3]);
  }
  p.ellipse(cx, cy, 4.6 * S, 4.4 * S, spec.body, { cap: 3 });
  for (const sx of [-1, 1]) p.poly([[cx + sx * 1 * S, cy - 3.5 * S], [cx + sx * 3.6 * S, cy - 3 * S], [cx + sx * 3 * S, cy - 7.5 * S]], spec.body, { flat: 2 });
  for (const sx of [-1.6, 1.6]) { p.set(cx + sx * S, cy - 0.5 * S, spec.eye); p.set(cx + sx * S + (sx > 0 ? 1 : -1), cy - 0.5 * S, spec.eye); }
  p.set(cx - 1, cy + 2 * S, '#ffffff'); p.set(cx + 1, cy + 2 * S, '#ffffff');
  p.outline();
  return p;
}

function paintDrone(spec, f) {
  const S = spec.S || 1;
  const p = new PB(28 * S, 28 * S);
  const cx = p.w / 2, cy = p.h / 2 + 2 * S;
  const M = ramp(spec.body);
  // rotor
  p.line(cx, cy - 7 * S, cx, cy - 10 * S, M[1]);
  if (f === 0) p.rect(cx - 9 * S, cy - 11 * S, 18 * S, 1.4 * S, M, { flat: 3 }); else p.rect(cx - 4 * S, cy - 11 * S, 8 * S, 1.4 * S, M, { flat: 1 });
  for (const sx of [-1, 1]) p.poly([[cx + sx * 5 * S, cy - 2 * S], [cx + sx * 12 * S, cy + 1 * S], [cx + sx * 5 * S, cy + 3 * S]], spec.trim, { gradX: sx < 0 ? [1, 3] : [3, 1] });
  if (spec.spikes) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; p.poly([[cx + Math.cos(a - 0.25) * 6 * S, cy + Math.sin(a - 0.25) * 6 * S], [cx + Math.cos(a + 0.25) * 6 * S, cy + Math.sin(a + 0.25) * 6 * S], [cx + Math.cos(a) * 11 * S, cy + Math.sin(a) * 11 * S]], spec.trim, { flat: 2 }); }
  p.ellipse(cx, cy, 7.4 * S, 7 * S, M, { cap: 4 });
  p.rect(cx - 7.4 * S, cy - 0.8 * S, 14.8 * S, 1.6 * S, spec.trim, { flat: 1, clip: (x, y) => ((x + 0.5 - cx) / (7.4 * S)) ** 2 + ((y + 0.5 - cy) / (7 * S)) ** 2 <= 1 });
  p.ellipse(cx + 2.5 * S, cy, 2.6 * S, 2.6 * S, '#140c18', { flat: 2 });
  p.ellipse(cx + 2.8 * S, cy, 1.7 * S, 1.7 * S, spec.eye, { cap: 4 });
  p.set(cx + 2 * S, cy - 1 * S, '#ffffff');
  p.ellipse(cx, cy + 7.5 * S, 1.6 * S, (f ? 1.6 : 1.1) * S, spec.eye, { flat: 3 });
  p.outline();
  return p;
}

// Actor cache: { idle:[c,c], walk:[c,c,c,c], atk:[c], flash:{...}, w, h, meta }
const actorCache = new Map();
const ACTOR_RES = 2; // sprites are painted at 2x and drawn at half size for finer, smoother detail
function getActor(key, look) {
  if (actorCache.has(key)) return actorCache.get(key);
  const A = { idle: [], walk: [], atk: [], fidle: [], fwalk: [], fatk: [] };
  const half = m => m && m.hand ? { hand: [m.hand[0] / ACTOR_RES, m.hand[1] / ACTOR_RES], head: [m.head[0] / ACTOR_RES, m.head[1] / ACTOR_RES], feet: m.feet / ACTOR_RES } : { feet: null };
  const add = (arr, farr, pb) => { arr.push(pb.canvas()); farr.push(pb.canvas(true)); if (!A.meta) A.meta = half(pb.meta); A.w = pb.w / ACTOR_RES; A.h = pb.h / ACTOR_RES; };
  const baseS = look.S || (look.kind === 'chibi' ? 1.25 : look.kind === 'bat' ? 1 : 1.15);
  look = Object.assign({}, look, { S: baseS * ACTOR_RES });
  if (look.kind === 'chibi') {
    for (let i = 0; i < 2; i++) add(A.idle, A.fidle, paintChibi(look, { idle: i }));
    for (let i = 0; i < 4; i++) add(A.walk, A.fwalk, paintChibi(look, { walk: i }));
    add(A.atk, A.fatk, paintChibi(look, { atk: true }));
    A.atkMeta = half(paintChibi(look, { atk: true }).meta);
  } else {
    const fn = look.kind === 'slime' ? paintSlime : look.kind === 'bat' ? paintBat : paintDrone;
    for (let i = 0; i < 2; i++) { const pb = fn(look, i); add(A.idle, A.fidle, pb); add(A.walk, A.fwalk, pb); }
    A.walk.push(...A.walk); A.fwalk.push(...A.fwalk);
    A.atk = [A.idle[1]]; A.fatk = [A.fidle[1]];
    A.meta.feet = A.h - 2;
  }
  actorCache.set(key, A);
  return A;
}

// Soft glow sprite for additive lighting.
const glowCache = new Map();
function getGlow(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color); g.addColorStop(0.35, color + 'aa'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowCache.set(color, c);
  return c;
}
