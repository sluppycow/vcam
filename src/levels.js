import { G } from './state.js';
import { buildMap } from './map.js';
import { spawnPeople } from './suspects.js';
import { buildHouseMap, spawnHousePeople } from './level_house.js';
import { buildWarehouseMap, spawnWarehousePeople } from './level_warehouse.js';
import { buildMotelMap, spawnMotelPeople } from './level_motel.js';
import { buildBankMap, spawnBankPeople } from './level_bank.js';
import { resetWorldLife } from './worldlife.js';

export const LEVELS = [
  {
    id: 'gas',
    num: '01',
    short: 'QUIK STOP',
    name: 'QUIK STOP 24HR',
    address: '4TH & DELMAR',
    code: '211',
    kick: '211 IN PROGRESS · QUIK STOP · 4TH & DELMAR',
    call: '2-11 ARMED ROBBERY · QUIK STOP 24HR · HOSTAGES INSIDE',
    dispatch: 'Dispatch to SF-Unit 04: 2-11 in progress, Quik Stop, 4th and Delmar. Multiple armed suspects inside, clerk possibly held. You are first on scene. Use caution.',
    spawn: [1.8, 13.5, 0.05],
    spawns: [[1.8, 13.5, 0.05], [3.1, 13.7, 0.05], [0.5, 13.7, 0.05], [2.45, 14.9, 0.05]],
    build: (q) => buildMap(q),
    spawnPeople: () => spawnPeople(),
  },
  {
    id: 'house',
    num: '02',
    short: 'OAKRIDGE',
    name: 'OAKRIDGE HOUSE',
    address: '1428 OAKRIDGE LN',
    code: '417',
    kick: '417 WARRANT · OAKRIDGE HOUSE · 1428 OAKRIDGE LN',
    call: '417 HIGH-RISK WARRANT · OAKRIDGE HOUSE · BARRICADED SUSPECTS',
    dispatch: 'Dispatch to SF-Unit 04: High-risk warrant service, 1428 Oakridge Lane. Armed suspects barricaded inside a single-story residence, possible civilians on scene. Approach with caution.',
    spawn: [0.2, 14.5, 0.0],
    spawns: [[0.2, 14.5, 0.0], [1.5, 14.7, 0.0], [-1.1, 14.7, 0.0], [0.85, 15.8, 0.0]],
    build: (q) => buildHouseMap(q),
    spawnPeople: () => spawnHousePeople(),
  },
  {
    id: 'warehouse',
    num: '03',
    short: 'WAREHOUSE',
    name: 'INDUSTRIAL WAREHOUSE',
    address: '890 INDUSTRIAL WAY',
    code: '211',
    kick: '211 RAID · INDUSTRIAL WAREHOUSE · 890 INDUSTRIAL WAY',
    call: '211 NARCOTICS STASH · INDUSTRIAL WAREHOUSE · ARMED CREW',
    dispatch: 'Dispatch to SF-Unit 04: Armed crew reported inside Unit B, 890 Industrial Way. Loading bay partially open, possible workers held inside. Clear all sectors.',
    spawn: [0.0, 14.5, 0.0],
    spawns: [[0.0, 14.5, 0.0], [1.3, 14.7, 0.0], [-1.3, 14.7, 0.0], [0.65, 15.8, 0.0]],
    build: (q) => buildWarehouseMap(q),
    spawnPeople: () => spawnWarehousePeople(),
  },
  {
    id: 'motel',
    num: '04',
    short: 'MOTEL',
    name: 'STARLIGHT MOTEL',
    address: '412 ROUTE 66',
    code: '417',
    kick: '417 SHOTS FIRED · STARLIGHT MOTEL · 412 ROUTE 66',
    call: '417 BARRICADED CREW · STARLIGHT MOTEL · COURTYARD & ROOMS',
    dispatch: 'Dispatch to SF-Unit 04: Shots fired and armed suspects barricaded across the Starlight Motel courtyard, 412 Route 66. Clerk and guests reported held in rooms. Clear every room.',
    spawn: [1.0, 14.5, 0.12],
    spawns: [[1.0, 14.5, 0.12], [2.4, 14.7, 0.12], [-0.4, 14.7, 0.12], [1.6, 15.9, 0.12]],
    build: (q) => buildMotelMap(q),
    spawnPeople: () => spawnMotelPeople(),
  },
  {
    id: 'bank',
    num: '05',
    short: 'METRO BANK',
    name: 'FIRST METRO BANK',
    address: '200 COMMERCE AVE',
    code: '211',
    kick: '211 BANK ROBBERY · FIRST METRO BANK · 200 COMMERCE AVE',
    call: '2-11 AFTER-HOURS HEIST · FIRST METRO BANK · VAULT BREACH',
    dispatch: 'Dispatch to SF-Unit 04: Silent alarm at First Metro Bank, 200 Commerce Avenue. Armed crew inside the teller lobby and vault corridor, staff held hostage. Move in carefully.',
    spawn: [0.0, 15.2, 0.0],
    spawns: [[0.0, 15.2, 0.0], [1.4, 15.4, 0.0], [-1.4, 15.4, 0.0], [0.7, 16.5, 0.0]],
    build: (q) => buildBankMap(q),
    spawnPeople: () => spawnBankPeople(),
  },
];

export function getLevel(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

export function loadSavedLevel() {
  const p = new URLSearchParams(location.search).get('level');
  if (p && LEVELS.some((l) => l.id === p)) return p;
  try {
    const s = localStorage.getItem('vcam.level');
    if (s && LEVELS.some((l) => l.id === s)) return s;
  } catch (e) {}
  return LEVELS[0].id;
}

export function saveLevel(id) {
  try { localStorage.setItem('vcam.level', getLevel(id).id); } catch (e) {}
}

export function nextLevelId(id) {
  const i = LEVELS.findIndex((l) => l.id === id);
  return LEVELS[(i >= 0 ? i + 1 : 1) % LEVELS.length].id;
}

export function clearWorld(keep = []) {
  const keepSet = new Set(keep.filter(Boolean));
  const scene = G.scene;
  if (scene) {
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const ch = scene.children[i];
      if (!keepSet.has(ch)) scene.remove(ch);
    }
  }
  G.solids.length = 0;
  G.boxes.length = 0;
  G.doors.length = 0;
  G.people.length = 0;
  G.lit.length = 0;
  G.lights.length = 0;
  G.flick.length = 0;
  G.events.length = 0;
  G.soundSpots = [];
  G.humSpots = [];
  G.police = null;
  G.lightbar = null;
  G.tubes = null;
  G.cruiser = null;
  G.openSign = null;
  G.monitor = null;
  G.coolerGlow = null;
  G.updateBackCull = null;
  G.backCull = null;
  resetWorldLife();
}
