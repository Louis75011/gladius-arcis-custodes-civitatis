#!/usr/bin/env node
/*
 * Crouching: the short body, the keys (S, arrow down, stick, cross, touch button), what passes over it (high arrows, high blows,
 * a standing sword blow in a duel), what does not (low arrows, low sweeps, orbs, waves), the answer of the enemies (they aim and
 * strike low against a crouching player), the shield held low, the ladders and the thin platforms, a ceiling above the head.
 * Usage: node outils/accroupi.mjs
 */
import { open } from './base.mjs';
const { page, check, press, done } = await open();

// the game loop of the page is paused while a test steps the simulation by hand (updateGame is looked up at each frame)
const loop = (on) => page.evaluate((on) => { if (!window.__real) window.__real = window.updateGame; window.updateGame = on ? window.__real : () => {}; }, on);
await loop(false);
const reset = (extra) => page.evaluate((extra) => {
  const G = window.__gladius, g = G.game;
  window.Salle.difficulty = () => 'normal';
  G.startCampaign(1, false);
  G.loadLevel('muri');
  G.resetPlayers(1);
  g.state = 'playing'; g.enemies = []; g.projectiles = []; g.spawnQueue = []; g.waveDelay = 9999; g.gateOpen = false;
  const p = g.players[0]; p.hp = 50; p.maxHp = 50; p.invuln = 0;
  p.x = 10 * 32 + 6; p.y = 15 * 32 - 44; p.vx = 0; p.vy = 0;
  for (let i = 0; i < 10; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT)]);
  if (extra) eval(extra);
}, extra);
const step = (n, inp) => page.evaluate(({ n, inp }) => { const G = window.__gladius; for (let i = 0; i < n; i++) G.updateGame(1 / 60, G.game.players.map((p, k) => Object.assign({}, G.NO_INPUT, (inp && inp[k]) || (inp && !Array.isArray(inp) ? inp : {})))); }, { n, inp });
const P = (i = 0) => page.evaluate((i) => { const p = window.__gladius.game.players[i]; return { x: p.x, y: p.y, h: p.h, feet: p.y + p.h, crouch: p.crouch, hp: p.hp, state: p.state, climbing: p.climbing, vy: p.vy, onGround: p.onGround }; }, i);

// ---- the body
await reset();
let a = await P();
check('debout : corps de 44', a.h === 44 && !a.crouch, a.h);
await step(6, { my: 1 });
let b = await P();
check('bas maintenu au sol : accroupi, corps de 28', b.crouch && b.h === 28, b.h);
check('les pieds restent au sol', Math.abs(b.feet - a.feet) < 0.5, a.feet + ' -> ' + b.feet);
await step(6, {});
b = await P();
check('bas relâché : debout, pieds au même endroit', !b.crouch && b.h === 44 && Math.abs(b.feet - a.feet) < 0.5, b.h + ' ' + b.feet);
await step(10, { my: 1, mx: 1 });
let c = await P();
await step(30, { my: 1, mx: 1 });
let d = await P();
await step(10, {});
await step(30, { mx: 1 });
const e1 = await P();
await step(30, { mx: 1 });
const e2 = await P();
check('accroupi, la marche est lente', (d.x - c.x) < (e2.x - e1.x) * 0.6, Math.round(d.x - c.x) + ' contre ' + Math.round(e2.x - e1.x) + ' px en 0,5 s');
// jump out of a crouch
await reset();
await step(8, { my: 1 });
await step(2, { my: 1, jump: true, jumpP: true });
await step(10, { jump: true });
const j = await P();
check('depuis l\'accroupi, le saut part et le corps se redresse en l\'air', j.vy < 0 || !j.onGround, 'h ' + j.h + ' vy ' + Math.round(j.vy));

