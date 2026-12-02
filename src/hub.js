// Home base: missions, loadout + stash, forge, shop and records.
const Hub = (() => {
  const $ = id => document.getElementById(id);
  let tab = 'mission', selUid = null, msg = '', msgCol = '#fff', mz = null, mt = 1, filter = 'all';
  const TABS = [['mission', 'Missions'], ['loadout', 'Loadout'], ['forge', 'Forge'], ['shop', 'Shop'], ['records', 'Records']];

  function show(t) {
    if (t) tab = t;
    $('title').style.display = 'none'; $('summary').style.display = 'none';
    $('hub').style.display = 'flex'; $('touch').style.visibility = 'hidden';
    if (!mz) { mz = P.last.zone; mt = Math.min(P.last.tier, P.unlocked[mz]); }
    computeStats(); render();
  }
  function hide() { $('hub').style.display = 'none'; }
  function say(text, col = '#fff') { msg = text; msgCol = col; }

  // ---------- selection helpers ----------
  function findSel() {
    if (selUid == null) return null;
    for (const slot of EQUIP_SLOTS) if (P.equip[slot] && P.equip[slot].uid === selUid) return { it: P.equip[slot], slot };
    const i = P.stash.findIndex(it => it.uid === selUid);
    return i >= 0 ? { it: P.stash[i], i } : null;
  }
  function targetSlot(it) {
    if (it.type !== 'ring') return it.type;
    if (!P.equip.ring1) return 'ring1';
    if (!P.equip.ring2) return 'ring2';
    return itemScore(P.equip.ring1, P.hero) <= itemScore(P.equip.ring2, P.hero) ? 'ring1' : 'ring2';
  }
  function slotHTML(it, label, extra = '') {
    const s = it && it.uid === selUid ? ' sel' : '';
    return `<div class="slot${it ? ' r' + it.rarity : ''}${s}" ${it ? `data-uid="${it.uid}"` : ''} ${extra}>${it ? UI.iconImg(it) : `<span class="lbl">${label || ''}</span>`}</div>`;
  }
  function costHTML(c) {
    const parts = [];
    if (c.gold) parts.push(`<span class="${P.gold >= c.gold ? '' : 'short'}" style="color:#ffe066">${c.gold}G</span>`);
    for (const k of ['dust', 'shards', 'cores']) if (c[k]) parts.push(`<span class="${P.mats[k] >= c[k] ? '' : 'short'}" style="color:${MATS[k].color}">${c[k]} ${MATS[k].name.split(' ')[1]}</span>`);
    return parts.join(' + ');
  }

  // ---------- header ----------
  function renderHead() {
    const h = HEROES[P.hero];
    const head = $('hubHead');
    head.innerHTML = `<div class="hp"></div>
      <div class="hinfo"><div class="hname">${h.name} <small>LV ${P.level}</small></div>
        <div class="xpbar"><i style="width:${Math.min(100, P.xp / xpForLevel(P.level) * 100)}%"></i></div>
        <div class="gs">Gear Score <b>${gearScore(P)}</b>${P.statPts || P.skillPts ? ` &middot; <span style="color:#9aff8a">${P.statPts + P.skillPts} points to spend</span>` : ''}</div></div>
      <div class="wallet">
        <span style="color:#ffe066">&#9679; ${P.gold}</span>
        ${['dust', 'shards', 'cores'].map(k => `<span style="color:${MATS[k].color}" title="${MATS[k].name}">&#9670; ${P.mats[k]}</span>`).join('')}
        <span style="color:#ff8aa0">&#10010; ${P.potions}/5</span>
      </div>
      <div class="hbtns"><button class="pbtn sm" id="hubSheet">HERO SHEET</button><button class="pbtn sm ghost" id="hubSwitch">SWITCH HERO</button></div>`;
    head.querySelector('.hp').appendChild(UI.heroCanvas(P.hero, 1.6));
    $('hubSheet').onclick = () => UI.toggle('char');
    $('hubSwitch').onclick = () => UI.showTitle();
    $('hubTabs').innerHTML = TABS.map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
    $('hubTabs').querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.tab; msg = ''; render(); });
  }

  function render() {
    if (!P) return;
    computeStats();
    renderHead();
    const body = $('hubMain');
    body.innerHTML = ({ mission: missionHTML, loadout: loadoutHTML, forge: forgeHTML, shop: shopHTML, records: recordsHTML })[tab]();
    ({ mission: bindMission, loadout: bindLoadout, forge: bindForge, shop: bindShop, records: bindRecords })[tab]();
  }

  // ---------- missions ----------
  function missionHTML() {
    const z = ZONES.find(x => x.id === mz), u = P.unlocked[mz];
    mt = Math.max(1, Math.min(mt, u));
    const lvl = missionFloor(z, mt);
    const cards = ZONES.map(zz => {
      const st = WORLD_STYLE[zz.id];
      return `<button class="zone${zz.id === mz ? ' on' : ''}" data-zone="${zz.id}" style="background:linear-gradient(160deg,${st.floor[0]} 0%,${st.face[0]} 55%,${st.top[1]} 100%)">
        <b>${zz.name}</b><small>Boss: ${ENEMIES[zz.boss].name}</small><span class="tierTag">Tier ${P.unlocked[zz.id]} unlocked</span></button>`;
    }).join('');
    const tiers = Array.from({ length: MAX_TIER }, (_, i) => i + 1).map(t => `<button class="tier${t === mt ? ' on' : ''}" data-tier="${t}" ${t > u ? 'disabled' : ''}>${t > u ? '&#128274;' : 'T' + t}</button>`).join('');
    return `<div class="mgrid"><div class="zones">${cards}</div>
      <div class="mdetail"><h3>${z.name} &middot; Tier ${mt}</h3>
        <div class="tiers">${tiers}</div>
        <div class="mfacts"><div><b>${lvl}</b><span>starting enemy level</span></div><div><b>${lvl}+</b><span>item level</span></div><div><b>${gearScore(P)}</b><span>your gear score</span></div></div>
        <ul class="rules">
          <li>The longer you stay, the higher the <b>threat</b>: more waves, more elites, better loot.</li>
          <li><b>Bosses</b> arrive at 2:30, then every 3 minutes. Learn their moves.</li>
          <li>Extraction beacons open at <b>0:45</b>. Stand in one for 6s to extract.</li>
          <li>Go down and your <b>backpack, raid gold and materials are lost</b>. Equipped gear and XP are always kept.</li>
          <li>Extracting from your highest tier unlocks the next one.</li>
        </ul>
        <button class="pbtn big" id="btnDeploy">DEPLOY</button>
      </div></div>`;
  }
  function bindMission() {
    $('hubMain').querySelectorAll('[data-zone]').forEach(b => b.onclick = () => { mz = b.dataset.zone; mt = P.unlocked[mz]; render(); });
    $('hubMain').querySelectorAll('[data-tier]').forEach(b => b.onclick = () => { mt = +b.dataset.tier; render(); });
    $('btnDeploy').onclick = () => { hide(); startMission(mz, mt); $('touch').style.visibility = 'visible'; };
  }

  // ---------- loadout ----------
  function stashGrid() {
    const list = P.stash.filter(it => filter === 'all' || it.type === filter);
    let h = list.map(it => {
      const up = itemScore(it, P.hero) > itemScore(P.equip[targetSlot(it)], P.hero) ? '<span class="up">&#9650;</span>' : '';
      return slotHTML(it).replace('</div>', up + '</div>');
    }).join('');
    for (let i = list.length; i < Math.max(40, Math.ceil(list.length / 8) * 8); i++) h += `<div class="slot empty"></div>`;
    return h;
  }
  function detailHTML(actions) {
    const s = findSel();
    if (!s) return `<div id="htip" class="tipbox"><div class="ty">Select an item to see its stats.<br><br>&#9650; marks an upgrade over what you wear.</div></div>`;
    const cmp = s.slot ? undefined : (P.equip[targetSlot(s.it)] || null);
    return `<div id="htip" class="tipbox">${itemTooltipHTML(s.it, cmp)}</div><div class="hactions">${actions(s)}</div>`;
  }
  function loadoutHTML() {
    const eq = EQUIP_SLOTS.map(slot => `<div class="eqcell">${slotHTML(P.equip[slot], SLOT_LABEL[slot])}<small>${SLOT_LABEL[slot]}</small></div>`).join('');
    const pct = v => (v * 100).toFixed(0) + '%';
    const stats = [['Life', S.maxHp], ['Damage', `${Math.round(S.dmgMin * S.dmgMult)}-${Math.round(S.dmgMax * S.dmgMult)}`], ['Armor', S.armor], ['Crit', pct(S.critC)],
      ['Atk Speed', pct(S.atkMult)], ['Status', pct(S.statusC)], ['CDR', pct(1 - S.cdrM)], ['Magic Find', S.magicFind + '%']];
    const types = ['all', ...ITEM_TYPES];
    return `<div class="lgrid">
      <div class="lcol"><h4>EQUIPPED</h4><div class="eqgrid">${eq}</div>
        <div class="statgrid">${stats.map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join('')}</div>
        ${S.legend.size ? `<div class="legs">${[...S.legend].map(id => `<div>&#9733; ${LEGENDARY_POWERS.find(p => p.id === id).text}</div>`).join('')}</div>` : ''}</div>
      <div class="lcol wide"><h4>STASH <small>${P.stash.length}/${STASH_SIZE}</small></h4>
        <div class="stashbar"><select id="stFilter">${types.map(t => `<option value="${t}" ${t === filter ? 'selected' : ''}>${t === 'all' ? 'All types' : t}</option>`).join('')}</select>
          <button class="pbtn xs" data-sort="power">Sort: power</button><button class="pbtn xs" data-sort="rarity">rarity</button><button class="pbtn xs" data-sort="type">type</button>
          <button class="pbtn xs ghost" id="btnSalvJunk">Salvage Common+Magic</button></div>
        <div class="stash">${stashGrid()}</div></div>
      <div class="lcol">${detailHTML(s => s.slot
        ? `<button class="pbtn sm" id="hUnequip">UNEQUIP</button><button class="pbtn sm ghost" id="hToForge">FORGE</button>`
        : `<button class="pbtn sm" id="hEquip">EQUIP</button><button class="pbtn sm ghost" id="hToForge">FORGE</button><button class="pbtn sm danger" id="hSalvage">SALVAGE</button>`)}
        ${msg ? `<p class="hmsg" style="color:${msgCol}">${msg}</p>` : ''}</div>
    </div>`;
  }
  function bindItems() {
    $('hubMain').querySelectorAll('[data-uid]').forEach(d => {
      d.onclick = () => { selUid = +d.dataset.uid; msg = ''; render(); };
      d.ondblclick = () => { selUid = +d.dataset.uid; if (tab === 'loadout') { const s = findSel(); s.slot ? unequip(s) : equip(s); } };
    });
  }
  function equip(s) {
    const slot = targetSlot(s.it), old = P.equip[slot];
    P.equip[slot] = s.it; P.stash.splice(s.i, 1);
    if (old) P.stash.push(old);
    say(`Equipped ${s.it.name}.`, '#9aff8a'); saveGame(); render();
  }
  function unequip(s) {
    if (P.stash.length >= STASH_SIZE) { say('Stash is full.', '#ff8aa0'); return render(); }
    delete P.equip[s.slot]; P.stash.push(s.it);
    say(`Moved ${s.it.name} to the stash.`); saveGame(); render();
  }
  function salvage(s) {
    const v = salvageValue(s.it);
    for (const k in v) P.mats[k] += v[k];
    P.stash.splice(s.i, 1); P.stats.salvaged++; selUid = null;
    say(`Salvaged into ${Object.entries(v).filter(([, n]) => n).map(([k, n]) => `${n} ${MATS[k].name}`).join(', ')}.`, '#bfe8ff');
    saveGame(); render();
  }
  function bindLoadout() {
    bindItems();
    $('stFilter').onchange = e => { filter = e.target.value; render(); };
    $('hubMain').querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { sortStash(P, b.dataset.sort); saveGame(); render(); });
    $('btnSalvJunk').onclick = () => {
      let n = 0;
      for (let i = P.stash.length - 1; i >= 0; i--) if (P.stash[i].rarity <= 1 && !P.stash[i].plus) { const v = salvageValue(P.stash[i]); for (const k in v) P.mats[k] += v[k]; P.stash.splice(i, 1); n++; }
      P.stats.salvaged += n; selUid = null; say(n ? `Salvaged ${n} items.` : 'Nothing to salvage.', '#bfe8ff'); saveGame(); render();
    };
    const s = findSel();
    if ($('hEquip')) $('hEquip').onclick = () => equip(s);
    if ($('hUnequip')) $('hUnequip').onclick = () => unequip(s);
    if ($('hSalvage')) $('hSalvage').onclick = () => salvage(s);
    if ($('hToForge')) $('hToForge').onclick = () => { tab = 'forge'; msg = ''; render(); };
  }

  // ---------- forge ----------
  function forgeHTML() {
    const eq = EQUIP_SLOTS.filter(k => P.equip[k]).map(k => slotHTML(P.equip[k])).join('');
    const st = P.stash.filter(it => it.rarity >= 1).map(it => slotHTML(it)).join('');
    return `<div class="lgrid">
      <div class="lcol wide"><h4>EQUIPPED</h4><div class="stash small">${eq}</div><h4>STASH <small>Magic and better</small></h4><div class="stash">${st || '<span class="sub">No items yet.</span>'}</div></div>
      <div class="lcol">${detailHTML(forgeActions)}${msg ? `<p class="hmsg" style="color:${msgCol}">${msg}</p>` : ''}</div>
      <div class="lcol"><h4>THE FORGE</h4><div class="forgeHelp">
        <p><b>Upgrade</b>: +10% to every stat per level, up to +${MAX_PLUS}. From +5 the forge can fail (materials are used up, the item is safe).</p>
        <p><b>Reforge</b>: re-rolls the values and tiers (T1 best, T5 worst) of all affixes.</p>
        <p><b>Ascend</b>: turns a Legendary into a <span style="color:#ff3d6e">Mythic</span> with a second legendary power and an extra affix.</p>
        <p><b>Salvage</b> gear for Dust and Shards. Star Cores drop from bosses and Legendary gear.</p></div></div>
    </div>`;
  }
  function forgeActions(s) {
    const it = s.it, uc = upgradeCost(it), rc = reforgeCost(it);
    let h = '';
    if ((it.plus || 0) < MAX_PLUS) h += `<button class="pbtn sm" id="fUp" ${canAfford(P, uc) ? '' : 'disabled'}>UPGRADE to +${(it.plus || 0) + 1}</button><div class="cost">${costHTML(uc)} &middot; ${Math.round(uc.chance * 100)}% success</div>`;
    else h += `<div class="cost">Fully upgraded.</div>`;
    if (it.affixes.length) h += `<button class="pbtn sm" id="fRe" ${canAfford(P, rc) ? '' : 'disabled'}>REFORGE AFFIXES</button><div class="cost">${costHTML(rc)}</div>`;
    if (it.rarity === 4) h += `<button class="pbtn sm mythic" id="fAsc" ${canAfford(P, ASCEND_COST) ? '' : 'disabled'}>ASCEND TO MYTHIC</button><div class="cost">${costHTML(ASCEND_COST)}</div>`;
    if (!s.slot) h += `<button class="pbtn sm danger" id="fSal">SALVAGE</button>`;
    return h;
  }
  function bindForge() {
    bindItems();
    const s = findSel(); if (!s) return;
    const it = s.it;
    if ($('fUp')) $('fUp').onclick = () => {
      const c = upgradeCost(it); if (!canAfford(P, c)) return;
      pay(P, c); P.stats.crafts++;
      if (upgradeItem(it) === 'ok') say(`Success! ${it.name} is now +${it.plus}.`, '#9aff8a');
      else say('The forge sputtered. Materials were used up, but the item is fine.', '#ff8aa0');
      saveGame(); render();
      const tip = $('htip'); if (tip) { tip.classList.add('flash'); }
    };
    if ($('fRe')) $('fRe').onclick = () => { const c = reforgeCost(it); if (!canAfford(P, c)) return; pay(P, c); reforgeItem(it); P.stats.crafts++; say('Affixes reforged.', '#c9a8ff'); saveGame(); render(); };
    if ($('fAsc')) $('fAsc').onclick = () => { if (!canAfford(P, ASCEND_COST)) return; pay(P, ASCEND_COST); ascendItem(it); P.stats.crafts++; P.stats.mythics++; say(`${it.name} ascended to Mythic!`, '#ff3d6e'); saveGame(); render(); };
    if ($('fSal')) $('fSal').onclick = () => salvage(s);
  }

  // ---------- shop ----------
  function shopItems() {
    const L = P.level;
    return [
      { id: 'pot', name: 'Healing Potion', desc: 'Restores 45% life. Carry up to 5.', cost: { gold: 20 + L * 4 }, ok: P.potions < 5 },
      { id: 'armory', name: 'Armory Crate', desc: 'One random item, Magic or better.', cost: { gold: 80 + L * 30 }, ok: P.stash.length < STASH_SIZE },
      { id: 'prism', name: 'Prism Crate', desc: 'One random item, Rare or better.', cost: { gold: 350 + L * 70, shards: 2 }, ok: P.stash.length < STASH_SIZE },
      { id: 'relic', name: 'Relic Crate', desc: 'One random item, Epic or better, with a shot at Legendary and Mythic.', cost: { gold: 1200 + L * 150, shards: 8, cores: 1 }, ok: P.stash.length < STASH_SIZE },
      { id: 'dust', name: 'Dust Bundle', desc: '15 Glimmer Dust for upgrades.', cost: { gold: 150 + L * 10 }, ok: true },
    ];
  }
  function shopHTML() {
    return `<div class="shop">${shopItems().map(s => `<div class="shopcard"><b>${s.name}</b><p>${s.desc}</p><div class="cost">${costHTML(s.cost)}</div>
      <button class="pbtn sm" data-buy="${s.id}" ${s.ok && canAfford(P, s.cost) ? '' : 'disabled'}>BUY</button></div>`).join('')}</div>
      ${msg ? `<p class="hmsg" style="color:${msgCol}">${msg}</p>` : ''}`;
  }
  function bindShop() {
    $('hubMain').querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      const s = shopItems().find(x => x.id === b.dataset.buy);
      if (!s.ok || !canAfford(P, s.cost)) return;
      pay(P, s.cost);
      if (s.id === 'pot') { P.potions++; say('Bought a potion.', '#ff8aa0'); }
      else if (s.id === 'dust') { P.mats.dust += 15; say('+15 Glimmer Dust.', '#bfe8ff'); }
      else {
        const minR = { armory: 1, prism: 2, relic: 3 }[s.id], bonus = { armory: 0.5, prism: 1, relic: 2 }[s.id];
        const it = makeItem(P.hero, P.level + 1, rollRarity(0, bonus, minR));
        P.stash.push(it); selUid = it.uid;
        say(`Got <span style="color:${RARITIES[it.rarity].color}">${it.name}</span> (${RARITIES[it.rarity].name}). It's in your stash.`);
      }
      saveGame(); render();
    });
  }

  // ---------- records ----------
  function recordsHTML() {
    const st = P.stats;
    const rate = st.raids ? Math.round(st.extracts / st.raids * 100) : 0;
    const cells = [['Raids', st.raids], ['Extracted', st.extracts], ['Lost', st.deaths], ['Success', rate + '%'], ['Kills', st.kills], ['Bosses', st.bossKills],
      ['Longest raid', fmtTime(st.longestRaid)], ['Peak threat', st.peakThreat], ['Items banked', st.itemsExtracted], ['Legendaries', st.legendaries], ['Mythics', st.mythics], ['Gold banked', st.goldEarned]];
    const zn = id => (ZONES.find(z => z.id === id) || {}).name || id;
    const hist = P.history.length ? `<table class="hist"><tr><th>When</th><th>Mission</th><th>Time</th><th>Result</th><th>Kills</th><th>Items</th><th>Gold</th></tr>${P.history.map(r =>
      `<tr><td>${new Date(r.at).toLocaleDateString()}</td><td>${zn(r.zone)} T${r.tier}</td><td>${fmtTime(r.time)}</td><td class="${r.result === 'extracted' ? 'ok' : 'bad'}">${r.result}</td><td>${r.kills}</td><td style="color:${r.best >= 0 ? RARITIES[r.best].color : '#fff'}">${r.items}</td><td>${r.gold}</td></tr>`).join('')}</table>` : '<p class="sub">No raids yet. Deploy from the Missions tab.</p>';
    return `<div class="rgrid"><div><h4>LIFETIME</h4><div class="statgrid big">${cells.map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join('')}</div>
      <h4>SAVE DATA</h4><p class="sub small">Your progress saves in this browser. Copy the code to back it up or move it to another device.</p>
      <textarea id="saveCode" rows="3" placeholder="Paste a save code here to import"></textarea>
      <div class="hactions"><button class="pbtn sm" id="btnExport">EXPORT CODE</button><button class="pbtn sm ghost" id="btnImport">IMPORT CODE</button><button class="pbtn sm danger" id="btnReset">DELETE HERO</button></div>
      ${msg ? `<p class="hmsg" style="color:${msgCol}">${msg}</p>` : ''}</div>
      <div><h4>RECENT RAIDS</h4>${hist}</div></div>`;
  }
  function bindRecords() {
    $('btnExport').onclick = () => {
      const t = $('saveCode'); t.value = exportCode(); t.select();
      try { navigator.clipboard.writeText(t.value); say('Save code copied to clipboard.', '#9aff8a'); } catch (e) { say('Save code ready. Copy it from the box.', '#9aff8a'); }
      const v = t.value; render(); $('saveCode').value = v;
    };
    $('btnImport').onclick = () => {
      try { importCode($('saveCode').value); P = profileFor(DB.active) || profileFor(Object.keys(DB.heroes)[0]); if (!P) return UI.showTitle(); say('Save imported.', '#9aff8a'); render(); }
      catch (e) { say('That code could not be read.', '#ff8aa0'); render(); }
    };
    const r = $('btnReset');
    r.onclick = () => {
      if (!r.dataset.armed) { r.dataset.armed = '1'; r.textContent = 'CLICK AGAIN TO DELETE'; return; }
      deleteProfile(P.hero); P = null; UI.showTitle();
    };
  }

  return { show, hide, render };
})();
