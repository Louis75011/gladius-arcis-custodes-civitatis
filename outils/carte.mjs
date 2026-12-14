#!/usr/bin/env node
/*
 * Map of the campaign: shown before every stage and at the forks, itinerary read from the save, choice with the keyboard, a click,
 * a pad (any of the two), "back" with B, view from the title screen, resume, two players, phone-sized screen, every icon drawn.
 * Usage: node outils/carte.mjs
 */
import { open } from './base.mjs';
const { page, check, press, done, url } = await open();

const visible = (id) => page.evaluate((id) => !document.getElementById(id).classList.contains('hidden'), id);
const click = (sel) => page.click(sel);
const st = () => page.evaluate(() => { const G = window.__gladius; return { state: G.game.state, level: G.game.levelId, step: G.game.step, np: G.game.numPlayers, run: G.saveData().run }; });
const tick = (ms = 250) => page.waitForTimeout(ms);
const canvasStats = () => page.evaluate(() => {
  const c = document.getElementById('map-canvas'), g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set(); let dark = 0, gold = 0;
  for (let i = 0; i < d.length; i += 4 * 97) { seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); if (d[i] < 70 && d[i + 1] < 60) dark++; if (d[i] > 220 && d[i + 1] > 170 && d[i + 2] < 120) gold++; }
  return { colours: seen.size, dark, gold, w: c.width };
});

// ---- title: the map button needs a campaign
await tick();
check('titre : « Carte de la campagne » désactivé sans campagne', await page.evaluate(() => document.getElementById('btn-map').disabled));

// ---- new campaign: setup, then the map of step 1 (no fork)
await click('[data-action="camp1"]'); await tick();
await click('#btn-setup-start'); await tick(400);
check('« Partir » ouvre la carte, pas la salle', await visible('screen-map') && (await st()).state !== 'playing');
check('carte, étape 1 : titre', (await page.textContent('#map-heading')) === 'Étape 1 sur 8', await page.textContent('#map-heading'));
let btns = await page.$$eval('#map-buttons button', (b) => b.map((x) => x.textContent));
check('carte, étape 1 : un seul bouton « Entrer »', btns.length === 1 && /^Entrer : Remparts Extérieurs/.test(btns[0]), btns.join(' | '));
let cs = await canvasStats();
check('carte dessinée (nombreuses couleurs, pas une toile vide)', cs.colours > 40 && cs.w === 880, JSON.stringify(cs));
await click('#map-buttons button'); await tick(400);
let s = await st();
check('« Entrer » lance l\'étape 1', s.state === 'playing' && s.level === 'muri' && s.step === 1, JSON.stringify({ state: s.state, level: s.level }));

// ---- stage cleared: end screen, armourer, then the map of step 2 with step 1 done
await page.evaluate(() => { const G = window.__gladius; G.game.enemies = []; G.game.state = 'between'; G.endStage(true); });
await tick();
await click('#btn-end-next'); await tick();           // to the armourer
check('bilan puis Armurier', await visible('screen-shop'));
await click('#btn-shop-next'); await tick(400);
check('Armurier -> carte de l\'étape 2', await visible('screen-map') && (await page.textContent('#map-heading')) === 'Étape 2 sur 8');
const states2 = await page.evaluate(() => { const G = window.__gladius, L = G.mapLayout(); return L.map((nodes, i) => nodes.map((n) => G.nodeState(i + 1, n, 2)).join('/')).join(' '); });
check('carte, étape 2 : 1 franchie, 2 courante, le reste à venir', states2 === 'done current future/future future future/future future future future', states2);
await click('#map-buttons button'); await tick(400);
check('étape 2 : Porte de la Citadelle', (await st()).level === 'porta');

