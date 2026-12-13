#!/usr/bin/env node
/*
 * Takes the nine showcase pictures (1280x720) and the share banner (1200x630) of the game in an
 * invisible, silent Chromium. The fighters are played by a scripted bot, then the game is frozen.
 * Usage: node outils/captures.mjs <dossier-de-sortie>
 */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/home/louisrouanet/outils/arx-playwright/package.json');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || '/tmp/gladius-photos';
fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.addInitScript(() => {
  localStorage.setItem('salle_guide_gladius-arcis', JSON.stringify({ main: 1, match: 1 }));
  localStorage.setItem('gladius_arcis_save_v1', JSON.stringify({
    deniers: 340, upgrades: { blade: 2, bow: 1, guard: 1 }, rations: 3, relics: ['fire'], blessings: [], run: null, maxStep: 8, completed: 1,
    p1Order: 'custos', p2Order: 'sagittarius', bestSurvival: 0
  }));
});
await page.goto('http://localhost:' + server.address().port + '/');
await page.waitForFunction(() => window.__gladius);
await page.addScriptTag({ path: path.join(root, 'outils', 'robot.js') });
const snap = async (n, el) => {
  await page.waitForTimeout(350);
  const file = path.join(outDir, n + '.png');
  if (el) await page.locator(el).screenshot({ path: file }); else await page.screenshot({ path: file });
  console.log('capture', n);
};

// A scene: the bot fights `frames` images of a stage, then the game is frozen on a still image
async function scene({ step, np = 1, frames, o1, o2, route = 'A', mode = 'campaign', stopBoss = false }) {
  await page.evaluate(({ step, np, frames, o1, o2, route, mode, stopBoss }) => {
    const G = window.__gladius, game = G.game;
    const sd = G.saveData();
    if (o1) sd.p1Order = o1;
    if (o2) sd.p2Order = o2;
    if (mode === 'campaign') {
      sd.run = { step, routes: { 3: route, 5: route } };
      G.startCampaign(np, true);
    } else if (mode === 'survival') G.startSurvival(np);
    else G.startDuel();
    const memos = [0, 1].map(() => ({ ration: 0, parryCd: 0, parryHold: 0, atkT: 0, shootCd: 0 }));
    for (let i = 0; i < frames && game.state === 'playing'; i++) {
      if (stopBoss) { const b = game.enemies.find((e) => e.def.boss && !e.dead && e.spawnT <= 0); if (b && b.hp / b.maxHp < 0.7) break; }
      const ins = game.players.map((p, k) => {
        if (p.dead) return G.NO_INPUT;
        p.hp = Math.max(p.hp, 3);   // the heroes never die in the photos
        return window.__robot(p, memos[k], G);
      });
      G.updateGame(1 / 60, ins);
    }
    game.state = 'paused';
    game.banner.t = 0;
    hideAllOverlays();
    updateHud();
  }, { step, np, frames, o1, o2, route, mode, stopBoss });
  await page.waitForTimeout(500);
}

await page.evaluate(() => { window.__gladius.game.state = 'title'; showOverlay('screen-title'); });
await page.evaluate(() => { document.querySelector('.panel').scrollTop = 0; });
await snap('titre');
await scene({ step: 1, np: 1, frames: 900, o1: 'custos' }); await snap(1);
await scene({ step: 2, np: 2, frames: 1100, o1: 'custos', o2: 'sagittarius' }); await snap(2);
await scene({ step: 3, np: 1, frames: 1200, o1: 'miles', route: 'A' }); await snap(3);
await scene({ step: 5, np: 2, frames: 1300, o1: 'sagittarius', o2: 'miles', route: 'A' }); await snap(4);
await scene({ step: 6, np: 1, frames: 1500, o1: 'custos' }); await snap(5);
await page.evaluate(() => { const g = window.__gladius; g.game.state = 'title'; g.saveData().deniers = 420; g.openShop(false); });
await snap(6);
await scene({ mode: 'duel', frames: 420, o1: 'miles', o2: 'custos' }); await snap(7);
await page.evaluate(() => { const g = window.__gladius; g.game.state = 'title'; g.game.step = 5; g.saveData().run = { step: 5, routes: {} }; showRouteChoice(5); });
await snap(8);
await scene({ step: 8, np: 2, frames: 2400, o1: 'custos', o2: 'miles', stopBoss: true }); await snap(9);

// Share banner: a frozen scene of the last stage on the right, the title on the left
await scene({ step: 7, np: 1, frames: 1300, o1: 'custos' });
await page.evaluate(() => { window.__gladius.game.state = 'title'; });
await page.evaluate(() => { document.querySelectorAll('#top-bar, .footer-version').forEach((e) => { e.style.display = 'none'; }); window.dispatchEvent(new Event('resize')); });
await page.waitForTimeout(400);
const art = (await page.locator('#game-canvas').screenshot()).toString('base64');
const compose = await ctx.newPage();
await compose.setViewportSize({ width: 1200, height: 630 });
await compose.setContent(`<!DOCTYPE html><html><body style="margin:0;width:1200px;height:630px;background:#070b1c;overflow:hidden;position:relative;font-family:'Trebuchet MS','Segoe UI',sans-serif">
  <img src="data:image/png;base64,${art}" style="position:absolute;right:0;top:0;height:630px;width:1114px;object-fit:cover">
  <div style="position:absolute;inset:0;background:linear-gradient(90deg,#070b1c 0,#070b1c 30%,rgba(7,11,28,.9) 42%,rgba(7,11,28,0) 66%)"></div>
  <div style="position:absolute;left:56px;top:130px;width:560px;color:#f4ebd9">
    <div style="font-size:22px;letter-spacing:.22em;color:#e0b44a;white-space:nowrap">CUSTODES CIVITATIS</div>
    <div style="font-family:Georgia,serif;font-size:92px;line-height:.98;font-weight:900;color:#ffe08a;text-shadow:0 5px 0 #6a4a0a,0 10px 28px rgba(0,0,0,.7);margin:14px 0 24px">GLADIUS<br>ARCIS</div>
    <div style="font-size:27px;color:#f4ebd9">Simili de Thy Sword</div>
    <div style="font-size:21px;color:#9aa3c4;margin-top:12px">Glaive, bouclier et arc. 8 étapes, duel et survie. Clavier ou manette.</div>
  </div>
  <div style="position:absolute;left:56px;bottom:34px;font-size:20px;color:#e0b44a;letter-spacing:.12em">LA SALLE DE JEUX</div>
</body></html>`);
await compose.waitForTimeout(300);
await compose.screenshot({ path: path.join(outDir, 'partage.jpg'), type: 'jpeg', quality: 90 });
console.log('capture partage.jpg');
await browser.close(); server.close();
console.log('fini');
