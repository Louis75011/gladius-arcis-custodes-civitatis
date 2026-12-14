"use strict";

/* =========================================================================
   ENGINE: world, physics, players, combat, projectiles, pickups, traps
   (enemies and waves are in ennemis.js)
   ========================================================================= */
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

const game = {
  state: "title", // title | playing | paused | between | over
  mode: "campaign", // campaign | duel | survival
  numPlayers: 1,
  levelId: "muri",
  level: null,
  grid: [],
  W: 40,
  wpx: 40 * TILE,
  gateOpen: false,
  pvp: false,
  players: [],
  enemies: [],
  projectiles: [],
  pickups: [],
  particles: [],
  floaters: [],
  chests: [],
  traps: [],
  torches: [],
  bridges: new Map(),
  cam: { x: 0, y: 0 },
  shake: 0,
  hitstop: 0,
  time: 0,
  uid: 0,
  lives: 3,
  rations: 1,
  step: 1,
  routes: {},
  waveIdx: 0,
  spawnQueue: [],
  waveDelay: 0,
  banner: { text: "", sub: "", t: 0 },
  stageDeniers: 0,
  stageKills: 0,
  stageTime: 0,
  survival: { wave: 0, score: 0 },
  duel: { wins: [0, 0], round: 1, over: false, roundEnd: 0 },
  blessings: [],
  seed: 1
};

function rnd() { return Math.random(); }
function rr(a, b) { return a + Math.random() * (b - a); }
function sign(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function diffKey() { return (window.Salle && window.Salle.difficulty && window.Salle.difficulty()) || "normal"; }
function dcfg() { return DIFF[diffKey()] || DIFF.normal; }
function hasRelic(id) { return saveData.relics.indexOf(id) >= 0; }
function hasBlessing(id) { return game.blessings.indexOf(id) >= 0; }
function alivePlayers() { return game.players.filter((p) => !p.dead); }

/* ---------------------------------------------------------------- level */
function buildGrid(def) {
  const W = def.w;
  const g = [];
  for (let r = 0; r < ROWS; r++) g.push(new Array(W).fill(" "));
  for (let c = 0; c < W; c++) { g[15][c] = "#"; g[16][c] = "#"; }
  (def.pits || []).forEach(([a, b]) => { for (let c = a; c <= b; c++) { g[15][c] = " "; g[16][c] = " "; } });
  for (let r = 0; r < ROWS; r++) { g[r][0] = "#"; g[r][W - 1] = "#"; }
  if (!def.open) for (let c = 0; c < W; c++) { g[0][c] = "#"; g[1][c] = "#"; }
  (def.plats || []).forEach(([a, b, r, t]) => { for (let c = a; c <= b; c++) g[r][c] = t || "="; });
  (def.blocks || []).forEach(([a, b, r0, r1]) => { for (let c = a; c <= b; c++) for (let r = r0; r <= r1; r++) g[r][c] = "#"; });
  (def.ladders || []).forEach(([c, r0, r1]) => { g[r0][c] = "L"; for (let r = r0 + 1; r <= r1; r++) g[r][c] = "H"; });
  if (!def.arena) for (let r = def.open ? 0 : 2; r <= 14; r++) g[r][W - 4] = "G";
  return g;
}

function tileAt(c, r) {
  if (c < 0 || c >= game.W) return "#";
  if (r < 0) return " ";
  if (r >= ROWS) return " ";
  return game.grid[r][c];
}
function isSolid(ch) { return ch === "#" || (ch === "G" && !game.gateOpen); }
function isOneWay(ch) { return ch === "=" || ch === "b" || ch === "L"; }

function loadLevel(id) {
  const def = LEVELS[id];
  game.levelId = id;
  game.level = def;
  game.grid = buildGrid(def);
  game.W = def.w;
  game.wpx = def.w * TILE;
  game.gateOpen = !!def.arena;
  game.enemies = [];
  game.projectiles = [];
  game.pickups = [];
  game.particles = [];
  game.floaters = [];
  game.bridges = new Map();
  game.waveIdx = 0;
  game.spawnQueue = [];
  game.waveDelay = 1.2;
  game.stageDeniers = 0;
  game.stageKills = 0;
  game.stageTime = 0;
  game.shake = 0;
  game.hitstop = 0;
  game.cam = { x: 0, y: 0 };
  game.chests = (def.chests || []).map(([c, r]) => ({ x: c * TILE + 1, y: r * TILE - 24, w: 30, h: 24, opened: false, t: 0 }));
  game.torches = (def.torches || []).map(([c, r], i) => ({ x: c * TILE + 16, y: r * TILE, ph: i * 1.7 }));
  game.traps = (def.traps || []).map((t, i) => makeTrap(t, i));
  (def.plats || []).forEach(([a, b, r, t]) => {
    if (t === "b") for (let c = a; c <= b; c++) game.bridges.set(c + "," + r, { c, r, stand: 0, broken: false, rebuild: 0, crack: 0 });
  });
  if (window.prepareLevelArt) window.prepareLevelArt(def, game.grid);
}

function makeTrap(t, i) {
  if (t.t === "brasero") {
    return { type: "brasero", x: t.x * TILE + 16, y: FLOOR_ROW * TILE, w: 34, h: 52, cycle: 3.4, ph: (i * 0.9) % 3.4, on: false, warn: false, hitCd: new Map() };
  }
  return { type: "herse", x: t.x * TILE, y: FLOOR_ROW * TILE, w: TILE, cycle: 5.2, ph: (i * 1.3 + 1.5) % 5.2, drop: 0, st: "up", hitDone: false, top: game.level && game.level.open ? 0 : 2 * TILE };
}

/* ---------------------------------------------------------------- physics */
function moveBody(e, dt, ignoreOneWay) {
  e.onGround = false;
  e.hitWall = 0;
  e.landTile = "";
  // pushed into a wall by something else (separation, knock-back): put the body back outside, or the
  // landing test below would "land" it on the wall tiles and lift it up the wall one tile per frame
  {
    const q0 = Math.floor((e.y + 1) / TILE), q1 = Math.floor((e.y + e.h - 1) / TILE);
    const cl = Math.floor(e.x / TILE), cr = Math.floor((e.x + e.w) / TILE);
    for (let r = q0; r <= q1; r++) if (isSolid(tileAt(cl, r))) { e.x = (cl + 1) * TILE + 0.001; break; }
    for (let r = q0; r <= q1; r++) if (isSolid(tileAt(cr, r))) { e.x = cr * TILE - e.w - 0.001; break; }
  }
  // horizontal
  if (e.vx !== 0) {
    let nx = e.x + e.vx * dt;
    const dir = e.vx > 0 ? 1 : -1;
    const r0 = Math.floor((e.y + 1) / TILE);
    const r1 = Math.floor((e.y + e.h - 1) / TILE);
    const c = Math.floor((dir > 0 ? nx + e.w : nx) / TILE);
    for (let r = r0; r <= r1; r++) {
      if (isSolid(tileAt(c, r))) {
        nx = dir > 0 ? c * TILE - e.w - 0.001 : (c + 1) * TILE + 0.001;
        e.vx = 0;
        e.hitWall = dir;
        break;
      }
    }
    e.x = nx;
  }
  // vertical
  const prevBottom = e.y + e.h;
  let ny = e.y + e.vy * dt;
  const c0 = Math.floor((e.x + 1) / TILE);
  const c1 = Math.floor((e.x + e.w - 1) / TILE);
  if (e.vy >= 0) {
    const bottom = ny + e.h;
    const rEnd = Math.floor(bottom / TILE);
    const rStart = Math.max(0, Math.floor((prevBottom - 0.01) / TILE));
    let landed = false;
    for (let r = rStart; r <= rEnd && !landed; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = tileAt(c, r);
        if (isSolid(ch) || (!ignoreOneWay && isOneWay(ch) && prevBottom <= r * TILE + 1)) {
          ny = r * TILE - e.h;
          e.vy = 0;
          e.onGround = true;
          e.landTile = ch;
          landed = true;
          break;
        }
      }
    }
  } else {
    const r = Math.floor(ny / TILE);
    for (let c = c0; c <= c1; c++) {
      if (isSolid(tileAt(c, r))) { ny = (r + 1) * TILE; e.vy = 0; break; }
    }
  }
  e.y = ny;
  if (e.y < 0) { e.y = 0; if (e.vy < 0) e.vy = 0; }
}

