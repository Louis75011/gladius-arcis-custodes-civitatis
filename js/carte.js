"use strict";

/* =========================================================================
   MAP: the road of the campaign (8 stages, forks at stages 3 and 5), drawn on a small canvas.
   Shown between the stages, at the forks (where it is also the choice of the room), when a campaign is resumed,
   and from the title screen (view only). It reads the saved itinerary (saveData.run.routes).
   ========================================================================= */
const MAP_W = 880;
const MAP_H = 310;
const mapState = { step: 1, mode: "play", hover: -1, raf: 0, ctx: null, scale: 1 };

/* ---- layout: one column per stage, two lanes at the forks ---- */
function mapLayout() {
  const base = [182, 138, 0, 168, 0, 134, 176, 132];
  return CAMPAIGN.map((c, i) => {
    const x = 66 + i * 106.8;
    if (c.choices.length === 1) return [{ id: c.choices[0], x, y: base[i], lane: -1 }];
    return [{ id: c.choices[0], x, y: 92, lane: 0 }, { id: c.choices[1], x, y: 224, lane: 1 }];
  });
}

/* the itinerary as the save knows it: which lane was taken at each fork */
function mapRoute(step) {
  const r = saveData.run && saveData.run.routes && saveData.run.routes[step];
  return r === "A" ? 0 : r === "B" ? 1 : -1;
}

/* state of a node: done | current | option (a fork still to choose) | skipped (the lane not taken) | future */
function nodeState(step, node, cur) {
  const forked = node.lane >= 0;
  if (step < cur) return forked && mapRoute(step) !== node.lane ? "skipped" : "done";
  if (step === cur) {
    if (!forked) return "current";
    const r = mapRoute(step);
    if (r < 0) return "option";
    return r === node.lane ? "current" : "skipped";
  }
  return "future";
}

