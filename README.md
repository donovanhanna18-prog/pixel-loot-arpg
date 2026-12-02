# Depths of the Shattered

An original 16-bit loot action RPG that runs in the browser. Dive through procedurally generated floors, smash packs of monsters, and chase better gear.

**Play:** https://donovanhanna18-prog.github.io/pixel-loot-arpg/

## Features

- **Two heroes**
  - **Hexweaver**: ranged caster whose hits inflict burn, poison, chill (3 chills = freeze) and shock. Skills: Plague Orb, Frost Nova, Cataclysm (detonates every ailment on a target for bonus damage).
  - **Gunblade**: hybrid fighter that slashes up close and shoots at range. Skills: Rising Slash, Bullet Storm, Overdrive (blink-strike chain into a shotgun finale).
- **Brawler-style controls**: free movement (WASD or on-screen joystick), auto-targeted basic attacks, three cooldown skills, a dash with invulnerability frames, and an optional auto-battle mode.
- **Loot**: five rarity tiers (Common, Magic, Rare, Epic, Legendary), 19 random affixes, 9 legendary powers, 8 equipment slots, upgrade arrows, selling and gambling.
- **Progression**: XP and levels, 5 attribute points and 1 skill point per level, skill ranks up to 10, skills unlock at levels 1, 3 and 6.
- **Zones** that alternate dark fantasy and sci-fi: Haunted Crypt, Neon Metropolis, Sunken Caverns, Void Station, with a boss every 5th floor. Difficulty scales forever.
- Procedural pixel-art sprites and tiles, dynamic lighting, fog-of-war minimap, autosave to your browser.

## Controls

| Action | Keyboard / mouse | Touch |
| --- | --- | --- |
| Move | WASD / arrows | Left-side joystick |
| Attack nearest | J / hold left click | ATK |
| Skills | 1 2 3 (or E R F) | Skill buttons |
| Dash | Space / right click | DASH |
| Potion | Q | POT |
| Inventory | I / Tab | BAG |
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

- `src/data.js`: zones, heroes, skills, enemies, affixes, legendary powers
- `src/loot.js`: item generation, scoring, tooltips
- `src/dungeon.js`: floor generation and map rendering
- `src/game.js`: combat, AI, status effects, rendering, HUD
- `src/sprites.js`, `src/font.js`: procedural pixel art and the bitmap font
- `src/ui.js`, `src/input.js`, `src/main.js`: menus, controls, game loop
