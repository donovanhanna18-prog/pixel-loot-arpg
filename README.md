# Depths of the Shattered

An original loot action RPG with extraction missions that runs in the browser. Gear up at your base, deploy into an open map, grab loot while the threat rises, and get out alive to keep it.

**Play:** https://donovanhanna18-prog.github.io/pixel-loot-arpg/

## Features

- **Two heroes**, each with its own save profile
  - **Hexweaver**: ranged caster whose hits inflict burn, poison, chill (3 chills = freeze) and shock. Skills: Plague Orb, Frost Nova, Cataclysm.
  - **Gunblade**: hybrid fighter that slashes up close and shoots at range. Skills: Rising Slash, Bullet Storm, Overdrive.
- **Home base** with five tabs: Missions (4 zones x 10 tiers), Loadout (equip from a 120-slot stash), Forge, Shop, Records.
- **Extraction missions**
  - Open maps with cover. Walls block shots, lasers and line of sight; mortars lob over them.
  - Threat rises every minute: waves come faster and bigger, with more elites and better loot.
  - Bosses arrive at 2:30 and then every 3 minutes. Supply caches drop every 35 seconds.
  - Extraction beacons open at 0:45. Stand in one for 6 seconds to bank your backpack.
  - Go down and you lose the 16-slot backpack, raid gold and materials. Equipped gear and XP are always kept.
- **Bosses with mechanics**
  - Bone Colossus: slams, bone rings, spiral storm, charges, summons.
  - Mech Overlord: sweeping lasers, homing missiles, and a shield held up by pylons at 66% and 33% life.
  - Gloom Mother: poison puddles, bubble waves, a crushing leap, and a split at 50% life.
  - Void Sentinel: phase-shift teleports, spirals, a gravity well that pulls you in before a nova, and starfall.
  - All bosses enrage below 40% life.
- **Enemies**: melee, fast, ranged and brute types in every zone, plus bombers that explode, chargers that lunge, and mortars.
- **Loot**
  - Six rarities: Common, Magic, Rare, Epic, Legendary, Mythic.
  - Affix tiers T1 to T5, which improve with item level.
  - Base-item bonuses and 9 legendary powers. Mythics carry two.
- **Forge**
  - Upgrade items to +10, at +10% stats per level. From +5 an upgrade can fail.
  - Reforge affix rolls, ascend a Legendary into a Mythic, and salvage gear for Glimmer Dust, Prism Shards and Star Cores.
- **Save data**: versioned saves (with migration from older saves), lifetime stats, raid history, and export/import codes for backups.

## Controls

| Action | Keyboard / mouse | Touch |
| --- | --- | --- |
| Move | WASD / arrows | Left-side joystick |
| Attack nearest | J / hold left click | ATK |
| Skills | 1 2 3 (or E R F) | Skill buttons |
| Dash | Space / right click | DASH |
| Potion | Q | POT |
| Backpack (in raid) | I / Tab | PACK |
| Hero sheet | C | HERO |
| Auto battle | T | AUTO |
| Minimap | M | |

## Running locally

No build step. Serve the folder with any static server:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Code layout

- `src/data.js`: zones, heroes, skills, enemies, affixes, rarities, materials
- `src/loot.js`: item generation, affix tiers, upgrades, reforge, ascend, salvage, tooltips
- `src/db.js`: save database (v2 schema, per-hero profiles, stash, history, export/import, v1 migration)
- `src/mission.js`: open map generation, threat waves, supply drops, extraction, raid results
- `src/bosses.js`: boss move kits and phase mechanics
- `src/game.js`: combat, enemy AI, status effects, rendering, HUD
- `src/hub.js`: home base (missions, loadout, forge, shop, records)
- `src/ui.js`: title, backpack, hero sheet, raid summary
- `src/paint.js`, `src/world.js`, `src/sprites.js`, `src/font.js`: procedural art and text
- `src/input.js`, `src/main.js`: controls and game loop
