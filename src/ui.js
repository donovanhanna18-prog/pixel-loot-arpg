// HTML overlay UI: title screen, inventory, hero sheet, death screen.
const UI = (() => {
  const $ = id => document.getElementById(id);
  let open = null;
  let sel = null; // {from:'bag', i} | {from:'equip', slot}
  const iconURL = new Map();
  function iconImg(it) {
    const key = it.icon + it.rarity + it.metal;
    if (!iconURL.has(key)) iconURL.set(key, getIcon(it.icon, RARITIES[it.rarity].color, it.metal).toDataURL());
    return `<img src="${iconURL.get(key)}" style="width:32px;height:32px;image-rendering:pixelated">`;
  }

  // ---------- title ----------
  function showTitle() {
    $('title').style.display = 'flex';
    const wrap = $('heroes'); wrap.innerHTML = '';
    const save = loadSave();
    for (const key of Object.keys(HEROES)) {
      const h = HEROES[key];
      const card = document.createElement('button');
      card.className = 'hero';
      const A = getActor('hero_' + key, HERO_LOOKS[key]);
      const c = document.createElement('canvas'); c.width = A.w * 3; c.height = A.h * 3;
      const cx2 = c.getContext('2d'); cx2.imageSmoothingEnabled = false;
      cx2.drawImage(A.idle[0], 0, 0, A.w * 3, A.h * 3);
      c.style.width = (A.w * 3) + 'px'; c.style.height = (A.h * 3) + 'px';
      card.appendChild(c);
      card.insertAdjacentHTML('beforeend', `<h3>${h.name}</h3><p>${h.blurb}</p><p style="margin-top:8px;color:#9fe8ff">${h.skills.map(s => s.name).join(' &middot; ')}</p>`);
      card.onclick = () => {
        if (save && !card.dataset.armed) {
          card.dataset.armed = '1';
          card.insertAdjacentHTML('beforeend', '<p style="margin-top:8px;color:#ff4b5c">Click again to start a new hero. This replaces your current save.</p>');
          return;
        }
        $('title').style.display = 'none';
        startRun(newSave(key));
      };
      wrap.appendChild(card);
    }
    const cont = $('btnContinue');
    if (save) {
      cont.style.display = 'inline-block';
      cont.textContent = `CONTINUE: ${HEROES[save.hero].name} LV${save.level} F${save.floor}`;
      cont.onclick = () => { $('title').style.display = 'none'; startRun(loadSave()); };
    } else cont.style.display = 'none';
  }

  // ---------- panels ----------
  function toggle(name) {
    if (!G || G.dead) return;
    if (open === name) return close();
    close();
    open = name;
    G.paused = true;
    $(name).style.display = 'block';
    $('touch').style.visibility = 'hidden';
    if (name === 'inv') renderInv(); else renderChar();
  }
  function close() {
    if (open) $(open).style.display = 'none';
    open = null; sel = null;
    $('touch').style.visibility = 'visible';
    Input.pressed = {}; Input.touchHeld = {};
    if (G) G.paused = false;
    Input.mouseDown = false;
  }
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.code === 'Escape' || (open === 'inv' && ['KeyI', 'Tab', 'KeyB'].includes(e.code)) || (open === 'char' && e.code === 'KeyC')) { e.preventDefault(); close(); Input.pressed = {}; }
  });

  function selectedItem() {
    if (!sel) return null;
    return sel.from === 'bag' ? P.inv[sel.i] : P.equip[sel.slot];
  }
  function targetSlot(it) {
    if (it.type !== 'ring') return it.type;
    if (!P.equip.ring1) return 'ring1';
    if (!P.equip.ring2) return 'ring2';
    return itemScore(P.equip.ring1, P.hero) <= itemScore(P.equip.ring2, P.hero) ? 'ring1' : 'ring2';
  }

  function renderInv() {
    $('invGold').textContent = `${P.gold} G`;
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
    P.inv.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'slot' + (it ? ' r' + it.rarity : '') + (sel && sel.from === 'bag' && sel.i === i ? ' sel' : '');
      if (it) {
        d.innerHTML = iconImg(it);
        if (itemScore(it, P.hero) > itemScore(P.equip[targetSlot(it)], P.hero)) d.insertAdjacentHTML('beforeend', '<span class="up">&#9650;</span>');
      }
      d.onclick = () => { if (it) { sel = { from: 'bag', i }; renderInv(); } };
      d.ondblclick = () => { if (it) { sel = { from: 'bag', i }; equipSel(); } };
      d.oncontextmenu = e => { e.preventDefault(); if (it) { sel = { from: 'bag', i }; sellSel(); } };
      bag.appendChild(d);
    });
    const it = selectedItem();
    if (it) {
      const cmp = sel.from === 'bag' ? (P.equip[targetSlot(it)] || null) : undefined;
      $('tip').innerHTML = itemTooltipHTML(it, cmp);
      $('btnEquip').textContent = sel.from === 'bag' ? 'EQUIP' : 'UNEQUIP';
      $('btnEquip').disabled = false;
      $('btnSell').disabled = sel.from !== 'bag';
    } else {
      $('tip').innerHTML = `<div class="ty">Select an item.<br><br>Double-click to equip.<br>Right-click to sell.<br><br>&#9650; = upgrade</div>
        <div class="cmp st">DMG ${S.dmgMin}-${S.dmgMax} &times;${S.dmgMult.toFixed(2)}<br>ARMOR ${S.armor}<br>LIFE ${S.maxHp}</div>`;
      $('btnEquip').disabled = true; $('btnSell').disabled = true;
    }
    const cost = gambleCost();
    $('btnGamble').textContent = `GAMBLE ${cost}G`;
    $('btnGamble').disabled = P.gold < cost || !P.inv.includes(null);
  }

  function gambleCost() { return 60 + G.floor * 40; }

  function equipSel() {
    const it = selectedItem(); if (!it) return;
    if (sel.from === 'bag') {
      const slot = targetSlot(it);
      const old = P.equip[slot] || null;
      P.equip[slot] = it; P.inv[sel.i] = old;
      sel = null;
    } else {
      const i = P.inv.indexOf(null);
      if (i < 0) return;
      P.inv[i] = it; delete P.equip[sel.slot]; sel = null;
    }
    computeStats(); saveGame(); renderInv();
  }
  function sellSel() {
    if (!sel || sel.from !== 'bag') return;
    const it = P.inv[sel.i]; if (!it) return;
    P.gold += sellValue(it); P.inv[sel.i] = null; sel = null;
    saveGame(); renderInv();
  }
  $('btnEquip').onclick = equipSel;
  $('btnSell').onclick = sellSel;
  $('btnSellCommon').onclick = () => {
    P.inv.forEach((it, i) => { if (it && it.rarity <= 1) { P.gold += sellValue(it); P.inv[i] = null; } });
    sel = null; saveGame(); renderInv();
  };
  $('btnGamble').onclick = () => {
    const cost = gambleCost();
    if (P.gold < cost) return;
    const i = P.inv.indexOf(null); if (i < 0) return;
    P.gold -= cost;
    const it = makeItem(P.hero, G.floor + 1, rollRarity(S.mf, 0.9, 1));
    P.inv[i] = it; sel = { from: 'bag', i };
    saveGame(); renderInv();
  };

  function renderChar() {
    const h = HEROES[P.hero];
    $('charTitle').textContent = `${h.name}  LV ${P.level}`;
    const attrNames = { str: 'STRENGTH', dex: 'DEXTERITY', int: 'INTELLECT', vit: 'VITALITY' };
    const attrHelp = { str: P.hero === 'gunblade' ? '+1% dmg, armor' : '+armor', dex: '+crit chance', int: P.hero === 'hexweaver' ? '+1% dmg, status, CDR' : '+CDR', vit: '+6 life' };
    let a = `<h4>ATTRIBUTES &middot; <span style="color:#5f5">${P.statPts} pts</span></h4>`;
    for (const k of ['str', 'dex', 'int', 'vit']) {
      a += `<div class="row"><span>${attrNames[k]} <b>${S[k]}</b><br><small style="color:#8a80a6;font-size:7px">${attrHelp[k]}</small></span><button class="plusb" data-attr="${k}" ${P.statPts ? '' : 'disabled'}>+</button></div>`;
    }
    const pct = v => (v * 100).toFixed(1) + '%';
    a += `<h4>STATS</h4>`;
    const rows = [
      ['Life', S.maxHp], ['Damage', `${Math.round(S.dmgMin * S.dmgMult)}-${Math.round(S.dmgMax * S.dmgMult)}`], ['Armor', S.armor],
      ['Attack Speed', pct(S.atkMult)], ['Crit Chance', pct(S.critC)], ['Crit Damage', pct(S.critM)],
      ['Status Chance', pct(S.statusC)], ['Status Damage', pct(S.statusM)], ['Cooldown Red.', pct(1 - S.cdrM)],
      ['Move Speed', Math.round(S.speed)], ['Life per Hit', S.lifeOnHit], ['Life Regen', S.hpRegen + '/s'],
      ['Gold Find', S.goldFind + '%'], ['Magic Find', S.magicFind + '%'], ['Kills', P.kills || 0], ['Deepest Floor', P.deepest],
    ];
    for (const [n, v] of rows) a += `<div class="row"><span>${n}</span><b>${v}</b></div>`;
    if (S.legend.size) a += `<h4 style="color:#ff8a1f">LEGENDARY POWERS</h4>` + [...S.legend].map(id => `<div class="row" style="color:#ff8a1f">${LEGENDARY_POWERS.find(p => p.id === id).text}</div>`).join('');
    $('attrs').innerHTML = a;

    let s = `<h4>SKILLS &middot; <span style="color:#5f5">${P.skillPts} pts</span></h4>`;
    h.skills.forEach((sk, i) => {
      const locked = P.level < sk.unlock;
      s += `<div class="row"><div class="sk"><span style="color:${sk.color}">[${sk.key}] ${sk.name}</span> ${locked ? `<span style="color:#666">(LV ${sk.unlock})</span>` : `<b>R${P.skillRanks[i]}</b>`}
        <small>${sk.desc}<br>Cooldown ${skillCdFor(i).toFixed(1)}s &middot; Power +${Math.round((skillRankMult(i) - 1) * 100)}%</small></div>
        <button class="plusb" data-skill="${i}" ${(!locked && P.skillPts && P.skillRanks[i] < MAX_SKILL_RANK) ? '' : 'disabled'}>+</button></div>`;
    });
    s += `<h4>CONTROLS</h4><div class="row" style="display:block;line-height:1.9">WASD / joystick: move<br>J / click / ATK: attack nearest<br>1 2 3 (or E R F): skills<br>SPACE / right-click: dash<br>Q: potion &middot; T: auto battle<br>I: inventory &middot; C: hero &middot; M: map</div>`;
    s += `<button class="pbtn sm" id="btnQuit" style="margin-top:10px">SAVE &amp; QUIT TO TITLE</button>`;
    $('skills').innerHTML = s;
    document.querySelectorAll('[data-attr]').forEach(b => b.onclick = () => { if (P.statPts > 0) { P.statPts--; P.alloc[b.dataset.attr]++; computeStats(); saveGame(); renderChar(); } });
    document.querySelectorAll('[data-skill]').forEach(b => b.onclick = () => { const i = +b.dataset.skill; if (P.skillPts > 0) { P.skillPts--; P.skillRanks[i]++; saveGame(); renderChar(); } });
    $('btnQuit').onclick = () => { saveGame(); close(); G = null; showTitle(); };
  }

  function refreshIfOpen() { if (open === 'inv') renderInv(); }

  // ---------- death ----------
  function showDeath(lost) {
    $('deadInfo').innerHTML = `Floor ${G.floor} &middot; Level ${P.level}<br>You dropped ${lost} gold.`;
    $('dead').style.display = 'flex';
  }
  $('btnRespawn').onclick = () => { $('dead').style.display = 'none'; respawn(); };

  // touch menu buttons route through Input.pressed (handled in game update)
  return { showTitle, toggle, close, refreshIfOpen, showDeath, isOpen: () => open };
})();