// ---- step 3: the fork
await page.evaluate(() => { const G = window.__gladius; G.game.enemies = []; G.game.state = 'between'; G.endStage(true); });
await tick(); await click('#btn-end-next'); await tick(); await click('#btn-shop-next'); await tick(400);
btns = await page.$$eval('#map-buttons button', (b) => b.map((x) => x.querySelector('strong').textContent));
check('étape 3 : deux boutons, les deux salles', btns.length === 2 && btns[0] === 'Salle d\'Armes' && btns[1] === 'Cloître Assiégé', btns.join(' | '));
check('étape 3 : le premier bouton a le focus', await page.evaluate(() => document.querySelector('#map-buttons button').classList.contains('focused')));
await page.keyboard.press('ArrowDown'); await tick(200);
check('bas au clavier : le second a le focus', await page.evaluate(() => document.querySelectorAll('#map-buttons button')[1].classList.contains('focused')));
await page.screenshot({ path: '_tmp/carte_fourche.png' });
await page.keyboard.press('Enter'); await tick(400);
s = await st();
check('Entrée : Cloître Assiégé, itinéraire B gardé', s.state === 'playing' && s.level === 'claustrum' && s.run.routes[3] === 'B', JSON.stringify({ level: s.level, routes: s.run.routes }));

// ---- step 4 map: lane A skipped, lane B done
await page.evaluate(() => { const G = window.__gladius; G.game.enemies = []; G.game.state = 'between'; G.endStage(true); });
await tick(); await click('#btn-end-next'); await tick(); await click('#btn-shop-next'); await tick(400);
const st4 = await page.evaluate(() => { const G = window.__gladius, L = G.mapLayout(); return L[2].map((n) => G.nodeState(3, n, 4)).join('/'); });
check('étape 4 : la salle d\'armes est écartée, le cloître franchi', st4 === 'skipped/done', st4);
await click('#btn-map-back'); await tick();
check('« Menu principal » sur la carte : retour au titre', await visible('screen-title') && (await st()).state === 'title');

// ---- title: view the map (read only), then close
await page.evaluate(() => { const G = window.__gladius; G.updateHud ? 0 : 0; });
check('titre : « Carte de la campagne » actif avec une campagne', !(await page.evaluate(() => document.getElementById('btn-map').disabled)));
await click('#btn-map'); await tick(300);
btns = await page.$$eval('#map-buttons button', (b) => b.length);
check('carte en consultation : titre, aucun bouton d\'entrée, « Fermer »', (await page.textContent('#map-heading')) === 'La route de la Citadelle' && btns === 0 && (await page.textContent('#btn-map-back')) === 'Fermer');
await click('#btn-map-back'); await tick();
check('« Fermer » : retour au titre', await visible('screen-title'));

// ---- click on a node of the fork at step 5 (chooses), via the canvas
await page.evaluate(() => { const G = window.__gladius; const sd = G.saveData(); sd.run = { step: 5, routes: { 3: 'A' }, players: 1 }; G.game.step = 5; G.game.state = 'between'; G.showMap(5); });
await tick(300);
const at = await page.evaluate(() => { const G = window.__gladius, n = G.mapLayout()[4][1]; const r = document.getElementById('map-canvas').getBoundingClientRect(); return { x: r.left + n.x / 880 * r.width, y: r.top + n.y / 310 * r.height }; });
await page.mouse.move(at.x, at.y); await tick(200);
check('survol d\'une salle sur la carte : mise en avant', await page.evaluate(() => window.__gladius.mapState.hover === 1));
await page.mouse.click(at.x, at.y); await tick(400);
s = await st();
check('clic sur la Citerne (carte) : itinéraire B, étape lancée', s.level === 'cisterna' && s.run.routes[5] === 'B', JSON.stringify({ level: s.level, r: s.run.routes }));

// ---- pads: the second pad alone drives the map; B goes back
await page.evaluate(() => { const G = window.__gladius; const sd = G.saveData(); sd.run = { step: 3, routes: {}, players: 1 }; G.game.step = 3; G.game.state = 'between'; G.showMap(3); window.__padCount = 2; });
await tick(500);
await press(1, 13);
check('seconde manette seule : bas déplace le choix', await page.evaluate(() => document.querySelectorAll('#map-buttons button')[1].classList.contains('focused')));
await press(1, 12);
check('seconde manette : haut revient au premier', await page.evaluate(() => document.querySelectorAll('#map-buttons button')[0].classList.contains('focused')));
await press(1, 1);
check('seconde manette : B revient au menu', await visible('screen-title'));
await page.evaluate(() => { const G = window.__gladius; G.game.state = 'between'; G.showMap(3); });
await tick(500);
await press(0, 13);
const f1 = await page.evaluate(() => [...document.querySelectorAll('#map-buttons button')].map((b) => b.classList.contains('focused')).join());
await press(0, 0); await tick(400);
s = await st();
check('première manette : bas puis A choisissent Cloître Assiégé', s.level === 'claustrum' && s.run.routes[3] === 'B', JSON.stringify({ level: s.level, state: s.state, focus: f1, vis: await page.evaluate(() => [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id).join()) }));
await page.evaluate(() => { window.__padCount = 0; });

