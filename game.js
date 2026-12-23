'use strict';
// =====================================================================
//  OUTBREAK PROTOCOL — vertical slice prototype (GDD v1.1 §11)
//  All tuning lives in CONFIG. Values are GDD initial targets.
// =====================================================================
const CONFIG = {
  cols: 12, rows: 18,
  startSupplies: 500, supplyCap: 9999,
  waveReward: w => 120 + 15 * w,          // §9.2
  hqHP: 1000,                              // §8.2 solo
  basePower: 10, generatorPower: 5,        // §3.3
  setupTime: 30, buildTime: 15, portalWarn: 3, // §2.2, §10.1
  biomassCap: 150, dropDecay: 10,          // §9.1
  autoCollect: true, autoCollectDelay: 1.0, autoCollectSpeed: 9,   // drops drift to the HQ and are collected ~1 s after they land          // §9.1
  genIncomeEvery: 5,                       // generator payout interval (s); ticks in combat + build phases, paused during setup
  sellRefund: 0.5, repairFrac: 0.25,       // §3.5
  upgradeCostMult: [0.8, 1.3],             // §7 (L2, L3)
  detourMult: 1.5,                         // §3.2 attack-blocker rule
  wallCost: 8, structCost: 16,             // weighted pass-through cost (tiles) of a barricade / other structure when zombies must chew through
  rockScrap: 35,                           // supplies awarded for clearing a mountain/rock tile
  meleeDps: 10, buildEnemyRadius: 1,       // §3.2
  structures: {
    sentry:    { name: 'Sentry Turret', short: 'SENTRY', cost: 100, power: 2, hp: 150, range: 3, dmg: 10, rate: 0.5 },
    barricade: { name: 'Barricade', short: 'BARR', cost: 25, power: 0, hp: 300 },
    generator: { name: 'Generator', short: 'GEN', cost: 120, power: 0, supply: 5, income: [5, 8, 12], hp: 200 },   // income[level-1] supplies paid every genIncomeEvery seconds
    incinerator:{ name: 'Incinerator', short: 'INCIN', cost: 200, power: 3, hp: 180, range: 2, dps: 30, burnDps: 5, burnDur: 3, coneDeg: 70 },
    cryo:      { name: 'Cryo Sprayer', short: 'CRYO', cost: 150, power: 3, hp: 120, range: 2, slow: 0.4, slowDur: 1.5, coneDeg: 70 },
    railgun:   { name: 'Railgun', short: 'RAIL', cost: 350, power: 5, hp: 140, range: 6, dmg: 80, rate: 2.5, pierce: 2, h: 2 },
  },
  trayOrder: ['sentry', 'barricade', 'generator', 'incinerator', 'cryo', 'railgun'],
  // §7 in-mission upgrades. Each fn mutates the stat block for that level.
  upgrades: {
    sentry:     [s => { s.dmg *= 1.5; }, s => { s.range += 1; s.dmg *= 1.25; }],
    cryo:       [s => { s.slow = 0.55; }, s => { s.range += 1; }],
    incinerator:[s => { s.dps *= 1.4; }, s => { s.burnSpread = true; }],
    railgun:    [s => { s.rate = 2.0; }, s => { s.pierce = 4; }],
    barricade:  [s => { s.hp = 600; }, s => { s.reflect = 5; }],
    generator:  [s => { s.income = 8; }, s => { s.income = 12; }],
  },
  upgradeText: {
    sentry: ['+50% damage', '+1 range, +25% damage'], cryo: ['Slow 40%→55%', 'Cone +1 tile'],
    incinerator: ['+40% DPS', 'Burn spreads on death'], railgun: ['Cadence 2.5→2.0 s', 'Pierce 2→4'],
    barricade: ['HP 300→600', 'Reflect 5 dmg/hit'], generator: ['Income 5→8', 'Income 8→12'],
  },
  enemies: { // §5
    shambler: { hp: 60, speed: 1.0, armor: 0, breach: 30, cost: 10, bio: 2, sup: 1, r: 0.28, color: '#7d9b6a' },
    runner:   { hp: 35, speed: 2.2, armor: 0, breach: 15, cost: 14, bio: 2, sup: 2, r: 0.22, color: '#c6e05a' },
    bloater:  { hp: 220, speed: 0.7, armor: 0, breach: 60, cost: 28, bio: 7, sup: 5, r: 0.40, color: '#8d6bb0', gas: { dps: 10, dur: 4, size: 2 } },
    spitter:  { hp: 90, speed: 1.0, armor: 0, breach: 20, cost: 22, bio: 5, sup: 4, r: 0.28, color: '#e3c93b', range: 2, dmg: 12, rate: 2 },
    brute:    { hp: 400, speed: 0.8, armor: 0.5, breach: 150, cost: 65, bio: 14, sup: 10, r: 0.42, color: '#a8443a', structDps: 20 },
    boss:     { hp: 3500, speed: 0.6, armor: 0.25, breach: 400, cost: 400, bio: 60, sup: 150, r: 0.6, color: '#d1305a', structDps: 20 },
  },
  boss: { addPhaseAt: 0.66, addEvery: 5, addCount: 2, addType: 'runner', enrageAt: 0.33, enrageMult: 1.3 },
  abilities: { // §9.4
    napalm: { name: 'NAPALM', cost: 40, size: 3, dmg: 60, burnDps: 5, burnDur: 3 },
    surge:  { name: 'SURGE', cost: 25, mult: 1.3, dur: 8 },
    ebarr:  { name: 'E-BARR', cost: 20, hp: 200 },
    toxin:  { name: 'TOXIN', cost: 35, dps: 60, dur: 10 },
  },
  // Budget B(w) = 90 + 60(w-1). Authored compositions (Screamer cut from slice; wave 6 Screamers -> Spitters).
  waves: [
    { shambler: 9 },                                                       // 90
    { shambler: 9, runner: 4 },                                            // 146/150
    { shambler: 8, runner: 3, bloater: 3 },                                // 206/210
    { shambler: 8, runner: 3, bloater: 2, spitter: 4 },                    // 266/270
    { shambler: 9, runner: 4, bloater: 3, spitter: 4 },                    // 318/330
    { brute: 3, shambler: 8, runner: 4, spitter: 2 },                      // 375/390
    { brute: 3, shambler: 8, runner: 5, bloater: 2, spitter: 2 },          // 445/450
    { brute: 4, shambler: 8, runner: 5, bloater: 1, spitter: 3 },          // 504/510
    { brute: 4, shambler: 10, runner: 6, bloater: 2, spitter: 3 },         // 566/570
    { boss: 1, brute: 2, shambler: 10 },                                   // 630/630
  ],
  spawnInterval: w => w === 1 ? 2.5 : Math.max(1.2, 30 / CONFIG.waveCount(w)), // open map: slightly slower trickle (was max(1.0, 26/n))
  waveCount: w => Object.values(CONFIG.waves[w - 1]).reduce((a, b) => a + b, 0),
  // Per-map pacing overrides. The open field has ~2.5x shorter paths and pressure from every side,
  // so it pays more per wave clear. Gamma keeps pure GDD values.
  mapTuning: { open: { rewardMult: 1.7 }, gamma: { rewardMult: 1.0 } },
  stars: [0.75, 0.40, 0],                  // §2.2
  samples: { base: 15, perWave: 2 },       // §9.2
};

// ---------------- map: Checkpoint Gamma ----------------
const W = CONFIG.cols, H = CONFIG.rows;
const T_OPEN = 0, T_WALL = 1, T_ENTRY = 2, T_HQ = 3, T_GOAL = 4;
// ---- maps. Default 'open' (BioDefense-style, zombies from all sides). Alternate: ?map=gamma ----
const MAPS = {
  open: {
    id: 'open', name: 'OPEN FIELD',
    hq: { c: 5, r: 9, w: 2, h: 2 },                 // HQ 2x2, slightly below center
    // zombies walk in from ANY tile on the 1-tile border ring (unbuildable entry margin), from just off-screen
    rocks: [[3, 3], [8, 2], [1, 8], [10, 10], [3, 14], [8, 15], [6, 5], [5, 14]],
    // which edges spawn each wave (indicators pulse 3 s before)
    waveEdges: [['N'], ['S'], ['N', 'E'], ['W', 'S'], ['N', 'E', 'S'], ['W', 'N', 'E'], ['N', 'E', 'S', 'W'], ['S', 'W', 'N'], ['N', 'E', 'S', 'W'], ['N', 'E', 'S', 'W']],
    hqDraw: { x: 6, y: 10.1, w: 2.8 },
  },
  gamma: {
    id: 'gamma', name: 'CHECKPOINT GAMMA',
    hq: { c: 4, r: 17, w: 4, h: 1 }, goals: [{ c: 5, r: 16 }, { c: 6, r: 16 }],
    entries: [{ c: 1, r: 0, e: 'N' }, { c: 2, r: 0, e: 'N' }, { c: 9, r: 0, e: 'N' }, { c: 10, r: 0, e: 'N' }],   // the two lane mouths
    block: { c: 4, r: 2, w: 4, h: 11 },
    waveEdges: null, hqDraw: { x: 6, y: 16.9, w: 4.6 },
    road: (c, r) => ((c === 1 || c === 2 || c === 9 || c === 10) && r <= 13) || (r >= 13 && r <= 16 && c >= 1 && c <= 10),
  },
};
const MAP = MAPS[new URLSearchParams(location.search).get('map')] || MAPS.open;
const terrain = new Array(W * H).fill(T_OPEN);
const hqT = MAP.hq;
for (let r = hqT.r; r < hqT.r + hqT.h; r++) for (let c = hqT.c; c < hqT.c + hqT.w; c++) terrain[r * W + c] = T_HQ;
if (MAP.block) for (let r = MAP.block.r; r < MAP.block.r + MAP.block.h; r++) for (let c = MAP.block.c; c < MAP.block.c + MAP.block.w; c++) terrain[r * W + c] = T_WALL;
(MAP.rocks || []).forEach(([c, r]) => terrain[r * W + c] = T_WALL);
const ROCK_BASE = (MAP.rocks || []).map(([c, r]) => [c, r]);
function resetRocks() { ROCK_BASE.forEach(([c, r]) => terrain[r * W + c] = T_WALL); MAP.rocks = ROCK_BASE.map(p => p.slice()); bgCache = null; }
const isRock = (c, r) => (MAP.rocks || []).some(([rc, rr]) => rc === c && rr === r);
// goals = HQ entrance tiles (orthogonally adjacent ring for the open map)
const GOALS = MAP.goals || (() => { const g = [];
  for (let c = hqT.c; c < hqT.c + hqT.w; c++) g.push({ c, r: hqT.r - 1 }, { c, r: hqT.r + hqT.h });
  for (let r = hqT.r; r < hqT.r + hqT.h; r++) g.push({ c: hqT.c - 1, r }, { c: hqT.c + hqT.w, r });
  return g; })();
const HQ_CENTER = { x: hqT.c + hqT.w / 2, y: hqT.r + hqT.h / 2 };
// ---- edge entry: zombies spawn ~1 tile outside the map and walk in. Open map: the whole border ring is the (unbuildable) entry margin.
const ENTRY = MAP.entries || (() => { const o = [];
  for (let c = 0; c < W; c++) o.push({ c, r: 0, e: 'N' }, { c, r: H - 1, e: 'S' });
  for (let r = 1; r < H - 1; r++) o.push({ c: 0, r, e: 'W' }, { c: W - 1, r, e: 'E' });
  return o; })().filter(p => terrain[p.r * W + p.c] === T_OPEN);
ENTRY.forEach(p => terrain[p.r * W + p.c] = T_ENTRY);
const ENTRY_BY_EDGE = {}; ENTRY.forEach(p => (ENTRY_BY_EDGE[p.e] = ENTRY_BY_EDGE[p.e] || []).push(p));
const ALL_EDGES = ['N', 'E', 'S', 'W'].filter(e => ENTRY_BY_EDGE[e]);
GOALS.forEach(g => terrain[g.r * W + g.c] = T_GOAL);
function waveEdges(w) { // edges zombies enter from in wave w
  if (!MAP.waveEdges) return ALL_EDGES;
  return MAP.waveEdges[(w - 1) % MAP.waveEdges.length].filter(e => ENTRY_BY_EDGE[e]);
}
const idx = (c, r) => r * W + c;
const eIdx = e => idx(Math.max(0, Math.min(W - 1, Math.floor(e.x))), Math.max(0, Math.min(H - 1, Math.floor(e.y))));   // enemies may be up to ~1 tile off-grid while walking in
const inB = (c, r) => c >= 0 && r >= 0 && c < W && r < H;

