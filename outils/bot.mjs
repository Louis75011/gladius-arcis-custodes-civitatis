#!/usr/bin/env node
/*
 * Test bot: plays the whole campaign (8 stages, both itineraries) with a simple scripted fighter and
 * the game's own simulation (updateGame, no rendering). A bot that can finish proves that every stage
 * can be finished; the numbers of deaths and the stage times show where the balance is off.
 * Usage: node outils/bot.mjs [ordre=custos|sagittarius|miles] [difficulte=normal] [route=AB] [accroupi]
 * With "accroupi" the bot also crouches under every high arrow that comes its way: the stages must stay finishable that way too.
 */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/home/louisrouanet/outils/arx-playwright/package.json');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const order = process.argv[2] || 'custos';
const difficulty = process.argv[3] || 'normal';
const route = process.argv[4] || 'AB';
const duckMode = process.argv[5] === 'accroupi';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
await page.addInitScript((d) => {
  localStorage.setItem('salle_guide_gladius-arcis', JSON.stringify({ main: 1, match: 1 }));
  localStorage.setItem('salle_diff_gladius-arcis', d);
}, difficulty);
await page.goto('http://localhost:' + server.address().port + '/');
await page.waitForFunction(() => window.__gladius);

const result = await page.evaluate(({ order, route, diff, duck }) => {
  const G = window.__gladius, game = G.game;
  const sd = G.saveData();
  sd.p1Order = order;
  const log = [];
  const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

  // difficulty read by the game from the common menu; force it for the test
  window.Salle.difficulty = () => diff;

  function botInput(p, memo) {
    const r = botDecide(p, memo);
    if (duck && p.onGround && !r.jump) {
      const cx = p.x + p.w / 2;
      const high = game.projectiles.some((pr) => pr.owner === 'e' && pr.kind === 'arrow' && pr.high && Math.abs(pr.x - cx) < 210 && (pr.vx > 0) === (pr.x < cx));
      if (high) { r.my = 1; r.mx = r.mx * 0.5; memo.ducks = (memo.ducks || 0) + 1; }
    }
    if (r.jump && !(memo.hold > 0)) { memo.hold = 0.34; r.jumpP = true; }
    else if (memo.hold > 0) { r.jump = true; r.jumpP = false; memo.hold -= 1 / 60; if (p.onGround && memo.hold < 0.3) memo.hold = 0; }
    return r;
  }
  function botDecide(p, memo) {
    const inp = Object.assign({}, G.NO_INPUT);
    const alive = game.enemies.filter((e) => !e.dead && e.spawnT <= 0);
    const px = p.x + p.w / 2, py = p.y + p.h / 2;
    let target = null, bd = 1e9;
    for (const e of alive) {
      const d = Math.abs(e.x + e.w / 2 - px) + Math.abs(e.y + e.h / 2 - py) * 0.6;
      if (d < bd) { bd = d; target = e; }
    }
    memo.t += 1 / 60;
    if (p.hp <= p.maxHp * 0.4 && game.rations > 0 && memo.ration <= 0) { inp.rationP = true; memo.ration = 3; }
    memo.ration -= 1 / 60;
    if (!target) {
      if (game.gateOpen) inp.mx = 1; else inp.mx = 0;
      // pick up planted arrows and coins that are near
      const pk = game.pickups.find((q) => Math.abs(q.x - px) < 220 && Math.abs(q.y - py) < 80);
      if (pk) inp.mx = sign(pk.x - px);
      if (inp.mx > 0 && p.hitWall > 0 && p.onGround) { inp.jump = true; inp.jumpP = memo.jumpHeld === false; }
      memo.jumpHeld = inp.jump;
      return inp;
    }
    const tx = target.x + target.w / 2, ty = target.y + target.h / 2;
    const dx = tx - px, dy = ty - py;
    const dir = sign(dx);
    const reach = p.order.reach + target.w / 2;
    // parry when a melee enemy starts its attack
    if (target.st === 'windup' && Math.abs(dx) < reach + 40 && memo.parryCd <= 0 && Math.abs(dy) < 50) {
      inp.parry = true; inp.parryP = true; memo.parryHold = 0.35; memo.parryCd = 0.9;
    }
    memo.parryCd -= 1 / 60;
    if (memo.parryHold > 0) { inp.parry = true; memo.parryHold -= 1 / 60; return inp; }
    if (Math.abs(dx) > reach * 0.85) inp.mx = dir;
    else if (Math.abs(dx) < reach * 0.4) inp.mx = -dir * 0.5;
    if (dy < -50 && Math.abs(dx) < 140 && p.onGround) { inp.jump = true; inp.jumpP = memo.jumpHeld === false; }
    if (p.hitWall && p.onGround) { inp.jump = true; inp.jumpP = memo.jumpHeld === false; }
    memo.jumpHeld = inp.jump;
    // the target is right below: down + jump drops through a thin platform (down alone only crouches now)
    if (dy > 60 && Math.abs(dx) < 30) { inp.my = 1; inp.jump = true; inp.jumpP = memo.jumpHeld === false; memo.jumpHeld = true; }
    // melee
    if (Math.abs(dx) <= reach + 6 && Math.abs(dy) < 60) { memo.atkT -= 1 / 60; if (memo.atkT <= 0) { inp.atkP = true; inp.atk = true; memo.atkT = 0.32; } else inp.atk = false; }
    // shoot from afar
    if (Math.abs(dx) > 160 && Math.abs(dx) < 420 && Math.abs(dy) < 50 && p.quiver > 0 && memo.shootCd <= 0) { inp.shootP = true; inp.shoot = true; memo.shootCd = 1.2; }
    memo.shootCd -= 1 / 60;
    if (target.st === 'windup' && Math.abs(dx) < 70 && memo.dodgeCd <= 0 && p.hp < p.maxHp * 0.6) { inp.dodgeP = true; memo.dodgeCd = 1.2; }
    memo.dodgeCd -= 1 / 60;
    return inp;
  }

  function buyAll() {
    // the player spends what he has on the armourer, as a prudent human would
    for (const u of UPGRADES) {
      while ((sd.upgrades[u.id] || 0) < u.maxLevel && sd.deniers >= u.costs[sd.upgrades[u.id] || 0]) {
        sd.deniers -= u.costs[sd.upgrades[u.id] || 0];
        sd.upgrades[u.id] = (sd.upgrades[u.id] || 0) + 1;
      }
    }
    while (sd.rations < RATION_MAX && sd.deniers >= RATION_COST) { sd.deniers -= RATION_COST; sd.rations++; }
  }

  G.startCampaign(1, false);
  const memo = { t: 0, ration: 0, parryCd: 0, parryHold: 0, atkT: 0, shootCd: 0, dodgeCd: 0, jumpHeld: false };
  let stageStart = performance.now();
  let steps = 0, deaths = 0, stuckAt = 0, failsOnStage = 0;
  const maxSteps = 60 * 60 * 25;
  let lastStep = G.game.step;
  const stageLog = [];
  const attempts = [];
  let t0 = game.stageTime;
  while (steps < maxSteps) {
    steps++;
    if (game.state === 'playing') {
      const ins = game.players.map((p) => (p.dead ? G.NO_INPUT : botInput(p, memo)));
      G.updateGame(1 / 60, ins);
      for (const e of game.enemies) { if (e.dead) continue; (e._h = e._h || []).push([Math.round(e.x), Math.round(e.y), Math.round(e.vx), Math.round(e.vy), e.st, e.onGround ? 1 : 0]); if (e._h.length > 12) e._h.shift(); const c0 = Math.floor((e.x + 2) / 32), c1 = Math.floor((e.x + e.w - 2) / 32), r0 = Math.floor((e.y + 2) / 32), r1 = Math.floor((e.y + e.h - 2) / 32); let inS = false; for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) if (G.tileAt(c, r) === "#") inS = true; if (inS && !memo.reported) { memo.reported = true; attempts.push({ stone: e.type, level: game.levelId, t: Math.round(game.stageTime), hist: e._h.map((h) => h.join(",")).join(" | ") }); } }
      if (game.stageTime > 300) { attempts.push({ level: game.levelId, why: 'temps', x: game.players[0].x, y: game.players[0].y, hw: game.players[0].hitWall, og: game.players[0].onGround, vx: game.players[0].vx, st: game.players[0].state, climbing: game.players[0].climbing, enemies: game.enemies.filter((e) => !e.dead).map((e) => e.type + '@' + Math.round(e.x / 32) + ',' + Math.round(e.y / 32)), wave: game.waveIdx, gate: game.gateOpen }); game.state = 'over'; G.endStage(false); }
    } else if (game.state === 'between') {
      // stage cleared
      stageLog.push({ step: lastStep, level: game.levelId, time: Math.round(game.stageTime), hp: game.players[0].hp, kills: game.stageKills, fails: failsOnStage, deniers: sd.deniers });
      failsOnStage = 0;
      buyAll();
      if (sd.completed > 0 && !sd.run) break;
      lastStep = game.step;
      game.step = sd.run.step;
      if (G.needsRoute(game.step)) G.chooseRoute(game.step, route[game.step === 3 ? 0 : 1]);
      else G.beginStage();
      Object.assign(memo, { t: 0, parryHold: 0, atkT: 0 });
    } else if (game.state === 'over') {
      deaths++; failsOnStage++;
      if (!attempts.length || attempts[attempts.length - 1].t !== game.stageTime) attempts.push({ level: game.levelId, why: 'mort', t: Math.round(game.stageTime), wave: game.waveIdx, kills: game.stageKills, lives: game.lives });
      if (failsOnStage > 4) { stageLog.push({ step: game.step, level: game.levelId, failed: true }); break; }
      buyAll();
      G.beginStage();
    } else break;
  }
  return { attempts, stageLog, deaths, completed: sd.completed, finalState: game.state, steps, upgrades: sd.upgrades, ducks: memo.ducks || 0 };
}, { order, route, diff: difficulty, duck: duckMode });

console.log('ordre', order, 'difficulté', difficulty, 'itinéraire', route + (duckMode ? ', accroupi (' + result.ducks + ' images accroupies)' : ''));
result.stageLog.forEach((s) => console.log(s.failed ? '  ECHEC étape ' + s.step + ' ' + s.level : '  étape ' + s.step + ' ' + s.level.padEnd(14) + ' ' + s.time + ' s, ' + s.kills + ' vaincus, ' + s.hp + ' PV, ' + s.fails + ' échec(s), bourse ' + s.deniers));
result.attempts.forEach((a) => console.log('  échec : ' + JSON.stringify(a)));
console.log('morts : ' + result.deaths + ', campagne achevée : ' + (result.completed > 0 ? 'OUI' : 'NON') + ', état ' + result.finalState);
if (errors.length) console.log('ERREURS', [...new Set(errors)].slice(0, 8));
await browser.close();
server.close();
process.exit(result.completed > 0 && !errors.length ? 0 : 1);
