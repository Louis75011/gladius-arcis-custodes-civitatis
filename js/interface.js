"use strict";

/* =========================================================================
   INTERFACE: menus, setup, armourer, end screens
   ========================================================================= */
function $(id) { return document.getElementById(id); }

function hideAllOverlays() {
  document.querySelectorAll(".overlay").forEach((el) => el.classList.add("hidden"));
}

function showOverlay(id) {
  hideAllOverlays();
  const el = $(id);
  if (el) {
    el.classList.remove("hidden");
    const first = el.querySelector("button:not(:disabled)");
    el.querySelectorAll("button").forEach((b) => b.classList.remove("focused"));
    if (first) first.classList.add("focused");
    const panel = el.querySelector(".panel");
    if (panel) panel.scrollTop = 0;
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
}

function menuFocusables() {
  const overlay = document.querySelector(".overlay:not(.hidden)");
  return overlay ? Array.from(overlay.querySelectorAll("button:not(:disabled)")) : [];
}

function moveMenuFocus(dir) {
  const list = menuFocusables();
  if (!list.length) return;
  let idx = list.findIndex((el) => el.classList.contains("focused"));
  if (idx < 0) idx = 0;
  list[idx].classList.remove("focused");
  idx = (idx + dir + list.length) % list.length;
  list[idx].classList.add("focused");
  list[idx].focus();
  list[idx].scrollIntoView({ block: "nearest" });
}

const DIFF_LABEL = { facile: "Facile", normal: "Normal", difficile: "Difficile" };

function updateHud() {
  const diff = DIFF_LABEL[window.Salle.difficulty()] || "Normal";
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set("menu-gold", saveData.deniers + " deniers");
  set("shop-gold", saveData.deniers + " deniers");
  set("menu-diff-label", diff);
  const step = saveData.run ? saveData.run.step : 1;
  set("menu-progress", saveData.run ? "Étape " + step + " sur 8" : saveData.completed ? "Campagne achevée" : "Nouvelle campagne");
  const resume = $("btn-resume");
  if (resume) resume.disabled = !saveData.run;
  const snd = $("btn-bar-sound");
  if (snd) snd.textContent = volume.muted ? "Son : OFF" : "Son : ON";
}

/* ---------------------------------------------------------------- setup */
let setupMode = "camp1";

function openSetup(mode) {
  setupMode = mode;
  const heads = {
    camp1: "Campagne : un seul gardien",
    camp2: "Campagne : deux gardiens, un seul rempart",
    duel: "Lice d'Honneur : duel à deux",
    survival: "Lice d'Honneur : survie"
  };
  $("setup-heading").textContent = heads[mode] || "Préparation";
  const two = mode === "camp2" || mode === "duel" || (mode === "survival" && game.survivalPlayers === 2);
  $("p2-setup-box").classList.toggle("hidden", !two && mode !== "survival");
  $("setup-survival").classList.toggle("hidden", mode !== "survival");
  if (mode === "survival") refreshSurvivalPlayers();
  refreshSetup();
  showOverlay("screen-setup");
}

function refreshSurvivalPlayers() {
  const n = game.survivalPlayers || 1;
  $("btn-surv-1").classList.toggle("primary", n === 1);
  $("btn-surv-2").classList.toggle("primary", n === 2);
  $("p2-setup-box").classList.toggle("hidden", n !== 2);
}

function cycleOrder(id, dir) {
  const i = ORDER_IDS.indexOf(id);
  return ORDER_IDS[(i + dir + ORDER_IDS.length) % ORDER_IDS.length];
}

function refreshSetup() {
  [1, 2].forEach((n) => {
    const key = n === 1 ? "p1Order" : "p2Order";
    const o = ORDERS[saveData[key]] || ORDERS.custos;
    $("p" + n + "-name").textContent = o.name;
    $("p" + n + "-title").textContent = o.title;
    $("p" + n + "-desc").textContent = o.desc;
    const hp = o.hp + 2 * (saveData.upgrades.guard || 0);
    $("p" + n + "-stats").textContent = "Vie " + hp + "   Vitesse " + o.speed + "   Portée " + o.reach + "   " + o.ammo + " " + o.ammoName + "s";
  });
  const resume = $("setup-resume-note");
  if (resume) resume.textContent = (setupMode === "camp1" || setupMode === "camp2") && saveData.run ? "Une campagne est en cours (étape " + saveData.run.step + "). La lancer ici en écrasera la progression." : "";
}

function bindSetup() {
  [1, 2].forEach((n) => {
    const key = n === 1 ? "p1Order" : "p2Order";
    $("p" + n + "-prev").addEventListener("click", () => { saveData[key] = cycleOrder(saveData[key], -1); persistSave(); refreshSetup(); });
    $("p" + n + "-next").addEventListener("click", () => { saveData[key] = cycleOrder(saveData[key], 1); persistSave(); refreshSetup(); });
  });
  $("btn-surv-1").addEventListener("click", () => { game.survivalPlayers = 1; refreshSurvivalPlayers(); });
  $("btn-surv-2").addEventListener("click", () => { game.survivalPlayers = 2; refreshSurvivalPlayers(); });
  $("btn-setup-back").addEventListener("click", () => showOverlay("screen-title"));
  $("btn-setup-start").addEventListener("click", async () => {
    if (setupMode === "camp1" || setupMode === "camp2") {
      if (saveData.run) {
        const ok = await window.Salle.confirm("Une campagne est en cours. En commencer une nouvelle effacera sa progression (vos deniers et votre équipement restent).", { ok: "Nouvelle campagne", cancel: "Garder l'ancienne" });
        if (!ok) return;
      }
      startCampaign(setupMode === "camp2" ? 2 : 1, false);
    } else if (setupMode === "duel") startDuel();
    else startSurvival(game.survivalPlayers || 1);
  });
}

/* ---------------------------------------------------------------- route choice */
function showRouteChoice(step) {
  const ch = CAMPAIGN[step - 1].choices;
  const box = $("route-buttons");
  box.innerHTML = "";
  ch.forEach((id, i) => {
    const l = LEVELS[id];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "route-btn";
    b.innerHTML = "<strong>" + l.name + "</strong><span class='latin'>" + l.latin + "</span><span class='lore'>" + l.lore + "</span>";
    b.addEventListener("click", () => chooseRoute(step, i === 0 ? "A" : "B"));
    box.appendChild(b);
  });
  $("route-heading").textContent = "Étape " + step + " : quelle salle traverser ?";
  showOverlay("screen-route");
}

/* ---------------------------------------------------------------- armourer */
let shopTab = "arms";
let shopFlow = false;

function openShop(fromFlow) {
  shopFlow = !!fromFlow;
  $("btn-shop-next").classList.toggle("hidden", !shopFlow);
  $("btn-shop-back").classList.toggle("hidden", shopFlow);
  renderShop();
  showOverlay("screen-shop");
}

function buy(cost) {
  if (saveData.deniers < cost) return false;
  saveData.deniers -= cost;
  persistSave();
  sound.sfxCoin();
  updateHud();
  return true;
}

function renderShop() {
  const box = $("shop-items");
  box.innerHTML = "";
  document.querySelectorAll(".shop-tab").forEach((b) => b.classList.toggle("primary", b.dataset.tab === shopTab));
  $("shop-gold").textContent = saveData.deniers + " deniers";
  const card = (title, desc, right, btn) => {
    const d = document.createElement("div");
    d.className = "shop-card";
    d.innerHTML = "<div class='shop-card-header'><span>" + title + "</span><span>" + right + "</span></div><div class='shop-card-desc'>" + desc + "</div>";
    if (btn) d.appendChild(btn);
    box.appendChild(d);
  };
  const button = (label, cost, fn, disabled) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.disabled = !!disabled || (cost !== null && saveData.deniers < cost);
    b.addEventListener("click", () => { fn(); renderShop(); });
    return b;
  };
  if (shopTab === "arms") {
    UPGRADES.forEach((u) => {
      const lv = saveData.upgrades[u.id] || 0;
      const max = lv >= u.maxLevel;
      const cost = max ? null : u.costs[lv];
      card(u.name, u.desc, "Niveau " + lv + " sur " + u.maxLevel,
        button(max ? "Au maximum" : "Améliorer : " + cost + " deniers", cost, () => { if (buy(cost)) { saveData.upgrades[u.id] = lv + 1; persistSave(); } }, max));
    });
    const r = saveData.rations;
    card("Rations de soin", "Une ration rend 40 % de la vie. On la prend avec X (ou Back à la manette). Vous en portez au plus " + RATION_MAX + ".", r + " sur " + RATION_MAX,
      button("Acheter une ration : " + RATION_COST + " deniers", RATION_COST, () => { if (r < RATION_MAX && buy(RATION_COST)) { saveData.rations = r + 1; persistSave(); } }, r >= RATION_MAX));
  } else if (shopTab === "relics") {
    RELICS.forEach((rl) => {
      const owned = saveData.relics.indexOf(rl.id) >= 0;
      card(rl.name, rl.desc, owned ? "Possédée" : rl.cost + " deniers",
        button(owned ? "Possédée" : "Acquérir : " + rl.cost + " deniers", rl.cost, () => { if (buy(rl.cost)) { saveData.relics.push(rl.id); persistSave(); } }, owned));
    });
  } else {
    BLESSINGS.forEach((b) => {
      const has = saveData.blessings.indexOf(b.id) >= 0;
      card(b.name, b.desc, has ? "Reçue" : b.cost + " deniers",
        button(has ? "Reçue pour la prochaine étape" : "Faire bénir : " + b.cost + " deniers", b.cost, () => { if (buy(b.cost)) { saveData.blessings.push(b.id); persistSave(); } }, has));
    });
  }
  updateHud();
}

