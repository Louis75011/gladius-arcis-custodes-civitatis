#!/usr/bin/env node
/*
 * Smoke test: loads the game in an invisible, silent Chromium, starts each mode, runs the simulation
 * and reports every page error. Usage: node outils/fumee.mjs [dossier-captures]
 */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/home/louisrouanet/outils/arx-playwright/package.json');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || '';
if (outDir) fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = 'http://localhost:' + server.address().port + '/';
const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
await page.addInitScript(() => {
  localStorage.setItem('salle_guide_gladius-arcis', JSON.stringify({ main: 1, match: 1 }));
});
await page.goto(base);
await page.waitForFunction(() => window.__gladius, null, { timeout: 8000 });
const snap = async (n) => { if (!outDir) return; await page.waitForTimeout(200); await page.screenshot({ path: path.join(outDir, n + '.png') }); console.log('capture', n); };
await snap('01_titre');

const out = await page.evaluate(() => {
  const g = window.__gladius;
  const res = {};
  const tick = (n) => { for (let i = 0; i < n; i++) g.updateGame(1 / 60, g.game.players.map(() => g.NO_INPUT)); };
  g.startCampaign(1, false);
  res.afterStart = { state: g.game.state, level: g.game.level && g.game.level.name, enemies: g.game.enemies.length };
  tick(600);
  res.afterTick = { enemies: g.game.enemies.length, hp: g.game.players[0].hp, state: g.game.state };
  return res;
});
console.log(JSON.stringify(out));
await snap('02_combat');
await page.evaluate(() => { window.__gladius.startSurvival(2); });
await page.waitForTimeout(500);
await snap('03_survie');
await page.evaluate(() => { window.__gladius.startDuel(); });
await page.waitForTimeout(500);
await snap('04_duel');
console.log('fps', await page.evaluate(() => window.__gladius.fps.value));
console.log(errors.length ? 'ERREURS (' + errors.length + ') :\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'aucune erreur de page');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
