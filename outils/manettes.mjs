#!/usr/bin/env node
/*
 * Two pads, the intro and the pause button:
 *  - the intro (FloMilio, Waitoz) plays at launch only, is skipped by a pad, and keeps Start from opening the Pause menu meanwhile ;
 *  - every menu (title, setup, map, armourer, rules, end of stage) answers to ANY pad ; the Steam virtual pad is ignored when a real one is there ;
 *  - in the game the first pad is player 1 and the second one player 2 (move, jump, crouch) ;
 *  - Start opens the Pause menu on every screen and the round button at the top left is never covered.
 * Usage: node outils/manettes.mjs
 */
import { open } from './base.mjs';

const { page, check, press, done } = await open({ query: '' });
const tick = (ms = 300) => page.waitForTimeout(ms);
const focusedText = () => page.evaluate(() => (document.querySelector('.overlay:not(.hidden) button.focused') || {}).textContent || '');
const visibleScreen = () => page.evaluate(() => [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id).join());

// ---------- the intro
await tick(500);
check('intro : elle joue au lancement', await page.evaluate(() => window.SalleIntro.active() && !!document.getElementById('sj-intro')));
await page.evaluate(() => { window.__padCount = 2; });
await tick(300);
await press(0, 9);  // Start of the first pad
await tick(500);
check('intro : Start la passe sans ouvrir le menu Pause', await page.evaluate(() => !window.Salle.isOpen() && !window.SalleIntro.active()));
await page.reload(); await page.waitForFunction(() => window.__gladius);
await page.evaluate(() => { window.__padCount = 2; });
await tick(700);
check('intro : revient à chaque lancement (rechargement)', await page.evaluate(() => window.SalleIntro.active()));
await press(1, 0);  // A on the SECOND pad
await tick(900);
check('intro : un bouton de la seconde manette la passe', await page.evaluate(() => !window.SalleIntro.active()));
await tick(900);
check('intro : l\'écran d\'intro est retiré, la salle ne s\'est pas ouverte', await page.evaluate(() => !document.getElementById('sj-intro') && !window.Salle.isOpen()));

// ---------- the menus, driven by the second pad only
check('titre : le premier bouton a le focus', /un gardien/.test(await focusedText()), await focusedText());
await press(1, 13);
check('titre : croix bas de la seconde manette', /deux gardiens/.test(await focusedText()), await focusedText());
await press(1, 12);
check('titre : croix haut de la seconde manette', /un gardien/.test(await focusedText()), await focusedText());
await page.evaluate(() => { window.__pads[1].axes[1] = 1; });
await tick(120);
await page.evaluate(() => { window.__pads[1].axes[1] = 0; });
await tick(300);
check('titre : stick bas de la seconde manette', /deux gardiens/.test(await focusedText()), await focusedText());
await press(1, 0);
check('titre : A (seconde manette) ouvre la préparation', (await visibleScreen()) === 'screen-setup', await visibleScreen());
await tick(400);
const setupFocus0 = await focusedText();
await press(1, 15);
const p1Before = await page.evaluate(() => document.getElementById('p1-name').textContent);
check('préparation : droite déplace le focus', (await focusedText()) !== setupFocus0, setupFocus0 + ' -> ' + (await focusedText()));
await press(1, 0);
const p1After = await page.evaluate(() => document.getElementById('p1-name').textContent);
check('préparation : A change l\'ordre du joueur 1', p1After !== p1Before, p1Before + ' -> ' + p1After);
await press(1, 1);
check('préparation : B revient au titre', (await visibleScreen()) === 'screen-title', await visibleScreen());
await tick(400);
await press(1, 13); await press(1, 0);   // setup again, two guardians
await tick(400);
await press(1, 12);                       // wraps to the last button of the screen: "Partir"
check('préparation : haut depuis le premier bouton arrive sur « Partir »', /Partir/.test(await focusedText()), await focusedText());
await press(0, 0);                        // the FIRST pad confirms
await tick(400);
check('préparation : « Partir » à la première manette ouvre la carte', (await visibleScreen()) === 'screen-map', await visibleScreen());
check('carte : le bouton « Entrer » a le focus', /Entrer/.test(await focusedText()), await focusedText());
await press(1, 0);
await tick(500);
const g0 = await page.evaluate(() => ({ state: window.__gladius.game.state, np: window.__gladius.game.numPlayers, level: window.__gladius.game.levelId }));
check('carte : A (seconde manette) lance l\'étape, deux joueurs', g0.state === 'playing' && g0.np === 2 && g0.level === 'muri', JSON.stringify(g0));