/* ---------------------------------------------------------------- end screens */
function showStageEnd(won, finished, bonus) {
  const t = $("end-title"), s = $("end-subtitle"), r = $("end-rewards");
  const btnShop = $("btn-end-shop"), btnNext = $("btn-end-next"), btnMenu = $("btn-end-menu");
  btnShop.classList.add("hidden");
  const mm = Math.floor(game.stageTime / 60), ss = Math.floor(game.stageTime % 60);
  if (game.mode === "survival") {
    const sc = game.survival.score + Math.floor(saveData.deniers * 0) ;
    const rec = window.Salle.best("surv_score", sc, "max");
    window.Salle.best("surv_wave", game.survival.wave, "max");
    if (sc > saveData.bestSurvival) { saveData.bestSurvival = sc; persistSave(); }
    t.textContent = "Les remparts ont cédé";
    s.textContent = "Vague atteinte : " + game.survival.wave + ". Score : " + sc + (rec ? " (nouveau record)" : ".");
    r.innerHTML = "Ennemis vaincus : <strong>" + game.stageKills + "</strong><br>Deniers ramassés : <strong>" + game.stageDeniers + "</strong><br>Durée : " + mm + " min " + ss + " s<br>Meilleur score : <strong>" + saveData.bestSurvival + "</strong>";
    btnNext.textContent = "Rejouer la survie";
    btnNext.onclick = () => startSurvival(game.numPlayers);
    btnMenu.textContent = "Menu principal";
    showOverlay("screen-end");
    return;
  }
  if (won && finished) {
    t.textContent = "La Citadelle est sauve";
    s.textContent = "L'Usurpateur est tombé. La Cité retrouve son ordre légitime, ses guildes et ses remparts. Sub umbra alarum tuarum.";
    r.innerHTML = "Campagne achevée : <strong>" + saveData.completed + "</strong> fois<br>Deniers : <strong>" + saveData.deniers + "</strong><br>Durée de la dernière étape : " + mm + " min " + ss + " s<br><em>Un sage disait : « Qui garde la porte garde la maison. »</em>";
    btnNext.textContent = "Menu principal";
    btnNext.onclick = () => { game.state = "title"; showOverlay("screen-title"); updateHud(); };
    btnMenu.textContent = "Armurier";
    btnMenu.onclick = () => openShop(false);
    showOverlay("screen-end");
    return;
  }
  if (won) {
    const prev = game.step - 1;
    t.textContent = "Étape " + prev + " franchie";
    s.textContent = LEVELS[levelForStepPrev(prev)].name + " est libérée.";
    r.innerHTML = "Ennemis vaincus : <strong>" + game.stageKills + "</strong><br>Deniers gagnés : <strong>" + game.stageDeniers + "</strong> (dont " + bonus + " de prime d'étape)<br>Bourse : <strong>" + saveData.deniers + "</strong><br>Durée : " + mm + " min " + ss + " s";
    btnNext.textContent = "À l'Armurier";
    btnNext.onclick = () => openShop(true);
    btnMenu.textContent = "Menu principal";
    btnMenu.onclick = () => { game.state = "title"; showOverlay("screen-title"); updateHud(); };
    showOverlay("screen-end");
    return;
  }
  t.textContent = "La Citadelle a vacillé";
  s.textContent = "Les gardiens sont tombés à l'étape " + game.step + ". Les deniers ramassés sont gardés.";
  r.innerHTML = "Ennemis vaincus : <strong>" + game.stageKills + "</strong><br>Deniers ramassés : <strong>" + game.stageDeniers + "</strong><br>Durée : " + mm + " min " + ss + " s";
  btnNext.textContent = "Réessayer l'étape";
  btnNext.onclick = () => beginStage();
  btnMenu.textContent = "Menu principal";
  btnMenu.onclick = () => { game.state = "title"; showOverlay("screen-title"); updateHud(); };
  btnShop.classList.remove("hidden");
  showOverlay("screen-end");
}