/* ---- icons, drawn in a box of about 28 x 28 around (0, 0) ---- */
function mapIcon(g, id, ink, fill) {
  g.save();
  g.lineWidth = 1.8; g.lineJoin = "round"; g.lineCap = "round";
  g.strokeStyle = ink; g.fillStyle = fill;
  const poly = (pts, close, doFill) => {
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    if (close) g.closePath();
    if (doFill) g.fill();
    g.stroke();
  };
  switch (id) {
    case "muri": // crenellated wall and a pennant
      poly([[-13, 12], [-13, -2], [-9, -2], [-9, -7], [-5, -7], [-5, -2], [-1, -2], [-1, -7], [3, -7], [3, -2], [7, -2], [7, -7], [11, -7], [11, -2], [13, -2], [13, 12]], true, true);
      poly([[-13, 4], [13, 4]]); poly([[-4, 4], [-4, 12]]); poly([[5, 4], [5, 12]]);
      poly([[8, -7], [8, -14]]); poly([[8, -14], [14, -11.5], [8, -9]], true, true);
      break;
    case "porta": // arch with a portcullis
      poly([[-12, 13], [-12, -4], [-6, -11], [6, -11], [12, -4], [12, 13]], true, true);
      g.save(); g.fillStyle = "rgba(20,14,6,0.55)";
      g.beginPath(); g.moveTo(-6, 13); g.lineTo(-6, -2); g.quadraticCurveTo(0, -9, 6, -2); g.lineTo(6, 13); g.closePath(); g.fill(); g.restore();
      for (let x = -4; x <= 4; x += 4) poly([[x, 13], [x, -3]]);
      poly([[-6, 2], [6, 2]]); poly([[-6, 7], [6, 7]]);
      break;
    case "armamentarium": // crossed swords
      poly([[-11, 11], [9, -9]]); poly([[11, 11], [-9, -9]]);
      poly([[-13, 5], [-7, 11]]); poly([[13, 5], [7, 11]]);
      poly([[7, -12], [11, -12], [11, -8]], false); poly([[-7, -12], [-11, -12], [-11, -8]], false);
      break;
    case "claustrum": // cloister arcade
      poly([[-13, 12], [13, 12]]); poly([[-13, -4], [13, -4]]);
      for (let i = 0; i < 3; i++) {
        const cx = -8.5 + i * 8.5;
        g.beginPath(); g.moveTo(cx - 3, 12); g.lineTo(cx - 3, 3); g.arc(cx, 3, 3, Math.PI, 0); g.lineTo(cx + 3, 12); g.stroke();
      }
      poly([[-13, -4], [0, -12], [13, -4]], false, true);
      break;
    case "aqueductus": // two tiers of arches
      poly([[-14, 12], [14, 12]]); poly([[-14, -2], [14, -2]]); poly([[-14, -8], [14, -8]]);
      for (let i = 0; i < 3; i++) { const cx = -9 + i * 9; g.beginPath(); g.moveTo(cx - 3.5, 12); g.lineTo(cx - 3.5, 6); g.arc(cx, 6, 3.5, Math.PI, 0); g.lineTo(cx + 3.5, 12); g.stroke(); }
      for (let i = 0; i < 4; i++) { const cx = -13.5 + i * 9; g.beginPath(); g.moveTo(cx - 2, -2); g.lineTo(cx - 2, -4); g.arc(cx, -4, 2, Math.PI, 0); g.lineTo(cx + 2, -2); g.stroke(); }
      break;
    case "sacellum": // chapel with a cross and a rose window
      poly([[-10, 13], [-10, -2], [0, -9], [10, -2], [10, 13]], true, true);
      poly([[0, -9], [0, -15]]); poly([[-3, -12.5], [3, -12.5]]);
      g.beginPath(); g.arc(0, -1, 3, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(-3, 13); g.lineTo(-3, 7); g.arc(0, 7, 3, Math.PI, 0); g.lineTo(3, 13); g.stroke();
      break;
    case "cisterna": // drops over water
      g.beginPath(); g.moveTo(0, -13); g.quadraticCurveTo(10, 0, 0, 5); g.quadraticCurveTo(-10, 0, 0, -13); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-13, 6); g.bezierCurveTo(-8, 2, -4, 10, 0, 6); g.bezierCurveTo(4, 2, 8, 10, 13, 6); g.stroke();
      g.beginPath(); g.moveTo(-11, 13); g.bezierCurveTo(-6, 10, -3, 15, 1, 12); g.bezierCurveTo(5, 9, 8, 15, 12, 12); g.stroke();
      break;
    case "campanile": // bell tower
      poly([[-6, 13], [-6, -6], [-8, -6], [0, -15], [8, -6], [6, -6], [6, 13]], true, true);
      g.beginPath(); g.moveTo(-3, 0); g.quadraticCurveTo(-3, -5, 0, -5); g.quadraticCurveTo(3, -5, 3, 0); g.lineTo(4, 2); g.lineTo(-4, 2); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, 3.5, 1, 0, Math.PI * 2); g.stroke();
      poly([[-6, 13], [6, 13]]); poly([[-3, 13], [-3, 8]]); poly([[3, 13], [3, 8]]);
      break;
    case "custodes": // helm with a plume
      g.beginPath(); g.moveTo(-9, 12); g.lineTo(-9, -1); g.quadraticCurveTo(-9, -10, 0, -10); g.quadraticCurveTo(9, -10, 9, -1); g.lineTo(9, 12); g.lineTo(5, 12); g.lineTo(5, 3); g.lineTo(-5, 3); g.lineTo(-5, 12); g.closePath(); g.fill(); g.stroke();
      poly([[-5, 0], [5, 0]]);
      g.beginPath(); g.moveTo(-5, -9); g.quadraticCurveTo(0, -20, 8, -12); g.lineTo(4, -9); g.closePath(); g.fill(); g.stroke();
      break;
    case "turris": // the keep: tall tower, battlements, banner
      poly([[-9, 13], [-9, -5], [-12, -5], [-12, -10], [-8, -10], [-8, -7], [-4, -7], [-4, -10], [0, -10], [0, -7], [4, -7], [4, -10], [8, -10], [8, -7], [12, -7], [12, -5], [9, -5], [9, 13]], true, true);
      poly([[0, -10], [0, -17]]); poly([[0, -17], [7, -14.5], [0, -12]], true, true);
      g.beginPath(); g.moveTo(-3, 13); g.lineTo(-3, 6); g.arc(0, 6, 3, Math.PI, 0); g.lineTo(3, 13); g.stroke();
      g.beginPath(); g.arc(0, -1, 1.6, 0, Math.PI * 2); g.stroke();
      break;
    default:
      g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}