// ---------- in the game: first pad = player 1, second pad = player 2
await page.evaluate(() => { const g = window.__gladius.game; g.enemies = []; g.spawnQueue = []; g.waveDelay = 9999; g.players.forEach((p) => { p.hp = 90; p.maxHp = 90; }); });
await tick(500);
const xs = () => page.evaluate(() => window.__gladius.game.players.map((p) => ({ x: Math.round(p.x), crouch: p.crouch, vy: Math.round(p.vy), y: Math.round(p.y) })));
const base = await xs();
await page.evaluate(() => { window.__pads[1].axes[0] = 1; });
await tick(600);
await page.evaluate(() => { window.__pads[1].axes[0] = 0; });
const after1 = await xs();
check('jeu : le stick de la seconde manette ne déplace que le joueur 2', after1[1].x > base[1].x + 30 && Math.abs(after1[0].x - base[0].x) < 3, JSON.stringify([base.map((p) => p.x), after1.map((p) => p.x)]));
await page.evaluate(() => { window.__pads[0].axes[0] = 1; });
await tick(600);
await page.evaluate(() => { window.__pads[0].axes[0] = 0; });
const after0 = await xs();
check('jeu : le stick de la première manette ne déplace que le joueur 1', after0[0].x > after1[0].x + 30 && Math.abs(after0[1].x - after1[1].x) < 14, JSON.stringify([after1.map((p) => p.x), after0.map((p) => p.x)]));
await tick(400);
await page.evaluate(() => { window.__log = []; window.__iv = setInterval(() => { window.__log.push(window.__gladius.game.players.map((p) => Math.round(p.vy))); }, 16); });
await press(1, 0);
await tick(200);
const jumps = await page.evaluate(() => { clearInterval(window.__iv); const l = window.__log; return [Math.min(...l.map((v) => v[0])), Math.min(...l.map((v) => v[1]))]; });
check('jeu : A de la seconde manette fait sauter le joueur 2 seul', jumps[1] < -100 && jumps[0] > -50, JSON.stringify(jumps));
await tick(800);
await page.evaluate(() => { window.__pads[1].axes[1] = 1; });
await tick(300);
let cr = await xs();
check('jeu : stick bas de la seconde manette : joueur 2 accroupi seul', cr[1].crouch && !cr[0].crouch, JSON.stringify(cr.map((p) => p.crouch)));
await page.evaluate(() => { window.__pads[1].axes[1] = 0; window.__pads[0].buttons[13].pressed = true; });
await tick(300);
cr = await xs();
check('jeu : croix bas de la première manette : joueur 1 accroupi seul', cr[0].crouch && !cr[1].crouch, JSON.stringify(cr.map((p) => p.crouch)));
await page.evaluate(() => { window.__pads[0].buttons[13].pressed = false; });
await tick(300);