function levelForStepPrev(prev) {
  const choices = CAMPAIGN[prev - 1].choices;
  if (choices.length === 1) return choices[0];
  return choices[(saveData.run && saveData.run.routes && saveData.run.routes[prev]) === "B" ? 1 : 0];
}

function showDuelEnd(winner, w) {
  $("end-title").textContent = "Joueur " + winner + " remporte le duel";
  $("end-subtitle").textContent = "Manches : " + w[0] + " à " + w[1] + ". Honneur au vainqueur, accolade au vaincu.";
  $("end-rewards").innerHTML = "Duels disputés : <strong>" + window.Salle.stat("duels") + "</strong><br>Gagnés par le joueur 1 : <strong>" + window.Salle.stat("duels_won") + "</strong>";
  $("btn-end-shop").classList.add("hidden");
  $("btn-end-next").textContent = "Revanche";
  $("btn-end-next").onclick = () => startDuel();
  $("btn-end-menu").textContent = "Menu principal";
  $("btn-end-menu").onclick = () => { game.state = "title"; showOverlay("screen-title"); updateHud(); };
  showOverlay("screen-end");
}

/* ---------------------------------------------------------------- bindings */
function bindMenus() {
  document.querySelectorAll("[data-action]").forEach((el) => {
    el.addEventListener("click", () => {
      const a = el.dataset.action;
      if (a === "camp1" || a === "camp2" || a === "duel" || a === "survival") { if (a === "survival" && !game.survivalPlayers) game.survivalPlayers = 1; openSetup(a); }
      else if (a === "resume") { game.numPlayers = saveData.run && saveData.runPlayers === 2 ? 2 : (game.numPlayers || 1); openResumeChoice(); }
      else if (a === "shop") openShop(false);
      else if (a === "rules") showOverlay("screen-rules");
      else if (a === "guide") window.Salle.guide(guideSteps("titre"));
      else if (a === "fs") toggleFullscreen();
    });
  });
  $("btn-rules-back").addEventListener("click", () => showOverlay("screen-title"));
  $("btn-shop-back").addEventListener("click", () => { showOverlay("screen-title"); updateHud(); });
  $("btn-shop-next").addEventListener("click", () => {
    if (game.mode === "campaign" && needsRoute(game.step)) showRouteChoice(game.step);
    else beginStage();
  });
  $("btn-end-shop").addEventListener("click", () => openShop(false));
  $("btn-reset-save").addEventListener("click", async () => {
    const ok = await window.Salle.confirm("Effacer toute la progression (deniers, équipement, campagne) ?", { ok: "Tout effacer", cancel: "Garder" });
    if (!ok) return;
    saveData = defaultSave();
    persistSave();
    renderShop();
    updateHud();
  });
  document.querySelectorAll(".shop-tab").forEach((b) => b.addEventListener("click", () => { shopTab = b.dataset.tab; renderShop(); }));
  bindSetup();
  // top bar
  $("btn-bar-pause").addEventListener("click", () => { if (game.state === "playing") window.Salle.open(); });
  $("btn-bar-rules").addEventListener("click", () => {
    if (game.state === "playing" || game.state === "paused") window.Salle.guide(guideSteps("partie"));
    else showOverlay("screen-rules");
  });
  $("btn-bar-sound").addEventListener("click", () => {
    volume.muted = !volume.muted;
    try { localStorage.setItem("gladius_muted", volume.muted ? "1" : "0"); } catch (e) { /* ignore */ }
    if (volume.muted) sound.stopMusic();
    else if (game.state === "playing") sound.startMusic(game.step === 8 && game.mode === "campaign");
    updateHud();
  });
  $("btn-bar-fs").addEventListener("click", toggleFullscreen);
  $("btn-bar-hub").addEventListener("click", () => window.Salle.goPortal());
}

function openResumeChoice() {
  // resume on one or two players: ask through the setup of the matching mode
  const np = game.numPlayers === 2 ? 2 : 1;
  startCampaign(np, true);
}
