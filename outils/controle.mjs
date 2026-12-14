#!/usr/bin/env node
/*
 * Behaviour checks in an invisible, silent Chromium:
 *  - simulated gamepad (navigator.getGamepads overridden, first really connected pad): menus and every action
 *  - two-player game on the keyboard (J1 ZQSD set, J2 arrows set)
 *  - cost of one frame (simulation + drawing) in a busy scene, to judge the 60 fps target
 * Usage: node outils/controle.mjs
 */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/home/louisrouanet/outils/arx-playwright/package.json');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('salle_guide_gladius-arcis', JSON.stringify({ main: 1, match: 1 }));
  const mk = (i) => ({ id: 'Xbox 360 Controller (STANDARD GAMEPAD)', index: i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.__pads = [mk(0), mk(1)];
  window.__padCount = 0;
  // a disconnected ghost first, then the real one: the game must pick the really connected pad
  navigator.getGamepads = () => {
    const ghost = Object.assign(mk(0), { connected: false });
    return window.__padCount === 0 ? [null, null, null, null] : [ghost, ...window.__pads.slice(0, window.__padCount), null];
  };
});
await page.goto('http://localhost:' + server.address().port + '/');
await page.waitForFunction(() => window.__gladius);
let fails = 0;
const check = (name, ok, extra) => { console.log((ok ? 'ok    ' : 'ECHEC ') + name + (extra ? ' : ' + extra : '')); if (!ok) fails++; };
// a press lasts a number of drawn frames (never fewer than 3), so that a slow software rendering cannot miss it
const press = async (pad, n, ms = 120) => {
  const frames = Math.max(3, Math.ceil(ms / 40));
  await page.evaluate(({ pad, n, frames }) => new Promise((res) => {
    const wait = (k, f) => (k <= 0 ? f() : requestAnimationFrame(() => wait(k - 1, f)));
    window.__pads[pad].buttons[n].pressed = true;
    wait(frames, () => { window.__pads[pad].buttons[n].pressed = false; res(); });
  }), { pad, n, frames });
  await page.waitForTimeout(150);
};

// ---- gamepad in the menus
check('manette absente : 0 détectée', await page.evaluate(() => document.getElementById('hud-pads').textContent) === '0');
await page.evaluate(() => { window.__padCount = 1; });
await page.waitForTimeout(700); // a menu ignores the pad for a moment after it opens
check('manette connectée : 1 détectée (le fantôme est ignoré)', await page.evaluate(() => document.getElementById('hud-pads').textContent) === '1');
await press(0, 13);   // down
const focused = await page.evaluate(() => (document.querySelector('.overlay:not(.hidden) button.focused') || {}).textContent);
check('menu : croix bas déplace le focus', /deux gardiens/.test(focused || ''), focused);
await press(0, 0);    // A
check('menu : A valide (écran de préparation)', await page.evaluate(() => !document.getElementById('screen-setup').classList.contains('hidden')));

// ---- gamepad in play
await page.evaluate(() => { const g = window.__gladius; g.startCampaign(1, false); });
await page.waitForTimeout(400);
const snapshot = () => page.evaluate(() => { const p = window.__gladius.game.players[0]; return { x: p.x, y: p.y, vy: p.vy, state: p.state, quiver: p.quiver, parryCd: p.parryCd, dodgeCd: p.dodgeCd, onGround: p.onGround, hp: p.hp }; });
const sample = async (setup, ms = 500) => {
  await page.evaluate(() => { window.__log = []; window.__iv = setInterval(() => { const p = window.__gladius.game.players[0]; window.__log.push({ state: p.state, vy: p.vy, quiver: p.quiver, sw: p.swing ? p.swing.t : null }); }, 16); });
  await setup();
  await page.waitForTimeout(ms);
  return page.evaluate(() => { clearInterval(window.__iv); return window.__log; });
};
await page.evaluate(() => { const g = window.__gladius.game; g.enemies = []; g.waveDelay = 999; g.players[0].hp = 99; });
let log = await sample(() => press(0, 0, 150));
check('manette A : saut', log.some((l) => l.vy < -100), 'vy min ' + Math.min(...log.map((l) => l.vy)).toFixed(0));
await page.waitForTimeout(500);
log = await sample(() => press(0, 3, 100));
check('manette Y : coup d\'arme', log.some((l) => l.state === 'attack'), [...new Set(log.map((l) => l.state))].join('/'));
await page.waitForTimeout(500);
const q0 = (await snapshot()).quiver;
log = await sample(() => press(0, 2, 100));
check('manette X : tir (carquois diminue)', (await snapshot()).quiver < q0, q0 + ' -> ' + (await snapshot()).quiver);
await page.waitForTimeout(500);
log = await sample(() => press(0, 6, 150));
check('manette gâchette gauche : parade', log.some((l) => l.state === 'parry'), [...new Set(log.map((l) => l.state))].join('/'));
await page.waitForTimeout(600);
log = await sample(() => press(0, 1, 100));
check('manette B : esquive', log.some((l) => l.state === 'dodge'), [...new Set(log.map((l) => l.state))].join('/'));
await page.waitForTimeout(600);
const x0 = (await snapshot()).x;
await page.evaluate(() => { window.__pads[0].axes[0] = 1; });
await page.waitForTimeout(500);
await page.evaluate(() => { window.__pads[0].axes[0] = 0; });
check('manette stick droit : déplacement', (await snapshot()).x > x0 + 40, Math.round(x0) + ' -> ' + Math.round((await snapshot()).x));
// ration with Back
await page.evaluate(() => { const g = window.__gladius.game; g.rations = 2; g.players[0].hp = 3; });
await press(0, 8, 150);
check('manette Back : ration (PV remontent)', (await snapshot()).hp > 3, 'PV ' + (await snapshot()).hp);