// ---------------- state ----------------
const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';
let G;
function newGame() {
  G = {
    phase: 'setup', timer: CONFIG.setupTime, wave: 0, cleared: 0,
    supplies: CONFIG.startSupplies, biomass: 0, hq: CONFIG.hqHP,
    structs: [], enemies: [], drops: [], gas: [], fx: [], spawnQ: [], spawnT: 0,
    occ: new Array(W * H).fill(null), buildSeq: 0, built: 0, kills: 0,
    surgeUntil: -1, time: 0, speed: 1, over: false, autoCollect: CONFIG.autoCollect,
  };
  resetRocks();
  recomputeField();
  sel = null; buildType = null; abilityMode = null; ghost = null;
  const ab = document.getElementById('bAuto'); if (ab) { ab.textContent = 'AUTO ☣ ' + (G.autoCollect ? 'ON' : 'OFF'); ab.classList.toggle('off', !G.autoCollect); }
  hideSheet(); hideRock(); hideConfirm(); refreshTray();
  document.getElementById('results').style.display = 'none';
}

// ---------------- flow fields ----------------
const INF = 1e9;
let field = null, fieldIgnore = null;
function bfs(blocked) {
  const d = new Array(W * H).fill(INF), q = [];
  GOALS.forEach(g => { d[idx(g.c, g.r)] = 0; q.push(idx(g.c, g.r)); });
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % W, r = (i / W) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr; if (!inB(nc, nr)) continue;
      const ni = idx(nc, nr), t = terrain[ni];
      if (t === T_WALL || t === T_HQ || d[ni] !== INF || blocked(ni)) continue;
      d[ni] = d[i] + 1; q.push(ni);
    }
  }
  return d;
}
function dijkstraPass() {   // structures are passable at a cost: barricades cheaper than turrets/generators, so zombies chew through walls first
  const d = new Array(W * H).fill(INF), done = new Array(W * H).fill(false);
  GOALS.forEach(g => { d[idx(g.c, g.r)] = 0; });
  for (;;) {
    let i = -1, best = INF;
    for (let k = 0; k < d.length; k++) if (!done[k] && d[k] < best) { best = d[k]; i = k; }
    if (i < 0) break; done[i] = true;
    const c = i % W, r = (i / W) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr; if (!inB(nc, nr)) continue;
      const ni = idx(nc, nr), t = terrain[ni]; if (t === T_WALL || t === T_HQ) continue;
      const o = G.occ[ni], cost = o ? (o.type === 'barricade' ? CONFIG.wallCost : CONFIG.structCost) : 1;
      if (d[i] + cost < d[ni]) d[ni] = d[i] + cost;
    }
  }
  return d;
}
function recomputeField() {
  field = bfs(i => G.occ[i] !== null);
  fieldIgnore = dijkstraPass();
}

// ---------------- rocks (clearable mountains) ----------------
let rockSel = null;
function showRock(c, r) { hideSheet(); rockSel = { c, r }; $('rocksheet').style.display = 'block'; }
function hideRock() { rockSel = null; const el = $('rocksheet'); if (el) el.style.display = 'none'; }
function clearRock() {
  if (!rockSel) return; const { c, r } = rockSel; if (!isRock(c, r)) { hideRock(); return; }
  terrain[idx(c, r)] = T_OPEN; MAP.rocks = MAP.rocks.filter(([rc, rr]) => rc !== c || rr !== r);
  G.supplies = Math.min(CONFIG.supplyCap, G.supplies + CONFIG.rockScrap);
  addFx({ kind: 'shatter', x: c + 0.5, y: r + 0.5, t: 0.8, bits: Array.from({ length: 14 }, () => [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, 0.08 + Math.random() * 0.14, Math.random()]) });
  addFx({ kind: 'sup', x: c + 0.5, y: r + 0.2, v: CONFIG.rockScrap, gen: true, t: 1.2 });
  bgCache = null; hideRock(); recomputeField(); refreshTray(); toast('⛰ Rock cleared +' + CONFIG.rockScrap + ' ¤');
}

// ---------------- structures ----------------
function statsFor(type, level) {
  const s = Object.assign({}, CONFIG.structures[type]);
  const ups = CONFIG.upgrades[type];
  for (let l = 1; l < level; l++) ups[l - 1](s);
  return s;
}
function footprint(type, c, r) {
  const h = CONFIG.structures[type].h || 1, out = [];
  for (let k = 0; k < h; k++) out.push({ c, r: r + k });
  return out;
}
function powerCap() { return CONFIG.basePower + G.structs.filter(s => s.type === 'generator').length * CONFIG.generatorPower; }
function powerDraw() { return G.structs.reduce((a, s) => a + CONFIG.structures[s.type].power, 0); }
function updatePower() { // §3.3 brownout: newest drop first until draw <= cap; auto-reactivate
  const cap = powerCap(); let draw = powerDraw();
  const list = G.structs.slice().sort((a, b) => b.seq - a.seq);
  const was = new Set(G.structs.filter(s => !s.powered).map(s => s.id));
  G.structs.forEach(s => s.powered = true);
  for (const s of list) { if (draw <= cap) break; const p = CONFIG.structures[s.type].power; if (p > 0) { s.powered = false; draw -= p; } }
  const now = G.structs.filter(s => !s.powered);
  if (now.some(s => !was.has(s.id))) toast('⚡ BROWNOUT — newest structures powered down');
  else if (was.size && now.length < was.size) toast('⚡ Power restored — structures reactivated');
}
function enemyNear(c, r) {
  return G.enemies.some(e => Math.max(Math.abs(Math.floor(e.x) - c), Math.abs(Math.floor(e.y) - r)) <= CONFIG.buildEnemyRadius);
}
function validate(type, c, r, free) {
  const fp = footprint(type, c, r);
  for (const t of fp) {
    if (!inB(t.c, t.r)) return { ok: false, reason: '⛔ Out of bounds' };
    if (terrain[idx(t.c, t.r)] === T_ENTRY) return { ok: false, reason: '⛔ Zombie entry zone' };
    if (terrain[idx(t.c, t.r)] !== T_OPEN) return { ok: false, reason: '⛔ Can\'t build here' };
    if (G.occ[idx(t.c, t.r)]) return { ok: false, reason: '⛔ Tile occupied' };
  }
  const def = CONFIG.structures[type];
  if (!free && G.supplies < def.cost) return { ok: false, reason: '¤̸ Not enough supplies' };
  if (!free && def.power > 0 && powerDraw() + def.power > powerCap()) return { ok: false, reason: '⚡ Not enough power' };
  for (const t of fp) if (enemyNear(t.c, t.r)) return { ok: false, reason: '☣ Enemy too close' };
  // full enclosures allowed: sealed-out zombies chew through the walls (weighted pass-through field)
  return { ok: true };
}
let nextId = 1;
function place(type, c, r, free, hpOverride) {
  const v = validate(type, c, r, free); if (!v.ok) { toast(v.reason); return null; }
  const def = CONFIG.structures[type];
  // cache each enemy's remaining path length before the obstruction appears (§3.2)
  const before = G.enemies.map(e => field[eIdx(e)]);
  const s = { id: nextId++, type, c, r, level: 1, seq: G.buildSeq++, invested: free ? 0 : def.cost,
    hp: hpOverride || def.hp, maxHp: hpOverride || def.hp, cd: 0, aim: -Math.PI / 2, priority: 'FIRST', powered: true, flash: 0 };
  s.stats = statsFor(type, 1);
  if (!free) G.supplies -= def.cost;
  footprint(type, c, r).forEach(t => G.occ[idx(t.c, t.r)] = s);
  G.structs.push(s); G.built++;
  recomputeField();
  G.enemies.forEach((e, k) => {
    const nd = field[eIdx(e)];
    if (nd === INF || nd > CONFIG.detourMult * before[k]) { e.attackMode = true; e.cachedD = before[k]; }
  });
  updatePower(); refreshTray();
  return s;
}
function removeStruct(s, destroyed) {
  footprint(s.type, s.c, s.r).forEach(t => G.occ[idx(t.c, t.r)] = null);
  G.structs = G.structs.filter(x => x !== s);
  if (sel === s) hideSheet();
  if (destroyed) addFx({ kind: 'boom', x: s.c + 0.5, y: s.r + (s.stats.h || 1) / 2, t: 0.5, color: '#ff4d4d' });
  recomputeField(); updatePower(); refreshTray();
}
function damageStruct(s, amt, attacker) {
  if (!G.structs.includes(s)) return;
  s.hp -= amt; s.flash = 0.15;
  if (attacker && s.stats.reflect) hurt(attacker, s.stats.reflect, false);
  if (s.hp <= 0) removeStruct(s, true);
}
function structCenter(s) { return { x: s.c + 0.5, y: s.r + (s.stats.h || 1) / 2 }; }
function repairCost(s) { return Math.ceil(CONFIG.repairFrac * s.invested * (1 - s.hp / s.maxHp)); }
function upgradeCost(s) { if (!CONFIG.upgrades[s.type] || s.level >= 3) return null; return Math.round(CONFIG.structures[s.type].cost * CONFIG.upgradeCostMult[s.level - 1]); }