/* ---- small helpers ---- */
function mapWrap(text, max) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  words.forEach((w) => {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  });
  if (cur) lines.push(cur);
  return lines;
}

function mapBezier(g, a, b) {
  const mx = (a.x + b.x) / 2;
  g.beginPath(); g.moveTo(a.x, a.y); g.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
}

/* index of the choice the player points at (focused or hovered button, or the pointer on the map) */
function mapHighlight() {
  const f = document.querySelector("#map-buttons button.focused, #map-buttons button:focus, #map-buttons button:hover");
  if (f && f.dataset.idx !== undefined) return Number(f.dataset.idx);
  return mapState.hover;
}

/* ---- drawing ---- */
function mapDraw(t) {
  const c = $("map-canvas");
  if (!c) return;
  const sc = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  if (c.width !== Math.round(MAP_W * sc)) { c.width = Math.round(MAP_W * sc); c.height = Math.round(MAP_H * sc); }
  mapState.scale = sc;
  const g = c.getContext("2d");
  g.setTransform(sc, 0, 0, sc, 0, 0);
  const cur = mapState.step;
  const layout = mapLayout();
  const hl = mapHighlight();

  // parchment
  const bg = g.createLinearGradient(0, 0, MAP_W, MAP_H);
  bg.addColorStop(0, "#ecdcb0"); bg.addColorStop(0.5, "#dcc896"); bg.addColorStop(1, "#c8b07a");
  g.fillStyle = bg; g.fillRect(0, 0, MAP_W, MAP_H);
  for (let i = 0; i < 14; i++) { // old stains, always the same
    const sx = (i * 197) % MAP_W, sy = (i * 83 + 40) % MAP_H, sr = 30 + (i * 37) % 60;
    const st = g.createRadialGradient(sx, sy, 0, sx, sy, sr);
    st.addColorStop(0, "rgba(120,80,30,0.10)"); st.addColorStop(1, "rgba(120,80,30,0)");
    g.fillStyle = st; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }
  const vg = g.createRadialGradient(MAP_W / 2, MAP_H / 2, MAP_H * 0.5, MAP_W / 2, MAP_H / 2, MAP_W * 0.62);
  vg.addColorStop(0, "rgba(60,36,10,0)"); vg.addColorStop(1, "rgba(60,36,10,0.38)");
  g.fillStyle = vg; g.fillRect(0, 0, MAP_W, MAP_H);
  g.strokeStyle = "#6a4a1c"; g.lineWidth = 3; g.strokeRect(5, 5, MAP_W - 10, MAP_H - 10);
  g.strokeStyle = "rgba(106,74,28,0.55)"; g.lineWidth = 1; g.strokeRect(10, 10, MAP_W - 20, MAP_H - 20);

  // far hills, a hint of landscape
  g.fillStyle = "rgba(110,80,40,0.10)";
  g.beginPath(); g.moveTo(10, 292); g.quadraticCurveTo(120, 240, 230, 286); g.quadraticCurveTo(330, 262, 440, 292); g.quadraticCurveTo(580, 250, 690, 292); g.quadraticCurveTo(780, 272, 870, 296); g.lineTo(870, 300); g.lineTo(10, 300); g.closePath(); g.fill();

  // compass rose, bottom left
  g.save(); g.translate(46, 262); g.strokeStyle = "rgba(90,60,20,0.7)"; g.fillStyle = "rgba(90,60,20,0.55)"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, -16); g.lineTo(3, -3); g.lineTo(0, 0); g.lineTo(-3, -3); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(0, 16); g.lineTo(3, 3); g.lineTo(0, 0); g.lineTo(-3, 3); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(-16, 0); g.lineTo(16, 0); g.stroke();
  g.font = "bold 9px Georgia, serif"; g.textAlign = "center"; g.fillText("N", 0, -19);
  g.restore();

  // roads
  const edgeState = (a, b, sa, sb) => (sa === "done" && (sb === "done" || sb === "current" || sb === "option") ? "done" : "future");
  for (let i = 0; i < layout.length - 1; i++) {
    layout[i].forEach((a) => layout[i + 1].forEach((b) => {
      const sa = nodeState(i + 1, a, cur), sb = nodeState(i + 2, b, cur);
      if (sa === "skipped" || sb === "skipped") {
        g.save(); g.setLineDash([2, 7]); g.strokeStyle = "rgba(90,60,20,0.35)"; g.lineWidth = 2; mapBezier(g, a, b); g.stroke(); g.restore();
        return;
      }
      const es = edgeState(a, b, sa, sb);
      if (es === "done") {
        g.save(); g.strokeStyle = "#8a5a10"; g.lineWidth = 7; g.lineCap = "round"; mapBezier(g, a, b); g.stroke();
        g.strokeStyle = "#f3c75a"; g.lineWidth = 3.5; mapBezier(g, a, b); g.stroke(); g.restore();
      } else {
        const live = sa === "current" || sa === "option";
        g.save(); g.setLineDash([9, 7]); g.lineDashOffset = live ? -t * 14 : 0; g.lineCap = "round";
        g.strokeStyle = live ? "rgba(70,40,10,0.85)" : "rgba(90,60,20,0.5)"; g.lineWidth = live ? 3.2 : 2.4;
        mapBezier(g, a, b); g.stroke(); g.restore();
      }
    }));
  }

  // nodes
  const R = 25;
  layout.forEach((nodes, i) => {
    const step = i + 1;
    nodes.forEach((n, idx) => {
      const st = nodeState(step, n, cur);
      const lvl = LEVELS[n.id];
      const lit = st === "current" || st === "option";
      const chosen = lit && idx === hl && n.lane >= 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      g.save();
      g.globalAlpha = st === "skipped" ? 0.4 : 1;
      // halo
      if (lit) {
        const rad = R + 8 + pulse * (chosen ? 9 : 5);
        const gl = g.createRadialGradient(n.x, n.y, R * 0.6, n.x, n.y, rad);
        gl.addColorStop(0, "rgba(255,215,100,0.75)"); gl.addColorStop(1, "rgba(255,215,100,0)");
        g.fillStyle = gl; g.beginPath(); g.arc(n.x, n.y, rad, 0, Math.PI * 2); g.fill();
      }
      // medallion
      g.beginPath(); g.arc(n.x, n.y, R, 0, Math.PI * 2);
      const mg = g.createRadialGradient(n.x - 8, n.y - 9, 3, n.x, n.y, R);
      if (st === "done") { mg.addColorStop(0, "#fff0b8"); mg.addColorStop(1, "#e0b44a"); }
      else if (lit) { mg.addColorStop(0, "#fff8dc"); mg.addColorStop(1, "#f0d27a"); }
      else { mg.addColorStop(0, "#efe3c0"); mg.addColorStop(1, "#c9b784"); }
      g.fillStyle = mg; g.fill();
      g.lineWidth = lit ? 4 : 3;
      g.strokeStyle = st === "done" ? "#7a5210" : lit ? (chosen ? "#a8283a" : "#7a4a10") : "#8a6a3a";
      if (st === "skipped" || st === "future") g.setLineDash([4, 3]);
      g.stroke(); g.setLineDash([]);
      // icon
      g.save(); g.translate(n.x, n.y + 1);
      const ink = st === "future" ? "#6a5232" : st === "skipped" ? "#6a5232" : "#2b1b08";
      const fill = st === "done" ? "rgba(122,82,16,0.35)" : lit ? "rgba(168,40,58,0.25)" : "rgba(106,82,50,0.18)";
      mapIcon(g, n.id, ink, fill);
      g.restore();
      // step number tab
      g.fillStyle = st === "done" ? "#7a5210" : lit ? "#a8283a" : "#7a6a4a";
      g.beginPath(); g.arc(n.x - R + 3, n.y - R + 3, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff6d8"; g.font = "bold 11px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(String(step), n.x - R + 3, n.y - R + 3.5);
      // done: a small check
      if (st === "done") {
        g.fillStyle = "#2f7a3a"; g.beginPath(); g.arc(n.x + R - 3, n.y - R + 3, 8.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.lineCap = "round"; g.beginPath(); g.moveTo(n.x + R - 7, n.y - R + 3); g.lineTo(n.x + R - 4, n.y - R + 6); g.lineTo(n.x + R + 1, n.y - R); g.stroke();
      }
      // label: above the upper lane, below the others
      const above = n.lane === 0;
      const lines = mapWrap(lvl.name, 15);
      g.font = (lit ? "bold " : "") + "12.5px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const lh = 13;
      const y0 = above ? n.y - R - 8 - (lines.length - 1) * lh : n.y + R + 15;
      const wmax = Math.max(...lines.map((l) => g.measureText(l).width));
      g.fillStyle = "rgba(236,220,176,0.8)";
      g.fillRect(n.x - wmax / 2 - 4, y0 - 11, wmax + 8, lines.length * lh + 2);
      g.fillStyle = st === "future" || st === "skipped" ? "#5a4526" : "#2b1b08";
      lines.forEach((l, k) => g.fillText(l, n.x, y0 + k * lh));
      g.restore();
    });
  });

  // the party on the current node (or between the forks while choosing)
  const here = layout[cur - 1];
  if (here) {
    const chosen = here.length > 1 ? mapRoute(cur) : 0;
    const anchor = here.length === 1 ? here[0] : chosen >= 0 ? here[chosen] : { x: here[0].x - 14, y: (here[0].y + here[1].y) / 2 - 8 };
    const ids = [saveData.p1Order].concat(game.numPlayers === 2 ? [saveData.p2Order] : []);
    ids.forEach((id, k) => {
      const spr = getSprite("p", id, "idle", 0, Math.floor(t * 4) % 6, 6, false);
      const s = 0.72, kx = spr.width / 120;
      const fx = anchor.x - 56 - k * 22, fy = anchor.y + 24 + Math.sin(t * 4 + k) * 0.6;
      g.save(); g.translate(fx, fy); g.scale(s, s);
      g.fillStyle = "rgba(60,36,10,0.25)"; g.beginPath(); g.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2); g.fill();
      g.drawImage(spr, -60 * kx, -108 * kx, spr.width, spr.height);
      g.restore();
    });
  }

}

