"use strict";

/* =========================================================================
   MAIN: loop, fit, common pause menu (socle.js), touch controls
   ========================================================================= */
function fitCanvas() {
  const stage = document.getElementById("stage");
  const availW = stage.clientWidth;
  const availH = stage.clientHeight;
  const scale = Math.min(availW / VIEW_W, availH / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + "px";
  canvas.style.height = Math.floor(VIEW_H * scale) + "px";
}
window.addEventListener("resize", fitCanvas);
document.addEventListener("fullscreenchange", () => setTimeout(fitCanvas, 60));

// Fixed 60 Hz step: the same game on a 60 Hz or 144 Hz screen
let lastTime = performance.now();
let acc = 0;
const fps = { frames: 0, t: 0, value: 60, worst: 0, last: 0 };

function mainLoop(now) {
  const frame = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  fps.frames++; fps.t += frame;
  if (fps.t >= 1) { fps.value = fps.frames / fps.t; fps.frames = 0; fps.t = 0; }
  const inputs = pollInputs().list;
  if (game.state === "playing") {
    acc += frame;
    let first = true;
    let guard = 0;
    while (acc >= STEP && guard++ < 6) {
      acc -= STEP;
      if (first) { updateGame(STEP, inputs); first = false; }
      else {
        // edge flags only count once per drawn frame
        const flat = inputs.map((i) => Object.assign({}, i, { jumpP: false, atkP: false, parryP: false, shootP: false, dodgeP: false, rationP: false }));
        updateGame(STEP, flat);
      }
    }
    if (guard >= 6) acc = 0;
  } else {
    acc = 0;
  }
  renderGame();
  requestAnimationFrame(mainLoop);
}

/* ---------------------------------------------------------------- common pause menu */
let pausedByMenu = false;

function guideSteps(screen) {
  const where = screen || (game.state === "playing" || game.state === "paused" ? "partie" : "titre");
  if (where === "partie") {
    return [
      { title: "Frapper et parer", text: "C frappe, trois fois de suite pour un enchaînement. Maintenez C puis relâchez : fente qui brise la garde. V lève le bouclier : au dernier instant, la parade repousse l'ennemi et ouvre une riposte critique." },
      { title: "Viser et tirer", text: "E (ou X à la manette) tire. Haut ou bas règle l'arc de la flèche. Le carquois est limité : ramassez les flèches plantées et celles des vaincus.", at: "#stage" },
      { title: "Esquiver, guérir", text: "Maj esquive, brièvement invulnérable. X prend une ration de soin. Descendre (S) traverse une plateforme fine ; les ponts de bois cèdent si l'on s'y attarde." },
      { title: "Lever la herse", text: "Vainquez toutes les vagues, la herse se lève à l'est. Les coffres livrent des deniers pour l'Armurier de la Guilde." }
    ];
  }
  return [
    { title: "La Citadelle vous attend", text: "Campagne en huit étapes, seul ou à deux sur le même clavier, avec le choix de la salle aux étapes 3 et 5.", at: "#screen-title .btn-grid" },
    { title: "La Lice d'Honneur", text: "Duel à deux ou survie par vagues sans fin, pour le score.", at: '[data-action="duel"]' },
    { title: "L'Armurier", text: "Les deniers gagnés améliorent le glaive, l'arc, la garde, et achètent reliques et bénédictions.", at: '[data-action="shop"]' },
    { title: "Pause et réglages", text: "Échap (ou Start) ouvre le menu : volumes, difficulté à trois niveaux, plein écran, retour à la salle de jeux." }
  ];
}

window.Salle.init({
  id: "gladius-arcis",
  music: true,
  sfx: true,
  onVolume: ({ music, sfx }) => { volume.music = music; volume.sfx = sfx; },
  difficulty: true,
  onDifficulty: () => { updateHud(); },
  controls: [
    ["Déplacement", "ZQSD, WASD ou flèches (solo)", "Stick gauche ou croix"],
    ["Saut (double saut : Sagittarius)", "Espace", "A"],
    ["Coup d'arme (maintenir : fente)", "C", "Y"],
    ["Parade, garde", "V", "Gâchette gauche"],
    ["Tir à l'arc ou à l'arbalète", "E ou G (haut ou bas règle l'arc)", "X ou gâchette droite"],
    ["Esquive", "Maj gauche ou R", "B ou bumpers"],
    ["Ration de soin", "X", "Back"],
    ["Joueur 2", "Flèches, Entrée ou M, J, I, K, L, U", "Seconde manette"],
    ["Plein écran", "F", ""],
    ["Sur téléphone ou tablette", "Croix glissante à gauche, boutons SAUT, COUP, PAR., TIR, ESQ. à droite", ""],
    ["Pause", "Échap", "Start"]
  ],
  onPause: () => {
    if (game.state === "playing") { game.state = "paused"; pausedByMenu = true; }
  },
  onResume: () => {
    if (pausedByMenu && game.state === "paused") game.state = "playing";
    pausedByMenu = false;
  },
  onTitle: () => {
    pausedByMenu = false;
    sound.stopMusic();
    game.state = "title";
    updateHud();
    showOverlay("screen-title");
  },
  canTitle: () => game.state !== "title",
  leaveWarning: "L'étape ou le duel en cours sera perdu.",
  saveKeys: [SAVE_KEY],
  records: () => [
    ["Étapes franchies", window.Salle.stat("stages")],
    ["Campagnes achevées", window.Salle.stat("campaigns")],
    ["Ennemis vaincus", window.Salle.stat("kills")],
    ["Meilleure survie (vague)", window.Salle.stat("surv_wave")],
    ["Meilleur score de survie", window.Salle.stat("surv_score")],
    ["Duels disputés", window.Salle.stat("duels")],
    ["Duels gagnés par J1", window.Salle.stat("duels_won")],
    ["Bourse", saveData.deniers + " deniers"]
  ],
  guide: () => guideSteps(),
  canOpenByKey: () => game.state === "playing" || game.state === "paused" || game.state === "title" || game.state === "between" || game.state === "over",
  button: { top: "6px", left: "6px" }
});

try { volume.muted = localStorage.getItem("gladius_muted") === "1"; } catch (e) { volume.muted = false; }

// Touch screens: sliding cross plus five buttons, turned into the keys of player 1
if (window.Tactile) {
  window.Tactile.init({
    keys: { l: "KeyA", r: "KeyD", u: "KeyW", d: "KeyS" },
    cols: 3,
    buttons: [
      { id: "a", label: "SAUT", code: "Space", at: "2/3" },
      { id: "b", label: "COUP", code: "KeyC", at: "2/2" },
      { id: "c", label: "TIR", code: "KeyE", at: "1/2" },
      { id: "d", label: "PAR.", code: "KeyV", at: "2/1" },
      { id: "e", label: "ESQ.", code: "ShiftLeft", at: "1/3" }
    ],
    active: () => game.state === "playing" || game.state === "paused",
    hud: () => {
      const p1 = game.players[0];
      const parts = [];
      if (game.mode === "campaign") parts.push("Étape " + game.step, "Vies " + game.lives);
      else if (game.mode === "survival") parts.push("Vague " + game.survival.wave, "Score " + game.survival.score);
      parts.push("Ennemis " + liveEnemyCount());
      if (p1) parts.push("PV " + Math.ceil(p1.hp), "Traits " + p1.quiver, "Rations " + game.rations);
      return parts.join("  ·  ");
    }
  });
}
// tapping the ration count in the HUD (touch): player 1 eats a ration
canvas.addEventListener("pointerdown", (e) => {
  if (game.state !== "playing") return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * VIEW_W, y = (e.clientY - r.top) / r.height * VIEW_H;
  if (x > 160 && x < 204 && y > 40 && y < 66) { keysDown.add("KeyX"); keysJustPressed.add("KeyX"); setTimeout(() => keysDown.delete("KeyX"), 60); }
});

bindMenus();
fitCanvas();
updateHud();
showOverlay("screen-title");
requestAnimationFrame(mainLoop);

// Hook for the automated checks (outils/controle.mjs, outils/acces.mjs)
window.__gladius = {
  game, saveData: () => saveData, LEVELS, ENEMIES, ORDERS, CAMPAIGN, fps,
  loadLevel, probeFlight, tileAt, moveBody, makePlayer, spawnEnemy, startCampaign, startSurvival, startDuel, beginStage,
  updateGame, resetPlayers, hurtEnemy, tryHitPlayer, queueWave, NO_INPUT, endStage, levelForStep, showOverlay, openShop, chooseRoute, needsRoute, liveEnemyCount
};