function standingOneWay(e) {
  const r = Math.floor((e.y + e.h + 1) / TILE);
  const c0 = Math.floor((e.x + 1) / TILE);
  const c1 = Math.floor((e.x + e.w - 1) / TILE);
  let ow = false;
  for (let c = c0; c <= c1; c++) {
    const ch = tileAt(c, r);
    if (isSolid(ch)) return false;
    if (isOneWay(ch)) ow = true;
  }
  return ow;
}

function ladderAt(px, py) {
  const ch = tileAt(Math.floor(px / TILE), Math.floor(py / TILE));
  return ch === "H" || ch === "L";
}

/* Used by the access checker (outils/acces.mjs): flies a body through the current grid. */
function probeFlight(sx, sy, o) {
  const b = { x: sx, y: sy, w: 20, h: 44, vx: 0, vy: 0, onGround: true };
  const dt = STEP;
  const nodes = [];
  let jumped = false, airT = 0, hold = o.hold || 0, left = false;
  for (let i = 0; i < 240; i++) {
    const t = i * dt;
    if (o.jump && !jumped && b.onGround) { b.vy = -o.jumpV; jumped = true; }
    if (jumped && t > hold && b.vy < -200 && !o.full) b.vy = Math.max(b.vy, -200);
    if (o.air2 && jumped && !b.onGround && t >= o.air2 && !o.did2) { b.vy = -o.jumpV * 0.88; o.did2 = true; }
    const dir = (o.dir2 !== undefined && t > o.dirSwitch) ? o.dir2 : o.dir;
    b.vx = dir * o.speed;
    b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * dt);
    moveBody(b, dt, o.drop && t < 0.22);
    if (b.onGround) {
      nodes.push({ x: b.x + b.w / 2, y: b.y + b.h });
      if (jumped || left) { if (airT > 0.05) break; }
    } else { left = true; airT += dt; }
    if (!jumped && !o.jump && b.onGround && i > 0 && o.dir === 0) break;
    if (b.y > ROWS * TILE + 40) return { nodes, fell: true };
  }
  return { nodes, fell: false };
}

/* ---------------------------------------------------------------- effects */
function addParticle(p) {
  if (game.particles.length > 280) game.particles.shift();
  game.particles.push(p);
}
function spark(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const a = rr(0, Math.PI * 2), s = rr(80, 320);
    addParticle({ k: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rr(0.18, 0.4), max: 0.4, size: rr(1.5, 3), color: color || "#ffe9a0", g: 500 });
  }
}
function dust(x, y, n) {
  for (let i = 0; i < n; i++) {
    addParticle({ k: "dust", x: x + rr(-8, 8), y, vx: rr(-50, 50), vy: rr(-40, -8), life: rr(0.3, 0.6), max: 0.6, size: rr(3, 7), color: "rgba(200,190,170,", g: -10 });
  }
}
function debris(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    addParticle({ k: "debris", x: x + rr(-6, 6), y: y + rr(-6, 6), vx: rr(-140, 140), vy: rr(-260, -60), life: rr(0.5, 1.0), max: 1, size: rr(2, 5), color: color || "#8a7a62", g: 900 });
  }
}
function embers(x, y, n) {
  for (let i = 0; i < n; i++) {
    addParticle({ k: "ember", x: x + rr(-10, 10), y, vx: rr(-30, 30), vy: rr(-90, -30), life: rr(0.5, 1.1), max: 1.1, size: rr(1.5, 3), color: "#ffb347", g: -30 });
  }
}
function floater(x, y, text, color) {
  if (game.floaters.length > 24) game.floaters.shift();
  game.floaters.push({ x, y, text, color: color || "#fff", t: 0.9 });
}
function shake(n) { game.shake = Math.max(game.shake, REDUCED_MOTION ? n * 0.25 : n); }
function hitstop(frames) { game.hitstop = Math.max(game.hitstop, REDUCED_MOTION ? Math.min(frames, 2) : frames); }
function banner(text, sub, t) { game.banner = { text, sub: sub || "", t: t || 2.4, max: t || 2.4 }; }

/* ---------------------------------------------------------------- players */
const SWING = {
  wind: [0.09, 0.08, 0.15],
  act: [0.1, 0.1, 0.14],
  rec: [0.15, 0.13, 0.3]
};

function upgradeLevel(id) { return game.mode === "duel" ? 0 : saveData.upgrades[id] || 0; }

