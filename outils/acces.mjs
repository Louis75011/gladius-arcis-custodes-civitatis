#!/usr/bin/env node
/*
 * Accessibility check: for every level, a breadth-first search over the standing spots, with the
 * game's own physics (moveBody, GRAVITY, jump speed and walking speed of the WEAKEST order: if
 * Miles Gravis can get there, so can the others). Reports every platform, chest, spawn and the exit
 * zone that cannot be reached from the start, then checks the eight stages and both itineraries.
 * Usage: node outils/acces.mjs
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

const report = await page.evaluate(() => {
  const G = window.__gladius, game = G.game;
  const minSpeed = Math.min(...Object.values(G.ORDERS).map((o) => o.speed));
  const minJump = Math.min(...Object.values(G.ORDERS).map((o) => o.jump));
  const out = {};

  function analyse(id, gateOpen) {
    G.loadLevel(id);
    game.gateOpen = gateOpen;
    const W = game.W, def = game.level;
    const supports = (c, r) => {            // a tile that can carry a body standing above it
      const ch = G.tileAt(c, r), above = G.tileAt(c, r - 1);
      const solid = ch === '#' || (ch === 'G' && !gateOpen);
      const oneWay = ch === '=' || ch === 'b' || ch === 'L';
      const free = above === ' ' || above === 'H';
      return (solid || oneWay) && free;
    };
    const key = (c, r) => r * 1000 + c;
    const nodes = new Map();
    for (let r = 2; r <= 16; r++) for (let c = 1; c < W - 1; c++) if (supports(c, r)) nodes.set(key(c, r), { c, r });
    const start = key(3, 15);
    const seen = new Set([start]);
    const queue = [start];
    const addEdge = (a) => { if (nodes.has(a) && !seen.has(a)) { seen.add(a); queue.push(a); } };
    // ladders
    const ladders = (def.ladders || []).map(([c, r0, r1]) => [key(c, r0), key(c, r1 + 1)]);
    const sim = (sx, sy, dir, jump, cutAt, dirSwitch, dir2, drop) => {
      const b = { x: sx - 10, y: sy - 44, w: 20, h: 44, vx: 0, vy: 0, onGround: true };
      let jumped = false, airT = 0, left = false;
      if (jump) { b.vy = -minJump; jumped = true; b.onGround = false; left = true; }
      for (let i = 0; i < 300; i++) {
        const t = i / 60;
        const d = t >= dirSwitch ? dir2 : dir;
        b.vx = d * minSpeed;
        if (cutAt !== null && t >= cutAt && b.vy < -220) b.vy = -220;
        b.vy = Math.min(900, b.vy + 1800 / 60);
        G.moveBody(b, 1 / 60, drop && t < 0.22);
        if (!b.onGround) { left = true; airT += 1 / 60; }
        else if (left || i > 0) {
          if (b.onGround && (left || jumped)) return { c: Math.floor((b.x + b.w / 2) / 32), r: Math.round((b.y + b.h) / 32) };
          if (b.onGround && i > 50) return null;
        }
        if (b.y > 17 * 32) return null;
      }
      return null;
    };
    while (queue.length) {
      const k = queue.shift();
      const n = nodes.get(k);
      // walking along the support
      for (const dc of [-1, 1]) addEdge(key(n.c + dc, n.r));
      for (const [a, b] of ladders) { if (a === k) addEdge(b); if (b === k) addEdge(a); }
      for (const off of [6, 16, 26]) {
        const sx = n.c * 32 + off, sy = n.r * 32;
        for (const dir of [-1, 1]) {
          for (const cut of [null, 0.1, 0.2]) {
            for (const [dsw, d2] of [[99, 0], [0.18, 0], [0.35, 0], [0.55, 0], [0.3, -dir], [0.6, -dir]]) {
              const land = sim(sx, sy, dir, true, cut, dsw, d2, false);
              if (land) addEdge(key(land.c, land.r));
            }
          }
          // walk off the edge and fall, or drop through a thin platform
          for (const [dsw, d2] of [[99, 0], [0.1, 0], [0.25, 0], [0.5, 0], [0.8, 0]]) {
            for (const drop of [false, true]) {
              const land = sim(sx, sy, dir, false, null, dsw, d2, drop);
              if (land) addEdge(key(land.c, land.r));
            }
          }
        }
        // straight drop through a thin platform
        const land0 = sim(sx, sy, 0, false, null, 99, 0, true);
        if (land0) addEdge(key(land0.c, land0.r));
      }
    }
    return { nodes, seen, W, def, key };
  }

  for (const id of Object.keys(G.LEVELS)) {
    const closed = analyse(id, false);
    const { nodes, seen, W, def, key } = closed;
    const problems = [];
    // every platform must be reached on at least one tile
    (def.plats || []).forEach(([a, b, r], i) => {
      let ok = false;
      for (let c = a; c <= b; c++) if (seen.has(key(c, r))) ok = true;
      if (!ok) problems.push('plateforme ' + i + ' [' + a + '-' + b + ' rang ' + r + '] inaccessible');
    });
    (def.chests || []).forEach(([c, r]) => { if (!seen.has(key(c, r))) problems.push('coffre [' + c + ',' + r + '] inaccessible'); });
    (def.spawns || []).forEach(([c, r]) => {
      if (!nodes.has(key(c, r))) problems.push('point d apparition [' + c + ',' + r + '] sans appui');
      else if (!seen.has(key(c, r))) problems.push('point d apparition [' + c + ',' + r + '] inaccessible');
      if (!def.arena && c >= W - 4) problems.push('point d apparition [' + c + ',' + r + '] derrière la herse');
    });
    // floor reached everywhere before the gate
    let floorHoles = [];
    for (let c = 1; c < W - 4; c++) if (nodes.has(key(c, 15)) && !seen.has(key(c, 15))) floorHoles.push(c);
    if (floorHoles.length) problems.push('sol inaccessible aux colonnes ' + floorHoles.slice(0, 8).join(','));
    // exit zone with the gate open
    let exit = null;
    if (!def.arena) {
      const open = analyse(id, true);
      exit = open.seen.has(open.key(W - 3, 15)) || open.seen.has(open.key(W - 2, 15));
      if (!exit) problems.push('zone de sortie inaccessible herse ouverte');
    }
    out[id] = { problems, platforms: (def.plats || []).length, reached: seen.size, exit };
  }
  return out;
});

let bad = 0;
for (const [id, r] of Object.entries(report)) {
  const flag = r.problems.length ? 'ECHEC' : 'ok   ';
  console.log(flag, id.padEnd(14), r.platforms + ' plateformes,', r.reached + ' appuis atteints,', r.exit === null ? 'arène' : 'sortie ' + (r.exit ? 'ok' : 'NON'));
  r.problems.forEach((p) => { console.log('       - ' + p); bad++; });
}
// the eight stages and both itineraries
const itin = await page.evaluate(() => {
  const G = window.__gladius, res = [];
  [['A', 'A'], ['A', 'B'], ['B', 'A'], ['B', 'B']].forEach(([r3, r5]) => {
    const names = [];
    for (let s = 1; s <= 8; s++) {
      const choices = G.CAMPAIGN[s - 1].choices;
      const pick = choices.length === 1 ? choices[0] : choices[(s === 3 ? r3 : r5) === 'B' ? 1 : 0];
      names.push(pick);
    }
    res.push({ route: r3 + r5, names });
  });
  return res;
});
itin.forEach((i) => console.log('itinéraire ' + i.route + ' : ' + i.names.join(' > ')));
if (errors.length) { console.log('ERREURS DE PAGE', errors); bad++; }
await browser.close();
server.close();
console.log(bad ? 'RESULTAT : ' + bad + ' problème(s)' : 'RESULTAT : tous les niveaux sont accessibles');
process.exit(bad ? 1 : 0);