// ---- pause by Start
await press(0, 9, 150);
const paused = await page.evaluate(() => window.Salle.isOpen());
check('manette Start : menu Pause commun', paused);
if (paused) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }

// ---- two players on the keyboard
await page.evaluate(() => { window.__padCount = 0; });
await page.evaluate(() => { const g = window.__gladius; g.game.state = 'title'; g.startCampaign(2, false); const gm = g.game; gm.enemies = []; gm.waveDelay = 999; });
await page.waitForTimeout(400);
const two = await page.evaluate(() => window.__gladius.game.players.map((p) => ({ x: p.x, order: p.orderId })));
await page.keyboard.down('KeyD'); await page.keyboard.down('ArrowRight');
await page.waitForTimeout(500);
await page.keyboard.up('KeyD'); await page.keyboard.up('ArrowRight');
const two2 = await page.evaluate(() => window.__gladius.game.players.map((p) => p.x));
check('2 joueurs : J1 (D) et J2 (flèche) bougent séparément', two2[0] > two[0].x + 30 && two2[1] > two[1].x + 30, JSON.stringify(two2.map(Math.round)));
// J2 only
await page.waitForTimeout(500);
const j1 = await page.evaluate(() => window.__gladius.game.players[0].x);
await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(400); await page.keyboard.up('ArrowLeft');
const two3 = await page.evaluate(() => window.__gladius.game.players.map((p) => p.x));
check('2 joueurs : la flèche gauche ne bouge que J2', Math.abs(two3[0] - j1) < 3 && two3[1] < two2[1] - 30);
await page.keyboard.down('Enter'); await page.waitForTimeout(250);
const vy2 = await page.evaluate(() => window.__gladius.game.players[1].vy);
await page.keyboard.up('Enter');
check('2 joueurs : Entrée fait sauter J2', vy2 < -50, 'vy ' + vy2.toFixed(0));

// ---- frame cost
const perf = await page.evaluate(async () => {
  const g = window.__gladius;
  g.startSurvival(2);
  const game = g.game;
  game.state = 'playing';
  const ins = () => game.players.map((p, i) => Object.assign({}, g.NO_INPUT, { mx: Math.sin(game.time * 0.8 + i) > 0 ? 1 : -1, atk: Math.random() < 0.3, atkP: Math.random() < 0.1, shootP: Math.random() < 0.02, shoot: false }));
  for (let i = 0; i < 60 * 25; i++) { g.updateGame(1 / 60, ins()); game.players.forEach((p) => { if (p.hp < 4) p.hp = 12; }); }
  const upd = [], ren = [];
  for (let i = 0; i < 360; i++) {
    const t0 = performance.now(); g.updateGame(1 / 60, ins()); const t1 = performance.now();
    renderGame(); const t2 = performance.now();
    upd.push(t1 - t0); ren.push(t2 - t1);
    game.players.forEach((p) => { if (p.hp < 4) p.hp = 12; });
  }
  const stat = (a) => { const s = a.slice().sort((x, y) => x - y); return { moy: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2) }; };
  return { enemies: game.enemies.length, particles: game.particles.length, update: stat(upd), rendu: stat(ren) };
});
console.log('coût d\'une image (ms, logiciel sans GPU) : ' + JSON.stringify(perf));
check('image sous 16,6 ms en moyenne (même sans carte graphique)', perf.update.moy + perf.rendu.moy < 16.6, (perf.update.moy + perf.rendu.moy).toFixed(2) + ' ms');
if (errors.length) { console.log('ERREURS', [...new Set(errors)].slice(0, 6)); fails++; }
await browser.close();
server.close();
console.log(fails ? 'RESULTAT : ' + fails + ' échec(s)' : 'RESULTAT : tout passe');
process.exit(fails ? 1 : 0);