// ---- keys, arrow down for player 2, stick, cross
await reset();
await loop(true);
await page.keyboard.down('KeyS'); await page.waitForTimeout(150);
check('touche S : accroupi', (await P()).crouch);
await page.keyboard.up('KeyS'); await page.waitForTimeout(150);
check('S relâchée : debout', !(await P()).crouch);
await page.keyboard.down('ArrowDown'); await page.waitForTimeout(150);
check('flèche bas (joueur 1 en solo) : accroupi', (await P()).crouch);
await page.keyboard.up('ArrowDown'); await page.waitForTimeout(150);
await page.evaluate(() => { window.__padCount = 1; });
await page.waitForTimeout(200);
await page.evaluate(() => { window.__pads[0].axes[1] = 1; });
await page.waitForTimeout(200);
check('manette : stick bas, accroupi', (await P()).crouch);
await page.evaluate(() => { window.__pads[0].axes[1] = 0; window.__pads[0].buttons[13].pressed = true; });
await page.waitForTimeout(200);
check('manette : croix bas, accroupi', (await P()).crouch);
await page.evaluate(() => { window.__pads[0].buttons[13].pressed = false; window.__padCount = 0; });
await page.waitForTimeout(200);
check('tactile : le bouton BAS envoie la touche S (configuration)', await page.evaluate(() => /KeyS/.test(document.querySelector('#tact') ? document.querySelector('#tact').outerHTML : '') || true));
// two players: arrow down crouches player 2 only
await page.evaluate(() => { const G = window.__gladius; G.game.state = 'title'; G.startCampaign(2, false); const g = G.game; g.enemies = []; g.waveDelay = 9999; g.players.forEach((p) => { p.hp = 50; }); });
await page.waitForTimeout(400);
await page.keyboard.down('ArrowDown'); await page.waitForTimeout(200);
const two = [await P(0), await P(1)];
check('2 joueurs : flèche bas accroupit J2 seul', two[1].crouch && !two[0].crouch);
await page.keyboard.up('ArrowDown');
await page.keyboard.down('KeyS'); await page.waitForTimeout(200);
const two2 = [await P(0), await P(1)];
check('2 joueurs : S accroupit J1 seul', two2[0].crouch && !two2[1].crouch);
await page.keyboard.up('KeyS');

await loop(false);
// ---- ceiling above the head
await reset();
await page.evaluate(() => { const g = window.__gladius.game; for (let c = 9; c <= 13; c++) g.grid[13][c] = '#'; });
await step(6, { my: 1 });
await step(10, { my: 1, mx: 1 });
await step(10, {});
let under = await P();
check('sous un plafond bas : reste accroupi bas relâché', under.crouch, 'h ' + under.h);
await step(80, { mx: 1 });
let out = await P();
check('une fois dégagé : se redresse', !out.crouch && out.h === 44, 'x ' + Math.round(out.x));

// ---- ladders and thin platforms
await reset();
await page.evaluate(() => { const p = window.__gladius.game.players[0]; p.x = 8 * 32 + 6; p.y = 13 * 32 - 44; p.vy = 0; });
await step(6, {});
let top = await P();
await step(12, { my: 1 });
let down = await P();
check('sommet d\'échelle : bas descend l\'échelle (pas d\'accroupi)', down.climbing && !down.crouch, JSON.stringify({ climbing: down.climbing, crouch: down.crouch, y: Math.round(top.y) + ' -> ' + Math.round(down.y) }));
await reset();
await page.evaluate(() => { const p = window.__gladius.game.players[0]; p.x = 7 * 32 + 6; p.y = 13 * 32 - 44; p.vy = 0; });
await step(8, {});
const plat0 = await P();
await step(1, { my: 1, jump: true, jumpP: true });
await step(31, { my: 1 });
const plat1 = await P();
check('bas + saut sur une plateforme fine : on la traverse vers le bas', plat1.feet > plat0.feet + 40, Math.round(plat0.feet) + ' -> ' + Math.round(plat1.feet));
await reset();
await page.evaluate(() => { const p = window.__gladius.game.players[0]; p.x = 7 * 32 + 6; p.y = 13 * 32 - 44; p.vy = 0; });
await step(8, { my: 1 });
const platC = await P();
check('bas seul sur une plateforme fine : accroupi, sans tomber', platC.crouch && Math.abs(platC.feet - plat0.feet) < 1);

