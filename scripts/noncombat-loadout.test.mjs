import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FIELD_EQUIPMENT_DEFINITIONS } from '../src/field-equipment-system.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [ui, css, game, main] = await Promise.all([
  read('../src/rpg-ui.js'),
  read('../src/rpg-ui.css'),
  read('../src/game.js'),
  read('../src/main.js')
]);

assert.doesNotMatch(ui, /\b(?:weapon|weapons|firearm|ammunition|ammo)\b/i,
  'The player interface must not expose a weapons or ammunition loadout.');
assert.doesNotMatch(ui, /data-loadout=["']weapons["']|radial-weapons-item|NAIJA_WEAPON_SYSTEM/i,
  'Weapon tray, radial-menu and runtime hooks must be absent.');
assert.doesNotMatch(css, /radial-weapons-item|weapons-loadout|weapon-row/i,
  'The interface stylesheet must not retain weapons-only UI.');
assert.doesNotMatch(game + main, /NAIJA_WEAPON_SYSTEM|createWeaponSystem|WeaponSystem/i,
  'The game entry points must not register a weapon runtime.');
assert.doesNotMatch(game, /sparNearest/i,
  'The game API must not expose the retired NPC sparring interaction.');

const allowedItems = ['field-radio', 'repair-kit', 'survey-beacon', 'scout-drone', 'id-scanner', 'holo-map', 'access-key'];
assert.deepEqual(
  FIELD_EQUIPMENT_DEFINITIONS.map(item => item.id).sort(),
  allowedItems.slice().sort(),
  'Only the approved communication, maintenance, navigation and scouting utilities may be carried.'
);
assert.ok(
  FIELD_EQUIPMENT_DEFINITIONS.every(item =>
    ['communication', 'maintenance', 'navigation', 'remote-scouting', 'identification', 'access'].includes(item.kind)
  ),
  'Every carried item must remain non-combat utility equipment.'
);

console.log('Non-combat loadout checks passed: no weapons UI/runtime; utility equipment only.');