function mapLoop(ts) {
  const el = $("screen-map");
  if (!el || el.classList.contains("hidden")) { mapState.raf = 0; return; }
  mapDraw(ts / 1000);
  mapState.raf = requestAnimationFrame(mapLoop);
}

/* ---- the screen ---- */
function mapRouteButton(levelId, idx) {
  const l = LEVELS[levelId];
  const b = document.createElement("button");
  b.type = "button";
  b.className = "route-btn";
  b.dataset.idx = String(idx);
  b.innerHTML = "<strong></strong><span class='latin'></span><span class='lore'></span>";
  b.querySelector("strong").textContent = l.name;
  b.querySelector(".latin").textContent = l.latin;
  b.querySelector(".lore").textContent = l.lore;
  return b;
}

/* mode "play": between the stages (choose the room at a fork, or enter the next one); "view": the road only */
function showMap(step, mode) {
  mapState.step = step;
  mapState.mode = mode || "play";
  mapState.hover = -1;
  const view = mapState.mode === "view";
  const choices = CAMPAIGN[step - 1].choices;
  const forkOpen = choices.length > 1 && mapRoute(step) < 0;
  const box = $("map-buttons");
  box.innerHTML = "";
  const done = step - 1;
  $("map-heading").textContent = view ? "La route de la Citadelle" : "Étape " + step + " sur 8";
  if (view) {
    $("map-sub").textContent = "Étapes franchies : " + done + " sur 8. " + (forkOpen ? "À l'étape " + step + ", vous choisirez entre deux salles." : "Prochaine salle : " + LEVELS[levelForStep(step)].name + ".");
  } else if (forkOpen) {
    $("map-sub").textContent = "Étapes franchies : " + done + " sur 8. Deux salles s'offrent à vous : choisissez-en une (haut ou bas, puis valider ; ou touchez la salle).";
  } else {
    $("map-sub").textContent = "Étapes franchies : " + done + " sur 8. " + (step === 8 ? "Le donjon, et l'Usurpateur." : "Une étape de plus vers le donjon.");
  }
  if (!view) {
    if (forkOpen) {
      choices.forEach((id, i) => {
        const b = mapRouteButton(id, i);
        b.addEventListener("click", () => chooseRoute(step, i === 0 ? "A" : "B"));
        box.appendChild(b);
      });
    } else {
      const id = levelForStep(step);
      const b = mapRouteButton(id, 0);
      b.classList.add("primary");
      b.querySelector("strong").textContent = "Entrer : " + LEVELS[id].name;
      b.addEventListener("click", () => beginStage());
      box.appendChild(b);
    }
  }
  const back = $("btn-map-back");
  back.textContent = view ? "Fermer" : "Menu principal";
  showOverlay("screen-map");
  if (!mapState.raf) mapState.raf = requestAnimationFrame(mapLoop);
  // on a narrow screen the picture scrolls sideways: bring the current stage to the middle
  const sc = $("map-scroll"), cv = $("map-canvas");
  if (sc && sc.scrollWidth > sc.clientWidth + 2) {
    const x = mapLayout()[step - 1][0].x / MAP_W * cv.clientWidth;
    sc.scrollLeft = Math.max(0, x - sc.clientWidth / 2);
  }
}