// ---------------- enemies ----------------
// random-ish spot along an edge (low-discrepancy + jitter so waves spread out), ~0.8 tile outside the map, plus the in-map tile it walks to
function entryPoint(edge) {
  const list = ENTRY_BY_EDGE[edge]; G.edgeSeq = G.edgeSeq || {};
  const s = (((G.edgeSeq[edge] === undefined ? Math.random() : G.edgeSeq[edge]) + 0.618034 + (Math.random() - 0.5) * 0.15) % 1 + 1) % 1; G.edgeSeq[edge] = s;
  const t = list[Math.min(list.length - 1, Math.floor(s * list.length))], f = 0.15 + Math.random() * 0.7, OUT = 0.8;
  if (edge === 'N') return { x: t.c + f, y: -OUT, tx: t.c + f, ty: t.r + 0.5 };
  if (edge === 'S') return { x: t.c + f, y: H + OUT, tx: t.c + f, ty: t.r + 0.5 };
  if (edge === 'W') return { x: -OUT, y: t.r + f, tx: t.c + 0.5, ty: t.r + f };
  return { x: W + OUT, y: t.r + f, tx: t.c + 0.5, ty: t.r + f };
}
function spawnEnemy(type, edge, isAdd, at) {
  const d = CONFIG.enemies[type];
  const ep = at ? null : entryPoint(edge), p = at || ep;
  G.enemies.push({ type, x: p.x, y: p.y, entering: ep ? { x: ep.tx, y: ep.ty } : null, hp: d.hp, maxHp: d.hp, d, isAdd: !!isAdd, slowAmt: 0, slowUntil: 0,
    burn: null, toxin: null, atkT: 0, spitT: 0, attackMode: false, cachedD: INF, phase: 1, addT: 0, wob: Math.random() * 6 });
}
function hurt(e, amt, ignoreArmor) {
  if (e.hp <= 0) return;
  e.hp -= ignoreArmor ? amt : amt * (1 - e.d.armor);
  e.hit = 0.1;
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  G.kills++;
  let bio = e.d.bio; if (e.isAdd) bio /= 2;
  G.drops.push({ x: e.x, y: e.y, v: bio, t: CONFIG.dropDecay, big: e.type === 'brute' || e.type === 'boss' ? 1.9 : e.type === 'bloater' || e.type === 'spitter' ? 1.35 : 1 });
  const sup = e.isAdd ? Math.floor((e.d.sup || 0) / 2) : (e.d.sup || 0);
  if (sup > 0 && !e.breached) { G.supplies = Math.min(CONFIG.supplyCap, G.supplies + sup); addFx({ kind: 'sup', x: e.x, y: e.y - 0.3, v: sup, big: e.type === 'boss' || e.type === 'brute', t: 1.1 }); }
  if (e.d.gas) G.gas.push({ x: e.x - 1, y: e.y - 1, size: e.d.gas.size, dps: e.d.gas.dps, t: e.d.gas.dur });
  if (e.burn && e.burn.spread) {
    const n = G.enemies.filter(o => o !== e && o.hp > 0 && dist(o, e) < 1.2).sort((a, b) => dist(a, e) - dist(b, e))[0];
    if (n) n.burn = { dps: e.burn.dps, t: e.burn.dur, dur: e.burn.dur };
  }
  addFx({ kind: 'boom', x: e.x, y: e.y, t: 0.35, color: e.d.color, etype: e.type });
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function enemySpeed(e) {
  let s = e.d.speed;
  if (e.type === 'boss' && e.phase >= 3) s *= CONFIG.boss.enrageMult;
  if (G.time < e.slowUntil) s *= (1 - e.slowAmt);
  return s;
}
function remainingDist(e) { const v = field[eIdx(e)]; return v === INF ? 999 : v + (e.entering ? 1 : 0); }
function updateEnemy(e, dt) {
  // DoTs (non-stacking families)
  if (e.burn) { hurt(e, e.burn.dps * dt, false); e.burn.t -= dt; if (e.burn.t <= 0) e.burn = null; }
  if (e.toxin && e.hp > 0) { hurt(e, e.toxin.dps * dt, true); e.toxin.t -= dt; if (e.toxin.t <= 0) e.toxin = null; }
  if (e.hp <= 0) return;
  if (e.entering) {   // walking in from off-screen: straight onto the border tile, then normal flow-field pathing
    moveToward(e, e.entering.x, e.entering.y, enemySpeed(e) * dt);
    if (e.x >= 0 && e.x < W && e.y >= 0 && e.y < H) e.entering = null;
    return;
  }
  // boss phases
  if (e.type === 'boss') {
    const f = e.hp / e.maxHp;
    if (e.phase === 1 && f <= CONFIG.boss.addPhaseAt) { e.phase = 2; toast('☠ SUBJECT ZERO is spawning Runners!'); }
    if (e.phase === 2 && f <= CONFIG.boss.enrageAt) { e.phase = 3; toast('☠ SUBJECT ZERO ENRAGED'); }
    if (e.phase >= 2) { e.addT -= dt; if (e.addT <= 0) { e.addT = CONFIG.boss.addEvery; for (let k = 0; k < CONFIG.boss.addCount; k++) spawnEnemy(CONFIG.boss.addType, 0, true, { x: e.x + (k ? 0.2 : -0.2), y: e.y }); } }
  }
  // spitter ranged attack
  if (e.type === 'spitter') {
    e.spitT -= dt;
    if (e.spitT <= 0) {
      const cands = G.structs.filter(s => dist(structCenter(s), e) <= e.d.range + 0.5);
      if (cands.length) {
        const rank = s => s.type === 'generator' ? 0 : s.type === 'barricade' ? 1 : 2;
        cands.sort((a, b) => rank(a) - rank(b) || dist(structCenter(a), e) - dist(structCenter(b), e));
        const t = cands[0]; damageStruct(t, e.d.dmg, e); e.spitT = e.d.rate;
        addFx({ kind: 'spit', x: e.x, y: e.y, x2: structCenter(t).x, y2: structCenter(t).y, t: 0.3 });
      }
    }
  }
  const c = Math.floor(e.x), r = Math.floor(e.y), i = idx(c, r);
  if (GOALS.some(g => g.c === c && g.r === r)) { // breach
    G.hq -= e.d.breach; e.hp = 0; e.breached = true;
    addFx({ kind: 'breach', x: e.x, y: e.y, t: 0.6 }); toast(`💥 HQ breached −${e.d.breach}`);
    return;
  }
  if (e.attackMode && field[i] !== INF && field[i] <= CONFIG.detourMult * e.cachedD) e.attackMode = false;
  if (field[i] === INF) e.attackMode = true;
  const F = e.attackMode ? fieldIgnore : field;
  // choose next tile
  let best = null, bd = F[i];
  for (const [dc, dr] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const nc = c + dc, nr = r + dr; if (!inB(nc, nr)) continue;
    const v = F[idx(nc, nr)]; if (v < bd) { bd = v; best = { c: nc, r: nr }; }
  }
  if (!best) { // stuck: aim for tile center
    moveToward(e, c + 0.5, r + 0.5, enemySpeed(e) * dt); return;
  }
  const blocker = G.occ[idx(best.c, best.r)];
  if (blocker && e.attackMode) {
    // stand at edge of current tile and hit the structure once per second
    e.atkT -= dt;
    if (e.atkT <= 0) { e.atkT = 1; damageStruct(blocker, e.d.structDps || CONFIG.meleeDps, e); addFx({ kind: 'hit', x: best.c + 0.5, y: best.r + 0.5, t: 0.2 }); addFx({ kind: 'spark', x: (c + best.c) / 2 + 0.5, y: (r + best.r) / 2 + 0.5, t: 0.25, seed: Math.random() * 6 }); if (blocker.stats.reflect) addFx({ kind: 'reflect', x: e.x, y: e.y, t: 0.25 }); }
    e.swing = 0.25;
    moveToward(e, c + 0.5 + (best.c - c) * 0.3, r + 0.5 + (best.r - r) * 0.3, enemySpeed(e) * dt);
    return;
  }
  // move: first center on the axis we're leaving, then step into neighbor
  const tx = best.c + 0.5, ty = best.r + 0.5;
  let step = enemySpeed(e) * dt;
  if (best.c !== c) { const dy = r + 0.5 - e.y; const m = Math.min(Math.abs(dy), step); e.y += Math.sign(dy) * m; step -= m; }
  else { const dx = c + 0.5 - e.x; const m = Math.min(Math.abs(dx), step); e.x += Math.sign(dx) * m; step -= m; }
  moveToward(e, tx, ty, step);
}
function moveToward(e, tx, ty, step) {
  const dx = tx - e.x, dy = ty - e.y, L = Math.hypot(dx, dy);
  if (L <= step || L === 0) { e.x = tx; e.y = ty; } else { e.x += dx / L * step; e.y += dy / L * step; }
}

// ---------------- towers ----------------
function pickTarget(s, range) {
  const cc = structCenter(s);
  const list = G.enemies.filter(e => e.hp > 0 && dist(e, cc) <= range + 0.3);
  if (!list.length) return null;
  const hq = HQ_CENTER;
  const by = {
    FIRST: (a, b) => remainingDist(a) - remainingDist(b),
    STRONGEST: (a, b) => b.hp - a.hp,
    'CLOSEST-HQ': (a, b) => dist(a, hq) - dist(b, hq),
    SPITTERS: (a, b) => ((a.type === 'spitter' ? 0 : 1) - (b.type === 'spitter' ? 0 : 1)) || (remainingDist(a) - remainingDist(b)),
  }[s.priority];
  return list.sort(by)[0];
}
function inCone(s, e, range, deg) {
  const cc = structCenter(s); const d = dist(e, cc); if (d > range + 0.3) return false;
  let a = Math.atan2(e.y - cc.y, e.x - cc.x) - s.aim; a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= deg * Math.PI / 360 || d < 0.6;
}
function updateTower(s, dt) {
  if (s.flash > 0) s.flash -= dt;
  const st = s.stats; if (!s.powered || !st.range) return;
  const rate = G.time < G.surgeUntil ? CONFIG.abilities.surge.mult : 1;
  s.cd -= dt * rate;
  const tgt = pickTarget(s, st.range); if (!tgt) return;
  const cc = structCenter(s);
  s.aim = Math.atan2(tgt.y - cc.y, tgt.x - cc.x);
  if (s.type === 'sentry' && s.cd <= 0) {
    s.cd = st.rate; hurt(tgt, st.dmg, false);
    addFx({ kind: 'shot', x: cc.x, y: cc.y, x2: tgt.x, y2: tgt.y, t: 0.08, color: '#9fd4ff' });
  } else if (s.type === 'railgun' && s.cd <= 0) {
    s.cd = st.rate;
    const dx = Math.cos(s.aim), dy = Math.sin(s.aim);
    const hits = G.enemies.filter(e => e.hp > 0).map(e => {
      const px = e.x - cc.x, py = e.y - cc.y, along = px * dx + py * dy, perp = Math.abs(px * dy - py * dx);
      return { e, along, perp };
    }).filter(h => h.along > 0 && h.along <= st.range + 0.3 && h.perp <= 0.45).sort((a, b) => a.along - b.along).slice(0, st.pierce);
    hits.forEach(h => hurt(h.e, st.dmg, true));
    addFx({ kind: 'rail', x: cc.x, y: cc.y, x2: cc.x + dx * st.range, y2: cc.y + dy * st.range, t: 0.25 });
  } else if (s.type === 'incinerator') {
    G.enemies.forEach(e => { if (e.hp > 0 && inCone(s, e, st.range, st.coneDeg)) {
      hurt(e, st.dps * dt * rate, false);
      e.burn = { dps: st.burnDps, t: st.burnDur, dur: st.burnDur, spread: !!st.burnSpread };
    } });
    s.firing = 0.1;
  } else if (s.type === 'cryo') {
    G.enemies.forEach(e => { if (e.hp > 0 && inCone(s, e, st.range, st.coneDeg)) {
      if (G.time >= e.slowUntil || st.slow >= e.slowAmt) { e.slowAmt = Math.max(st.slow, G.time < e.slowUntil ? e.slowAmt : 0); }
      e.slowUntil = G.time + st.slowDur;
    } });
    s.firing = 0.1;
  }
}

// ---------------- waves ----------------
function buildSpawnQueue(w) {
  const comp = Object.assign({}, CONFIG.waves[w - 1]), q = [];
  const order = ['shambler', 'runner', 'bloater', 'spitter', 'brute', 'boss'];
  let any = true;
  while (any) { any = false; for (const t of order) if (comp[t] > 0) { q.push(t); comp[t]--; any = true; } }
  // boss walks in mid-wave
  const b = q.indexOf('boss'); if (b >= 0) { q.splice(b, 1); q.splice(Math.floor(q.length / 2), 0, 'boss'); }
  return q;
}
function startWave() {
  if (G.phase !== 'setup' && G.phase !== 'build') return;
  G.wave++; G.phase = 'combat';
  G.spawnQ = buildSpawnQueue(G.wave); G.spawnT = 0; G.edgeFlip = 0; G.activeEdges = waveEdges(G.wave);
  toast(G.wave === 10 ? '☠ BOSS WAVE — Subject Zero' : `WAVE ${G.wave} INCOMING`);
}
function updateWaves(dt) {
  if (G.phase === 'setup' || G.phase === 'build') {
    G.timer -= dt; if (G.timer <= 0) startWave(); return;
  }
  if (G.phase !== 'combat') return;
  if (G.spawnQ.length) {
    G.spawnT -= dt;
    if (G.spawnT <= 0) { G.spawnT = CONFIG.spawnInterval(G.wave); spawnEnemy(G.spawnQ.shift(), G.activeEdges[G.edgeFlip++ % G.activeEdges.length]); }
  } else if (!G.enemies.length) {
    G.cleared = G.wave;
    const rew = Math.round(CONFIG.waveReward(G.wave) * ((CONFIG.mapTuning[MAP.id] || {}).rewardMult || 1)); G.supplies = Math.min(CONFIG.supplyCap, G.supplies + rew);
    if (G.wave >= 10) return endGame(true);
    toast(`✔ WAVE ${G.wave} CLEARED +${rew} supplies`);
    G.phase = 'build'; G.timer = CONFIG.buildTime; refreshTray();
  }
}
function endGame(win) {
  if (G.over) return; G.over = true; G.phase = 'over';
  const f = Math.max(0, G.hq) / CONFIG.hqHP;
  const stars = win ? CONFIG.stars.filter(t => f > t || (t > 0 && f >= t)).length : 0;
  let samples = CONFIG.samples.base + CONFIG.samples.perWave * G.cleared;
  if (!win) samples = G.cleared ? Math.floor(samples / 2) : 0;
  document.getElementById('rtitle').textContent = win ? 'CONTAINMENT SUCCESS' : 'CONTAINMENT FAILED';
  document.getElementById('rtitle').style.color = win ? '#3ddc84' : '#ff4d4d';
  document.getElementById('rstars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  document.getElementById('rbody').innerHTML = `HQ ${Math.round(f * 100)}% remaining<br>Wave ${G.cleared}/10 cleared<br>Samples +${samples}<br>Structures built ${G.built} · Kills ${G.kills}`;
  document.getElementById('results').style.display = 'flex';
  window.__result = { win, stars, samples, hq: G.hq, cleared: G.cleared };
}

// ---------------- abilities ----------------
function castAbility(k, c, r, enemy) {
  const a = CONFIG.abilities[k];
  if (G.biomass < a.cost) { toast('☣ Not enough biomass'); return false; }
  if (k === 'surge') { G.surgeUntil = G.time + a.dur; toast('⚡ ADRENAL SURGE +30% fire rate'); }
  else if (k === 'napalm') {
    const h = (a.size - 1) / 2;
    G.enemies.forEach(e => { if (Math.abs(Math.floor(e.x) - c) <= h && Math.abs(Math.floor(e.y) - r) <= h) { hurt(e, a.dmg, false); e.burn = { dps: a.burnDps, t: a.burnDur, dur: a.burnDur }; } });
    addFx({ kind: 'napalm', x: c - h, y: r - h, s: a.size, t: 0.8 });
  } else if (k === 'ebarr') {
    if (!place('barricade', c, r, true, a.hp)) return false;
  } else if (k === 'toxin') {
    if (!enemy) { toast('Tap an enemy'); return false; }
    enemy.toxin = { dps: a.dps, t: a.dur };
  }
  G.biomass -= a.cost; refreshTray(); return true;
}

// ---------------- FX ----------------
function addFx(f) {
  f.max = f.t; G.fx.push(f);
  if (f.kind === 'boom') { // visual: struct destruction / bloater pop = explosion; any enemy = blood splat
    if (f.color === '#ff4d4d' || f.etype === 'bloater') G.fx.push({ kind: 'explode', x: f.x, y: f.y, r: f.etype === 'bloater' ? 1.1 : 0.8, t: 0.6, max: 0.6 });
    if (f.etype) { const n = f.etype === 'boss' ? 9 : 5, sz = f.etype === 'boss' || f.etype === 'brute' ? 0.32 : 0.18; const blobs = [];
      for (let i = 0; i < n; i++) blobs.push([(Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5, sz * (0.4 + Math.random())]);
      G.fx.push({ kind: 'splat', x: f.x, y: f.y, blobs, color: f.etype === 'bloater' || f.etype === 'spitter' ? 'rgba(110,140,30,0.85)' : 'rgba(95,10,10,0.85)', t: 6, max: 6 }); }
  }
  if (f.kind === 'napalm') G.fx.push({ kind: 'explode', x: f.x + f.s / 2, y: f.y + f.s / 2, r: 1.6, t: 0.7, max: 0.7 });
}

// ---------------- main update ----------------
function update(dt) {
  if (G.over) return;
  G.time += dt;
  updateWaves(dt);
  G.structs.slice().forEach(s => updateTower(s, dt));
  if (G.phase === 'combat' || G.phase === 'build') G.structs.forEach(s => {   // generator income
    if (s.type !== 'generator' || !s.powered) return;
    s.incT = (s.incT === undefined ? CONFIG.genIncomeEvery : s.incT) - dt;
    if (s.incT <= 0) { s.incT += CONFIG.genIncomeEvery; const v = (CONFIG.structures.generator.income || [5])[s.level - 1]; G.supplies = Math.min(CONFIG.supplyCap, G.supplies + v); addFx({ kind: 'sup', x: s.c + 0.5, y: s.r + 0.2, v, gen: true, t: 1.2 }); }
  });
  G.enemies.forEach(e => updateEnemy(e, dt));
  G.enemies = G.enemies.filter(e => e.hp > 0);
  G.gas.forEach(g => { g.t -= dt; G.structs.slice().forEach(s => footprint(s.type, s.c, s.r).some(t => t.c >= Math.floor(g.x + 0.5) && t.c < Math.floor(g.x + 0.5) + g.size && t.r >= Math.floor(g.y + 0.5) && t.r < Math.floor(g.y + 0.5) + g.size) && damageStruct(s, g.dps * dt)); });
  G.gas = G.gas.filter(g => g.t > 0);
  G.drops.forEach(d => {
    d.t -= dt; d.age = (d.age || 0) + dt;
    if (G.autoCollect && !d.fly && d.age >= CONFIG.autoCollectDelay) { d.fly = { x: d.x, y: d.y }; d.ft = 0; }
    if (d.fly) {   // ease toward the HQ, then bank the biomass
      d.ft += dt; const k = Math.min(1, d.ft * 1.6), e2 = k * k;
      d.x = d.fly.x + (HQ_CENTER.x - d.fly.x) * e2; d.y = d.fly.y + (HQ_CENTER.y - d.fly.y) * e2 - Math.sin(k * Math.PI) * 0.6;
      if (k >= 1) { G.biomass = Math.min(CONFIG.biomassCap, G.biomass + d.v); d.t = 0; addFx({ kind: 'biocollect', x: HQ_CENTER.x, y: HQ_CENTER.y, t: 0.35 }); }
    }
  });
  G.drops = G.drops.filter(d => d.t > 0);
  G.fx.forEach(f => f.t -= dt); G.fx = G.fx.filter(f => f.t > 0);
  if (G.hq <= 0) { G.hq = 0; endGame(false); }
}

// ---------------- rendering (sprite art) ----------------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let TS = 30, OX = 0, OY = 0, DPR = 1;
// ---- camera (zoom + pan). TS/OX/OY are the live world->screen transform; everything draws through px()/py().
const CAM = { min: 1, max: 3, z: 1, baseTS: 30, VW: 0, VH: 0, anim: null };
function clampCam() {   // keep the map covering the view when zoomed; centered when smaller than the view
  TS = CAM.baseTS * CAM.z; const mw = TS * W, mh = TS * H;
  OX = mw <= CAM.VW ? (CAM.VW - mw) / 2 : Math.min(0, Math.max(CAM.VW - mw, OX));
  OY = mh <= CAM.VH ? (CAM.VH - mh) / 2 : Math.min(0, Math.max(CAM.VH - mh, OY));
}
function zoomAt(z, sx, sy) {   // zoom to z keeping the world point under screen (sx,sy) [view px] fixed
  z = Math.max(CAM.min, Math.min(CAM.max, z));
  const wx = (sx - OX) / TS, wy = (sy - OY) / TS; CAM.z = z; TS = CAM.baseTS * z; OX = sx - wx * TS; OY = sy - wy * TS; clampCam();
}
function camTarget(z, sx, sy) {   // smooth animated zoom (buttons / double-tap)
  z = Math.max(CAM.min, Math.min(CAM.max, z));
  const wx = (sx - OX) / TS, wy = (sy - OY) / TS, nTS = CAM.baseTS * z;
  const to = { z, OX: sx - wx * nTS, OY: sy - wy * nTS };
  CAM.anim = { t0: performance.now(), dur: 160, from: { z: CAM.z, OX, OY }, to };
}
function stepCam(now) {
  const a = CAM.anim; if (!a) return;
  let k = Math.min(1, (now - a.t0) / a.dur); k = 1 - Math.pow(1 - k, 3);
  CAM.z = a.from.z + (a.to.z - a.from.z) * k; OX = a.from.OX + (a.to.OX - a.from.OX) * k; OY = a.from.OY + (a.to.OY - a.from.OY) * k; clampCam();
  if (now - a.t0 >= a.dur) CAM.anim = null;
}
function resize() {
  const v = document.getElementById('view');
  DPR = Math.min(3, window.devicePixelRatio || 1);
  const w = v.clientWidth, h = v.clientHeight;
  const keep = CAM.VW && TS ? { x: (CAM.VW / 2 - OX) / TS, y: (CAM.VH / 2 - OY) / TS } : null;   // world point at view center
  cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  CAM.VW = w; CAM.VH = h; CAM.anim = null;
  CAM.baseTS = Math.max(1, Math.floor(Math.min(w / W, h / H)));
  TS = CAM.baseTS * CAM.z; if (keep) { OX = w / 2 - keep.x * TS; OY = h / 2 - keep.y * TS; }
  clampCam(); bgCache = null; bgCam = null;
}
const COL = { slate: '#1b2430', orange: '#ff7a1a', blue: '#2e9bff', cyan: '#6fe3ff', yellow: '#ffd23f' };
const px = x => OX + x * TS, py = y => OY + y * TS;
// sprite table: w = draw width in tiles, a = anchor (fraction of sprite height that sits at the footprint's center)
const SPR = {
  sentry: { w: 1.25 }, barricade: { w: 1.2 }, generator: { w: 1.1 }, incinerator: { w: 1.25 }, cryo: { w: 1.25 },
  railgun: { w: 1.25 }, hq: { w: 4.6 },
  sentry_base: { w: 1.15 }, cryo_base: { w: 1.15 }, incinerator_base: { w: 1.15 }, railgun_base: { w: 1.1, a: 0.5 },
  sentry_head: { w: 0.95, a: 0.5 }, cryo_head: { w: 0.95, a: 0.5 }, incinerator_head: { w: 0.95, a: 0.5 }, railgun_head: { w: 1.7, a: 0.5 },
  shambler: { h: 1.0 }, runner: { h: 0.95 }, bloater: { h: 1.25 }, spitter: { h: 1.05 }, brute: { h: 1.35 }, boss: { h: 2.1 },
  biomass: { w: 0.55, a: 0.5 }, fx_explosion: { w: 1.6, a: 0.5 }, fx_blood: { w: 1, a: 0.5 },
};
const HEADS = { sentry: 1, cryo: 1, incinerator: 1, railgun: 1 };   // rotating turret heads (art faces right)
const DECOR = ['rock0', 'rock1', 'rock2', 'rock3', 'decal0', 'decal1', 'decal2', 'decal3', 'decal4', 'decal5'];
let ART = {};   // assets/art.json: walk-frame counts
const IMG = {}, DARK = {}, WHITE = {};
let artReady = false, bgCache = null, bgKey = '', bgCam = null, lastWheel = 0;
function tinted(img, style, op) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = style; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function loadArt() {
  fetch('assets/art.json').then(r => r.json()).then(j => { ART = j; }).catch(() => {});
  const names = Object.keys(SPR).concat(['ground'], DECOR);
  return Promise.all(names.map(n => new Promise(res => {
    const i = new Image(); i.onload = () => { IMG[n] = i; if (SPR[n]) { DARK[n] = tinted(i, 'rgba(5,8,14,0.62)'); WHITE[n] = tinted(i, 'rgba(255,255,255,0.75)'); } res(); };
    i.onerror = () => res(); i.src = `assets/${n}.${n === 'ground' ? 'jpg' : 'png'}`;
  }))).then(() => { artReady = true; bgCache = null; });
}
// visual-only road layout (the U): lanes + bottom band; gameplay grid is unchanged
const isRoad = MAP.road || (() => false);
function buildBg() {
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
  const x = c.getContext('2d'); x.setTransform(DPR, 0, 0, DPR, 0, 0);
  x.fillStyle = '#120d0b'; x.fillRect(0, 0, c.width, c.height);
  const pat = (img, s) => { if (!img) return '#5a3020'; const p = x.createPattern(img, 'repeat'); p.setTransform(new DOMMatrix().translate(OX, OY).scale(s / img.width)); return p; };
  x.fillStyle = pat(IMG.ground, TS * 3); x.fillRect(px(0), py(0), TS * W, TS * H);
  for (let r = 0; r < H; r++) for (let cc = 0; cc < W; cc++) {
    const t = terrain[idx(cc, r)];
    if (isRoad(cc, r) && t !== T_WALL) { x.fillStyle = pat(IMG.road, TS * 2.5); x.globalAlpha = 0.95; x.fillRect(px(cc), py(r), TS, TS); x.globalAlpha = 1; }
    if (t === T_WALL && MAP.block) { x.fillStyle = '#2a2622'; x.fillRect(px(cc), py(r), TS, TS); }
  }
  // seeded ground decals (cracks, debris, bones, scorch) — purely cosmetic
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 16; k++) { const d = IMG['decal' + (k % 6 === 4 ? 0 : k % 6)]; if (!d) continue;
    const dc = rnd() * W, dr = rnd() * H, sz = TS * (0.7 + rnd() * 0.7); if (Math.hypot(dc - HQ_CENTER.x, dr - HQ_CENTER.y) < 2) continue;
    x.save(); x.globalAlpha = 0.32 + rnd() * 0.2; x.translate(px(dc), py(dr)); x.rotate(k % 6 === 2 ? 0 : rnd() * 6.28); x.drawImage(d, -sz / 2, -sz * d.height / d.width / 2, sz, sz * d.height / d.width); x.restore(); }
  // entry margin (unbuildable): faint dark band + thin inner line
  ENTRY.forEach(p => { x.fillStyle = 'rgba(40,0,0,0.16)'; x.fillRect(px(p.c), py(p.r), TS, TS); });
  if (!MAP.entries) { x.strokeStyle = 'rgba(255,90,60,0.22)'; x.lineWidth = 1.5; x.setLineDash([6, 5]); x.strokeRect(px(1), py(1), TS * (W - 2), TS * (H - 2)); x.setLineDash([]); }
  // rock obstacles
  (MAP.rocks || []).forEach(([rc, rr]) => { const k = ROCK_BASE.findIndex(([bc, br]) => bc === rc && br === rr); const im = IMG['rock' + (k % 4)]; if (!im) { x.fillStyle = '#2a2622'; x.fillRect(px(rc), py(rr), TS, TS); return; }
    const w2 = TS * 1.55, h2 = w2 * im.height / im.width; x.drawImage(im, px(rc + 0.5) - w2 / 2, py(rr + 0.62) - h2 * 0.6, w2, h2); });
  // soft edges on the rock block + vignette
  const B = MAP.block; if (B) { x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 3; x.strokeRect(px(B.c), py(B.r), TS * B.w, TS * B.h);
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px(B.c), py(B.r), TS * B.w, TS * B.h); }
  
  // faint build grid
  x.strokeStyle = 'rgba(255,220,180,0.045)'; x.lineWidth = 1;
  for (let cc = 0; cc <= W; cc++) { x.beginPath(); x.moveTo(px(cc), py(0)); x.lineTo(px(cc), py(H)); x.stroke(); }
  for (let r = 0; r <= H; r++) { x.beginPath(); x.moveTo(px(0), py(r)); x.lineTo(px(W), py(r)); x.stroke(); }
  const g = x.createRadialGradient(px(6), py(9), TS * 4, px(6), py(9), TS * 12); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(255,200,150,0.18)'; x.font = `bold ${TS * 0.42}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (B) { x.save(); x.translate(px(B.c + B.w / 2), py(B.r + B.h / 2)); x.rotate(-Math.PI / 2); x.fillText(MAP.name, 0, 0); x.restore(); }
  bgCache = c;
}
function sprite(name, cx, cy, flip, variant, alpha, rot, frame, nFrames) {
  const img = (variant === 'dark' ? DARK : variant === 'white' ? WHITE : IMG)[name]; if (!img) return false;
  const n = nFrames || 1, fw = img.width / n, f = (frame || 0) % n;
  const s = SPR[name], wpx = s.w ? s.w * TS : s.h * TS * fw / img.height, hpx = wpx * img.height / fw;
  ctx.save(); ctx.translate(cx, cy); if (rot) ctx.rotate(rot); if (flip) ctx.scale(-1, 1); if (alpha != null) ctx.globalAlpha = alpha;
  ctx.drawImage(img, f * fw, 0, fw, img.height, -wpx / 2, -hpx * (s.a != null ? s.a : 0.62), wpx, hpx); ctx.restore(); return hpx;
}
function glow(x, y, r, inner, outer) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, inner); g.addColorStop(1, outer); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const key = TS + ',' + OX + ',' + OY + ',' + cv.width, busy = pinch || (down && down.pan) || CAM.anim || performance.now() - lastWheel < 150;
  if (!bgCache || (bgKey !== key && !(busy && bgCam))) { buildBg(); bgKey = key; bgCam = { TS, OX, OY }; }
  if (bgKey === key || !bgCam) ctx.drawImage(bgCache, 0, 0, cv.width / DPR, cv.height / DPR);
  else { const k = TS / bgCam.TS; ctx.fillStyle = '#120d0b'; ctx.fillRect(0, 0, cv.width / DPR, cv.height / DPR);   // mid-gesture: reuse the last background, scaled; re-render crisp once settled
    ctx.drawImage(bgCache, OX - bgCam.OX * k, OY - bgCam.OY * k, cv.width / DPR * k, cv.height / DPR * k); }
  // decals (splats) under everything
  G.fx.forEach(f => { if (f.kind !== 'splat') return; ctx.globalAlpha = Math.min(1, f.t / 2) * 0.85;
    if (IMG.fx_blood && f.color.startsWith('rgba(95')) { if (f.rot === undefined) f.rot = Math.random() * 6.28; const sz = f.blobs.length > 6 ? 1.8 : f.blobs[0][2] > 0.25 ? 1.3 : 0.9; SPR.fx_blood.w = sz; sprite('fx_blood', px(f.x), py(f.y), false, null, Math.min(1, f.t / 2) * 0.8, f.rot); ctx.globalAlpha = 1; return; }
    ctx.fillStyle = f.color; for (const b of f.blobs) { ctx.beginPath(); ctx.ellipse(px(f.x + b[0]), py(f.y + b[1]), TS * b[2], TS * b[2] * 0.6, 0, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; });
  GOALS.forEach(g => { ctx.fillStyle = 'rgba(61,220,132,0.12)'; ctx.fillRect(px(g.c), py(g.r), TS, TS); });
  drawEdgeWarn();
  // gas clouds
  G.gas.forEach(g => { const gx = Math.floor(g.x + 0.5), gy = Math.floor(g.y + 0.5), a = Math.min(1, g.t);
    for (let k = 0; k < 5; k++) { const ox = (Math.sin(G.time * 0.9 + k * 1.7) * 0.35 + 0.5 + (k % 2) * 0.5) * g.size / 1.5, oy = (Math.cos(G.time * 0.7 + k) * 0.35 + 0.5 + (k > 2) * 0.5) * g.size / 1.5;
      glow(px(gx + ox), py(gy + oy), TS * 0.9, `rgba(150,220,60,${0.35 * a})`, 'rgba(90,40,120,0)'); }
    ctx.strokeStyle = 'rgba(255,77,77,0.7)'; ctx.setLineDash([4, 3]); ctx.strokeRect(px(gx), py(gy), TS * g.size, TS * g.size); ctx.setLineDash([]); });
  // HQ
  const hqHit = G.fx.some(f => f.kind === 'breach');
  SPR.hq.w = MAP.hqDraw.w; if (!sprite('hq', px(MAP.hqDraw.x), py(MAP.hqDraw.y), false, hqHit ? 'white' : null)) { ctx.fillStyle = COL.blue; ctx.fillRect(px(hqT.c), py(hqT.r), TS * hqT.w, TS * hqT.h); }
  glow(px(MAP.hqDraw.x), py(MAP.hqDraw.y - 0.7), TS * 0.6, `rgba(90,255,120,${0.25 + 0.15 * Math.sin(G.time * 2)})`, 'rgba(0,0,0,0)');
  // depth-sorted structures + enemies
  const items = G.structs.map(s => ({ y: s.r + (s.stats.h || 1), s })).concat(G.enemies.map(e => ({ y: e.y + 0.3, e })));
  items.sort((a, b) => a.y - b.y);
  items.forEach(it => it.s ? drawStruct(it.s) : drawEnemy(it.e));
  if (sel && sel.stats.range) ring(structCenter(sel), sel.stats.range, 'rgba(111,227,255,0.8)');
  // biomass drops
  G.drops.forEach(d => { const a = Math.min(1, d.t / 2), b = (d.fly ? 0.6 : 0.85) + 0.15 * Math.sin(G.time * 8 + d.x), x = px(d.x), y = py(d.y) - (d.fly ? 0 : Math.abs(Math.sin(G.time * 4 + d.y)) * 3);
    const bs = d.big || 1; ctx.globalAlpha = a; glow(x, y, TS * 0.45 * b * bs, 'rgba(120,255,150,0.65)', 'rgba(61,220,132,0)');
    if (IMG.biomass) { const w0 = SPR.biomass.w; SPR.biomass.w = 0.55 * bs; sprite('biomass', x, y, false, null, a); SPR.biomass.w = w0; ctx.globalAlpha = 1; return; }
    ctx.fillStyle = '#b6ffcf'; ctx.beginPath(); ctx.moveTo(x, y - TS * 0.18); ctx.lineTo(x + TS * 0.12, y); ctx.lineTo(x, y + TS * 0.18); ctx.lineTo(x - TS * 0.12, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1d6b3a'; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1; });
  // fx
  G.fx.forEach(f => {
    const k = f.t / f.max;
    if (f.kind === 'shot') {
      ctx.globalAlpha = k; ctx.strokeStyle = 'rgba(255,220,140,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px(f.x), py(f.y) - TS * 0.3); ctx.lineTo(px(f.x2), py(f.y2)); ctx.stroke();
      const a = Math.atan2(f.y2 - f.y, f.x2 - f.x), mx = px(f.x + Math.cos(a) * 0.55), my = py(f.y + Math.sin(a) * 0.55) - TS * 0.3;
      glow(mx, my, TS * 0.32, 'rgba(255,240,180,1)', 'rgba(255,140,30,0)'); glow(px(f.x2), py(f.y2), TS * 0.15, 'rgba(255,200,120,0.9)', 'rgba(255,100,0,0)');
    } else if (f.kind === 'rail') {
      ctx.globalAlpha = k; ctx.strokeStyle = 'rgba(120,255,230,0.35)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(px(f.x), py(f.y)); ctx.lineTo(px(f.x2), py(f.y2)); ctx.stroke();
      ctx.strokeStyle = '#e6fffb'; ctx.lineWidth = 2; ctx.stroke(); glow(px(f.x), py(f.y) - TS * 0.4, TS * 0.5, 'rgba(180,255,240,1)', 'rgba(0,255,200,0)');
    } else if (f.kind === 'spit') {
      const x = px(f.x + (f.x2 - f.x) * (1 - k)), y = py(f.y + (f.y2 - f.y) * (1 - k)) - Math.sin((1 - k) * Math.PI) * TS * 0.6;
      glow(x, y, TS * 0.22, 'rgba(230,255,60,1)', 'rgba(150,200,0,0)');
    } else if (f.kind === 'hit') { ctx.globalAlpha = k; ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px(f.x) - 5, py(f.y) - 5); ctx.lineTo(px(f.x) + 5, py(f.y) + 5); ctx.moveTo(px(f.x) + 5, py(f.y) - 5); ctx.lineTo(px(f.x) - 5, py(f.y) + 5); ctx.stroke(); }
    else if (f.kind === 'explode') {
      if (IMG.fx_explosion) { const nf = (ART.fx_explosion || {}).frames || 4; SPR.fx_explosion.w = f.r * 2; sprite('fx_explosion', px(f.x), py(f.y), false, null, Math.min(1, k * 2.5), 0, Math.min(nf - 1, Math.floor((1 - k) * nf)), nf); ctx.globalAlpha = 1; return; }
      const r = TS * f.r * (1.15 - k * 0.6); ctx.globalAlpha = Math.min(1, k * 1.6);
      glow(px(f.x), py(f.y), r * 1.4, 'rgba(255,240,170,0.95)', 'rgba(255,90,0,0)'); glow(px(f.x), py(f.y), r * 0.8, 'rgba(255,255,230,1)', 'rgba(255,160,40,0)');
      ctx.globalAlpha = (1 - k) * 0.5; glow(px(f.x), py(f.y) - r * 0.5, r * 1.3, 'rgba(40,30,30,0.8)', 'rgba(40,30,30,0)');
    } else if (f.kind === 'napalm') {
      for (let n = 0; n < 9; n++) { const fx = f.x + (n % 3) + 0.5, fy = f.y + ((n / 3) | 0) + 0.5, fl = 0.8 + 0.2 * Math.sin(G.time * 20 + n);
        ctx.globalAlpha = k; glow(px(fx), py(fy), TS * 0.8 * fl, 'rgba(255,230,120,0.95)', 'rgba(255,60,0,0)'); }
    } else if (f.kind === 'sup') { ctx.globalAlpha = Math.min(1, k * 2.5); ctx.font = 'bold ' + Math.round(TS * (f.big ? 0.62 : 0.46)) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ty = py(f.y) - TS * (0.5 + (1 - k) * 0.8); ctx.lineWidth = 3; ctx.strokeStyle = '#000c'; ctx.strokeText('+' + f.v + ' ¤', px(f.x), ty); ctx.fillStyle = f.gen ? '#ffe27a' : '#ffb347'; ctx.fillText('+' + f.v + ' ¤', px(f.x), ty); ctx.globalAlpha = 1;
    } else if (f.kind === 'biocollect') { ctx.globalAlpha = k; ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(f.x), py(f.y), TS * (0.6 + (1 - k) * 1.0), 0, 7); ctx.stroke(); glow(px(f.x), py(f.y), TS * 1.2, 'rgba(120,255,160,' + 0.35 * k + ')', 'rgba(61,220,132,0)');
    } else if (f.kind === 'spark') { ctx.globalAlpha = k; ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.6;
      for (let n = 0; n < 5; n++) { const a = f.seed + n * 1.256, r0 = TS * 0.08, r1 = TS * (0.2 + 0.25 * (1 - k)); ctx.beginPath(); ctx.moveTo(px(f.x) + Math.cos(a) * r0, py(f.y) + Math.sin(a) * r0); ctx.lineTo(px(f.x) + Math.cos(a) * r1, py(f.y) + Math.sin(a) * r1); ctx.stroke(); }
      glow(px(f.x), py(f.y), TS * 0.3, 'rgba(255,230,150,0.9)', 'rgba(255,140,0,0)');
    } else if (f.kind === 'reflect') { ctx.globalAlpha = k; ctx.strokeStyle = '#9ff3ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(f.x), py(f.y), TS * (0.25 + 0.3 * (1 - k)), 0, 7); ctx.stroke();
    } else if (f.kind === 'shatter') { const pr = 1 - k;
      ctx.globalAlpha = k * 0.7; glow(px(f.x), py(f.y), TS * (0.6 + pr * 0.9), 'rgba(190,170,140,0.7)', 'rgba(120,100,80,0)');
      f.bits.forEach(([dx, dy, sz, q]) => { const bx = px(f.x + dx * pr * 1.2), by = py(f.y + dy * pr * 1.2) - Math.sin(pr * Math.PI) * TS * 0.5 * (0.5 + q);
        ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = q > 0.5 ? '#8a7a66' : '#5a4e42'; ctx.save(); ctx.translate(bx, by); ctx.rotate(pr * 6 * (q - 0.5) * 4); ctx.fillRect(-TS * sz / 2, -TS * sz / 2, TS * sz, TS * sz * 0.8); ctx.restore(); });
    } else if (f.kind === 'breach') { ctx.globalAlpha = k; glow(px(f.x), py(f.y), TS * (1.6 - k), 'rgba(255,60,60,0.9)', 'rgba(255,0,0,0)'); }
    ctx.globalAlpha = 1;
  });
  if (rockSel) { const x0 = px(rockSel.c), y0 = py(rockSel.r), p = 0.5 + 0.5 * Math.sin(G.time * 6);
    ctx.fillStyle = 'rgba(255,210,63,' + (0.12 + 0.1 * p) + ')'; ctx.fillRect(x0, y0, TS, TS);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.strokeRect(x0 + 1.5, y0 + 1.5, TS - 3, TS - 3);
    ctx.strokeStyle = 'rgba(255,240,180,0.9)'; ctx.lineWidth = 2; const L = TS * 0.22;
    [[x0, y0, 1, 1], [x0 + TS, y0, -1, 1], [x0, y0 + TS, 1, -1], [x0 + TS, y0 + TS, -1, -1]].forEach(([ax, ay, sx, sy]) => { ctx.beginPath(); ctx.moveTo(ax + sx * L, ay); ctx.lineTo(ax, ay); ctx.lineTo(ax, ay + sy * L); ctx.stroke(); }); }
  if (ghost) drawGhost();
  if (abilityMode && hoverTile) {
    ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 2;
    if (abilityMode === 'napalm') ctx.strokeRect(px(hoverTile.c - 1), py(hoverTile.r - 1), TS * 3, TS * 3);
    else ctx.strokeRect(px(hoverTile.c), py(hoverTile.r), TS, TS);
  }
}
// subtle edge indicators: faint red glow + inward chevrons on the edges zombies will use; pulses harder in the last seconds before a wave
function drawEdgeWarn() {
  if (G.phase === 'over' || G.over) return;
  const combat = G.phase === 'combat';
  if (combat && !G.spawnQ.length) return;
  const edges = combat ? (G.activeEdges || []) : waveEdges(Math.min(10, G.wave + 1));
  const warn = !combat && G.timer <= CONFIG.portalWarn + 2, pulse = 0.5 + 0.5 * Math.sin(G.time * (warn ? 9 : 2.5));
  const a0 = warn ? 0.28 + 0.3 * pulse : 0.1 + 0.07 * pulse, dep = TS * (warn ? 1.1 : 0.8), mw = TS * W, mh = TS * H;
  edges.forEach(e => {
    const horiz = e === 'N' || e === 'S', x0 = px(0), y0 = py(0);
    const gr = horiz ? ctx.createLinearGradient(0, e === 'N' ? y0 : y0 + mh, 0, e === 'N' ? y0 + dep : y0 + mh - dep) : ctx.createLinearGradient(e === 'W' ? x0 : x0 + mw, 0, e === 'W' ? x0 + dep : x0 + mw - dep, 0);
    gr.addColorStop(0, 'rgba(255,50,40,' + a0 + ')'); gr.addColorStop(1, 'rgba(255,50,40,0)'); ctx.fillStyle = gr;
    if (e === 'N') ctx.fillRect(x0, y0, mw, dep); else if (e === 'S') ctx.fillRect(x0, y0 + mh - dep, mw, dep);
    else if (e === 'W') ctx.fillRect(x0, y0, dep, mh); else ctx.fillRect(x0 + mw - dep, y0, dep, mh);
    // chevrons pointing inward, spaced along the edge (at the lane mouths on maps with fixed entries)
    const pts = MAP.entries ? ENTRY_BY_EDGE[e].map(p => (horiz ? p.c : p.r) + 0.5) : Array.from({ length: Math.round((horiz ? W : H) / 2.5) }, (_, k) => (k + 0.5) * (horiz ? W : H) / Math.round((horiz ? W : H) / 2.5));
    const bob = (warn ? 0.18 : 0.1) * Math.sin(G.time * (warn ? 8 : 3));
    ctx.fillStyle = 'rgba(255,70,55,' + (warn ? 0.55 + 0.35 * pulse : 0.22 + 0.1 * pulse) + ')';
    pts.forEach(u => { const d = 0.55 + bob, sz = TS * 0.26; let cx, cy, rot;
      if (e === 'N') { cx = px(u); cy = py(d); rot = Math.PI / 2; } else if (e === 'S') { cx = px(u); cy = py(H - d); rot = -Math.PI / 2; }
      else if (e === 'W') { cx = px(d); cy = py(u); rot = 0; } else { cx = px(W - d); cy = py(u); rot = Math.PI; }
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(sz, 0); ctx.lineTo(-sz * 0.6, -sz * 0.8); ctx.lineTo(-sz * 0.25, 0); ctx.lineTo(-sz * 0.6, sz * 0.8); ctx.closePath(); ctx.fill(); ctx.restore(); });
  });
}
function ring(c, r, color) { ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(px(c.x), py(c.y), r * TS, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
// ---- auto-tiled barricade walls: post + connector bars toward each orthogonal barricade neighbour (drawn procedurally, matching the hazard-barrier art)
function wallMask(s) {
  const isB = (c, r) => { if (!inB(c, r)) return false; const o = G.occ[idx(c, r)]; return !!o && o.type === 'barricade'; };
  return (isB(s.c, s.r - 1) ? 1 : 0) | (isB(s.c + 1, s.r) ? 2 : 0) | (isB(s.c, s.r + 1) ? 4 : 0) | (isB(s.c - 1, s.r) ? 8 : 0);
}
function drawWall(s, m, flash) {
  const T = TS, X = px(s.c), Y = py(s.r), cx = X + T / 2, cy = Y + T * 0.6;   // post centre sits a little below tile centre (3/4 view)
  const H0 = T * 0.34, pw = T * 0.34, bw = T * 0.27, lift = s.hp / s.maxHp < 0.35 ? 0.85 : 1;   // wall height, post width, bar thickness
  const body = flash ? '#fff' : '#4b4238', dark = flash ? '#ddd' : '#2d2722', topc = flash ? '#fff' : '#7a6a58', stripeA = flash ? '#fff' : '#e8892a', stripeB = flash ? '#ddd' : '#231d19';
  // ground shadow under the whole shape
  ctx.fillStyle = 'rgba(0,0,0,0.33)';
  ctx.fillRect(cx - pw / 2 - 2, cy - pw / 2 + 2, pw + 4, pw + 2);
  if (m & 1) ctx.fillRect(cx - bw / 2 - 2, Y, bw + 4, cy - Y);
  if (m & 4) ctx.fillRect(cx - bw / 2 - 2, cy, bw + 4, Y + T - cy + 4);
  if (m & 2) ctx.fillRect(cx, cy - bw / 2 + 2, X + T - cx + 1, bw + 2);
  if (m & 8) ctx.fillRect(X - 1, cy - bw / 2 + 2, cx - X + 1, bw + 2);
  const hz = (x0, y0, w, h) => { // hazard-striped front face
    ctx.fillStyle = body; ctx.fillRect(x0, y0, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
    const sw = T * 0.2; for (let k = -2; k < w / sw + 2; k++) { ctx.fillStyle = k % 2 ? stripeA : stripeB; ctx.beginPath();
      const sx = x0 + k * sw; ctx.moveTo(sx, y0 + h); ctx.lineTo(sx + sw, y0 + h); ctx.lineTo(sx + sw + h * 0.6, y0); ctx.lineTo(sx + h * 0.6, y0); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0, y0 + h - 3, w, 3); };
  const top = (x0, y0, w, h) => { ctx.fillStyle = topc; ctx.fillRect(x0, y0, w, h); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0, y0, w, Math.min(2, h)); ctx.strokeStyle = dark; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1); };
  const hh = H0 * lift;
  // back to front: north bar, horizontal run (+post), south bar
  if (m & 1) top(cx - bw / 2, Y - hh, bw, cy - Y);                            // top face only, raised by wall height
  const xa = (m & 8) ? X : cx - pw / 2, xb = (m & 2) ? X + T : cx + pw / 2;     // horizontal run
  if (m & 10) { hz(xa, cy + bw / 2 - hh, xb - xa, hh); top(xa, cy - bw / 2 - hh, xb - xa, bw); }
  if (m & 4) top(cx - bw / 2, cy - bw / 2 - hh, bw, Y + T - cy + bw / 2);      // south bar top face (reaches the next tile's post)
  // post: a slightly taller, wider block with a lamp, so junctions read as joined
  const ph = hh + T * 0.1;
  const straight = m === 5 || m === 10;   // straight pass-through tiles are just bar, no post / lamp (keeps long runs continuous)
  if (straight) return;
  if (!(m & 4)) hz(cx - pw / 2, cy + pw / 2 - ph, pw, ph);
  top(cx - pw / 2, cy - pw / 2 - ph, pw, pw);
  ctx.fillStyle = flash ? '#fff' : '#ffb347'; ctx.beginPath(); ctx.arc(cx, cy - ph - pw * 0.05, T * 0.05, 0, 7); ctx.fill();
  glow(cx, cy - ph - pw * 0.05, T * 0.22, 'rgba(255,170,60,' + (0.35 + 0.15 * Math.sin(G.time * 3 + s.c)) + ')', 'rgba(255,120,0,0)');
}
function drawStruct(s) {
  const cc = structCenter(s), x = px(cc.x), y = py(cc.y), st = s.stats;
  const wm = s.type === 'barricade' ? wallMask(s) : 0;   // N=1 E=2 S=4 W=8 neighbours that are also barricades
  // shadow
  if (!wm) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y + TS * 0.25 * (st.h || 1), TS * 0.5, TS * 0.2, 0, 0, 7); ctx.fill(); }
  // flame / mist cones under the sprite
  if (s.firing > 0 && s.powered && (s.type === 'incinerator' || s.type === 'cryo')) {
    s.firing -= 1 / 60; const half = st.coneDeg * Math.PI / 360, R = st.range * TS;
    const g = ctx.createRadialGradient(x, y, TS * 0.2, x, y, R);
    if (s.type === 'cryo') { g.addColorStop(0, 'rgba(220,250,255,0.55)'); g.addColorStop(1, 'rgba(110,220,255,0)'); }
    else { g.addColorStop(0, 'rgba(255,240,150,0.85)'); g.addColorStop(0.5, 'rgba(255,110,20,0.55)'); g.addColorStop(1, 'rgba(160,20,0,0)'); }
    ctx.fillStyle = g; const jit = Math.sin(G.time * 30) * 0.06;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R, s.aim - half + jit, s.aim + half + jit); ctx.closePath(); ctx.fill();
  }
  const flip = st.range ? Math.cos(s.aim) < -0.05 : false;   // sprites face right; mirror when target is to the left
  const variant = s.flash > 0 ? 'white' : (!s.powered ? 'dark' : null);
  const bob = s.type === 'generator' && s.powered ? Math.sin(G.time * 6) * 0.6 : 0;
  if (HEADS[s.type] && IMG[s.type + '_head'] && IMG[s.type + '_base']) {
    sprite(s.type + '_base', x, y + (s.type === 'railgun' ? 0 : TS * 0.08), false, variant);
    const recoil = s.type === 'sentry' || s.type === 'railgun' ? Math.max(0, (s.recoil = Math.max(0, (s.recoil || 0) - 1 / 60))) * TS * 0.6 : 0;
    const hy = y - TS * (s.type === 'railgun' ? 0.15 : 0.22);
    sprite(s.type + '_head', x - Math.cos(s.aim || 0) * recoil, hy - Math.sin(s.aim || 0) * recoil, false, variant, null, s.aim || 0);
  } else if (wm) drawWall(s, wm, variant === 'white');
  else sprite(s.type, x, y + bob, flip, variant);
  if (s.type === 'generator' && s.powered) glow(x, y - TS * 0.15, TS * 0.45, `rgba(90,255,120,${0.3 + 0.15 * Math.sin(G.time * 4)})`, 'rgba(0,0,0,0)');
  if (s.type === 'railgun' && s.powered && s.cd < 0.5) glow(x, y, TS * 0.5, 'rgba(120,255,230,0.4)', 'rgba(0,0,0,0)');
  for (let l = 1; l < s.level; l++) { ctx.fillStyle = COL.yellow; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px(s.c) + 5 + (l - 1) * 7, py(s.r) + 4, 3, 0, 7); ctx.fill(); ctx.stroke(); }
  if (!s.powered) { ctx.fillStyle = '#ffd23f'; ctx.font = `bold ${TS * 0.45}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⚡̸', x, y - TS * 0.1); }
  if (s.flash > 0) { ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 2; ctx.strokeRect(px(s.c) + 1, py(s.r) + 1, TS - 2, TS * (st.h || 1) - 2); }
  if (s.hp < s.maxHp) bar(px(s.c) + 2, py(s.r) + TS * (st.h || 1) - 4, TS - 4, s.hp / s.maxHp, s.hp / s.maxHp > 0.35 ? '#3ddc84' : '#ff4d4d');
  if (sel === s) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(px(s.c), py(s.r), TS, TS * (st.h || 1)); }
}
function bar(x, y, w, f, color) { ctx.fillStyle = '#000c'; ctx.fillRect(x - 1, y - 1, w + 2, 5); ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, f), 3); }
function drawEnemy(e) {
  // visual-only animation state
  if (e.vx === undefined) { e.vx = e.x; e.face = 1; e.anim = Math.random() * 6; }
  const dx = e.x - e.vx; if (Math.abs(dx) > 0.002) e.face = dx < 0 ? -1 : 1; e.vx = e.x;
  e.anim += (1 / 60) * e.d.speed * 9;
  const x = px(e.x), y = py(e.y), bob = Math.abs(Math.sin(e.anim)) * TS * 0.06, rot = Math.sin(e.anim) * (e.type === 'runner' ? 0.12 : 0.07);
  const R = TS * e.d.r;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(x, y + R * 0.5, R * 0.9, R * 0.35, 0, 0, 7); ctx.fill();
  if (e.type === 'boss') glow(x, y, TS * 1.1, `rgba(255,30,60,${0.25 + 0.1 * Math.sin(G.time * 5)})`, 'rgba(0,0,0,0)');
  const hit = e.hit > 0; if (hit) e.hit -= 1 / 60;
  const scale = e.type === 'bloater' ? 1 + 0.05 * Math.sin(G.time * 5 + e.wob) : 1;
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(scale, 1);
  const nf = (ART[e.type] || {}).frames || 1;
  const h = sprite(e.type, 0, 0, e.face < 0, hit ? 'white' : null, null, nf > 1 ? rot * 0.4 : rot, Math.floor(e.anim / 1.6), nf);
  ctx.restore();
  if (!h) { ctx.fillStyle = e.d.color; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); }
  const top = y - (h || R * 2) * 0.62 - bob;
  if (G.time < e.slowUntil) { ctx.globalAlpha = 0.5; glow(x, y - R * 0.2, R * 1.4, 'rgba(180,240,255,0.8)', 'rgba(110,220,255,0)'); ctx.globalAlpha = 1; }
  if (e.burn) glow(x + Math.sin(G.time * 17) * 2, y - R * 0.6, R * 0.9, 'rgba(255,200,80,0.8)', 'rgba(255,60,0,0)');
  if (e.toxin) { ctx.fillStyle = '#3ddc84'; ctx.beginPath(); ctx.arc(x - R, top + 2, 3, 0, 7); ctx.fill(); }
  if (e.hp < e.maxHp) { const bw = e.type === 'boss' ? TS * 1.6 : Math.max(TS * 0.6, R * 2); bar(x - bw / 2, top - 4, bw, e.hp / e.maxHp, e.type === 'boss' ? '#ff3d6e' : '#ff4d4d'); }
}
function drawGhost() {
  const fp = footprint(ghost.type, ghost.c, ghost.r), v = ghost.v;
  // blocked radius around enemies
  G.enemies.forEach(e => { ctx.fillStyle = 'rgba(255,77,77,0.12)'; ctx.fillRect(px(Math.floor(e.x) - 1), py(Math.floor(e.y) - 1), TS * 3, TS * 3); });
  fp.forEach(t => { ctx.fillStyle = v.ok ? 'rgba(61,220,132,0.45)' : 'rgba(255,77,77,0.45)'; ctx.fillRect(px(t.c), py(t.r), TS, TS);
    ctx.strokeStyle = v.ok ? '#3ddc84' : '#ff4d4d'; ctx.lineWidth = 2; ctx.strokeRect(px(t.c) + 1, py(t.r) + 1, TS - 2, TS - 2); });
  const st = CONFIG.structures[ghost.type];
  if (st.range) ring({ x: ghost.c + 0.5, y: ghost.r + (st.h || 1) / 2 }, st.range, v.ok ? '#3ddc84' : '#ff4d4d');
  if (!v.ok) { const x = px(ghost.c + 0.5), y = py(ghost.r) - 10; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
    const w = ctx.measureText(v.reason).width + 12; const lx = Math.min(Math.max(x, w / 2 + 2), cv.width / DPR - w / 2 - 2);
    ctx.fillStyle = '#000d'; ctx.fillRect(lx - w / 2, y - 11, w, 20); ctx.fillStyle = '#ff9a9a'; ctx.textBaseline = 'middle'; ctx.fillText(v.reason, lx, y - 1); }
}

// ---------------- UI ----------------
let sel = null, buildType = null, abilityMode = null, ghost = null, hoverTile = null;
const $ = id => document.getElementById(id);
const ICONS = {
  sentry: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7" fill="#22303f" stroke="#2e9bff" stroke-width="2"/><path d="M12 13V3" stroke="#2e9bff" stroke-width="3"/></svg>',
  barricade: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" fill="#ff7a1a"/><path d="M7 5l-4 8M13 5l-7 14M19 5l-7 14M21 11l-4 8" stroke="#1b2430" stroke-width="2"/></svg>',
  generator: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" fill="#3a3420" stroke="#ffd23f" stroke-width="2"/><path d="M13 5l-5 8h4l-1 6 5-8h-4z" fill="#ffd23f"/></svg>',
  incinerator: '<svg viewBox="0 0 24 24"><path d="M12 3l9 17H3z" fill="#22303f" stroke="#ff7a1a" stroke-width="2"/><path d="M12 9c2 3 3 5 0 8-3-3-2-5 0-8z" fill="#ff7a1a"/></svg>',
  cryo: '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7z" fill="#22303f" stroke="#6fe3ff" stroke-width="2"/><path d="M12 6v12M7 9l10 6M17 9L7 15" stroke="#6fe3ff" stroke-width="1.5"/></svg>',
  railgun: '<svg viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="20" fill="#22303f" stroke="#8fa8ff" stroke-width="2"/><path d="M12 4v16" stroke="#8fa8ff" stroke-width="3"/></svg>',
};
function buildTray() {
  $('tray').innerHTML = CONFIG.trayOrder.map(t => `<button class="tb" data-t="${t}"><img src="assets/${t}.png" alt=""><span>${CONFIG.structures[t].short}</span><span class="c">${CONFIG.structures[t].cost}</span></button>`).join('');
  $('abilities').innerHTML = Object.entries(CONFIG.abilities).map(([k, a]) => `<button class="ab" data-a="${k}">${a.name} <span class="c">${a.cost}</span></button>`).join('');
  document.querySelectorAll('.tb').forEach(b => b.onclick = () => selectBuild(b.dataset.t));
  document.querySelectorAll('.ab').forEach(b => b.onclick = () => selectAbility(b.dataset.a));
}
function selectBuild(t) {
  abilityMode = null; hideSheet(); hideRock();
  buildType = buildType === t ? null : t; ghost = null; hideConfirm(); refreshTray();
  if (buildType) toast(`Drag or tap a tile to place ${CONFIG.structures[t].name}`);
}
function selectAbility(k) {
  hideSheet(); hideRock(); buildType = null; ghost = null; hideConfirm(); hideSheet();
  const a = CONFIG.abilities[k];
  if (G.biomass < a.cost) { toast('☣ Not enough biomass — tap green drops'); return; }
  if (k === 'surge') { castAbility('surge'); abilityMode = null; refreshTray(); return; }
  abilityMode = abilityMode === k ? null : k; refreshTray();
  if (abilityMode) toast(k === 'toxin' ? 'Tap an enemy to inject Retroviral Toxin' : 'Tap a tile to target');
}
function refreshTray() {
  if (!G) return;
  document.querySelectorAll('.tb').forEach(b => { const t = b.dataset.t, d = CONFIG.structures[t];
    b.classList.toggle('sel', buildType === t);
    b.classList.toggle('na', G.supplies < d.cost || (d.power > 0 && powerDraw() + d.power > powerCap())); });
  document.querySelectorAll('.ab').forEach(b => { const k = b.dataset.a;
    b.classList.toggle('sel', abilityMode === k); b.classList.toggle('na', G.biomass < CONFIG.abilities[k].cost);
    b.classList.toggle('on', k === 'surge' && G.time < G.surgeUntil); });
}
let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, 1800); }
function hideConfirm() { $('confirm').style.display = 'none'; }
function showConfirm() {
  const el = $('confirm'); el.style.display = 'flex';
  const vw = cv.width / DPR; const gx = px(ghost.c + 0.5), gy = py(ghost.r);
  let top = gy - 58; if (top < 4) top = py(ghost.r + (CONFIG.structures[ghost.type].h || 1)) + 6;
  top = Math.max(4, Math.min(top, cv.height / DPR - 54));   // stay on screen when zoomed
  el.style.left = Math.min(Math.max(gx - 90, 4), vw - 184) + 'px'; el.style.top = top + 'px';
  $('btnOk').disabled = !ghost.v.ok; $('btnOk').style.opacity = ghost.v.ok ? 1 : 0.4;
}
function setGhost(c, r) {
  if (!buildType) return;
  c = Math.max(0, Math.min(W - 1, c)); r = Math.max(0, Math.min(H - 1, r));
  ghost = { type: buildType, c, r, v: validate(buildType, c, r) };
}
function confirmGhost() {
  if (!ghost) return;
  ghost.v = validate(ghost.type, ghost.c, ghost.r);
  if (!ghost.v.ok) { toast(ghost.v.reason); showConfirm(); return; }
  place(ghost.type, ghost.c, ghost.r);
  ghost = null; hideConfirm();
  if (G.supplies < CONFIG.structures[buildType].cost) { buildType = null; refreshTray(); }
}
$('btnOk').onclick = confirmGhost;
$('btnNo').onclick = () => { ghost = null; hideConfirm(); buildType = null; refreshTray(); };

// structure sheet
function showSheet(s) {
  sel = s; $('sheet').style.display = 'block'; updateSheet();
}
function hideSheet() { sel = null; const el = $('sheet'); if (el) el.style.display = 'none'; }
function updateSheet() {
  if (!sel) return; const s = sel, st = s.stats, def = CONFIG.structures[s.type];
  $('sname').textContent = `${def.name}${CONFIG.upgrades[s.type] ? ' L' + s.level : ''}${s.powered ? '' : ' ⚡̸ UNPOWERED'}`;
  $('shp').textContent = `HP ${Math.ceil(s.hp)}/${s.maxHp}`;
  const bits = [];
  if (s.type === 'sentry') bits.push(`DPS ${Math.round(st.dmg / st.rate)}`, `Range ${st.range}`);
  if (s.type === 'railgun') bits.push(`${st.dmg} dmg / ${st.rate}s`, `Pierce ${st.pierce}`, `Range ${st.range}`);
  if (s.type === 'incinerator') bits.push(`DPS ${Math.round(st.dps)} + Burn ${st.burnDps}/s`, `Range ${st.range}`);
  if (s.type === 'cryo') bits.push(`Slow ${Math.round(st.slow * 100)}%`, `Cone ${st.range}`);
  if (s.type === 'generator') bits.push(`+${CONFIG.generatorPower} power`, `+${(CONFIG.structures.generator.income || [5])[s.level - 1]} ¤ every ${CONFIG.genIncomeEvery}s`);
  if (s.type === 'barricade') bits.push('Blocks path' + (st.reflect ? ', reflects 5' : ''));
  bits.push(`Power ${def.power}`);
  $('sstats').textContent = bits.join(' · ');
  const uc = upgradeCost(s), up = $('bUp');
  if (uc === null) { up.textContent = CONFIG.upgrades[s.type] ? 'MAX LEVEL' : 'NO UPGRADES'; up.disabled = true; }
  else { up.textContent = `UPGRADE L${s.level + 1}: ${uc} — ${CONFIG.upgradeText[s.type][s.level - 1]}`; up.disabled = G.supplies < uc; }
  const rc = repairCost(s); $('bRep').textContent = s.hp >= s.maxHp ? 'REPAIR (full)' : `REPAIR: ${rc}`; $('bRep').disabled = s.hp >= s.maxHp || G.supplies < rc;
  $('bSell').textContent = `SELL: +${Math.floor(s.invested * CONFIG.sellRefund)}`;
  $('bTgt').textContent = st.range ? `TARGET: ${s.priority} ▾` : '—'; $('bTgt').disabled = !st.range;
}
$('bUp').onclick = () => { const s = sel, c = upgradeCost(s); if (c === null || G.supplies < c) return;
  G.supplies -= c; s.invested += c; s.level++; const old = s.maxHp; s.stats = statsFor(s.type, s.level);
  if (s.stats.hp !== old) { s.hp += s.stats.hp - old; s.maxHp = s.stats.hp; } updateSheet(); refreshTray(); };
$('bRep').onclick = () => { const s = sel, c = repairCost(s); if (G.supplies < c) return; G.supplies -= c; s.hp = s.maxHp; updateSheet(); refreshTray(); };
$('bSell').onclick = () => { const s = sel; G.supplies += Math.floor(s.invested * CONFIG.sellRefund); removeStruct(s, false); };
const PRIOS = ['FIRST', 'STRONGEST', 'CLOSEST-HQ', 'SPITTERS'];
$('bTgt').onclick = () => { sel.priority = PRIOS[(PRIOS.indexOf(sel.priority) + 1) % PRIOS.length]; updateSheet(); };
$('bClose').onclick = hideSheet;
$('bRockClose').onclick = hideRock;
$('bClear').onclick = clearRock;
$('btnStart').onclick = () => startWave();
$('bAgain').onclick = () => newGame();
$('bAuto').onclick = () => { G.autoCollect = !G.autoCollect; $('bAuto').textContent = 'AUTO ☣ ' + (G.autoCollect ? 'ON' : 'OFF'); $('bAuto').classList.toggle('off', !G.autoCollect); toast(G.autoCollect ? '☣ Biomass auto-collect ON' : '☣ Auto-collect OFF — tap drops to collect'); };

// pointer input on map
let down = null;
const isTouch = e => e.pointerType === 'touch' || e.pointerType === 'pen';
function toTile(e, offset) {
  const rect = cv.getBoundingClientRect();
  const x = (e.clientX - rect.left - OX) / TS, y = (e.clientY - rect.top - OY) / TS - (offset ? 3 * CAM.baseTS / TS : 0);   // finger offset stays 3 base-tiles on screen at any zoom
  return { c: Math.floor(x), r: Math.floor(y), x, y };
}
const ptrs = new Map(); let pinch = null, lastTap = null, camGesture = false;
const vpt = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const zoomed = () => CAM.z > 1.001;
function endGesture() { if (camGesture && ptrs.size === 0) { camGesture = false; if (buildType && ghost) showConfirm(); } }
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); CAM.anim = null;
  ptrs.set(e.pointerId, vpt(e));
  if (ptrs.size === 2) {   // pinch: abort any tap/drag in progress
    const [a, b] = [...ptrs.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: CAM.z, wx: (m.x - OX) / TS, wy: (m.y - OY) / TS };
    down = null; camGesture = true; hideConfirm(); lastTap = null; return;
  }
  if (ptrs.size > 2) return;
  down = { x: e.clientX, y: e.clientY, moved: false, pan: false, OX0: OX, OY0: OY, touch: isTouch(e), t: performance.now() };
  if (buildType && down.touch) { hideConfirm(); }
});
cv.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, vpt(e));
  if (pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const z = Math.max(CAM.min, Math.min(CAM.max, pinch.z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0));
    CAM.z = z; TS = CAM.baseTS * z; OX = m.x - pinch.wx * TS; OY = m.y - pinch.wy * TS; clampCam(); return;   // zoom around the pinch midpoint; midpoint drag pans too
  }
  if (!down) { // mouse hover preview
    if (isTouch(e)) return;
    const t = toTile(e, false); hoverTile = t;
    if (buildType && !isTouch(e) && $('confirm').style.display === 'none') setGhost(t.c, t.r);
    return;
  }
  if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down.moved = true; if (zoomed()) { down.pan = true; camGesture = true; hideConfirm(); } }
  if (down.pan) { OX = down.OX0 + (e.clientX - down.x); OY = down.OY0 + (e.clientY - down.y); clampCam(); return; }   // one-finger pan when zoomed in
  if (buildType && down.moved) { const t = toTile(e, down.touch); setGhost(t.c, t.r); }
  if (abilityMode) hoverTile = toTile(e, false);
});
function releasePtr(e) { ptrs.delete(e.pointerId); if (pinch && ptrs.size < 2) { pinch = null; down = null; } }
cv.addEventListener('pointercancel', e => { releasePtr(e); down = null; endGesture(); });
cv.addEventListener('pointerup', e => {
  releasePtr(e);
  if (!down) { endGesture(); return; } const d = down; down = null;
  if (d.pan) { endGesture(); return; }
  if (G.over) return;
  const t = toTile(e, false);
  // double-tap: toggle 1x <-> 2x at the tapped point (not while placing a tower / aiming an ability)
  const nowT = performance.now(), v0 = vpt(e);
  const onStruct = inB(t.c, t.r) && (G.occ[idx(t.c, t.r)] || isRock(t.c, t.r));
  if (!d.moved && !buildType && !abilityMode && !onStruct) {
    if (lastTap && nowT - lastTap.t < 300 && Math.hypot(v0.x - lastTap.x, v0.y - lastTap.y) < 30) { lastTap = null; camTarget(zoomed() ? 1 : 2, v0.x, v0.y); return; }
    lastTap = { t: nowT, x: v0.x, y: v0.y };
  } else lastTap = null;
  if (buildType) {
    if (d.moved) { showConfirm(); return; }         // drag: ghost already above finger
    if (ghost && ghost.c === t.c && ghost.r === t.r && $('confirm').style.display !== 'none') { confirmGhost(); return; } // tap same tile = confirm
    // biomass drops still collectable while building
    if (collectAt(t)) return;
    setGhost(t.c, t.r); showConfirm(); return;       // tap-tap
  }
  if (abilityMode) {
    let ok;
    if (abilityMode === 'toxin') {
      const en = G.enemies.filter(en => dist(en, t) < 1.0).sort((a, b) => dist(a, t) - dist(b, t))[0];
      ok = castAbility('toxin', 0, 0, en);
    } else ok = castAbility(abilityMode, t.c, t.r);
    if (ok) { abilityMode = null; hoverTile = null; refreshTray(); }
    return;
  }
  if (collectAt(t)) return;
  const s = inB(t.c, t.r) && G.occ[idx(t.c, t.r)];
  if (s) { hideRock(); showSheet(s); } else if (inB(t.c, t.r) && isRock(t.c, t.r)) showRock(t.c, t.r); else { hideSheet(); hideRock(); }
});
// mouse wheel / trackpad-pinch zoom
cv.addEventListener('wheel', e => { e.preventDefault(); CAM.anim = null; lastWheel = performance.now(); const p = vpt(e); zoomAt(CAM.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y); if (buildType && ghost) showConfirm(); }, { passive: false });
// stop iOS Safari page-zoom gestures
['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault()));
// on-screen zoom buttons
// (fire on pointerdown so rapid repeated taps on + / − never get swallowed by the browser's click/double-tap handling)
const zBtn = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); });
zBtn('zIn', () => camTarget((CAM.anim ? CAM.anim.to.z : CAM.z) * 1.5, CAM.VW / 2, CAM.VH / 2));
zBtn('zOut', () => camTarget((CAM.anim ? CAM.anim.to.z : CAM.z) / 1.5, CAM.VW / 2, CAM.VH / 2));
zBtn('zFit', () => camTarget(1, CAM.VW / 2, CAM.VH / 2));
function collectAt(t) {
  const hits = G.drops.filter(d => dist(d, t) < 0.9);
  if (!hits.length) return false;
  hits.forEach(d => { G.biomass = Math.min(CONFIG.biomassCap, G.biomass + d.v); d.t = 0; });
  G.drops = G.drops.filter(d => d.t > 0); refreshTray(); return true;
}
window.addEventListener('keydown', e => { if (e.key === 'Escape') { buildType = null; abilityMode = null; ghost = null; hideConfirm(); hideSheet(); hideRock(); refreshTray(); } if (e.key === 'Enter' && ghost) confirmGhost(); });

// HUD
function updateHUD() {
  $('pwr').innerHTML = `⚡ <b>${powerDraw()}/${powerCap()}</b>`;
  $('sup').innerHTML = `¤ <b>${G.supplies}</b>`;
  $('bio').innerHTML = `☣ <b>${Math.floor(G.biomass)}</b>`;
  const f = Math.max(0, G.hq) / CONFIG.hqHP;
  $('hqfill').style.width = f * 100 + '%'; $('hqfill').style.background = f > 0.4 ? '' : '#ff4d4d';
  $('hqtext').textContent = `✚ HQ ${Math.max(0, Math.ceil(G.hq))}/${CONFIG.hqHP}`;
  const nextW = G.phase === 'combat' ? G.wave : G.wave + 1;
  const tm = Math.ceil(G.timer), ts = `0:${String(tm).padStart(2, '0')}`;
  $('wavetitle').textContent = G.phase === 'setup' ? `SETUP · ${ts}` : G.phase === 'build' ? `WAVE ${G.wave}/10 CLEAR · BUILD ${ts}` : G.phase === 'combat' ? `WAVE ${G.wave}/10 · ${G.enemies.length + G.spawnQ.length} left` : 'MISSION OVER';
  if (nextW <= 10) $('intel').textContent = (G.phase === 'combat' ? 'Now: ' : 'Intel: ') + Object.entries(CONFIG.waves[nextW - 1]).map(([k, v]) => `${v} ${k === 'boss' ? 'SUBJECT ZERO' : k}`).join(', ') + (MAP.waveEdges ? ' · from ' + waveEdges(nextW).join('/') : '');
  $('btnStart').disabled = !(G.phase === 'setup' || G.phase === 'build');
  if (sel) updateSheet();
}

// debug
if (DEBUG) {
  $('dbg').innerHTML = [1, 4, 10].map(s => `<button data-s="${s}">${s}×</button>`).join('') + '<button id="dSup">+¤</button>';
  document.querySelectorAll('#dbg [data-s]').forEach(b => b.onclick = () => G.speed = +b.dataset.s);
  $('dSup').onclick = () => { G.supplies += 1000; G.biomass = CONFIG.biomassCap; refreshTray(); };
}

// loop
let last = performance.now(), acc = 0, hudT = 0;
let titleOpen = !params.has('notitle');   // title screen pauses the sim until DEPLOY
if (!titleOpen) $('title').style.display = 'none';
$('bPlay').onclick = () => { titleOpen = false; $('title').style.display = 'none'; };
const STEP = 1 / 60;
function frame(now) {
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!titleOpen) acc += dt * G.speed;
  let n = 0; while (acc >= STEP && n < 2000) { update(STEP); acc -= STEP; n++; }
  hudT -= dt; if (hudT <= 0) { updateHUD(); refreshTray(); hudT = 0.15; }
  stepCam(now);
  if (ghost) { ghost.v = validate(ghost.type, ghost.c, ghost.r); if ($('confirm').style.display !== 'none') showConfirm(); }   // zombies move: keep validity live mid-wave
  draw();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => { resize(); });
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
buildTray(); newGame(); resize(); loadArt();
requestAnimationFrame(frame);
// test/debug hooks
window.OP = { isRock, clearRock, showRock, get rockSel() { return rockSel; }, get field() { return field; }, get fieldPass() { return fieldIgnore; }, waveEdges, ENTRY, get CAM() { return { z: CAM.z, TS, OX, OY, baseTS: CAM.baseTS }; }, MAP, CONFIG, get G() { return G; }, place, validate, startWave, update, castAbility, newGame, collectAt };
