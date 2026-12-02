// Procedural dungeon floors: rooms + corridors, packs, chests, torches.
function genFloor(floor) {
  const zone = zoneForFloor(floor);
  const boss = isBossFloor(floor);
  const W = boss ? 48 : 64, H = boss ? 34 : 48;
  const t = new Uint8Array(W * H); // 0 wall, 1 floor
  const set = (x, y, v = 1) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) t[y * W + x] = v; };
  const carve = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j); };
  const rooms = [];

  if (boss) {
    rooms.push({ x: 3, y: 14, w: 7, h: 6 });
    rooms.push({ x: 16, y: 5, w: 26, h: 24 });
  } else {
    for (let tries = 0; tries < 200 && rooms.length < 11; tries++) {
      const w = rndi(6, 12), h = rndi(5, 9);
      const x = rndi(2, W - w - 3), y = rndi(2, H - h - 3);
      if (rooms.some(r => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y)) continue;
      rooms.push({ x, y, w, h });
    }
  }
  for (const r of rooms) { r.cx = r.x + (r.w >> 1); r.cy = r.y + (r.h >> 1); carve(r.x, r.y, r.w, r.h); }

  const corridor = (a, b) => {
    let x = a.cx, y = a.cy;
    const horizFirst = Math.random() < 0.5;
    const stepX = () => { while (x !== b.cx) { set(x, y); set(x, y + 1); x += Math.sign(b.cx - x); } };
    const stepY = () => { while (y !== b.cy) { set(x, y); set(x + 1, y); y += Math.sign(b.cy - y); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    set(x, y); set(x + 1, y); set(x, y + 1); set(x + 1, y + 1);
  };
  // connect in nearest-neighbour chain, then add a couple of loops
  const order = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    const last = order[order.length - 1];
    rest.sort((p, q) => Math.hypot(p.cx - last.cx, p.cy - last.cy) - Math.hypot(q.cx - last.cx, q.cy - last.cy));
    order.push(rest.shift());
  }
  for (let i = 1; i < order.length; i++) corridor(order[i - 1], order[i]);
  if (!boss) for (let k = 0; k < 2; k++) corridor(pick(rooms), pick(rooms));

  const start = order[0];
  // stairs in the room farthest from the start
  let far = order[order.length - 1];
  if (!boss) for (const r of rooms) if (Math.hypot(r.cx - start.cx, r.cy - start.cy) > Math.hypot(far.cx - start.cx, far.cy - start.cy)) far = r;
  const stairs = { x: far.cx, y: far.cy };

  const spawns = [], chests = [], torches = [];
  if (boss) {
    spawns.push({ type: zone.boss, x: far.cx, y: far.cy, boss: true });
    for (let i = 0; i < 4; i++) spawns.push({ type: pick(zone.enemies), x: far.cx + rndi(-8, 8), y: far.cy + rndi(-6, 6) });
  } else {
    for (const r of rooms) {
      if (r === start) continue;
      const packs = rndi(1, 2) + (floor > 6 ? 1 : 0);
      for (let p = 0; p < packs; p++) {
        const champion = Math.random() < 0.12 + Math.min(0.15, floor * 0.01);
        const type = pick(zone.enemies);
        const n = champion ? rndi(3, 4) : rndi(3, 6);
        const px = rndi(r.x + 1, r.x + r.w - 2), py = rndi(r.y + 1, r.y + r.h - 2);
        for (let i = 0; i < n; i++) {
          const ex = Math.max(r.x, Math.min(r.x + r.w - 1, px + rndi(-2, 2)));
          const ey = Math.max(r.y, Math.min(r.y + r.h - 1, py + rndi(-2, 2)));
          spawns.push({ type: (i === 0 || Math.random() < 0.6) ? type : pick(zone.enemies), x: ex, y: ey, champion });
        }
      }
      if (floor >= 2 && Math.random() < 0.3) spawns.push({ type: zone.brute, x: r.cx, y: r.cy, brute: true });
      if (Math.random() < 0.35) chests.push({ x: rndi(r.x + 1, r.x + r.w - 2), y: r.y, open: false });
    }
  }
  // torches on visible wall faces
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (t[y * W + x] === 0 && t[(y + 1) * W + x] === 1 && t[y * W + x - 1] === 0 && Math.random() < 0.07) torches.push({ x, y });
  }
  return { w: W, h: H, t, rooms, start, stairs, stairsOpen: !boss, spawns, chests, torches, zone, floor, seen: new Uint8Array(W * H) };
}

function isSolid(map, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  return map.t[ty * map.w + tx] === 0;
}

function lineOfSight(map, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / 6);
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    if (isSolid(map, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)) return false;
  }
  return true;
}

// Pre-render the static floor into one big canvas.
function renderMap(map) {
  const tiles = makeTiles(map.zone);
  const c = document.createElement('canvas');
  c.width = map.w * TILE; c.height = map.h * TILE;
  const x = c.getContext('2d');
  const r = mulberry(map.floor * 31 + 7);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const v = map.t[ty * map.w + tx];
    const px = tx * TILE, py = ty * TILE;
    if (v === 1) {
      const f = r() < 0.75 ? 0 : 1 + ((r() * 3) | 0);
      x.drawImage(tiles.floors[f], px, py);
      // soft shadow under walls
      if (ty > 0 && map.t[(ty - 1) * map.w + tx] === 0) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px, py, 16, 4); }
    } else {
      const below = ty + 1 < map.h ? map.t[(ty + 1) * map.w + tx] : 0;
      if (below === 1) x.drawImage(tiles.faces[r() < 0.8 ? 0 : 1 + ((r() * 2) | 0)], px, py);
      else x.drawImage(tiles.top, px, py);
    }
  }
  return c;
}
