// Keyboard, mouse and touch (virtual joystick + buttons).
const Input = {
  keys: {}, pressed: {}, mouseDown: false, rightDown: false,
  stick: { x: 0, y: 0, active: false, id: null },
  touchHeld: {}, touchMode: false,
  move() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.KeyA || k.ArrowLeft) x -= 1;
    if (k.KeyD || k.ArrowRight) x += 1;
    if (k.KeyW || k.ArrowUp) y -= 1;
    if (k.KeyS || k.ArrowDown) y += 1;
    if (this.stick.active) { x = this.stick.x; y = this.stick.y; }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y };
  },
  attackHeld() { return !!(this.keys.KeyJ || this.mouseDown || this.touchHeld.attack); },
  take(name) { const v = this.pressed[name]; this.pressed[name] = false; return v; },
};

(function setupInput() {
  const keyAct = { Digit1: 'skill0', KeyK: 'skill0', Digit2: 'skill1', KeyL: 'skill1', Digit3: 'skill2', Semicolon: 'skill2',
    Space: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'potion', KeyI: 'inv', Tab: 'inv', KeyB: 'inv', KeyC: 'char',
    KeyT: 'auto', KeyM: 'map', Escape: 'esc', KeyE: 'skill0', KeyR: 'skill1', KeyF: 'skill2' };
  addEventListener('keydown', e => {
    if (e.repeat) return;
    Input.keys[e.code] = true;
    const a = keyAct[e.code];
    if (a) { Input.pressed[a] = true; if (['Tab', 'Space'].includes(e.code)) e.preventDefault(); }
  });
  addEventListener('keyup', e => { Input.keys[e.code] = false; });
  addEventListener('blur', () => { Input.keys = {}; Input.mouseDown = false; });

  const cv = document.getElementById('game');
  cv.addEventListener('mousedown', e => { if (e.button === 0) Input.mouseDown = true; if (e.button === 2) Input.pressed.dash = true; });
  addEventListener('mouseup', e => { if (e.button === 0) Input.mouseDown = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  // ----- touch -----
  const touchUI = document.getElementById('touch');
  const enableTouch = () => { if (!Input.touchMode) { Input.touchMode = true; touchUI.style.display = 'block'; } };
  if (matchMedia('(pointer:coarse)').matches) enableTouch();
  addEventListener('touchstart', enableTouch, { passive: true });

  const zone = document.getElementById('stickZone');
  const base = document.getElementById('stickBase');
  const knob = document.getElementById('stickKnob');
  let origin = null;
  const R = 50;
  zone.addEventListener('touchstart', e => {
    e.preventDefault();
    const tch = e.changedTouches[0];
    Input.stick.id = tch.identifier; Input.stick.active = true;
    origin = { x: tch.clientX, y: tch.clientY };
    base.style.left = (tch.clientX - 55) + 'px'; base.style.top = (tch.clientY - 55) + 'px'; base.style.bottom = 'auto';
    knob.style.left = '28px'; knob.style.top = '28px';
  }, { passive: false });
  zone.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const tch of e.changedTouches) {
      if (tch.identifier !== Input.stick.id) continue;
      let dx = tch.clientX - origin.x, dy = tch.clientY - origin.y;
      const m = Math.hypot(dx, dy);
      if (m > R) { dx = dx / m * R; dy = dy / m * R; }
      Input.stick.x = dx / R; Input.stick.y = dy / R;
      if (Math.hypot(Input.stick.x, Input.stick.y) < 0.15) { Input.stick.x = 0; Input.stick.y = 0; }
      knob.style.left = (28 + dx) + 'px'; knob.style.top = (28 + dy) + 'px';
    }
  }, { passive: false });
  const endStick = e => {
    for (const tch of e.changedTouches) if (tch.identifier === Input.stick.id) {
      Input.stick.active = false; Input.stick.x = Input.stick.y = 0; Input.stick.id = null;
      knob.style.left = '28px'; knob.style.top = '28px';
    }
  };
  zone.addEventListener('touchend', endStick); zone.addEventListener('touchcancel', endStick);

  document.querySelectorAll('[data-act]').forEach(b => {
    const act = b.dataset.act;
    b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); Input.pressed[act] = true; Input.touchHeld[act] = true; }, { passive: false });
    const up = e => { e.preventDefault(); Input.touchHeld[act] = false; };
    b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    b.addEventListener('click', () => { Input.pressed[act] = true; });
  });
})();