function makePlayer(idx, orderId, x, y) {
  const o = ORDERS[orderId];
  const gl = upgradeLevel("guard");
  const bl = upgradeLevel("bow");
  const p = {
    idx, orderId, order: o, x, y, w: 20, h: PLAYER_H, crouch: false, vx: 0, vy: 0, face: 1, onGround: false,
    maxHp: o.hp + 2 * gl, hp: o.hp + 2 * gl,
    state: "free", stateT: 0, swing: null, comboQ: false, comboT: 0, comboK: 0,
    charge: 0, shootT: 0, parryT: 99, parryCd: 0, dodgeCd: 0, dodgeT: 0, invuln: 0, hurtT: 0,
    coyote: 0, jumpBuf: 0, airJumps: o.doubleJump ? 1 : 0, dropT: 0, climbing: false,
    quiverMax: o.ammo + bl + (hasBlessing("sebastien") ? 2 : 0), quiver: 0,
    shotCd: 0, reloadT: 0, rationCd: 0, riposteT: 0, dead: false, respawnT: 0,
    absorb: hasBlessing("michel") ? 3 : 0, score: 0, kills: 0, standT: 0, anim: "idle", animT: 0,
    lastSafe: { x, y }, stepT: 0, pitHits: 0, name: "J" + (idx + 1)
  };
  p.quiver = p.quiverMax;
  return p;
}

/* ---- crouching: a shorter body, feet fixed. High blows and high shots pass over it. ---- */
// true when the body can be `nh` tall (feet fixed) without its head entering stone
function headroom(p, nh) {
  const top = p.y + p.h - nh;
  const c0 = Math.floor((p.x + 1) / TILE), c1 = Math.floor((p.x + p.w - 1) / TILE);
  const r0 = Math.floor((top + 1) / TILE), r1 = Math.floor((p.y - 1) / TILE);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (isSolid(tileAt(c, r))) return false;
  return true;
}

function setCrouch(p, on) {
  if (p.crouch === on) return;
  if (on) { p.y += p.h - CROUCH_H; p.h = CROUCH_H; p.crouch = true; }
  else if (headroom(p, PLAYER_H)) { p.y -= PLAYER_H - p.h; p.h = PLAYER_H; p.crouch = false; }
}

// down on the ground ducks, except on top of a ladder (down climbs there) and in the middle of a roll or a hit
function wantsCrouch(p, inp) {
  if (!(inp.my > 0) || p.climbing || !p.onGround || p.dead) return false;
  if (p.state !== "free" && p.state !== "parry" && p.state !== "attack" && p.state !== "lunge") return false;
  if (inp.jumpP && standingOneWay(p)) return false; // down + jump on a thin platform: the drop, not a crouch
  const lcol = Math.floor((p.x + p.w / 2) / TILE);
  return tileAt(lcol, Math.floor((p.y + p.h + 2) / TILE)) !== "L";
}

/* a projectile fired standing ("high") flies over a crouched body when its centre is above the top of it */
function passesOver(pr, p) { return !!(pr.high && p.crouch && pr.y < p.y + 9); }

function parryWindow(p) { return p.order.parryWin + 0.02 * upgradeLevel("guard"); }
function swordMult() { return (1 + 0.2 * upgradeLevel("blade")) * (hasBlessing("georges") ? 1.25 : 1); }
function bowMult() { return (1 + 0.2 * upgradeLevel("bow")) * (hasBlessing("georges") ? 1.25 : 1) * (hasRelic("fire") && game.mode !== "duel" ? 1.5 : 1); }

function startSwing(p, k, lunge) {
  const sp = p.order.atkSpeed * (lunge ? 1 : 1);
  p.state = lunge ? "lunge" : "attack";
  p.comboK = k;
  p.comboQ = false;
  p.swing = {
    k, lunge: !!lunge, t: 0, hit: new Set(),
    wind: lunge ? 0.12 : SWING.wind[k] / sp, act: lunge ? 0.2 : SWING.act[k] / sp, rec: lunge ? 0.28 : SWING.rec[k] / sp
  };
  p.charge = 0;
  sound.sfxSwing(k, lunge);
}

function swingBox(p, reach) {
  const cx = p.x + p.w / 2;
  return p.face > 0 ? { x: cx - 2, y: p.y + 2, w: reach + 2, h: p.h - 4 } : { x: cx - reach, y: p.y + 2, w: reach + 2, h: p.h - 4 };
}

function processSwing(p, dt) {
  const s = p.swing;
  s.t += dt;
  const inAct = s.t >= s.wind && s.t < s.wind + s.act;
  if (s.t >= s.wind && !s.started) {
    s.started = true;
    p.vx = p.face * (s.lunge ? 430 : s.k === 2 ? 170 : 90);
  }
  if (s.lunge && s.t > s.wind + s.act) p.vx *= 0.6;
  if (inAct) {
    const reach = p.order.reach + (s.lunge ? 26 : s.k === 2 ? 8 : 0);
    const box = swingBox(p, reach);
    const base = p.order.dmg[s.k] * (s.lunge ? 1.7 : 1) * swordMult();
    for (const e of game.enemies) {
      if (e.dead || s.hit.has(e.id) || !overlap(box, e)) continue;
      s.hit.add(e.id);
      const crit = p.riposteT > 0;
      const res = hurtEnemy(e, base * (crit ? 2 : 1), {
        x: p.x + p.w / 2, owner: p, pierce: s.lunge, kb: s.lunge ? 320 : s.k === 2 ? 260 : 150, crit, type: "sword", breakGuard: s.lunge
      });
      if (res !== "blocked") {
        if (crit) { p.riposteT = 0; hitstop(7); shake(7); spark(e.x + e.w / 2, e.y + e.h / 2, 18, "#ffd166"); floater(e.x + e.w / 2, e.y - 6, "CRITIQUE", "#ffd166"); sound.sfxCritical(); }
        else { hitstop(s.k === 2 || s.lunge ? 4 : 2); shake(s.k === 2 ? 4 : 2); }
      }
    }
    for (const ch of game.chests) {
      if (!ch.opened && overlap(box, ch)) openChest(ch);
    }
    for (const pr of game.projectiles) {
      if (pr.owner === "e" && (pr.kind === "orb" || pr.kind === "arrow") && overlap(box, { x: pr.x - 6, y: pr.y - 6, w: 12, h: 12 })) {
        pr.owner = "p"; pr.pi = p.idx; pr.vx = -pr.vx * 1.2; pr.vy = -Math.abs(pr.vy) * 0.3; pr.dmg += 1;
        spark(pr.x, pr.y, 8, "#c9a6ff"); sound.sfxParry();
      }
    }
    if (game.pvp) {
      for (const q of game.players) {
        if (q === p || q.dead || s.hit.has("p" + q.idx) || !overlap(box, q)) continue;
        if (q.crouch && !p.crouch) { s.hit.add("p" + q.idx); floater(q.x + q.w / 2, q.y - 8, "Esquive", "#bfe3ff"); continue; }
        s.hit.add("p" + q.idx);
        tryHitPlayer(q, { x: p.x, w: p.w, y: p.y, h: p.h, owner: p }, base * 1.2, { pvp: true, kb: 240, pierce: s.lunge });
      }
    }
  }
  if (s.t >= s.wind + s.act + s.rec) {
    p.swing = null;
    p.state = "free";
    p.comboT = 0.35; // window to restart at the first blow cleanly
    return;
  }
  // chain: pressed during active / recovery
  if (p.comboQ && s.k < 2 && !s.lunge && s.t >= s.wind + s.act * 0.5) {
    startSwing(p, s.k + 1, false);
  }
}