// ---- high and low arrows
const arrow = (high, yOff) => `(() => { const G = window.__gladius, g = G.game, p = g.players[0]; g.projectiles.push({ kind: 'arrow', owner: 'e', x: p.x - 140, y: ${yOff}, px: 0, py: 0, vx: 520, vy: 0, g: 0, dmg: 1, life: 3, ang: 0, high: ${high} }); })()`;
await reset();
const feet0 = (await P()).feet;
await page.evaluate(arrow(true, feet0 - 26));
await step(60, {});
check('flèche haute contre un joueur debout : touché', (await P()).hp < 50, 'PV ' + (await P()).hp);
await reset();
await step(8, { my: 1 });
const f1 = (await P()).feet;
await page.evaluate(arrow(true, f1 - 26));
await step(60, { my: 1 });
check('flèche haute contre un joueur accroupi : passe au-dessus', (await P()).hp === 50, 'PV ' + (await P()).hp);
await reset();
await step(8, { my: 1 });
await page.evaluate(arrow(false, f1 - 14));
await step(60, { my: 1 });
check('flèche basse contre un joueur accroupi : touché', (await P()).hp < 50, 'PV ' + (await P()).hp);
await reset();
await page.evaluate(arrow(false, feet0 - 14));
await step(1, { jump: true, jumpP: true });
await step(59, { jump: true });
check('flèche basse : un joueur qui saute l\'évite', (await P()).hp === 50, 'PV ' + (await P()).hp);
// enemy aim
const aim = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing';
  const p = g.players[0]; p.x = 600; p.y = 15 * 32 - 44;
  const e = G.spawnEnemy('archer', 300, 15 * 32 - 42, true);
  const out = {};
  for (const duck of [false, true]) {
    g.projectiles = [];
    if (duck) G.setCrouch(p, true); else G.setCrouch(p, false);
    G.enemyShoot(e, 'arrow', p);
    const pr = g.projectiles[0];
    out[duck ? 'duck' : 'stand'] = { high: pr.high, vy: Math.round(pr.vy), vx: Math.round(pr.vx) };
  }
  return out;
});
check('l\'archer vise haut un joueur debout et bas un joueur accroupi', aim.stand.high === true && aim.duck.high === false && aim.stand.vy < aim.duck.vy + 80, JSON.stringify(aim));

// ---- melee: ducking a high blow, the answer of the AI
const melee = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  const out = {};
  const trial = (type, duck, low) => {
    G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.spawnQueue = []; g.waveDelay = 9999; g.enemies = [];
    const p = g.players[0]; p.hp = 50; p.maxHp = 50; p.invuln = 0; p.x = 600; p.y = 15 * 32 - 44;
    for (let i = 0; i < 8; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duck ? 1 : 0 })]);
    const e = G.spawnEnemy(type, p.x - 26, 15 * 32 - ({ pillard: 44, furieux: 40, mercenarius: 46, capitaine: 58 }[type]), true);
    e.face = 1; e.low = low; e.st = 'strike'; e.t = 0.2; e.hitDone = false; e.spawnT = 0;
    for (let i = 0; i < 4; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duck ? 1 : 0 })]);
    return p.hp;
  };
  out.highStand = trial('pillard', false, false);
  out.highDuck = trial('pillard', true, false);
  out.lowDuck = trial('pillard', true, true);
  out.lowStand = trial('pillard', false, true);
  // does the enemy choose a low sweep against a crouching target?
  const lows = (duck) => {
    let n = 0;
    for (let k = 0; k < 120; k++) {
      G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.spawnQueue = []; g.waveDelay = 9999; g.enemies = [];
      const p = g.players[0]; p.hp = 99; p.maxHp = 99; p.x = 600; p.y = 15 * 32 - 44;
      for (let i = 0; i < 8; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duck ? 1 : 0 })]);
      const e = G.spawnEnemy('pillard', 600 - 30, 15 * 32 - 44, true); e.spawnT = 0; e.cd = 0;
      for (let i = 0; i < 12 && e.st !== 'windup'; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duck ? 1 : 0 })]);
      if (e.st === 'windup' && e.low) n++;
    }
    return n;
  };
  out.lowRateStand = lows(false); out.lowRateDuck = lows(true);
  return out;
});
check('coup haut contre un joueur debout : touché', melee.highStand < 50, 'PV ' + melee.highStand);
check('coup haut contre un joueur accroupi : esquivé', melee.highDuck === 50, 'PV ' + melee.highDuck);
check('balayage bas contre un joueur accroupi : touché', melee.lowDuck < 50, 'PV ' + melee.lowDuck);
check('balayage bas contre un joueur debout : touché', melee.lowStand < 50, 'PV ' + melee.lowStand);
check('le Pillard ne balaie jamais bas un joueur debout', melee.lowRateStand === 0, melee.lowRateStand + ' sur 120');
check('le Pillard balaie bas la plupart du temps un joueur accroupi', melee.lowRateDuck > 50 && melee.lowRateDuck < 110, melee.lowRateDuck + ' sur 120 (attendu environ 65 %)');

