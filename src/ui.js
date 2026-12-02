// HTML overlay UI: title / hero select, in-raid backpack, hero sheet, raid summary.
const UI = (() => {
  const $ = id => document.getElementById(id);
  let open = null;
  let sel = null; // {from:'bag', i} | {from:'equip', slot}
  const iconURL = new Map();
  function iconImg(it, size = 32) {
    const key = it.icon + it.rarity + it.metal;
    if (!iconURL.has(key)) iconURL.set(key, getIcon(it.icon, RARITIES[it.rarity].color, it.metal).toDataURL());
    return `<img src="${iconURL.get(key)}" style="width:${size}px;height:${size}px;image-rendering:pixelated">` + (it.plus ? `<span class="plusTag">+${it.plus}</span>` : '');
  }
  function heroCanvas(key, scale = 3) {
    const A = getActor('hero_' + key, HERO_LOOKS[key]);
    const c = document.createElement('canvas'); c.width = A.w * scale; c.height = A.h * scale;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = true;
    x.drawImage(A.idle[0], 0, 0, A.w * scale, A.h * scale);
    return c;
  }

  // ---------- title / hero select ----------
  function showTitle() {
    loadDB();
    G = null;
    Hub.hide(); $('summary').style.display = 'none';
    $('title').style.display = 'flex';
    const wrap = $('heroes'); wrap.innerHTML = '';
    for (const key of Object.keys(HEROES)) {
      const h = HEROES[key], prof = profileFor(key);
      const card = document.createElement('button');
      card.className = 'hero';
      card.appendChild(heroCanvas(key));
      const tag = prof ? `<span class="badge">LV ${prof.level} &middot; GS ${gearScore(prof)}</span>` : `<span class="badge new">NEW HERO</span>`;
      card.insertAdjacentHTML('beforeend', `<h3>${h.name} ${tag}</h3><p>${h.blurb}</p><p style="margin-top:8px;color:#7a5cff">${h.skills.map(s => s.name).join(' &middot; ')}</p>`);
      card.onclick = () => enterHero(key);
      wrap.appendChild(card);
    }
    const cont = $('btnContinue');
    const act = DB.active && profileFor(DB.active);
    if (act) {
      cont.style.display = 'inline-block';
      cont.textContent = `CONTINUE: ${HEROES[act.hero].name} LV ${act.level}`;
      cont.onclick = () => enterHero(act.hero);
    } else cont.style.display = 'none';
  }
  function enterHero(key) {
    P = profileFor(key) || createProfile(key);
    DB.active = key; writeDB();
    $('title').style.display = 'none';
    Hub.show();
  }

  // ---------- panels ----------
  function toggle(name) {
    if (name === 'inv' && (!G || G.dead || G.ended)) return;
    if (!P) return;
    if (open === name) return close();
    close();
    open = name;
    if (G) G.paused = true;
    $(name).style.display = 'block';
    $('touch').style.visibility = 'hidden';
    if (name === 'inv') renderInv(); else renderChar();
  }
  function close() {
    if (open) $(open).style.display = 'none';
    open = null; sel = null;
    Input.pressed = {}; Input.touchHeld = {}; Input.mouseDown = false;
    if (G && !G.ended) { G.paused = false; $('touch').style.visibility = 'visible'; }
    if (!G && $('hub').style.display !== 'none') Hub.render();
  }
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.code === 'Escape' || (open === 'inv' && ['KeyI', 'Tab', 'KeyB'].includes(e.code)) || (open === 'char' && e.code === 'KeyC')) { e.preventDefault(); close(); Input.pressed = {}; }
  });

  function selectedItem() {
    if (!sel) return null;
    return sel.from === 'bag' ? G.pack[sel.i] : P.equip[sel.slot];
  }
  function targetSlot(it) {
    if (it.type !== 'ring') return it.type;
    if (!P.equip.ring1) return 'ring1';
    if (!P.equip.ring2) return 'ring2';
    return itemScore(P.equip.ring1, P.hero) <= itemScore(P.equip.ring2, P.hero) ? 'ring1' : 'ring2';
  }

  // in-raid backpack
  function renderInv() {
    const n = G.pack.filter(Boolean).length;
    $('invTitle').textContent = `BACKPACK ${n}/${PACK_SIZE}`;
    $('invGold').textContent = `+${G.raidGold} G this raid`;
    const eq = $('equip'); eq.innerHTML = '';
    for (const slot of EQUIP_SLOTS) {
      const it = P.equip[slot];
      const d = document.createElement('div');
      d.className = 'slot' + (it ? ' r' + it.rarity : '') + (sel && sel.from === 'equip' && sel.slot === slot ? ' sel' : '');
      d.innerHTML = it ? iconImg(it) : `<span class="lbl">${SLOT_LABEL[slot]}</span>`;
      d.onclick = () => { sel = { from: 'equip', slot }; renderInv(); };
      eq.appendChild(d);
    }
    const bag = $('bag'); bag.innerHTML = '';
    G.pack.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'slot' + (it ? ' r' + it.rarity : '') + (sel && sel.from === 'bag' && sel.i === i ? ' sel' : '');
      if (it) {
        d.innerHTML = iconImg(it);
        if (itemScore(it, P.hero) > itemScore(P.equip[targetSlot(it)], P.hero)) d.insertAdjacentHTML('beforeend', '<span class="up">&#9650;</span>');
      }
      d.onclick = () => { if (it) { sel = { from: 'bag', i }; renderInv(); } };
      d.ondblclick = () => { if (it) { sel = { from: 'bag', i }; equipSel(); } };
      d.oncontextmenu = e => { e.preventDefault(); if (it) { sel = { from: 'bag', i }; dropSel(); } };
      bag.appendChild(d);
    });
    const it = selectedItem();
    if (it) {
      const cmp = sel.from === 'bag' ? (P.equip[targetSlot(it)] || null) : undefined;
      $('tip').innerHTML = itemTooltipHTML(it, cmp);
      $('btnEquip').textContent = sel.from === 'bag' ? 'EQUIP' : 'UNEQUIP';
      $('btnEquip').disabled = false;
      $('btnDrop').disabled = sel.from !== 'bag';
    } else {
      $('tip').innerHTML = `<div class="ty">Loot goes in your backpack. Extract to keep it; if you go down it is lost.<br><br>Equipped gear is always safe.<br><br>Double-click to equip &middot; right-click to drop.</div>
        <div class="cmp st">DMG ${Math.round(S.dmgMin * S.dmgMult)}-${Math.round(S.dmgMax * S.dmgMult)}<br>ARMOR ${S.armor}<br>LIFE ${S.maxHp}</div>`;
      $('btnEquip').disabled = true; $('btnDrop').disabled = true;
    }
  }

  function equipSel() {
    const it = selectedItem(); if (!it) return;
    if (sel.from === 'bag') {
      const slot = targetSlot(it);
      const old = P.equip[slot] || null;
      P.equip[slot] = it; G.pack[sel.i] = old;
    } else {
      const i = G.pack.indexOf(null);
      if (i < 0) return;
      G.pack[i] = it; delete P.equip[sel.slot];
    }
    sel = null;
    computeStats(); saveGame(); renderInv();
  }
  function dropItem(i) {
    const it = G.pack[i]; if (!it) return;
    const pl = G.player;
    G.drops.push(mkDrop(pl.x, pl.y, { kind: 'item', item: it, dropped: true }));
    G.pack[i] = null;
  }
  function dropSel() { if (!sel || sel.from !== 'bag') return; dropItem(sel.i); sel = null; renderInv(); }
  $('btnEquip').onclick = equipSel;
  $('btnDrop').onclick = dropSel;
  $('btnDropCommon').onclick = () => { G.pack.forEach((it, i) => { if (it && it.rarity === 0) dropItem(i); }); sel = null; renderInv(); };

  // ---------- hero sheet ----------
  function renderChar() {
    computeStats();
    const h = HEROES[P.hero];
    $('charTitle').textContent = `${h.name}  LV ${P.level}`;
    const attrNames = { str: 'STRENGTH', dex: 'DEXTERITY', int: 'INTELLECT', vit: 'VITALITY' };
    const attrHelp = { str: P.hero === 'gunblade' ? '+1% dmg, armor' : '+armor', dex: '+crit chance', int: P.hero === 'hexweaver' ? '+1% dmg, status, CDR' : '+CDR', vit: '+6 life' };
    let a = `<h4>ATTRIBUTES &middot; <span style="color:#9aff8a">${P.statPts} pts</span></h4>`;
    for (const k of ['str', 'dex', 'int', 'vit']) {
      a += `<div class="row"><span>${attrNames[k]} <b>${S[k]}</b><br><small style="color:#d8ccff;font-size:11px">${attrHelp[k]}</small></span><button class="plusb" data-attr="${k}" ${P.statPts ? '' : 'disabled'}>+</button></div>`;
    }
    const pct = v => (v * 100).toFixed(1) + '%';
    a += `<h4>STATS</h4>`;
    const rows = [
      ['Gear Score', gearScore(P)], ['Life', S.maxHp], ['Damage', `${Math.round(S.dmgMin * S.dmgMult)}-${Math.round(S.dmgMax * S.dmgMult)}`], ['Armor', S.armor],
      ['Attack Speed', pct(S.atkMult)], ['Crit Chance', pct(S.critC)], ['Crit Damage', pct(S.critM)],
      ['Status Chance', pct(S.statusC)], ['Status Damage', pct(S.statusM)], ['Cooldown Red.', pct(1 - S.cdrM)],
      ['Move Speed', Math.round(S.speed)], ['Life per Hit', S.lifeOnHit], ['Life Regen', S.hpRegen + '/s'],
      ['Gold Find', S.goldFind + '%'], ['Magic Find', S.magicFind + '%'], ['Kills', P.stats.kills], ['Extractions', P.stats.extracts],
    ];
    for (const [n, v] of rows) a += `<div class="row"><span>${n}</span><b>${v}</b></div>`;
    if (S.legend.size) a += `<h4 style="color:#ff8a1f">LEGENDARY POWERS</h4>` + [...S.legend].map(id => `<div class="row" style="color:#ffb060">${LEGENDARY_POWERS.find(p => p.id === id).text}</div>`).join('');
    $('attrs').innerHTML = a;

    let s = `<h4>SKILLS &middot; <span style="color:#9aff8a">${P.skillPts} pts</span></h4>`;
    h.skills.forEach((sk, i) => {
      const locked = P.level < sk.unlock;
      s += `<div class="row"><div class="sk"><span style="color:${sk.color}">[${sk.key}] ${sk.name}</span> ${locked ? `<span style="color:#aaa">(LV ${sk.unlock})</span>` : `<b>R${P.skillRanks[i]}</b>`}
        <small>${sk.desc}<br>Cooldown ${skillCdFor(i).toFixed(1)}s &middot; Power +${Math.round((skillRankMult(i) - 1) * 100)}%</small></div>
        <button class="plusb" data-skill="${i}" ${(!locked && P.skillPts && P.skillRanks[i] < MAX_SKILL_RANK) ? '' : 'disabled'}>+</button></div>`;
    });
    s += `<h4>CONTROLS</h4><div class="row" style="display:block;line-height:1.9">WASD / joystick: move<br>J / click / ATK: attack nearest<br>1 2 3 (or E R F): skills<br>SPACE / right-click: dash<br>Q: potion &middot; T: auto battle<br>I: backpack &middot; C: hero &middot; M: map</div>`;
    if (G && !G.ended) s += `<button class="pbtn sm danger" id="btnQuit" style="margin-top:10px">ABANDON RAID (lose backpack)</button>`;
    $('skills').innerHTML = s;
    document.querySelectorAll('[data-attr]').forEach(b => b.onclick = () => { if (P.statPts > 0) { P.statPts--; P.alloc[b.dataset.attr]++; computeStats(); saveGame(); renderChar(); } });
    document.querySelectorAll('[data-skill]').forEach(b => b.onclick = () => { const i = +b.dataset.skill; if (P.skillPts > 0) { P.skillPts--; P.skillRanks[i]++; saveGame(); renderChar(); } });
    const q = $('btnQuit');
    if (q) q.onclick = () => {
      if (!q.dataset.armed) { q.dataset.armed = '1'; q.textContent = 'CLICK AGAIN TO ABANDON'; return; }
      close(); endRaid(false);
    };
  }

  function refreshIfOpen() { if (open === 'inv') renderInv(); }

  // ---------- raid summary ----------
  function showSummary(sum) {
    $('touch').style.visibility = 'hidden';
    $('sumTitle').textContent = sum.success ? 'EXTRACTED!' : 'MISSING IN ACTION';
    $('sumTitle').className = sum.success ? '' : 'red';
    const mats = Object.entries(sum.mats).filter(([, v]) => v).map(([k, v]) => `<span style="color:${MATS[k].color}">+${v} ${MATS[k].name}</span>`).join(' &middot; ') || 'none';
    let h = `<div class="sumStats">
      <div><b>${fmtTime(sum.time)}</b><span>raid time</span></div>
      <div><b>${sum.kills}</b><span>kills</span></div>
      <div><b>${sum.elites}</b><span>elites</span></div>
      <div><b>${sum.bosses}</b><span>bosses</span></div>
      <div><b>${sum.caches}</b><span>caches</span></div>
      <div><b>${Math.round(sum.xp)}</b><span>XP (kept)</span></div></div>`;
    if (sum.success) {
      h += `<p class="sub">Banked <b style="color:#ffe066">${sum.gold} gold</b> &middot; ${mats}</p>`;
      if (sum.unlocked) h += `<p class="sub" style="color:#9aff8a">Unlocked ${sum.zone.name} Tier ${sum.unlocked}!</p>`;
      if (sum.overflow) h += `<p class="sub" style="color:#ff8aa0">Stash full: ${sum.overflow} item(s) were salvaged into materials.</p>`;
    } else {
      h += `<p class="sub">Lost ${sum.items.length} backpack item(s), ${sum.gold} gold and the materials you found. Your equipped gear and XP are safe.</p>`;
    }
    h += `<div class="sumItems">` + (sum.items.length ? sum.items.map(it => `<div class="chip r${it.rarity}${sum.success ? '' : ' lost'}" style="border-color:${RARITIES[it.rarity].color}">${iconImg(it, 24)}<span style="color:${RARITIES[it.rarity].color}">${it.name}</span></div>`).join('') : '<span class="sub">No items in backpack.</span>') + `</div>`;
    $('sumBody').innerHTML = h;
    $('summary').style.display = 'flex';
  }
  $('btnSumOk').onclick = () => { $('summary').style.display = 'none'; G = null; Hub.show('loadout'); };

  return { showTitle, toggle, close, refreshIfOpen, showSummary, iconImg, heroCanvas, isOpen: () => open };
})();
