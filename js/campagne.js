"use strict";

/* =========================================================================
   FLOW: campaign (8 steps), survival, duel
   ========================================================================= */
const START_COLS = [3, 5];

function levelForStep(step) {
  const choices = CAMPAIGN[step - 1].choices;
  if (choices.length === 1) return choices[0];
  const route = (saveData.run && saveData.run.routes && saveData.run.routes[step]) || "A";
  return choices[route === "B" ? 1 : 0];
}

function resetPlayers(np, startCols) {
  game.players = [];
  const ids = [saveData.p1Order, saveData.p2Order];
  for (let i = 0; i < np; i++) {
    const col = (startCols || START_COLS)[i];
    const p = makePlayer(i, ids[i] || "custos", col * TILE + 6, FLOOR_ROW * TILE - 44);
    p.face = 1;
    game.players.push(p);
  }
}

function enterPlay(boss) {
  hideAllOverlays();
  game.state = "playing";
  game.hitstop = 0;
  sound.startMusic(!!boss);
  updateHud();
  if (window.Salle && window.Salle.firstGuide) {
    window.Salle.firstGuide("match", guideSteps("partie"));
  }
}

function beginStage() {
  const id = levelForStep(game.step);
  game.mode = "campaign";
  game.pvp = false;
  loadLevel(id);
  game.blessings = saveData.blessings.slice();
  game.rations = Math.min(RATION_MAX, saveData.rations);
  game.lives = dcfg().lives;
  resetPlayers(game.numPlayers);
  game.cam.x = 0;
  const lvl = LEVELS[id];
  banner(lvl.name, lvl.latin + " : " + lvl.lore, 3.4);
  const hasBoss = lvl.waves.some((w) => w.some(([t]) => ENEMIES[t].boss));
  enterPlay(hasBoss && game.step === 8);
}

/* withMap: the interface shows the map before every stage; the checks call it without and go straight to play */
function startCampaign(np, resume, withMap) {
  game.numPlayers = np;
  game.mode = "campaign";
  if (!resume || !saveData.run) {
    saveData.run = { step: 1, routes: {}, players: np };
    persistSave();
  }
  game.step = saveData.run.step;
  game.routes = saveData.run.routes || {};
  if (needsRoute(game.step) || withMap) showMap(game.step);
  else beginStage();
}

function needsRoute(step) {
  const c = CAMPAIGN[step - 1].choices;
  return c.length > 1 && !(saveData.run.routes && saveData.run.routes[step]);
}

function chooseRoute(step, which) {
  saveData.run.routes[step] = which;
  persistSave();
  beginStage();
}

function endStage(won) {
  sound.stopMusic();
  const ws = window.Salle;
  if (won) {
    sound.sfxFanfare();
    const bonus = 20 + 10 * game.step;
    saveData.deniers += bonus;
    game.stageDeniers += bonus;
    saveData.rations = Math.min(RATION_MAX, game.rations);
    saveData.blessings = []; // a blessing lasts one step
    ws.add("stages");
    ws.best("stage_max", game.step, "max");
    const finished = game.step >= 8;
    if (finished) { saveData.completed++; saveData.run = null; ws.add("campaigns"); }
    else {
      saveData.run.step = game.step + 1;
      saveData.maxStep = Math.max(saveData.maxStep, game.step + 1);
      game.step = game.step + 1;
    }
    persistSave();
    showStageEnd(true, finished, bonus);
  } else {
    sound.sfxDefeat();
    saveData.rations = Math.min(RATION_MAX, Math.max(game.rations, 1));
    persistSave();
    showStageEnd(false, false, 0);
  }
}

/* ---- survival ---- */
function startSurvival(np) {
  game.numPlayers = np;
  game.mode = "survival";
  game.pvp = false;
  game.survival = { wave: 0, score: 0 };
  loadLevel("lice");
  game.blessings = [];
  game.rations = Math.min(RATION_MAX, Math.max(1, saveData.rations));
  game.lives = dcfg().lives;
  game.gateOpen = true;
  resetPlayers(np, [8, 20]);
  game.waveDelay = 1.0;
  banner("Lice d'Honneur", "Survie : tenez le plus longtemps possible", 3);
  enterPlay(false);
}

/* ---- duel ---- */
function startDuel() {
  game.numPlayers = 2;
  game.mode = "duel";
  game.pvp = true;
  game.duel = { wins: [0, 0], round: 1, over: false, roundEnd: 0 };
  loadLevel("lice");
  game.blessings = [];
  game.rations = 0;
  game.lives = 0;
  game.gateOpen = true;
  startDuelRound(true);
  enterPlay(false);
}

function startDuelRound(first) {
  game.enemies = [];
  game.projectiles = [];
  game.pickups = [];
  game.chests.forEach((c) => { c.opened = false; });
  resetPlayers(2, [3, 26]);
  game.players[1].face = -1;
  game.players.forEach((p) => { p.invuln = 1.2; });
  game.duel.roundEnd = 0;
  banner("Manche " + game.duel.round, "Premier à trois manches", 2.2);
  if (!first) sound.sfxWave();
}

function endDuel() {
  sound.stopMusic();
  sound.sfxFanfare();
  const w = game.duel.wins;
  const winner = w[0] > w[1] ? 1 : 2;
  window.Salle.add("duels");
  if (winner === 1) window.Salle.add("duels_won");
  showDuelEnd(winner, w);
}

function endSurvivalIfOver() { /* handled by endStage(false) through checkFlow */ }