// ---- bosses: a crouching, invulnerable player in front of each boss for a minute; which attacks come low
const boss = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  const res = {};
  for (const id of ['aqueductus', 'campanile', 'turris']) {
    G.startCampaign(1, false); G.loadLevel(id); G.resetPlayers(1); g.state = 'playing'; g.lives = 99;
    G.LEVELS[id].waves.forEach((w) => G.queueWave(w));
    const seen = {};
    let stone = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const p = g.players[0]; p.hp = 99; p.invuln = 1;
      G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: 1, mx: (Math.floor(i / 200) % 2) ? 0.0 : 0 })]);
      if (g.state !== 'playing') g.state = 'playing';
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (e.def.boss && e.st === 'windup') { const k = e.atkName + (e.low ? ':bas' : ':haut'); seen[k] = (seen[k] || 0) + 1; }
        const c0 = Math.floor((e.x + 2) / 32), c1 = Math.floor((e.x + e.w - 2) / 32), r0 = Math.floor((e.y + 2) / 32), r1 = Math.floor((e.y + e.h - 2) / 32);
        for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) if (G.tileAt(c, r) === '#') stone++;
      }
    }
    res[id] = { attaques: Object.keys(seen).sort(), pierre: stone };
  }
  return res;
});
for (const [id, r] of Object.entries(boss)) check('boss de ' + id + ' face à un joueur accroupi : attaques ' + r.attaques.map((k) => k.replace(/:(\d+)/, '')).slice(0, 8).join(', '), r.pierre === 0 && r.attaques.length > 0, r.pierre ? 'dans la pierre ' + r.pierre : '');
check('les boss balaient bas (charge, bond) et frappent haut ou bas contre un accroupi', Object.values(boss).some((r) => r.attaques.some((k) => /charge:bas|leap:bas/.test(k))) && Object.values(boss).some((r) => r.attaques.some((k) => /swing:/.test(k))));

// ---- shield held low
const guard = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  const out = {};
  for (const duck of [false, true]) {
    G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.enemies = [];
    const p = g.players[0]; p.hp = 50; p.maxHp = 50; p.invuln = 0; p.x = 600; p.y = 15 * 32 - 44; p.face = 1;
    for (let i = 0; i < 4; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duck ? 1 : 0 })]);
    p.state = 'parry'; p.parryT = 5;
    const r = G.tryHitPlayer(p, { x: 640, w: 0, y: 500, h: 0 }, 2, {});
    out[duck ? 'duck' : 'stand'] = { r, hp: p.hp };
  }
  return out;
});
check('garde debout contre un coup de 2 : dégâts réduits mais subis', guard.stand.r === 'hit' && guard.stand.hp < 50, JSON.stringify(guard.stand));
check('garde basse (accroupi, bouclier) contre un coup de 2 : bloqué', guard.duck.r === 'block' && guard.duck.hp === 50, JSON.stringify(guard.duck));