// ---------- Start (either pad) opens the Pause menu, the round button is never covered
const fabState = () => page.evaluate(() => {
  const f = document.querySelector('.sj-fab');
  if (!f) return { absent: true };
  const r = f.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const hit = top === f || f.contains(top);
  const clash = [...document.querySelectorAll('#top-bar button, #top-bar .bar-title')].filter((b) => b.offsetParent).some((b) => { const q = b.getBoundingClientRect(); return !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom); });
  return { hit, clash, w: Math.round(r.width), pad: f.classList.contains('pad'), shown: r.width > 0 };
});
await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
await tick(200);
check('jeu : le bouton rond de pause est visible avec « Start » (manette branchée)', await page.evaluate(() => { const f = document.querySelector('.sj-fab'); return !!f && f.classList.contains('pad') && f.getBoundingClientRect().width > 40; }));
let fs = await fabState();
check('jeu : le bouton de pause n\'est pas recouvert ni sur un autre bouton', fs.hit && !fs.clash, JSON.stringify(fs));
await press(1, 9);
check('jeu : Start de la seconde manette ouvre le menu Pause', await page.evaluate(() => window.Salle.isOpen()));
await press(1, 9);
await tick(600);
check('jeu : Start le referme', await page.evaluate(() => !window.Salle.isOpen()));
await page.evaluate(() => { window.__gladius.game.state = 'between'; });
const screens = [
  ['titre', () => { window.__gladius.game.state = 'title'; showOverlay('screen-title'); }],
  ['préparation', () => { window.__gladius.game.state = 'title'; showOverlay('screen-setup'); }],
  ['carte', () => { window.__gladius.saveData().run = { step: 3, routes: {}, players: 2 }; window.__gladius.game.step = 3; window.__gladius.game.state = 'between'; window.__gladius.showMap(3); }],
  ['armurier', () => { window.__gladius.game.state = 'title'; showOverlay('screen-shop'); }],
  ['règles', () => { window.__gladius.game.state = 'title'; showOverlay('screen-rules'); }],
  ['bilan', () => { window.__gladius.game.state = 'between'; showOverlay('screen-end'); }]
];
for (const [name, show] of screens) {
  await page.evaluate(show);
  await tick(500);
  fs = await fabState();
  check('écran « ' + name + ' » : bouton de pause non recouvert', fs.hit && !fs.clash, JSON.stringify(fs));
  await press(0, 9);
  const opened = await page.evaluate(() => window.Salle.isOpen());
  check('écran « ' + name + ' » : Start (première manette) ouvre la Pause', opened);
  if (opened) { await press(0, 9); await tick(600); }
  const closed = await page.evaluate(() => window.Salle.isOpen());
  if (closed) await page.keyboard.press('Escape');
  await tick(300);
}
// the pause menu itself answers to the pad
await page.evaluate(() => { window.__gladius.game.state = 'title'; showOverlay('screen-title'); });
await tick(500);
await press(1, 9);
const f0 = await page.evaluate(() => (document.querySelector('.sj-item.on, .sj-on, [aria-selected="true"]') || {}).textContent || document.activeElement.textContent);
await press(1, 13);
const f1 = await page.evaluate(() => (document.querySelector('.sj-item.on, .sj-on, [aria-selected="true"]') || {}).textContent || document.activeElement.textContent);
check('menu Pause : la croix de la seconde manette déplace la sélection', f0 !== f1, f0 + ' -> ' + f1);
await press(1, 1);
await tick(500);
await page.evaluate(() => { if (window.Salle.isOpen()) window.Salle.close(); });

// ---------- Steam virtual pad is ignored when a real pad is there
const count = () => page.evaluate(() => document.getElementById('hud-pads').textContent);
await page.evaluate(() => { window.__padCount = 1; window.__extraPads = ['Steam Virtual Gamepad (STANDARD GAMEPAD)']; });
await tick(400);
check('Steam : une vraie manette + la virtuelle = 1 manette', (await count()) === '1', await count());
await page.evaluate(() => { window.__padCount = 0; });
await tick(400);
check('Steam : la virtuelle seule est utilisée', (await count()) === '1', await count());
await page.evaluate(() => { window.__padCount = 2; window.__extraPads = []; });
await tick(400);
check('deux manettes réelles = 2 manettes', (await count()) === '2', await count());

await done();
