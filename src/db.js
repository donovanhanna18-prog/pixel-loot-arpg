// Persistent data layer: versioned save database with one profile per hero,
// stash, crafting materials, mission unlocks, lifetime stats and raid history.
//
// Schema v2 (localStorage key DB_KEY):
// { v: 2, active: heroKey, heroes: { [heroKey]: Profile } }
// Profile: { hero, level, xp, alloc, statPts, skillPts, skillRanks, equip, stash[],
//   gold, mats{dust,shards,cores}, potions, auto, kills, unlocked{zoneId: maxTier},
//   stats{...}, history[], last{zone,tier} }
const DB_KEY = 'shattered_db_v2';
const OLD_SAVE_KEY = 'shattered_depths_save_v1';
const DB_VERSION = 2;
const HISTORY_MAX = 25;

let DB = null;

function emptyStats() {
  return { raids: 0, extracts: 0, deaths: 0, bossKills: 0, kills: 0, longestRaid: 0, itemsExtracted: 0,
    legendaries: 0, mythics: 0, goldEarned: 0, peakThreat: 0, crafts: 0, salvaged: 0 };
}

function newHero(heroKey) {
  const p = { hero: heroKey, level: 1, xp: 0, alloc: { str: 0, dex: 0, int: 0, vit: 0 }, statPts: 0, skillPts: 0,
    skillRanks: [1, 1, 1], equip: {}, stash: [], gold: 50, mats: { dust: 0, shards: 0, cores: 0 }, potions: 3, auto: false, kills: 0,
    unlocked: {}, stats: emptyStats(), history: [], last: { zone: 'crypt', tier: 1 }, created: Date.now() };
  for (const z of ZONES) p.unlocked[z.id] = 1;
  p.equip.weapon = makeItem(heroKey, 1, 0, 'weapon');
  p.equip.chest = makeItem(heroKey, 1, 0, 'chest');
  p.stash.push(makeItem(heroKey, 2, 1, 'helm'), makeItem(heroKey, 2, 1, 'boots'));
  return p;
}

// Fill in any field missing from an older or hand-edited profile.
function normalizeProfile(p) {
  const d = newHero(p.hero);
  for (const k of Object.keys(d)) if (p[k] === undefined) p[k] = d[k];
  p.mats = Object.assign({ dust: 0, shards: 0, cores: 0 }, p.mats);
  p.stats = Object.assign(emptyStats(), p.stats);
  for (const z of ZONES) p.unlocked[z.id] = Math.max(1, Math.min(MAX_TIER, p.unlocked[z.id] || 1));
  p.stash = (p.stash || []).filter(Boolean).slice(0, STASH_SIZE);
  for (const it of [...p.stash, ...Object.values(p.equip)]) {
    if (!it) continue;
    it.plus = it.plus || 0;
    for (const a of it.affixes) if (!a.tier) a.tier = 3;
    if (it.uid >= ITEM_UID) ITEM_UID = it.uid + 1;
  }
  return p;
}

// v1 had a single save with a floor-descent bag. Move its bag to the stash and
// turn the deepest floor reached into mission tier unlocks.
function migrateV1(old) {
  const p = Object.assign({}, old);
  p.stash = (old.inv || []).filter(Boolean);
  delete p.inv; delete p.floor;
  const tier = Math.max(1, Math.min(MAX_TIER, Math.ceil((old.deepest || 1) / 4)));
  p.unlocked = {};
  for (const z of ZONES) p.unlocked[z.id] = tier;
  p.stats = emptyStats(); p.stats.kills = old.kills || 0;
  return normalizeProfile(p);
}

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && d.v === DB_VERSION && d.heroes) {
        for (const k of Object.keys(d.heroes)) { if (!HEROES[k]) delete d.heroes[k]; else normalizeProfile(d.heroes[k]); }
        DB = d; return DB;
      }
    }
  } catch (e) { console.warn('save unreadable', e); }
  DB = { v: DB_VERSION, active: null, heroes: {} };
  try {
    const old = JSON.parse(localStorage.getItem(OLD_SAVE_KEY));
    if (old && HEROES[old.hero]) { DB.heroes[old.hero] = migrateV1(old); DB.active = old.hero; writeDB(); }
  } catch (e) {}
  return DB;
}
function writeDB() { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) { console.warn('save failed', e); } }
function saveGame() { if (!DB || !P) return; DB.heroes[P.hero] = P; DB.active = P.hero; writeDB(); }
function profileFor(heroKey) { return DB.heroes[heroKey] || null; }
function createProfile(heroKey) { DB.heroes[heroKey] = newHero(heroKey); DB.active = heroKey; writeDB(); return DB.heroes[heroKey]; }
function deleteProfile(heroKey) { delete DB.heroes[heroKey]; if (DB.active === heroKey) DB.active = Object.keys(DB.heroes)[0] || null; writeDB(); }

// Export / import as a text code (downloads are blocked inside some embeds, so we use copy/paste).
function exportCode() { return btoa(unescape(encodeURIComponent(JSON.stringify(DB)))); }
function importCode(code) {
  const d = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!d || d.v !== DB_VERSION || typeof d.heroes !== 'object') throw new Error('Not a valid save code');
  for (const k of Object.keys(d.heroes)) { if (!HEROES[k]) delete d.heroes[k]; else normalizeProfile(d.heroes[k]); }
  DB = d; writeDB();
  return DB;
}

// ---------- stash helpers ----------
function stashAdd(p, it) { if (p.stash.length >= STASH_SIZE) return false; p.stash.push(it); return true; }
function recordRaid(p, entry) {
  p.history.unshift(entry);
  if (p.history.length > HISTORY_MAX) p.history.length = HISTORY_MAX;
}
function sortStash(p, mode) {
  const key = { power: it => -itemScore(it, p.hero), rarity: it => -(it.rarity * 1000 + it.ilvl), type: it => ITEM_TYPES.indexOf(it.type) * 1000 - itemScore(it, p.hero) }[mode];
  p.stash.sort((a, b) => key(a) - key(b));
}