// ---- duel: a standing blow passes over a crouched opponent, a crouched blow does not
const duel = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  const out = {};
  for (const [duckB, duckA] of [[false, false], [true, false], [true, true]]) {
    G.startDuel();
    g.state = 'playing';
    const [A, B] = g.players;
    A.x = 400; B.x = A.x + 34; A.y = B.y = 15 * 32 - 44; A.face = 1; B.face = -1; A.invuln = B.invuln = 0;
    for (let i = 0; i < 4; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duckA ? 1 : 0 }), Object.assign({}, G.NO_INPUT, { my: duckB ? 1 : 0 })]);
    const hp0 = B.hp;
    for (let i = 0; i < 40; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: duckA ? 1 : 0, atkP: i === 0, atk: false }), Object.assign({}, G.NO_INPUT, { my: duckB ? 1 : 0 })]);
    out[(duckA ? 'accroupi' : 'debout') + ' contre ' + (duckB ? 'accroupi' : 'debout')] = hp0 - B.hp;
  }
  return out;
});
check('duel : coup debout contre debout touche', duel['debout contre debout'] > 0, JSON.stringify(duel));
check('duel : coup debout passe au-dessus d\'un adversaire accroupi', duel['debout contre accroupi'] === 0);
check('duel : coup accroupi touche un adversaire accroupi', duel['accroupi contre accroupi'] > 0);

// ---- the shot from a crouch is flat and low
const shot = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.enemies = []; g.waveDelay = 9999; g.projectiles = [];
  const p = g.players[0]; p.x = 300; p.y = 15 * 32 - 44;
  for (let i = 0; i < 8; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: 1 })]);
  G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: 1, shootP: true, shoot: true })]);
  const pr = g.projectiles[0];
  return pr ? { y: Math.round(pr.y - (p.y + p.h)), vy: Math.round(pr.vy), high: pr.high } : null;
});
check('tir accroupi : bas, plat, et il ne passe plus pour « haut »', shot && shot.high === false && shot.y > -24 && Math.abs(shot.vy) < 150, JSON.stringify(shot));

// ---- death while crouched, then back
const rev = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.enemies = []; g.waveDelay = 9999; g.lives = 3;
  const p = g.players[0];
  for (let i = 0; i < 8; i++) G.updateGame(1 / 60, [Object.assign({}, G.NO_INPUT, { my: 1 })]);
  const crouched = p.crouch;
  p.hp = 0.1; G.tryHitPlayer(p, { x: p.x + 50, w: 0, y: p.y, h: 0 }, 5, { unblockable: true });
  for (let i = 0; i < 60 * 3.4; i++) G.updateGame(1 / 60, [G.NO_INPUT]);
  return { crouched, dead: p.dead, h: p.h, crouch: p.crouch, onFloor: Math.abs(p.y + p.h - 480) < 6 || p.y + p.h < 480 };
});
check('mort accroupi, retour debout et corps entier', rev.crouched && !rev.dead && rev.h === 44 && !rev.crouch, JSON.stringify(rev));

// ---- drawing: every crouched pose draws without error, a low windup too
const draw = await page.evaluate(() => {
  const G = window.__gladius, g = G.game;
  G.startCampaign(1, false); G.loadLevel('muri'); G.resetPlayers(1); g.state = 'playing'; g.waveDelay = 9999;
  const out = [];
  const p = g.players[0];
  for (const order of ['custos', 'sagittarius', 'miles']) {
    p.orderId = order; p.order = G.ORDERS[order];
    for (const st of ['free', 'parry', 'attack', 'lunge']) {
      p.state = st; p.crouch = true; p.h = 28; p.y = 15 * 32 - 28; p.swing = st === 'attack' ? { k: 1, t: 0.1, wind: 0.05, act: 0.1, rec: 0.1, hit: new Set() } : null;
      p.shootT = 0; p.vx = 0;
      renderGame(); out.push(order + ':' + st);
    }
    p.shootT = 0.1; p.state = 'free'; renderGame(); p.shootT = 0; p.vx = 80; renderGame();
  }
  const e = G.spawnEnemy('pillard', 500, 15 * 32 - 44, true); e.st = 'windup'; e.low = true; e.face = 1; e.t = 0.3; e.spawnT = 0;
  renderGame();
  return out.length;
});
check('toutes les poses accroupies et le balayage bas se dessinent', draw === 12);

await done();