function bindMap() {
  const c = $("map-canvas");
  const pick = (e) => {
    if (mapState.mode !== "play") return -1;
    const r = c.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * MAP_W, y = (e.clientY - r.top) / r.height * MAP_H;
    const nodes = mapLayout()[mapState.step - 1];
    for (let i = 0; i < nodes.length; i++) if (Math.hypot(x - nodes[i].x, y - nodes[i].y) < 36) return i;
    return -1;
  };
  c.addEventListener("pointermove", (e) => {
    const forkOpen = CAMPAIGN[mapState.step - 1].choices.length > 1 && mapRoute(mapState.step) < 0;
    mapState.hover = forkOpen ? pick(e) : -1;
    c.style.cursor = pick(e) >= 0 ? "pointer" : "default";
  });
  c.addEventListener("pointerleave", () => { mapState.hover = -1; });
  c.addEventListener("click", (e) => {
    const i = pick(e);
    if (i < 0) return;
    const step = mapState.step;
    if (CAMPAIGN[step - 1].choices.length > 1 && mapRoute(step) < 0) chooseRoute(step, i === 0 ? "A" : "B");
    else beginStage();
  });
  $("btn-map-back").addEventListener("click", () => {
    if (mapState.mode === "view") showOverlay("screen-title");
    else { game.state = "title"; showOverlay("screen-title"); updateHud(); }
  });
}
