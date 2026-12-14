/*
 * Shared start-up of the newer checks (accroupi.mjs, carte.mjs, manettes.mjs): local static server, invisible and
 * silent Chromium, page errors collected, simulated gamepads (navigator.getGamepads overridden).
 * pads: window.__pads[i].buttons[n].pressed / axes[]; window.__padCount = how many are connected (0..2);
 * window.__extraPads = ids of additional pads (e.g. a Steam virtual one) appended after the real ones.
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

export async function open({ query = '?nointro', viewport = { width: 1280, height: 720 }, touch = false, guides = true, diff } = {}) {
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
  const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(({ guides, diff }) => {
    if (guides) localStorage.setItem('salle_guide_gladius-arcis', JSON.stringify({ main: 1, match: 1 }));
    if (diff) localStorage.setItem('salle_diff_gladius-arcis', diff);
    const mk = (i, id) => ({ id: id || 'Xbox 360 Controller (STANDARD GAMEPAD)', index: i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    window.__pads = [mk(0), mk(1)];
    window.__padCount = 0;
    window.__extraPads = [];
    navigator.getGamepads = () => {
      const ghost = Object.assign(mk(0), { connected: false });
      if (window.__padCount === 0 && !window.__extraPads.length) return [null, null, null, null];
      return [ghost, ...window.__pads.slice(0, window.__padCount), ...window.__extraPads.map((id, k) => mk(5 + k, id)), null];
    };
  }, { guides, diff });
  await page.goto('http://localhost:' + server.address().port + '/' + query);
  await page.waitForFunction(() => window.__gladius);
  let fails = 0;
  const check = (name, ok, extra) => { console.log((ok ? 'ok    ' : 'ECHEC ') + name + (extra !== undefined && extra !== '' ? ' : ' + extra : '')); if (!ok) fails++; };
  // One press = the button is down for about two frames, then up for two (menus repeat a held direction, a test must not).
  const press = async (pad, n, ms = 0) => {
    await page.evaluate(({ pad, n, ms }) => new Promise((res) => {
      const frames = (k, f) => { if (k <= 0) f(); else requestAnimationFrame(() => frames(k - 1, f)); };
      window.__pads[pad].buttons[n].pressed = true;
      frames(ms ? Math.max(1, Math.round(ms / 100)) : 1, () => { window.__pads[pad].buttons[n].pressed = false; frames(3, res); });
    }), { pad, n, ms });
    await page.waitForTimeout(200);
  };
  const done = async () => {
    if (errors.length) { console.log('ERREURS', [...new Set(errors)].slice(0, 6)); fails++; }
    await browser.close();
    server.close();
    console.log(fails ? 'RESULTAT : ' + fails + ' échec(s)' : 'RESULTAT : tout passe');
    process.exit(fails ? 1 : 0);
  };
  return { page, check, press, done, errors, url: 'http://localhost:' + server.address().port + '/', browser };
}
