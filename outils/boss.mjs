#!/usr/bin/env node
/*
 * Checks that no enemy (above all the three bosses) ever ends up inside solid stone, for every level,
 * with an invulnerable player who stands, runs or jumps. Usage: node outils/boss.mjs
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
await page.goto('http://localhost:' + server.address().port + '/');
await page.waitForFunction(() => window.__gladius);

const out = await page.evaluate(() => {
  const G = window.__gladius, game = G.game;
  const res = [];
  for (const id of Object.keys(G.LEVELS)) {
    if (G.LEVELS[id].arena) continue;
    G.startCampaign(1, false);
    G.loadLevel(id);
    G.resetPlayers(1);
    game.state = 'playing';
    game.lives = 99;
    let bad = null, boss = false;
    // every wave at once to stress the level
    G.LEVELS[id].waves.forEach((w) => G.queueWave(w));
    for (let i = 0; i < 60 * 60 && !bad; i++) {
      const p = game.players[0];
      p.hp = 99; p.invuln = 1;
      const run = Math.floor(i / 180) % 2 ? 1 : -1;
      const ins = [Object.assign({}, G.NO_INPUT, { mx: run, jump: i % 90 < 20, jumpP: i % 90 === 0 })];
      G.updateGame(1 / 60, ins);
      if (game.state !== 'playing') { game.state = 'playing'; }
      for (const e of game.enemies) {
        if (e.dead) continue;
        if (e.def.boss) boss = true;
        // body inside a solid tile?
        const c0 = Math.floor((e.x + 2) / 32), c1 = Math.floor((e.x + e.w - 2) / 32);
        const r0 = Math.floor((e.y + 2) / 32), r1 = Math.floor((e.y + e.h - 2) / 32);
        for (let c = c0; c <= c1 && !bad; c++) for (let r = r0; r <= r1; r++) {
          if (G.tileAt(c, r) === '#') { bad = { t: (i / 60).toFixed(1), type: e.type, x: Math.round(e.x), y: Math.round(e.y), st: e.st, atk: e.atkName, tile: [c, r] }; break; }
        }
        if (!bad && (e.y < -5 || e.y > 700 || e.x < -5 || e.x > game.wpx + 5)) bad = { t: (i / 60).toFixed(1), type: e.type, x: Math.round(e.x), y: Math.round(e.y), out: true };
      }
    }
    res.push({ id, bad, boss });
  }
  return res;
});
let fails = 0;
out.forEach((r) => { console.log((r.bad ? 'ECHEC ' : 'ok    ') + r.id.padEnd(14) + (r.boss ? ' (boss)' : '') + (r.bad ? ' ' + JSON.stringify(r.bad) : '')); if (r.bad) fails++; });
if (errors.length) { console.log('ERREURS', [...new Set(errors)].slice(0, 5)); fails++; }
await browser.close();
server.close();
console.log(fails ? 'RESULTAT : ' + fails + ' problème(s)' : 'RESULTAT : aucun ennemi dans la pierre');
process.exit(fails ? 1 : 0);