function pressActions(p, inp, dt) {
  // returns true when the player is locked into an action
  if (p.state === "dodge") return true;
  return false;
}

function updatePlayer(p, inp, dt) {
  if (p.dead) {
    if (p.respawnT > 0) {
      p.respawnT -= dt;
      if (p.respawnT <= 0) respawnPlayer(p);
    }
    return;
  }
  const o = p.order;
  p.animT += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.shotCd = Math.max(0, p.shotCd - dt);
  p.reloadT = Math.max(0, p.reloadT - dt);
  p.parryCd = Math.max(0, p.parryCd - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  p.rationCd = Math.max(0, p.rationCd - dt);
  p.shootT = Math.max(0, p.shootT - dt);
  p.riposteT = Math.max(0, p.riposteT - dt);
  p.comboT = Math.max(0, p.comboT - dt);
  p.parryT += dt;
  p.dropT = Math.max(0, p.dropT - dt);
  setCrouch(p, wantsCrouch(p, inp));

  const speed = o.speed * (hasBlessing("cecile") ? 1.1 : 1);
  const canAct = p.state === "free" || p.state === "parry";
  const dodgeCd = hasBlessing("cecile") ? 0.5 : 0.85;

  // ration
  if (inp.rationP && game.rations > 0 && p.hp < p.maxHp && p.rationCd <= 0 && game.mode !== "duel") {
    game.rations--;
    p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.4));
    p.rationCd = 1;
    floater(p.x + p.w / 2, p.y - 6, "Ration", "#9be08a");
    spark(p.x + p.w / 2, p.y + 10, 10, "#9be08a");
    sound.sfxHeal();
  }

  // dodge
  if (inp.dodgeP && p.dodgeCd <= 0 && (p.state === "free" || p.state === "parry" || (p.state === "attack" && p.swing && p.swing.t > p.swing.wind + p.swing.act))) {
    p.state = "dodge";
    p.swing = null;
    p.dodgeT = 0.3;
    p.dodgeCd = dodgeCd;
    p.invuln = Math.max(p.invuln, 0.26);
    p.climbing = false;
    p.vx = (inp.mx || p.face) * speed * 2.5;
    p.face = sign(p.vx) || p.face;
    p.vy = Math.min(p.vy, 0);
    dust(p.x + p.w / 2, p.y + p.h, 6);
    sound.sfxDodge();
  }

  if (p.state === "dodge") {
    p.dodgeT -= dt;
    p.vy += GRAVITY * 0.35 * dt;
    if (p.dodgeT <= 0) { p.state = "free"; p.vx *= 0.3; }
    moveBody(p, dt, p.dropT > 0);
    afterMove(p, dt);
    return;
  }
  if (p.state === "hurt") {
    p.hurtT -= dt;
    p.vx *= 0.92;
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    if (p.hurtT <= 0) p.state = "free";
    moveBody(p, dt, false);
    afterMove(p, dt);
    return;
  }

  // parry stance
  if (inp.parryP && p.parryCd <= 0 && (p.state === "free" || (p.state === "attack" && p.swing && p.swing.t > p.swing.wind + p.swing.act))) {
    p.state = "parry";
    p.swing = null;
    p.parryT = 0;
    p.climbing = false;
    sound.sfxRaise();
  }
  if (p.state === "parry") {
    const hold = o.shield ? inp.parry : p.parryT < parryWindow(p) + 0.12;
    if (!hold) { p.state = "free"; p.parryCd = 0.28; }
  }

  // sword
  if (inp.atkP && !p.climbing) {
    if (p.state === "free" && p.shootT <= 0) startSwing(p, 0, false);
    else if (p.state === "attack" && p.swing) p.comboQ = true;
  }
  // charged lunge
  if (p.state === "free" && inp.atk && !p.climbing) {
    p.charge = Math.min(0.9, p.charge + dt);
  } else if (p.state === "free" && !inp.atk) {
    if (p.charge >= 0.55) startSwing(p, 2, true);
    p.charge = 0;
  } else if (p.state !== "free") {
    if (!inp.atk) p.charge = 0;
  }

  if (p.state === "attack" || p.state === "lunge") {
    processSwing(p, dt);
    if (p.state === "attack" || p.state === "lunge") {
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
      if (p.onGround) p.vx *= 0.82;
      moveBody(p, dt, p.dropT > 0);
      afterMove(p, dt);
      return;
    }
  }

  // shoot
  if (inp.shootP && p.shotCd <= 0 && p.reloadT <= 0 && p.quiver > 0 && (p.state === "free" || p.state === "parry")) {
    fireShot(p, inp);
  }

  // ladders: 'L' (platform top) and 'H' cells; one-way platforms are ignored while climbing
  const lcol = Math.floor((p.x + p.w / 2) / TILE);
  const isLad = (r) => { const ch = tileAt(lcol, r); return ch === "H" || ch === "L"; };
  if (!p.climbing && inp.my !== 0 && p.state === "free") {
    const fr = Math.floor((p.y + p.h - 2) / TILE);
    const mr = Math.floor((p.y + p.h / 2) / TILE);
    if (inp.my < 0 && (isLad(mr) || isLad(fr))) p.climbing = true;
    else if (inp.my > 0 && tileAt(lcol, Math.floor((p.y + p.h + 2) / TILE)) === "L") { p.climbing = true; p.y += 3; }
    else if (inp.my > 0 && isLad(fr) && !p.onGround) p.climbing = true;
    if (p.climbing) { p.x = lcol * TILE + TILE / 2 - p.w / 2; p.vx = 0; p.vy = 0; p.dropT = 0; }
  }
  if (p.climbing) {
    p.vx = inp.mx * 50;
    p.vy = inp.my * 125;
    if (inp.jumpP) {
      p.climbing = false; p.vy = -o.jump * 0.8; p.vx = inp.mx * speed; p.jumpBuf = 0; sound.sfxJump();
    } else {
      moveBody(p, dt, true);
      const col2 = Math.floor((p.x + p.w / 2) / TILE);
      const lad = (r) => { const ch = tileAt(col2, r); return ch === "H" || ch === "L"; };
      if (!lad(Math.floor((p.y + p.h / 2) / TILE)) && !lad(Math.floor((p.y + p.h - 2) / TILE))) {
        // left the ladder: at the top, stand on the platform; elsewhere let go
        p.climbing = false;
        if (inp.my < 0) {
          const topRow = Math.floor((p.y + p.h + 3) / TILE);
          p.y = topRow * TILE - p.h;
          p.vy = 0;
          p.onGround = true;
        }
      }
      if (p.onGround && inp.my >= 0 && p.landTile === "#") p.climbing = false;
    }
    if (p.state === "parry") p.state = "free";
    afterMove(p, dt);
    return;
  }

  // walk and jump
  const guarding = p.state === "parry";
  const target = inp.mx * speed * (guarding ? 0.5 : 1) * (p.shootT > 0 ? 0.6 : 1) * (p.crouch ? CROUCH_SPEED : 1);
  const acc = p.onGround ? 2600 : 1500;
  if (p.vx < target) p.vx = Math.min(target, p.vx + acc * dt);
  else if (p.vx > target) p.vx = Math.max(target, p.vx - acc * dt);
  if (inp.mx !== 0 && !guarding) p.face = inp.mx;
  else if (inp.mx !== 0 && guarding && !o.shield) p.face = inp.mx;

  if (p.onGround) { p.coyote = 0.1; p.airJumps = o.doubleJump ? 1 : 0; } else p.coyote -= dt;
  if (inp.jumpP) p.jumpBuf = 0.12; else p.jumpBuf -= dt;
  if (p.jumpBuf > 0 && p.state !== "attack") {
    if (inp.my > 0 && p.onGround && standingOneWay(p)) {
      p.dropT = 0.22; p.jumpBuf = 0; p.y += 2; p.onGround = false;
    } else if (p.coyote > 0) {
      p.vy = -o.jump; p.coyote = 0; p.jumpBuf = 0; p.jumpCut = false;
      dust(p.x + p.w / 2, p.y + p.h, 4);
      sound.sfxJump();
    } else if (p.airJumps > 0) {
      p.vy = -o.jump * 0.88; p.airJumps--; p.jumpBuf = 0; p.jumpCut = false;
      spark(p.x + p.w / 2, p.y + p.h, 8, "#cfe8ff");
      sound.sfxJump();
    }
  }
  if (!inp.jump && p.vy < -220 && !p.jumpCut) { p.vy = -220; p.jumpCut = true; }
  p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
  moveBody(p, dt, p.dropT > 0);
  afterMove(p, dt);
}

