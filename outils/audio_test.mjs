#!/usr/bin/env node
/* Calls every procedural sound and both music modes to catch exceptions (the browser is muted). */
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/home/louisrouanet/outils/arx-playwright/package.json');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:' + server.address().port + '/');
await page.waitForFunction(() => window.__gladius);
const res = await page.evaluate(async () => {
  const names = Object.getOwnPropertyNames(Object.getPrototypeOf(sound)).concat(Object.keys(sound)).filter((n) => /^sfx/.test(n));
  const failed = [];
  for (const n of [...new Set(names)]) { try { sound[n](1, true, true); sound[n](); } catch (e) { failed.push(n + ': ' + e.message); } }
  try { sound.startMusic(false); await new Promise((r) => setTimeout(r, 600)); sound.startMusic(true); await new Promise((r) => setTimeout(r, 600)); sound.stopMusic(); } catch (e) { failed.push('music: ' + e.message); }
  return { count: new Set(names).size, failed, state: sound.ctx ? sound.ctx.state : 'sans contexte' };
});
console.log(res.count + ' effets appelés, contexte audio : ' + res.state);
res.failed.forEach((f) => console.log('ECHEC ' + f));
if (errors.length) console.log('ERREURS', [...new Set(errors)]);
await browser.close(); server.close();
console.log(res.failed.length || errors.length ? 'RESULTAT : problème(s)' : 'RESULTAT : tous les sons passent');
process.exit(res.failed.length || errors.length ? 1 : 0);