// ---- resume after a reload: the itinerary is read from the save, two players come back
await page.evaluate(() => { const G = window.__gladius; const sd = G.saveData(); sd.run = { step: 6, routes: { 3: 'A', 5: 'B' }, players: 2 }; window.localStorage.setItem('gladius_arcis_save_v1', JSON.stringify(sd)); });
await page.reload(); await page.waitForFunction(() => window.__gladius); await tick(400);
await click('#btn-resume'); await tick(400);
check('Reprendre : carte de l\'étape 6', await visible('screen-map') && (await page.textContent('#map-heading')) === 'Étape 6 sur 8');
const stR = await page.evaluate(() => { const G = window.__gladius, L = G.mapLayout(); return [2, 4].map((i) => L[i].map((n) => G.nodeState(i + 1, n, 6)).join('/')).join(' ; '); });
check('itinéraire relu : étape 3 voie A, étape 5 voie B', stR === 'done/skipped ; skipped/done', stR);
await click('#map-buttons button'); await tick(500);
s = await st();
check('Reprendre : Escalier du Beffroi à deux joueurs', s.level === 'campanile' && s.np === 2 && s.state === 'playing', JSON.stringify({ level: s.level, np: s.np }));

// ---- defeat: retry goes straight back into the stage
await page.evaluate(() => { const G = window.__gladius; G.game.state = 'over'; G.endStage(false); });
await tick(300);
await click('#btn-end-next'); await tick(400);
check('« Réessayer l\'étape » : directement en jeu, sans passer par la carte', (await st()).state === 'playing');

// ---- every step and route draws without error, all ten icons
const draw = await page.evaluate(() => {
  const G = window.__gladius; let n = 0;
  const routes = [{}, { 3: 'A', 5: 'A' }, { 3: 'B', 5: 'B' }];
  for (const r of routes) for (let step = 1; step <= 8; step++) {
    G.saveData().run = { step, routes: Object.fromEntries(Object.entries(r).filter(([k]) => Number(k) <= step)), players: 1 };
    G.game.numPlayers = 2; G.game.state = 'between'; G.showMap(step); n++;
    G.showMap(step, 'view');
  }
  return n;
});
await tick(300);
check('les 24 cartes (8 étapes, 3 itinéraires) se dessinent', draw === 24);
await page.screenshot({ path: '_tmp/carte_8.png' });

// ---- a phone: portrait 390x844 and landscape 844x390, the map scrolls sideways, the bar stays in one row, the buttons fit
for (const [w, h, tag] of [[390, 844, 'tel'], [844, 390, 'tel_paysage'], [740, 360, 'tel_paysage2']]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { const G = window.__gladius; G.saveData().run = { step: 5, routes: { 3: 'A' }, players: 1 }; G.game.state = 'between'; G.showMap(5); });
  await tick(500);
  const phone = await page.evaluate(() => {
    const p = document.querySelector('#screen-map .panel'), bar = document.getElementById('top-bar').getBoundingClientRect();
    const sc = document.getElementById('map-scroll'), acts = document.querySelector('.bar-actions').getBoundingClientRect();
    const btn = [...document.querySelectorAll('#map-buttons button, #btn-map-back')].map((b) => b.getBoundingClientRect());
    return { panelX: p.scrollWidth <= p.clientWidth + 1, barH: Math.round(bar.height), actsInBar: acts.bottom <= bar.bottom + 1, scrolls: sc.scrollWidth > sc.clientWidth, centred: sc.scrollLeft, btnInside: btn.every((r) => r.right <= innerWidth + 1 && r.left >= -1), allVisible: btn.every((r) => r.bottom <= innerHeight) };
  });
  check('écran ' + w + 'x' + h + ' : pas de débordement, barre sur une ligne, boutons dans l\'écran', phone.panelX && phone.barH <= 50 && phone.actsInBar && phone.btnInside && (w > h ? phone.allVisible : true), JSON.stringify(phone));
  await page.screenshot({ path: '_tmp/carte_' + tag + '.png' });
}

await done();