function afterMove(p, dt) {
  const wasAir = p.airT > 0.25;
  if (p.onGround) {
    if (p.airT > 0.3) { dust(p.x + p.w / 2, p.y + p.h, 5); sound.sfxLand(); }
    p.airT = 0;
    if (p.landTile === "#") { p.lastSafe = { x: p.x, y: p.y + p.h - PLAYER_H }; } // as if standing
    p.stepT -= dt * Math.abs(p.vx) / 90;
    if (p.stepT <= 0 && Math.abs(p.vx) > 40 && p.state === "free") { p.stepT = 1; sound.sfxStep(); }
    // wooden bridge cracks when stood on too long
    const c = Math.floor((p.x + p.w / 2) / TILE), r = Math.floor((p.y + p.h + 1) / TILE);
    const b = game.bridges.get(c + "," + r);
    if (b && !b.broken) b.stand += dt;
  } else {
    p.airT = (p.airT || 0) + dt;
  }
  // tether to the camera in two player games
  if (game.numPlayers > 1 && game.mode !== "duel") {
    const lo = game.cam.x + 6, hi = game.cam.x + VIEW_W - 6 - p.w;
    if (p.x < lo) { p.x = lo; if (p.vx < 0) p.vx = 0; }
    if (p.x > hi) { p.x = hi; if (p.vx > 0) p.vx = 0; }
  }
  // pit
  if (p.y > ROWS * TILE + 30) {
    p.hp -= 2;
    sound.sfxHurt();
    floater(p.lastSafe.x + 10, p.lastSafe.y - 10, "-2", "#ff6b6b");
    p.crouch = false; p.h = PLAYER_H;
    p.x = p.lastSafe.x; p.y = p.lastSafe.y - 4; p.vx = 0; p.vy = 0; p.invuln = 1.2;
    if (p.hp <= 0) killPlayer(p);
  }
}

function fireShot(p, inp) {
  const o = p.order;
  const up = inp.my < 0, down = inp.my > 0;
  // crouched: a flat, low shot from the hip (down only aims the bow in the air)
  const deg = p.crouch ? (o.id === "miles" ? 0 : 5) : o.id === "miles" ? (up ? 14 : down ? -6 : 2) : (up ? 42 : down ? -10 : 14);
  const a = deg * Math.PI / 180;
  const sp = o.shotSpeed * (1 + 0.08 * upgradeLevel("bow"));
  const x = p.x + p.w / 2 + p.face * 14;
  const y = p.y + (p.crouch ? 9 : 18);
  game.projectiles.push({
    kind: o.id === "miles" ? "bolt" : "arrow", owner: "p", pi: p.idx, x, y, px: x, py: y,
    vx: Math.cos(a) * sp * p.face, vy: -Math.sin(a) * sp, g: o.shotGrav,
    dmg: o.shotDmg * bowMult(), pierce: o.id === "miles", fire: hasRelic("fire") && game.mode !== "duel", life: 3, face: p.face, high: !p.crouch
  });
  p.quiver--;
  p.shotCd = o.shotCd * (hasBlessing("cecile") ? 0.9 : 1);
  if (o.reload) p.reloadT = o.reload;
  p.shootT = 0.14;
  p.vx -= p.face * 40;
  sound.sfxBow(o.id === "miles");
}

function respawnPlayer(p) {
  p.dead = false;
  p.crouch = false; p.h = PLAYER_H;
  p.hp = Math.ceil(p.maxHp * 0.6);
  p.invuln = 2.2;
  p.state = "free";
  p.swing = null;
  p.vx = 0; p.vy = 0;
  const ally = alivePlayers().find((q) => q !== p);
  p.x = ally ? ally.x : clamp(game.cam.x + 120, TILE + 4, game.wpx - 6 * TILE);
  p.y = ally ? ally.y + ally.h - p.h : (FLOOR_ROW * TILE - p.h - 2);
  p.quiver = Math.max(p.quiver, Math.ceil(p.quiverMax / 2));
  spark(p.x + 10, p.y + 20, 16, "#ffe9a0");
  sound.sfxRespawn();
}

function killPlayer(p) {
  if (p.dead) return;
  p.dead = true;
  p.hp = 0;
  p.state = "free";
  p.swing = null;
  p.climbing = false;
  spark(p.x + p.w / 2, p.y + p.h / 2, 26, "#ff7a7a");
  shake(8);
  sound.sfxDeath();
  if (game.mode === "duel") return;
  if (game.lives > 0) { game.lives--; p.respawnT = 3; floater(p.x + 10, p.y - 10, "Tombé", "#ff9a9a"); }
  else p.respawnT = 0;
}

