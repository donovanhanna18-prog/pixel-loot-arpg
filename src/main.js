// Boot: scaling + main loop.
function fit() {
  const w = innerWidth, h = innerHeight;
  let s = Math.min(w / VW, h / VH);
  if (s >= 2) s = Math.floor(s);
  canvas.style.width = Math.floor(VW * s) + 'px';
  canvas.style.height = Math.floor(VH * s) + 'px';
}
addEventListener('resize', fit);
fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    update(dt);
    render();
    if (G && Input.touchMode) updateTouchCooldowns();
  } catch (err) { console.error(err); }
  requestAnimationFrame(frame);
}

const touchCd = [...document.querySelectorAll('#tbtns .tb .cd')];
function updateTouchCooldowns() {
  const pl = G.player;
  const vals = [pl.skillCd[0] / pl.skillMax[0], pl.skillCd[1] / pl.skillMax[1], pl.skillCd[2] / pl.skillMax[2], Math.max(0, pl.dashCd) / 0.9, Math.max(0, pl.potCd) / 5];
  touchCd.forEach((el, i) => { el.style.height = Math.round(Math.max(0, Math.min(1, vals[i] || 0)) * 100) + '%'; });
  const h = HEROES[P.hero];
  document.querySelectorAll('#tbtns .tb b').forEach((b, i) => {
    if (i < 3) { const sk = h.skills[i]; const t = P.level < sk.unlock ? 'LV' + sk.unlock : sk.name.split(' ')[0].slice(0, 5); if (b.textContent !== t) b.textContent = t; }
  });
  const pot = document.querySelector('#tbtns .tb.pot b'); const pt = 'POT' + P.potions; if (pot.textContent !== pt) pot.textContent = pt;
}

UI.showTitle();
requestAnimationFrame(frame);