/* Hit on a player. src: { x, y, w, h, owner? } ; opts: { pvp, kb, unblockable, pierce, proj }
   returns 'miss' | 'hit' | 'parry' | 'block' */
function tryHitPlayer(p, src, dmg, opts) {
  opts = opts || {};
  if (p.dead || p.invuln > 0) return "miss";
  if (game.state !== "playing") return "miss";
  const scx = src.x + (src.w || 0) / 2;
  const pcx = p.x + p.w / 2;
  const from = scx >= pcx ? 1 : -1;
  const front = from === p.face;
  if (p.state === "parry" && front && !opts.unblockable) {
    if (p.parryT <= parryWindow(p)) {
      p.invuln = 0.3;
      p.parryCd = 0;
      p.riposteT = 1.7;
      const sx = (p.x + p.w / 2 + from * 18), sy = p.y + 18;
      spark(sx, sy, 26, "#ffffff");
      spark(sx, sy, 12, "#ffd166");
      hitstop(6); shake(5);
      floater(pcx, p.y - 8, "PARADE", "#ffffff");
      sound.sfxParry();
      if (src.hp !== undefined && src.type) { staggerEnemy(src, 1.0, -from); }
      if (opts.parried) opts.parried();
      if (hasRelic("stun") && game.mode !== "duel") {
        for (const e of game.enemies) if (!e.dead && Math.abs(e.x - p.x) < 190 && Math.abs(e.y - p.y) < 120 && !e.def.boss) staggerEnemy(e, 1.4, sign(e.x - p.x));
        spark(pcx, p.y + 20, 20, "#ffd166");
      }
      if (opts.pvp && src.owner) { src.owner.vx = -from * 140; src.owner.swing = null; src.owner.state = "hurt"; src.owner.hurtT = 0.5; }
      return "parry";
    }
    if (p.order.shield) {
      dmg *= p.order.guardFrac * (p.crouch ? 0.5 : 1); // shield held low covers the whole body
      spark(p.x + p.w / 2 + from * 16, p.y + 20, 8, "#cfd8e8");
      sound.sfxBlock();
      p.vx = -from * 120;
      if (dmg <= 0.51) { p.invuln = 0.15; return "block"; }
    }
  }
  if (p.absorb > 0) {
    p.absorb--;
    p.invuln = 0.6;
    spark(pcx, p.y + 20, 14, "#9fd0ff");
    floater(pcx, p.y - 8, "Protégé", "#9fd0ff");
    sound.sfxBlock();
    return "block";
  }
  dmg = Math.max(0.5, dmg);
  p.hp -= dmg;
  p.invuln = 1.0;
  p.state = "hurt";
  p.hurtT = 0.3;
  p.swing = null;
  p.climbing = false;
  p.charge = 0;
  p.vx = -from * (opts.kb || 230);
  p.vy = -220;
  spark(pcx, p.y + 20, 10, "#ff6b6b");
  floater(pcx, p.y - 8, "-" + (Math.round(dmg * 10) / 10), "#ff8a8a");
  shake(3);
  hitstop(2);
  sound.sfxHurt();
  if (p.hp <= 0) killPlayer(p);
  return "hit";
}

/* ---------------------------------------------------------------- chests, pickups */
function dropCoins(x, y, total, burst) {
  const mult = hasRelic("purse") && game.mode !== "duel" ? 1.35 : 1;
  total = Math.max(1, Math.round(total * mult));
  const pieces = Math.min(total, 10);
  const each = Math.ceil(total / pieces);
  let left = total;
  for (let i = 0; i < pieces && left > 0; i++) {
    const v = Math.min(each, left);
    left -= v;
    game.pickups.push({ type: "denier", v, x, y, vx: rr(-burst, burst), vy: rr(-300, -120), t: 0, life: 40 });
  }
}

function openChest(ch) {
  ch.opened = true;
  ch.t = 0;
  sound.sfxChest();
  debris(ch.x + 15, ch.y + 8, 10, "#c28a3a");
  dropCoins(ch.x + 15, ch.y, 12 + Math.floor(rnd() * 14), 160);
  if (rnd() < 0.5) game.pickups.push({ type: "arrow", x: ch.x + 15, y: ch.y, vx: rr(-60, 60), vy: -240, t: 0, life: 40 });
  if (rnd() < 0.3) game.pickups.push({ type: "heart", x: ch.x + 15, y: ch.y, vx: rr(-60, 60), vy: -260, t: 0, life: 40 });
  if (rnd() < 0.14 && game.rations < RATION_MAX) game.pickups.push({ type: "ration", x: ch.x + 15, y: ch.y, vx: rr(-60, 60), vy: -260, t: 0, life: 40 });
}

function updatePickups(dt) {
  for (const pk of game.pickups) {
    pk.t += dt;
    pk.vy = Math.min(600, pk.vy + 1200 * dt);
    pk.x += pk.vx * dt;
    const ny = pk.y + pk.vy * dt;
    const below = tileAt(Math.floor(pk.x / TILE), Math.floor((ny + 6) / TILE));
    if (pk.vy > 0 && (isSolid(below) || (isOneWay(below) && pk.y + 6 <= Math.floor((ny + 6) / TILE) * TILE + 1))) {
      pk.y = Math.floor((ny + 6) / TILE) * TILE - 6;
      pk.vy = pk.vy > 220 ? -pk.vy * 0.4 : 0;
      pk.vx *= 0.7;
    } else pk.y = ny;
    if (isSolid(tileAt(Math.floor((pk.x + Math.sign(pk.vx) * 5) / TILE), Math.floor(pk.y / TILE)))) pk.vx = 0;
    if (pk.y > ROWS * TILE + 60) { pk.dead = true; continue; }
    pk.life -= dt;
    if (pk.life <= 0) { pk.dead = true; continue; }
    for (const p of game.players) {
      if (p.dead) continue;
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      const dx = cx - pk.x, dy = cy - pk.y;
      const d = Math.hypot(dx, dy);
      const mag = pk.type === "denier" ? 90 : pk.type === "arrow" ? (hasBlessing("sebastien") ? 80 : 40) : 40;
      if (pk.t > 0.3 && d < mag && (pk.type !== "arrow" || p.quiver < p.quiverMax)) { pk.x += dx / (d || 1) * 380 * dt; pk.y += dy / (d || 1) * 380 * dt; }
      if (pk.t > 0.25 && d < 24) {
        if (pk.type === "denier") {
          if (game.mode === "duel") { pk.dead = true; break; }
          saveData.deniers += pk.v; game.stageDeniers += pk.v; p.score += pk.v; pk.dead = true; sound.sfxCoin();
        } else if (pk.type === "arrow") {
          if (p.quiver < p.quiverMax) { p.quiver++; pk.dead = true; sound.sfxPickup(); }
        } else if (pk.type === "heart") {
          if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + 3); pk.dead = true; floater(cx, p.y - 6, "+3", "#9be08a"); sound.sfxHeal(); }
        } else if (pk.type === "ration") {
          if (game.rations < RATION_MAX) { game.rations++; pk.dead = true; floater(cx, p.y - 6, "Ration", "#9be08a"); sound.sfxPickup(); }
        }
        if (pk.dead) break;
      }
    }
  }
  game.pickups = game.pickups.filter((pk) => !pk.dead);
}

/* ---------------------------------------------------------------- projectiles */
function updateProjectiles(dt) {
  for (const pr of game.projectiles) {
    pr.px = pr.x; pr.py = pr.y;
    pr.life -= dt;
    if (pr.kind === "wave") {
      pr.x += pr.vx * dt;
      const c = Math.floor((pr.x + Math.sign(pr.vx) * 12) / TILE), r = Math.floor((pr.y + 10) / TILE);
      if (isSolid(tileAt(c, r)) || !(isSolid(tileAt(Math.floor(pr.x / TILE), r + 1)) || isOneWay(tileAt(Math.floor(pr.x / TILE), r + 1)))) pr.dead = true;
      pr.dust = (pr.dust || 0) - dt;
      if (pr.dust <= 0) { pr.dust = 0.05; dust(pr.x, pr.y + 12, 1); }
      const box = { x: pr.x - 12, y: pr.y - 16, w: 24, h: 28 };
      for (const p of game.players) {
        if (!p.dead && overlap(box, p)) { tryHitPlayer(p, { x: pr.x, w: 0, y: pr.y, h: 0 }, pr.dmg, { unblockable: true, kb: 200 }); }
      }
      if (pr.life <= 0) pr.dead = true;
      continue;
    }
    pr.vy += (pr.g || 0) * dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.kind !== "orb") pr.ang = Math.atan2(pr.vy, pr.vx);
    // world
    const ch = tileAt(Math.floor(pr.x / TILE), Math.floor(pr.y / TILE));
    if (ch !== " " && ch !== "H" && !(ch === "G" && game.gateOpen)) {
      if (pr.kind === "orb") { pr.dead = true; spark(pr.x, pr.y, 8, "#c9a6ff"); continue; }
      pr.dead = true;
      plantArrow(pr, ch);
      continue;
    }
    if (pr.y > ROWS * TILE + 40 || pr.life <= 0 || pr.x < -40 || pr.x > game.wpx + 40) { pr.dead = true; continue; }
    const box = { x: pr.x - 6, y: pr.y - 6, w: 12, h: 12 };
    if (pr.owner === "p") {
      for (const e of game.enemies) {
        if (e.dead || !overlap(box, e)) continue;
        if (pr.hits && pr.hits.has(e.id)) continue;
        const res = hurtEnemy(e, pr.dmg, { x: pr.x - sign(pr.vx) * 30, owner: game.players[pr.pi], pierce: pr.pierce, kb: 120, type: pr.kind, fire: pr.fire });
        if (res === "blocked") { pr.dead = true; break; }
        pr.hit = true;
        if (pr.kind === "bolt" && !pr.pierced) { pr.pierced = true; pr.hits = new Set([e.id]); pr.dmg *= 0.6; } else { pr.dead = true; }
        if (!e.dead && rnd() < 0.45) game.pickups.push({ type: "arrow", x: e.x + e.w / 2, y: e.y + 10, vx: rr(-60, 60), vy: -160, t: 0, life: 30 });
        break;
      }
      if (!pr.dead) {
        for (const c of game.chests) if (!c.opened && overlap(box, c)) { openChest(c); pr.dead = true; break; }
      }
      if (!pr.dead && game.pvp) {
        for (const q of game.players) {
          if (q.idx === pr.pi || q.dead || !overlap(box, q) || passesOver(pr, q)) continue;
          const r = tryHitPlayer(q, { x: pr.x - sign(pr.vx) * 20, w: 0, y: pr.y, h: 0 }, pr.dmg, { pvp: true, kb: 200 });
          if (r !== "miss") { pr.dead = true; break; }
        }
      }
    } else {
      for (const p of game.players) {
        if (p.dead || !overlap(box, p) || passesOver(pr, p)) continue;
        const res = tryHitPlayer(p, { x: pr.x - sign(pr.vx) * 20, w: 0, y: pr.y, h: 0 }, pr.dmg * (pr.dmgMul || 1), {
          kb: 160, proj: true,
          parried: () => { pr.owner = "p"; pr.pi = p.idx; pr.vx = -pr.vx * 1.4; pr.vy = -Math.abs(pr.vy) * 0.2; pr.dmg += 1.5; pr.dead = false; pr.reflected = true; }
        });
        if (res === "parry") break;
        if (res !== "miss") { pr.dead = true; break; }
      }
    }
  }
  game.projectiles = game.projectiles.filter((pr) => !pr.dead);
}

function plantArrow(pr, ch) {
  if (pr.kind === "orb") return;
  spark(pr.x, pr.y, 5, ch === "#" ? "#d8d2c0" : "#c28a3a");
  if (ch === "b" || ch === "=" || ch === "L") debris(pr.x, pr.y, 3, "#9a6a3a");
  sound.sfxStick(ch === "#");
  if (pr.owner === "p" || pr.owner === "e") {
    if (pr.kind === "arrow" || pr.kind === "bolt") {
      game.pickups.push({ type: "plant", x: pr.x, y: pr.y, ang: pr.ang || 0, vx: 0, vy: 0, t: 0, life: 25, kind: pr.kind });
    }
  }
}

/* planted arrows are pickups that do not move */
function updatePlanted(dt) {
  for (const pk of game.pickups) {
    if (pk.type !== "plant") continue;
    pk.t += dt;
    pk.life -= dt;
    if (pk.life <= 0) { pk.dead = true; continue; }
    for (const p of game.players) {
      if (p.dead || p.quiver >= p.quiverMax) continue;
      if (Math.abs(p.x + p.w / 2 - pk.x) < 22 && Math.abs(p.y + p.h / 2 - pk.y) < 34) {
        p.quiver++; pk.dead = true; sound.sfxPickup(); spark(pk.x, pk.y, 5, "#fff3b0"); break;
      }
    }
  }
}

/* ---------------------------------------------------------------- traps, bridges */
function updateTraps(dt) {
  for (const tr of game.traps) {
    if (tr.type === "brasero") {
      const t = (game.time + tr.ph) % tr.cycle;
      tr.warn = t > tr.cycle - 0.7 || t < 0.1;
      tr.on = t < 1.7 && t >= 0.1;
      if (tr.on) {
        if (rnd() < 0.5) embers(tr.x, tr.y - 8, 1);
        const box = { x: tr.x - 15, y: tr.y - 54, w: 30, h: 54 };
        for (const p of game.players) if (!p.dead && overlap(box, p)) tryHitPlayer(p, { x: tr.x, w: 0, y: tr.y, h: 0 }, 1, { unblockable: true, kb: 200 });
        for (const e of game.enemies) {
          if (e.dead || e.def.boss || e.def.flying || !overlap(box, e)) continue;
          const cd = (tr.hitCd.get(e.id) || 0) - dt;
          if (cd <= 0) { tr.hitCd.set(e.id, 0.8); hurtEnemy(e, 1, { x: tr.x, kb: 120, type: "trap", pierce: true }); } else tr.hitCd.set(e.id, cd);
        }
      }
    } else {
      const t = (game.time + tr.ph) % tr.cycle;
      // 0..3.4 up, 3.4..4.2 rattle, 4.2..4.35 drop, 4.35..4.95 down, then rises
      if (t < 3.4) { tr.st = "up"; tr.drop = 0; tr.hitDone = false; }
      else if (t < 4.2) { tr.st = "rattle"; tr.drop = 0; }
      else if (t < 4.35) { tr.st = "drop"; tr.drop = (t - 4.2) / 0.15; }
      else if (t < 4.95) { tr.st = "down"; tr.drop = 1; }
      else { tr.st = "rise"; tr.drop = 1 - (t - 4.95) / 0.25; }
      if (tr.st === "drop" && !tr.hitDone) {
        tr.hitDone = true;
        sound.sfxHerse();
        shake(3);
        const box = { x: tr.x + 2, y: tr.top, w: tr.w - 4, h: tr.y - tr.top };
        for (const p of game.players) if (!p.dead && overlap(box, p)) tryHitPlayer(p, { x: tr.x + 16, w: 0, y: tr.y, h: 0 }, 3, { unblockable: true, kb: 260 });
        for (const e of game.enemies) if (!e.dead && !e.def.boss && overlap(box, e)) hurtEnemy(e, 3, { x: tr.x + 16, kb: 200, type: "trap", pierce: true });
        debris(tr.x + 16, tr.y - 4, 8, "#6a625a");
      }
    }
  }
  // wooden bridges
  game.bridges.forEach((b) => {
    if (b.broken) {
      b.rebuild -= dt;
      if (b.rebuild <= 0) {
        const box = { x: b.c * TILE, y: b.r * TILE - 46, w: TILE, h: 50 };
        const occupied = game.players.some((p) => !p.dead && overlap(box, p)) || game.enemies.some((e) => !e.dead && overlap(box, e));
        if (!occupied) { b.broken = false; b.stand = 0; game.grid[b.r][b.c] = "b"; b.rebuilt = 0.4; }
      }
      return;
    }
    if (b.stand > 1.6) breakBridge(b);
    else if (b.stand > 0) { b.crack = b.stand; b.stand = Math.max(0, b.stand - dt * 0.6); }
    if (b.rebuilt > 0) b.rebuilt -= dt;
  });
}

function breakBridge(b) {
  b.broken = true;
  b.rebuild = 9;
  b.stand = 0;
  game.grid[b.r][b.c] = " ";
  debris(b.c * TILE + 16, b.r * TILE + 4, 8, "#8a5a2a");
  sound.sfxCrack();
}

function breakBridgesNear(x, w) {
  game.bridges.forEach((b) => {
    if (!b.broken && b.c * TILE + TILE > x && b.c * TILE < x + w) breakBridge(b);
  });
}

/* ---------------------------------------------------------------- camera, particles */
function updateCamera(dt) {
  const alive = alivePlayers();
  const list = alive.length ? alive : game.players;
  let cx = 0;
  list.forEach((p) => { cx += p.x + p.w / 2; });
  cx /= list.length || 1;
  if (game.mode === "duel" || game.wpx <= VIEW_W) {
    game.cam.x = Math.max(0, (game.wpx - VIEW_W) / 2);
    return;
  }
  const target = clamp(cx - VIEW_W / 2, 0, game.wpx - VIEW_W);
  game.cam.x += (target - game.cam.x) * Math.min(1, dt * 6);
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.vy += (p.g || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) { f.t -= dt; f.y -= 28 * dt; }
  game.floaters = game.floaters.filter((f) => f.t > 0);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - 28 * dt);
  if (game.banner.t > 0) game.banner.t -= dt;
}

/* ---------------------------------------------------------------- main step */
function updateGame(dt, inputs) {
  if (game.hitstop > 0) {
    game.hitstop--;
    updateParticles(dt);
    return;
  }
  game.time += dt;
  game.stageTime += dt;
  game.players.forEach((p, i) => updatePlayer(p, inputs[i] || NO_INPUT, dt));
  updateEnemies(dt);
  updateProjectiles(dt);
  updateTraps(dt);
  updatePickups(dt);
  updatePlanted(dt);
  for (const ch of game.chests) if (ch.opened) ch.t += dt;
  updateCamera(dt);
  updateParticles(dt);
  updateWaves(dt);
  checkFlow(dt);
}

function checkFlow(dt) {
  if (game.mode === "duel") { checkDuel(dt); return; }
  // everybody down for good
  if (game.players.length && game.players.every((p) => p.dead && p.respawnT <= 0)) {
    if (game.state === "playing") { game.state = "over"; endStage(false); }
    return;
  }
  if (game.mode === "campaign" && game.gateOpen) {
    const zoneX = (game.W - 3) * TILE;
    if (game.players.some((p) => !p.dead && p.x > zoneX) && game.state === "playing") {
      game.state = "between";
      endStage(true);
    }
  }
}

function checkDuel(dt) {
  const d = game.duel;
  if (d.over) return;
  const down = game.players.filter((p) => p.dead);
  if (down.length && d.roundEnd <= 0) {
    d.roundEnd = 2.4;
    const winner = game.players.find((p) => !p.dead);
    if (winner) { d.wins[winner.idx]++; banner(winner.name + " remporte la manche", d.wins[0] + " à " + d.wins[1], 2.2); sound.sfxFanfareSmall(); }
    else banner("Manche nulle", "", 2.2);
  }
  if (d.roundEnd > 0) {
    d.roundEnd -= dt;
    if (d.roundEnd <= 0) {
      if (d.wins[0] >= 3 || d.wins[1] >= 3) { d.over = true; game.state = "between"; endDuel(); }
      else { d.round++; startDuelRound(); }
    }
  }
}

/* test hook: how many seconds a reset takes etc. kept in jeu.js */
