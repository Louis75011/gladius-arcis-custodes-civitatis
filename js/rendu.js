"use strict";

/* =========================================================================
   RENDER: retro HD 2.5D on Canvas 2D.
   Backgrounds, tiles, light sprites and fighter frames are drawn by code once
   (offscreen canvases) and only blitted every frame.
   ========================================================================= */
const art = { sky: null, far: null, mid: null, world: null, front: null, vignette: null, glow: null, glowCool: null, light: null, themeName: "" };
const spriteCache = new Map();
const FIGHTER_ZOOM = 1.25;   // fighters are drawn a quarter larger than their hit box: easier to read on a small screen

function mk(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
function hash2(c, r) {
  let h = (c * 374761393 + r * 668265263) ^ (c * r * 40503);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  const t = f < 0 ? 0 : 255, a = Math.abs(f);
  const m = (v) => Math.round(v + (t - v) * a);
  return "rgb(" + m(r) + "," + m(g) + "," + m(b) + ")";
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return "rgba(" + r + "," + g + "," + b + "," + a + ")";
}

/* ---------------------------------------------------------------- light sprites */
function makeGlow(size, color) {
  const c = mk(size, size);
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, rgba(color, 0.95));
  grd.addColorStop(0.25, rgba(color, 0.45));
  grd.addColorStop(0.6, rgba(color, 0.12));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}
function makeHole(size) {
  const c = mk(size, size);
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(0,0,0,1)");
  grd.addColorStop(0.45, "rgba(0,0,0,0.65)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

/* ---------------------------------------------------------------- level art */
function prepareLevelArt(def, grid) {
  const th = THEMES[def.theme];
  art.themeName = def.theme;
  art.th = th;
  art.interior = !def.open;
  warmQueue.length = 0;
  const types = new Set();
  (def.waves || []).forEach((w) => w.forEach(([t]) => types.add(t)));
  if (game.mode === "duel" || def.arena) ORDER_IDS.forEach((id) => queueWarm("p", id));
  else [saveData.p1Order, saveData.p2Order].forEach((id) => queueWarm("p", id || "custos"));
  types.forEach((t) => queueWarm("e", t));
  // sky
  art.sky = mk(VIEW_W, VIEW_H);
  {
    const g = art.sky.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, VIEW_H);
    grd.addColorStop(0, th.sky[0]);
    grd.addColorStop(0.6, th.sky[1]);
    grd.addColorStop(1, th.sky[2]);
    g.fillStyle = grd;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    // stars for night themes, sun for dusk
    if (th.kind !== "rampart" && th.kind !== "aqueduct" && th.kind !== "cloister") {
      for (let i = 0; i < 90; i++) {
        g.fillStyle = "rgba(255,255,255," + (0.2 + hash2(i, 3) * 0.6) + ")";
        g.fillRect(hash2(i, 1) * VIEW_W, hash2(i, 2) * VIEW_H * 0.7, 1.5, 1.5);
      }
    } else {
      const sun = g.createRadialGradient(VIEW_W * 0.72, VIEW_H * 0.7, 0, VIEW_W * 0.72, VIEW_H * 0.7, 220);
      sun.addColorStop(0, "rgba(255,230,160,0.85)");
      sun.addColorStop(0.3, "rgba(255,170,90,0.35)");
      sun.addColorStop(1, "rgba(255,120,60,0)");
      g.fillStyle = sun;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
  buildFar(th);
  buildMid(th, !!def.open);
  buildFront(th);
  buildWorld(def, grid, th);
  if (!art.glow) { art.glow = makeGlow(160, "#ffb050"); art.glowCool = makeGlow(160, "#8fb8ff"); art.hole = makeHole(220); }
  art.light = art.light || mk(VIEW_W / 2, VIEW_H / 2);   // lighting mask at half resolution: cheaper to composite
  art.vignette = mk(VIEW_W, VIEW_H);
  {
    const g = art.vignette.getContext("2d");
    const grd = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62);
    grd.addColorStop(0, "rgba(0,0,0,0)");
    grd.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = grd;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function buildFar(th) {
  const w = 1024;
  art.far = mk(w, VIEW_H);
  const g = art.far.getContext("2d");
  // mountains
  g.fillStyle = th.far;
  g.beginPath();
  g.moveTo(0, VIEW_H);
  for (let x = 0; x <= w; x += 32) {
    const y = 250 + Math.sin(x / w * Math.PI * 4) * 38 + Math.sin(x / 90) * 14 + hash2(x, 7) * 8;
    g.lineTo(x, y);
  }
  g.lineTo(w, VIEW_H);
  g.closePath();
  g.fill();
  // distant aqueduct and towers
  g.fillStyle = shade(th.far, -0.18);
  if (th.kind === "aqueduct" || th.kind === "rampart" || th.kind === "cloister") {
    for (let i = 0; i < 8; i++) {
      const x = i * 128;
      g.fillRect(x, 290, 22, 130);
      g.beginPath(); g.arc(x + 75, 300, 53, Math.PI, 0); g.lineTo(x + 128, 420); g.lineTo(x + 22, 420); g.closePath(); g.fill();
      g.clearRect(x + 36, 330, 60, 90);
      g.fillStyle = shade(th.far, -0.18);
      g.beginPath(); g.arc(x + 66, 332, 30, Math.PI, 0); g.lineTo(x + 96, 420); g.lineTo(x + 36, 420); g.closePath();
      g.globalCompositeOperation = "destination-out"; g.fill(); g.globalCompositeOperation = "source-over";
      g.fillStyle = shade(th.far, -0.18);
    }
    g.fillRect(0, 286, w, 14);
  }
  // far towers with lit windows
  for (let i = 0; i < 5; i++) {
    const x = 60 + i * 210 + hash2(i, 9) * 40, h = 90 + hash2(i, 11) * 90;
    g.fillStyle = shade(th.far, -0.1);
    g.fillRect(x, 250 - h, 38, h + 20);
    g.fillRect(x - 4, 250 - h - 8, 46, 10);
    g.fillStyle = rgba(th.glow, 0.7);
    g.fillRect(x + 15, 250 - h + 18, 6, 12);
  }
}

function buildMid(th, open) {
  const w = 512;
  art.mid = mk(w, VIEW_H);
  const g = art.mid.getContext("2d");
  const wall = th.mid;
  const k = th.kind;
  if (k === "rampart") {
    // crenellated outer wall seen from the side, with watch towers
    g.fillStyle = wall;
    g.fillRect(0, 330, w, VIEW_H - 330);
    for (let x = 0; x < w; x += 48) g.fillRect(x, 306, 28, 28);
    g.fillStyle = shade(wall, -0.2);
    g.fillRect(380, 200, 70, 200);
    g.fillRect(372, 190, 86, 16);
    for (let x = 372; x < 458; x += 22) g.fillRect(x, 174, 12, 18);
    g.fillStyle = rgba("#ffd27a", 0.8);
    g.fillRect(408, 240, 8, 16);
    g.strokeStyle = shade(wall, -0.3); g.lineWidth = 1;
    for (let y = 340; y < VIEW_H; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    return;
  }
  // interior: wall with bays; openings are cut to show the sky behind when the level is open air
  const wallC = mk(w, VIEW_H);
  const wg = wallC.getContext("2d");
  const wgrd = wg.createLinearGradient(0, 0, 0, VIEW_H);
  wgrd.addColorStop(0, shade(wall, -0.25));
  wgrd.addColorStop(0.5, wall);
  wgrd.addColorStop(1, shade(wall, -0.35));
  wg.fillStyle = wgrd;
  wg.fillRect(0, 0, w, VIEW_H);
  // masonry
  wg.strokeStyle = "rgba(0,0,0,0.18)";
  wg.lineWidth = 1;
  for (let y = 0; y < VIEW_H; y += 24) {
    wg.beginPath(); wg.moveTo(0, y + 0.5); wg.lineTo(w, y + 0.5); wg.stroke();
    for (let x = ((y / 24) % 2) * 28; x < w; x += 56) { wg.beginPath(); wg.moveTo(x + 0.5, y); wg.lineTo(x + 0.5, y + 24); wg.stroke(); }
  }
  const bays = k === "cloister" ? 4 : k === "bell" ? 4 : k === "throne" ? 2 : 2;
  const bw = w / bays;
  const holes = mk(w, VIEW_H);
  const hg = holes.getContext("2d");
  hg.fillStyle = "#000";
  for (let i = 0; i < bays; i++) {
    const cx = i * bw + bw / 2;
    const ow = k === "bell" ? 46 : k === "cloister" ? 64 : k === "throne" ? 70 : k === "chapel" ? 66 : 100;
    const top = k === "bell" ? 70 : k === "chapel" ? 60 : k === "aqueduct" ? 90 : 110;
    const bot = 430;
    hg.beginPath();
    if (k === "chapel" || k === "bell") {
      // pointed lancet
      hg.moveTo(cx - ow / 2, bot); hg.lineTo(cx - ow / 2, top + 70);
      hg.quadraticCurveTo(cx - ow / 2, top + 20, cx, top - 10);
      hg.quadraticCurveTo(cx + ow / 2, top + 20, cx + ow / 2, top + 70);
      hg.lineTo(cx + ow / 2, bot);
    } else {
      hg.moveTo(cx - ow / 2, bot); hg.lineTo(cx - ow / 2, top + ow / 2);
      hg.arc(cx, top + ow / 2, ow / 2, Math.PI, 0);
      hg.lineTo(cx + ow / 2, bot);
    }
    hg.closePath();
    hg.fill();
  }
  // cut openings in the wall
  wg.globalCompositeOperation = "destination-out";
  wg.drawImage(holes, 0, 0);
  wg.globalCompositeOperation = "source-over";
  // what is seen through the openings
  if (!open) {
    // dark depth for halls, coloured glass for chapels
    const g2 = art.mid.getContext("2d");
    g2.drawImage(holes, 0, 0);
    g2.globalCompositeOperation = "source-in";
    if (k === "chapel") {
      const cols = ["#5b2a8c", "#2a5aa8", "#a8326a", "#d8a030", "#2f8a5a", "#7a3ab8"];
      for (let i = 0; i < bays; i++) {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
          g2.fillStyle = cols[(i * 3 + r + c * 2) % cols.length];
          g2.fillRect(i * bw + bw / 2 - 34 + c * 17, 50 + r * 46, 17, 46);
        }
      }
      g2.globalCompositeOperation = "source-over";
      g2.strokeStyle = "rgba(10,6,20,0.9)"; g2.lineWidth = 3;
      for (let i = 0; i < bays; i++) {
        const cx = i * bw + bw / 2;
        g2.beginPath(); g2.moveTo(cx, 40); g2.lineTo(cx, 430); g2.stroke();
        for (let y = 100; y < 430; y += 60) { g2.beginPath(); g2.moveTo(cx - 34, y); g2.lineTo(cx + 34, y); g2.stroke(); }
      }
    } else {
      const grd = g2.createLinearGradient(0, 40, 0, 440);
      grd.addColorStop(0, shade(th.sky[0], -0.2));
      grd.addColorStop(1, shade(th.sky[1], -0.3));
      g2.fillStyle = grd;
      g2.fillRect(0, 0, w, VIEW_H);
      if (k === "bell" || k === "throne") {
        g2.fillStyle = "rgba(255,255,255,0.7)";
        for (let i = 0; i < 24; i++) g2.fillRect(hash2(i, 5) * w, 60 + hash2(i, 6) * 300, 1.5, 1.5);
      }
      if (k === "cistern") {
        g2.fillStyle = "rgba(120,220,210,0.18)";
        for (let y = 340; y < 440; y += 9) g2.fillRect(0, y, w, 2);
      }
    }
    g2.globalCompositeOperation = "source-over";
  }
  const gm = art.mid.getContext("2d");
  gm.drawImage(wallC, 0, 0);
  // columns between the bays, capitals and base
  for (let i = 0; i <= bays; i++) {
    const x = i * bw;
    const cw = 26;
    const grd = gm.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
    grd.addColorStop(0, shade(th.stone, -0.45));
    grd.addColorStop(0.35, shade(th.stone, -0.1));
    grd.addColorStop(1, shade(th.stone, -0.55));
    gm.fillStyle = grd;
    gm.fillRect(x - cw / 2, 40, cw, 400);
    gm.fillStyle = shade(th.stone, -0.25);
    gm.fillRect(x - cw / 2 - 5, 34, cw + 10, 12);
    gm.fillRect(x - cw / 2 - 5, 430, cw + 10, 14);
  }
  // banner with a gold cross
  if (k === "hall" || k === "arches" || k === "throne" || k === "chapel") {
    for (let i = 0; i < bays; i++) {
      const cx = i * bw + bw / 2;
      if (k === "chapel") continue;
      gm.fillStyle = k === "throne" ? "#5a1a48" : "#7a2030";
      gm.fillRect(cx - 14, 40, 28, 120);
      gm.beginPath(); gm.moveTo(cx - 14, 160); gm.lineTo(cx, 176); gm.lineTo(cx + 14, 160); gm.fill();
      gm.fillStyle = th.trim;
      gm.fillRect(cx - 2, 70, 4, 56); gm.fillRect(cx - 12, 88, 24, 4);
    }
  }
  // darkening toward the floor for depth
  const dg = gm.createLinearGradient(0, 300, 0, VIEW_H);
  dg.addColorStop(0, "rgba(0,0,0,0)");
  dg.addColorStop(1, "rgba(0,0,0,0.45)");
  gm.fillStyle = dg;
  gm.fillRect(0, 300, w, VIEW_H - 300);
}

function buildFront(th) {
  const w = 960;
  art.front = mk(w, VIEW_H);
  const g = art.front.getContext("2d");
  if (typeof g.filter === "string") g.filter = "blur(2.5px)";
  g.fillStyle = "rgba(6,6,14,0.5)";
  // two heavy columns and hanging chains, mostly near the edges
  g.fillRect(-10, 0, 54, VIEW_H);
  g.fillRect(w - 44, 0, 54, VIEW_H);
  g.fillRect(-14, 0, 62, 24);
  g.fillRect(w - 48, 0, 62, 24);
  g.strokeStyle = "rgba(6,6,14,0.7)";
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const x = 220 + i * 170 + hash2(i, 21) * 40;
    g.beginPath(); g.moveTo(x, 0);
    const len = 40 + hash2(i, 22) * 70;
    for (let y = 0; y < len; y += 8) g.lineTo(x + (y % 16 === 0 ? 2 : -2), y);
    g.stroke();
  }
}

function drawStoneTile(g, x, y, th, c, r, exTop, exBot) {
  const v = hash2(c, r);
  g.fillStyle = shade(th.stone, (v - 0.5) * 0.18 - (r >= 15 ? 0.08 : 0));
  g.fillRect(x, y, TILE, TILE);
  g.strokeStyle = rgba(th.stoneDark, 0.8);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y + 15.5); g.lineTo(x + TILE, y + 15.5);
  const j1 = x + 6 + hash2(c, r + 40) * 18, j2 = x + 8 + hash2(c + 7, r) * 16;
  g.moveTo(j1, y); g.lineTo(j1, y + 15);
  g.moveTo(j2, y + 16); g.lineTo(j2, y + TILE);
  g.stroke();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = "rgba(0,0,0,0.10)";
    g.fillRect(x + hash2(c + i, r) * 30, y + hash2(c, r + i) * 30, 2, 2);
    g.fillStyle = "rgba(255,255,255,0.07)";
    g.fillRect(x + hash2(c, r + i + 9) * 30, y + hash2(c + i + 5, r) * 30, 2, 1);
  }
  if (exTop) { g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(x, y, TILE, 3); g.fillStyle = rgba(th.trim, 0.35); g.fillRect(x, y, TILE, 1); }
  if (exBot) { g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(x, y + TILE - 5, TILE, 5); }
}

function buildWorld(def, grid, th) {
  const W = def.w;
  art.world = mk(W * TILE, VIEW_H);
  const g = art.world.getContext("2d");
  const solidAtG = (c, r) => (r >= 0 && r < ROWS && c >= 0 && c < W && grid[r][c] === "#");
  // cast shadows of platforms on the wall behind (light from the upper left): drawn first
  g.fillStyle = "rgba(0,0,0,0.28)";
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < W; c++) {
    const ch = grid[r][c];
    if (ch === "=" || ch === "L" || ch === "b") {
      g.beginPath();
      g.moveTo(c * TILE, r * TILE + 6); g.lineTo(c * TILE + TILE, r * TILE + 6);
      g.lineTo(c * TILE + TILE + 14, r * TILE + 40); g.lineTo(c * TILE + 14, r * TILE + 40);
      g.closePath(); g.fill();
    } else if (ch === "#" && r > 1 && r < 15 && !solidAtG(c + 1, r)) {
      g.fillRect(c * TILE + TILE, r * TILE + 6, 12, TILE);
    }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < W; c++) {
    const ch = grid[r][c];
    const x = c * TILE, y = r * TILE;
    if (ch === "#") {
      drawStoneTile(g, x, y, th, c, r, !solidAtG(c, r - 1), !solidAtG(c, r + 1) && r > 1);
    } else if (ch === "=" || ch === "L") {
      // ledge: stone slab with corbels
      g.fillStyle = shade(th.trim, -0.35);
      g.fillRect(x, y, TILE, 11);
      g.fillStyle = shade(th.trim, -0.08);
      g.fillRect(x, y, TILE, 4);
      g.fillStyle = "rgba(255,255,255,0.28)";
      g.fillRect(x, y, TILE, 1);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(x, y + 11, TILE, 2);
      if (c % 2 === 0) {
        g.fillStyle = shade(th.stone, -0.3);
        g.beginPath(); g.moveTo(x + 6, y + 11); g.lineTo(x + 26, y + 11); g.lineTo(x + 16, y + 26); g.closePath(); g.fill();
      }
    }
    if (ch === "H" || ch === "L") {
      g.strokeStyle = "#5a3a1c"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 8, y + TILE); g.moveTo(x + 24, y); g.lineTo(x + 24, y + TILE); g.stroke();
      g.strokeStyle = "#8a5a2c"; g.lineWidth = 2;
      for (let yy = 4; yy < TILE; yy += 10) { g.beginPath(); g.moveTo(x + 8, y + yy); g.lineTo(x + 24, y + yy); g.stroke(); }
    }
  }
  // torch brackets
  (def.torches || []).forEach(([c, r]) => {
    const x = c * TILE + 16, y = r * TILE;
    g.fillStyle = "#3a2a1c"; g.fillRect(x - 3, y + 6, 6, 22);
    g.fillStyle = "#6a5a4a"; g.fillRect(x - 7, y + 4, 14, 5);
  });
  // wall edge shading (left and right of the world)
  const sg = g.createLinearGradient(0, 0, 60, 0);
  sg.addColorStop(0, "rgba(0,0,0,0.35)"); sg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = sg; g.fillRect(TILE, 0, 60, VIEW_H);
}

/* ---------------------------------------------------------------- fighter sprites */
function limb(g, x0, y0, a1, l1, a2, l2, w, col, out) {
  const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1;
  const x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2;
  g.lineCap = "round"; g.lineJoin = "round";
  g.strokeStyle = out; g.lineWidth = w + 2;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.strokeStyle = col; g.lineWidth = w;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  return { x1, y1, x2, y2 };
}

/* Crouched poses ("duck", "duckrun", "duckparry", "duckshoot", "duckattack"): the hips drop (negative crouch), the
   torso is shortened (sq) and the legs fold, whatever the upper body does. The body is CROUCH_H tall, feet fixed. */
function poseOf(anim, ph, k) {
  if (anim.indexOf("duck") !== 0) return poseBase(anim, ph, k);
  const sub = anim === "duck" || anim === "duckrun" ? "idle" : anim.slice(4);
  const P = poseBase(sub, ph, k);
  const TAU = Math.PI * 2;
  P.crouch = -11; P.sq = 6; P.bob *= 0.4; P.lean = Math.max(P.lean, 0.3);
  P.lf1 = 1.0; P.lf2 = -0.97; P.lb1 = 0.85; P.lb2 = -1.1;
  if (anim === "duckrun") { const s = Math.sin(ph * TAU); P.lf1 += s * 0.25; P.lb1 -= s * 0.25; P.af1 = 0.6 - s * 0.3; P.af2 = P.af1 + 0.7; }
  if (anim === "duck") { P.af1 = 0.5; P.af2 = 1.1; }
  return P;
}

function poseBase(anim, ph, k) {
  const P = { lean: 0, bob: 0, crouch: 0, sq: 0, lf1: 0.05, lf2: 0.0, lb1: -0.08, lb2: -0.05, af1: 0.4, af2: 1.0, ab1: -0.15, ab2: 0.2, w: 2.4, shield: 0, tuck: 0, aim: 0 };
  const TAU = Math.PI * 2;
  switch (anim) {
    case "idle": { const b = Math.sin(ph * TAU); P.bob = b * 0.9; P.af1 = 0.4 + b * 0.05; break; }
    case "run": {
      const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU);
      P.lean = 0.2; P.bob = -Math.abs(c) * 1.6;
      P.lf1 = s * 0.95; P.lf2 = P.lf1 - 0.55 - 0.3 * c;
      P.lb1 = -s * 0.95; P.lb2 = P.lb1 - 0.55 + 0.3 * c;
      P.af1 = -s * 0.7 + 0.3; P.af2 = P.af1 + 0.8; P.ab1 = s * 0.7 - 0.1; P.ab2 = P.ab1 + 0.5;
      break;
    }
    case "jump": P.lf1 = 0.9; P.lf2 = 0.1; P.lb1 = -0.5; P.lb2 = -1.0; P.af1 = 1.6; P.af2 = 2.2; P.ab1 = -1.2; P.ab2 = -1.6; P.lean = 0.08; break;
    case "fall": P.lf1 = 0.4; P.lf2 = 0.2; P.lb1 = -0.4; P.lb2 = -0.5; P.af1 = 1.9; P.af2 = 2.5; P.ab1 = -1.6; P.ab2 = -2.0; break;
    case "attack": {
      // ph 0..1 over the whole swing: raise (0..0.32), strike (0.32..0.62), follow through
      const wnd = ph < 0.32 ? ph / 0.32 : 1;
      const act = ph < 0.32 ? 0 : ph < 0.62 ? (ph - 0.32) / 0.3 : 1;
      if (k === 0) { // overhead chop
        P.af1 = 0.4 + wnd * 2.7 - act * 3.2; P.af2 = P.af1 + 0.3; P.w = 2.6 + wnd * 0.9 - act * 2.3; P.lean = -0.1 * wnd + act * 0.32;
      } else if (k === 1) { // backhand sweep
        P.af1 = 0.2 - wnd * 1.0 + act * 2.1; P.af2 = P.af1 + 0.2; P.w = 0.2 - wnd * 1.3 + act * 2.8; P.lean = -0.05 * wnd + act * 0.28;
      } else { // thrust
        P.af1 = 0.6 + wnd * -0.9 + act * 1.5; P.af2 = 1.57 * (0.4 + act * 0.6); P.w = 1.2 + act * 0.37; P.lean = -0.12 * wnd + act * 0.45;
      }
      P.lf1 = 0.5 * act; P.lf2 = 0.3 * act; P.lb1 = -0.3 - 0.2 * act; P.lb2 = -0.4;
      P.shield = 0.4;
      break;
    }
    case "lunge": P.lean = 0.5; P.af1 = 1.5; P.af2 = 1.57; P.w = 1.57; P.lf1 = 0.9; P.lf2 = 0.5; P.lb1 = -0.9; P.lb2 = -1.1; break;
    case "parry": P.crouch = 3; P.af1 = 1.2; P.af2 = 2.7; P.w = 3.14; P.shield = 1; P.lf1 = 0.5; P.lf2 = 0.4; P.lb1 = -0.4; P.lb2 = -0.5; P.lean = 0.1; break;
    case "shoot": P.af1 = 1.57; P.af2 = 1.57; P.ab1 = 1.45; P.ab2 = 1.57; P.lean = 0.05 + ph * 0.0; P.aim = 1; P.lf1 = 0.3; P.lb1 = -0.3; break;
    case "aim": P.af1 = 1.5; P.af2 = 1.57; P.ab1 = 1.4; P.ab2 = 1.57; P.aim = 1; P.crouch = 1; break;
    case "windlow": P.af1 = 1.0; P.af2 = 1.5; P.w = 2.2 + Math.sin(ph * 24) * 0.05; P.lean = 0.28; P.crouch = -6; P.sq = 3; P.lf1 = 0.7; P.lf2 = -1.1; P.lb1 = 0.5; P.lb2 = -1.1; break;
    case "windup": P.af1 = 2.8 + Math.sin(ph * 24) * 0.05; P.af2 = P.af1 + 0.2; P.w = 3.3; P.lean = -0.15; P.lb1 = -0.35; P.lf1 = 0.2; break;
    case "hurt": P.lean = -0.3; P.af1 = 2.2; P.af2 = 2.6; P.ab1 = -1.6; P.ab2 = -2.0; P.w = 3.0; P.lf1 = 0.5; P.lb1 = -0.7; P.lb2 = -0.9; break;
    case "tuck": P.crouch = 7; P.lf1 = 1.6; P.lf2 = 0.3; P.lb1 = 1.4; P.lb2 = 0.2; P.af1 = 1.3; P.af2 = 2.0; P.ab1 = 1.0; P.ab2 = 1.8; P.lean = 0.5; break;
    case "climb": { const s = Math.sin(ph * TAU); P.lf1 = 0.4 + s * 0.4; P.lf2 = 0.3; P.lb1 = 0.4 - s * 0.4; P.lb2 = 0.3; P.af1 = 3.0 + s * 0.5; P.af2 = 3.1; P.ab1 = 3.0 - s * 0.5; P.ab2 = 3.1; break; }
    case "cast": P.af1 = 2.4 + Math.sin(ph * 10) * 0.1; P.af2 = 2.7; P.ab1 = 2.2; P.ab2 = 2.6; P.w = 3.0; P.lean = -0.05; break;
    case "dead": break;
    default: break;
  }
  return P;
}

function drawWeapon(g, type, hx, hy, ang, spec, big) {
  g.save();
  g.translate(hx, hy);
  g.rotate(-ang + Math.PI);   // our angle 0 = down, local +x forward: rotate so weapon extends along (sin a, cos a)
  // after this rotation, +y of the local frame points along (sin ang, cos ang)... keep simple: draw along +y
  g.restore();
  const dx = Math.sin(ang), dy = Math.cos(ang);
  const px = -dy, py = dx; // perpendicular
  const line = (len, w, col, off) => {
    const o = off || 0;
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round";
    g.beginPath(); g.moveTo(hx + dx * o, hy + dy * o); g.lineTo(hx + dx * (o + len), hy + dy * (o + len)); g.stroke();
  };
  const blade = (len, w) => {
    g.strokeStyle = "#1c1c24"; g.lineWidth = w + 2; g.lineCap = "round";
    g.beginPath(); g.moveTo(hx + dx * 2, hy + dy * 2); g.lineTo(hx + dx * len, hy + dy * len); g.stroke();
    g.strokeStyle = "#cfd6e2"; g.lineWidth = w;
    g.beginPath(); g.moveTo(hx + dx * 2, hy + dy * 2); g.lineTo(hx + dx * len, hy + dy * len); g.stroke();
    g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(1, w * 0.3);   // specular line along the steel
    g.beginPath(); g.moveTo(hx + dx * 4 + px * 0.8, hy + dy * 4 + py * 0.8); g.lineTo(hx + dx * (len - 3) + px * 0.8, hy + dy * (len - 3) + py * 0.8); g.stroke();
    // guard and grip
    line(4, 3, spec.trim || "#d8b050", -1);
    g.strokeStyle = spec.trim || "#d8b050"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(hx + px * 4 + dx, hy + py * 4 + dy); g.lineTo(hx - px * 4 + dx, hy - py * 4 + dy); g.stroke();
  };
  switch (type) {
    case "glaive": blade(24, 4); break;
    case "dague": blade(15, 3); break;
    case "epee": blade(39, 4.5); break;
    case "couteau": blade(12, 3); break;
    case "hache": {
      line(26, 3, "#5a3a1c", -4);
      g.fillStyle = "#b9c0cc"; g.strokeStyle = "#1c1c24"; g.lineWidth = 1.5;
      g.beginPath();
      const bx = hx + dx * 22, by = hy + dy * 22;
      g.moveTo(bx, by); g.lineTo(bx + px * 11 + dx * 5, by + py * 11 + dy * 5); g.lineTo(bx + px * 11 - dx * 7, by + py * 11 - dy * 7); g.lineTo(bx - dx * 4, by - dy * 4); g.closePath();
      g.fill(); g.stroke();
      break;
    }
    case "baton": {
      line(38, 3, "#5a3a1c", -8);
      g.fillStyle = spec.trim || "#c9a6ff";
      g.beginPath(); g.arc(hx + dx * 32, hy + dy * 32, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.beginPath(); g.arc(hx + dx * 32 - 1, hy + dy * 32 - 1, 1.6, 0, Math.PI * 2); g.fill();
      break;
    }
    case "arc": {
      g.strokeStyle = "#5a3a1c"; g.lineWidth = 2.6;
      g.beginPath(); g.arc(hx + 3, hy, 15, -1.15, 1.15); g.stroke();
      g.strokeStyle = "#e8e0c8"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(hx + 3 + Math.cos(-1.15) * 15, hy + Math.sin(-1.15) * 15); g.lineTo(hx - 1, hy); g.lineTo(hx + 3 + Math.cos(1.15) * 15, hy + Math.sin(1.15) * 15); g.stroke();
      break;
    }
    case "arbalete": {
      g.fillStyle = "#4a3320"; g.fillRect(hx - 6, hy - 2.5, 22, 5);
      g.strokeStyle = "#2a2a30"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(hx + 12, hy - 11); g.lineTo(hx + 15, hy); g.lineTo(hx + 12, hy + 11); g.stroke();
      g.strokeStyle = "#e8e0c8"; g.lineWidth = 1; g.beginPath(); g.moveTo(hx + 12, hy - 11); g.lineTo(hx + 4, hy); g.lineTo(hx + 12, hy + 11); g.stroke();
      break;
    }
    default: break;
  }
}

function drawFighter(g, spec, P, scale, opts) {
  opts = opts || {};
  g.save();
  g.translate(60 * scale, 108 * scale);
  g.scale(scale, scale);
  const ol = "#14141c";
  const cloth = spec.cloth, armor = spec.armor, trim = spec.trim, skin = "#e2b88c";
  const hipY = -17 - P.crouch + P.bob * 0.5;
  const lean = P.lean;
  const shX = lean * 12, shY = hipY - (17 - (P.sq || 0)) + P.bob * 0.4;
  // cape or robe behind
  if (spec.cape) {
    g.fillStyle = spec.cape; g.strokeStyle = ol; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(shX - 2, shY + 1); g.lineTo(shX - 9 - lean * 14 - (opts.vx || 0) * 0.02, hipY + 14); g.lineTo(shX - 14 - lean * 20, hipY + 18 + Math.sin(opts.t || 0) * 1.5);
    g.lineTo(shX - 2, hipY + 4); g.closePath(); g.fill(); g.stroke();
  }
  // back arm (holds the shield or the bow hand) and back leg
  limb(g, 0, hipY, P.lb1, 9, P.lb2, 9, 5.2, shade(cloth, -0.25), ol);
  const showRobe = spec.robe;
  // torso
  g.fillStyle = armor; g.strokeStyle = ol; g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-6 + shX * 0.2, hipY); g.lineTo(6 + shX * 0.2, hipY); g.lineTo(7 + shX, shY); g.lineTo(-7 + shX, shY);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = trim; g.fillRect(-6 + shX * 0.15, hipY - 3, 12, 3);        // belt
  g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(-4 + shX * 0.6, shY + 2, 3, hipY - shY - 6);   // sheen on the armour
  if (spec.tabard) { g.fillStyle = spec.tabard; g.fillRect(-4 + shX * 0.4, shY + 4, 8, 9); g.fillStyle = trim; g.fillRect(-1 + shX * 0.4, shY + 5, 2, 7); g.fillRect(-3 + shX * 0.4, shY + 7, 6, 2); }
  if (showRobe) {
    g.fillStyle = cloth; g.strokeStyle = ol;
    g.beginPath(); g.moveTo(-7 + shX, shY); g.lineTo(7 + shX, shY); g.lineTo(11, -2); g.lineTo(-11, -2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = trim; g.fillRect(-11, -4, 22, 2);
  }
  // front leg
  if (!showRobe) limb(g, 0, hipY, P.lf1, 9, P.lf2, 9, 5.6, shade(cloth, -0.1), ol);
  // boots
  // head
  const hx = shX + lean * 4, hy = shY - 8;
  g.fillStyle = skin; g.strokeStyle = ol; g.lineWidth = 1.5;
  g.beginPath(); g.arc(hx, hy, 6.4, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "#14141c"; g.fillRect(hx + 2, hy - 1, 2, 2.2);   // eye
  const hel = spec.helm;
  if (hel === "legion") {
    g.fillStyle = armor; g.beginPath(); g.arc(hx, hy - 1, 7.4, Math.PI, 0); g.lineTo(hx + 7, hy + 2); g.lineTo(hx - 7, hy + 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(hx - 4, hy - 6, 3, 3);
    g.fillStyle = spec.plume; g.beginPath(); g.moveTo(hx - 5, hy - 7); g.quadraticCurveTo(hx, hy - 17, hx + 6, hy - 9); g.lineTo(hx + 3, hy - 7); g.closePath(); g.fill(); g.stroke();
  } else if (hel === "hood") {
    g.fillStyle = cloth; g.beginPath(); g.arc(hx, hy - 1, 7.6, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(hx - 7, hy + 5); g.closePath(); g.fill(); g.stroke();
  } else if (hel === "great") {
    g.fillStyle = armor; g.fillRect(hx - 7, hy - 8, 14, 15); g.strokeRect(hx - 7, hy - 8, 14, 15);
    g.fillStyle = "#14141c"; g.fillRect(hx + 1, hy - 3, 6, 2);
    g.fillStyle = spec.plume; g.fillRect(hx - 2, hy - 13, 4, 5);
  } else if (hel === "bandana") {
    g.fillStyle = "#8a2d2d"; g.fillRect(hx - 7, hy - 5, 14, 4);
    g.fillStyle = "#3a2a1c"; g.beginPath(); g.arc(hx - 2, hy - 2, 7, Math.PI, 0); g.fill();
  } else if (hel === "wild") {
    g.fillStyle = "#c0392b";
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(hx + i * 2.2 - 2, hy - 4); g.lineTo(hx + i * 2.6, hy - 14 + Math.abs(i)); g.lineTo(hx + i * 2.2 + 2, hy - 4); g.fill(); }
  } else if (hel === "horns") {
    g.fillStyle = armor; g.beginPath(); g.arc(hx, hy - 1, 7.6, Math.PI, 0); g.lineTo(hx + 7, hy + 2); g.lineTo(hx - 7, hy + 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#e8e0c8";
    g.beginPath(); g.moveTo(hx - 6, hy - 4); g.quadraticCurveTo(hx - 12, hy - 8, hx - 9, hy - 14); g.lineTo(hx - 5, hy - 7); g.fill();
    g.beginPath(); g.moveTo(hx + 6, hy - 4); g.quadraticCurveTo(hx + 12, hy - 8, hx + 9, hy - 14); g.lineTo(hx + 5, hy - 7); g.fill();
  } else if (hel === "hat") {
    g.fillStyle = cloth; g.beginPath(); g.moveTo(hx - 9, hy - 4); g.lineTo(hx + 1, hy - 20); g.lineTo(hx + 9, hy - 4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = trim; g.fillRect(hx - 8, hy - 6, 16, 2);
  } else if (hel === "crown") {
    g.fillStyle = armor; g.beginPath(); g.arc(hx, hy - 1, 7.6, Math.PI, 0); g.lineTo(hx + 7, hy + 2); g.lineTo(hx - 7, hy + 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#e8b830";
    g.beginPath(); g.moveTo(hx - 7, hy - 6); g.lineTo(hx - 5, hy - 13); g.lineTo(hx - 2, hy - 8); g.lineTo(hx, hy - 14); g.lineTo(hx + 2, hy - 8); g.lineTo(hx + 5, hy - 13); g.lineTo(hx + 7, hy - 6); g.closePath(); g.fill(); g.stroke();
  }
  // shield on the back arm side when raised
  const backHand = limb(g, shX, shY + 1, P.ab1, 8, P.ab2, 8, 4.6, skin, ol);
  if (spec.shield) {
    const sx = P.shield > 0.5 ? shX + 11 : shX + 3, sy = P.shield > 0.5 ? shY + 8 : shY + 12;
    const r = P.shield > 0.5 ? 12 : 8;
    g.fillStyle = spec.shield; g.strokeStyle = ol; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(sx, sy, r * 0.7, r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = trim; g.fillRect(sx - 1, sy - r + 3, 2, 2 * r - 6); g.fillRect(sx - r * 0.5, sy - 1, r, 2);
    g.fillStyle = "rgba(255,255,255,0.25)"; g.beginPath(); g.ellipse(sx - 2, sy - 2, r * 0.25, r * 0.6, 0, 0, Math.PI * 2); g.fill();
  }
  // front arm and weapon
  const fa = limb(g, shX, shY + 1, P.af1, 8, P.af2, 8, 4.8, skin, ol);
  g.fillStyle = trim; g.beginPath(); g.arc(fa.x2, fa.y2, 2.6, 0, Math.PI * 2); g.fill();
  if (P.aim && (spec.weapon === "arc" || spec.weapon === "arbalete" || spec.bow)) {
    drawWeapon(g, spec.bow || spec.weapon, fa.x2, fa.y2, 0, spec);
  } else if (spec.weapon) {
    drawWeapon(g, spec.weapon, fa.x2, fa.y2, P.w, spec);
  }
  g.restore();
}

function specFor(kind, id) {
  if (kind === "p") {
    const o = ORDERS[id];
    return {
      cloth: shade(o.armor, -0.45), armor: o.armor, trim: o.trim, cape: o.cape, plume: o.plume,
      helm: id === "miles" ? "great" : id === "sagittarius" ? "hood" : "legion",
      weapon: o.weapon, shield: o.shield ? o.cape : null, bow: id === "miles" ? "arbalete" : "arc", tabard: id === "miles" ? "#f4f4f4" : null
    };
  }
  const d = ENEMIES[id];
  const helm = { pillard: "bandana", furieux: "wild", mercenarius: "legion", archer: "hood", sophiste: "hat", capitaine: "horns", grand_sophiste: "hat", usurpateur: "crown" }[id];
  return {
    cloth: d.body, armor: d.armor, trim: d.trim, plume: "#aa2222", helm,
    cape: id === "usurpateur" ? "#3a0f2e" : id === "capitaine" ? "#552a1a" : null,
    robe: id === "sophiste" || id === "grand_sophiste",
    weapon: d.weapon, shield: id === "mercenarius" ? "#4a5a72" : null, tabard: id === "usurpateur" ? "#5a1a48" : null
  };
}

function getSprite(kind, id, anim, k, frame, nframes, flash) {
  const key = kind + id + "|" + anim + "|" + k + "|" + frame + (flash ? "f" : "");
  let c = spriteCache.get(key);
  if (c) return c;
  const spec = specFor(kind, id);
  const sc = (kind === "p" ? 1 : ENEMIES[id].h / 44) * FIGHTER_ZOOM;
  c = mk(120 * sc, 120 * sc);
  const g = c.getContext("2d");
  drawFighter(g, spec, poseOf(anim, nframes ? frame / nframes : 0, k), sc, {});
  if (flash) {
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-over";
  }
  spriteCache.set(key, c);
  return c;
}

/* sprites are drawn lazily the first time; the ones a level will need are prepared a few at a time
   in the first seconds, so that no frame has to draw dozens of them at once */
const warmQueue = [];
function queueWarm(kind, id) {
  const list = [["idle", 0, 6], ["run", 0, 8], ["jump", 0, 1], ["fall", 0, 1], ["hurt", 0, 1], ["attack", 0, 8], ["attack", 1, 8], ["attack", 2, 8]];
  if (kind === "p") list.push(["shoot", 0, 1], ["parry", 0, 1], ["tuck", 0, 1], ["lunge", 0, 1], ["climb", 0, 6], ["duck", 0, 1], ["duckrun", 0, 6], ["duckparry", 0, 1], ["duckshoot", 0, 1]);
  else list.push(["aim", 0, 6], ["cast", 0, 6], ["windup", 0, 4], ["windlow", 0, 4]);
  list.forEach(([a, k, n]) => {
    for (let f = 0; f < n; f++) {
      warmQueue.push([kind, id, a, k, f, n, false]);
      if (kind === "e") warmQueue.push([kind, id, a, k, f, n, true]);
    }
  });
}
function warmStep(budgetMs) {
  const t0 = performance.now();
  while (warmQueue.length && performance.now() - t0 < budgetMs) getSprite.apply(null, warmQueue.shift());
}

/* picks the animation of a player or an enemy */
function playerAnim(p) {
  if (p.climbing) return ["climb", 0, Math.floor(p.animT * 6) % 6, 6];
  if (p.crouch && p.state !== "dodge" && p.state !== "hurt") {
    if (p.state === "attack") { const s = p.swing; const u = s ? s.t / (s.wind + s.act + s.rec) : 0; return ["duckattack", s ? s.k : 0, Math.min(7, Math.floor(u * 8)), 8]; }
    if (p.state === "lunge") return ["duckattack", 2, 5, 8];
    if (p.state === "parry") return ["duckparry", 0, 0, 1];
    if (p.shootT > 0) return ["duckshoot", 0, 0, 1];
    if (Math.abs(p.vx) > 20) return ["duckrun", 0, Math.floor(p.animT * 8) % 6, 6];
    return ["duck", 0, 0, 1];
  }
  switch (p.state) {
    case "attack": { const s = p.swing; const u = s ? s.t / (s.wind + s.act + s.rec) : 0; return ["attack", s ? s.k : 0, Math.min(7, Math.floor(u * 8)), 8]; }
    case "lunge": return ["lunge", 0, 0, 1];
    case "parry": return ["parry", 0, 0, 1];
    case "dodge": return ["tuck", 0, 0, 1];
    case "hurt": return ["hurt", 0, 0, 1];
    default: break;
  }
  if (p.shootT > 0) return ["shoot", 0, 0, 1];
  if (!p.onGround) return [p.vy < 0 ? "jump" : "fall", 0, 0, 1];
  if (Math.abs(p.vx) > 30) return ["run", 0, Math.floor(p.animT * 10) % 8, 8];
  return ["idle", 0, Math.floor(p.animT * 4) % 6, 6];
}
function enemyAnim(e) {
  const d = e.def;
  if (e.stun > 0) return ["hurt", 0, 0, 1];
  if (e.st === "windup") {
    if (d.ai === "melee" || d.ai === "guard" || d.ai === "boss") {
      if (e.atkName === "volley") return ["aim", 0, 0, 1];
      if (e.atkName === "orbs" || e.atkName === "summon" || e.atkName === "blink") return ["cast", 0, Math.floor(e.anim * 10) % 6, 6];
      return [e.low && e.atkName !== "slam" && e.atkName !== "volley" ? "windlow" : "windup", 0, Math.floor(e.anim * 14) % 4, 4];
    }
  }
  if (e.st === "aim") return [d.ai === "caster" ? "cast" : "aim", 0, Math.floor(e.anim * 10) % 6, 6];
  if (e.st === "strike" || e.st === "act") return ["attack", e.atkName === "slam" ? 0 : e.low ? 1 : 2, 5, 8];
  if (e.st === "recover") return ["attack", 0, 6, 8];
  if (!e.onGround && !d.flying) return ["jump", 0, 0, 1];
  if (Math.abs(e.vx) > 20) return ["run", 0, Math.floor(e.anim * (e.type === "furieux" ? 13 : 8)) % 8, 8];
  return ["idle", 0, Math.floor(e.anim * 3.5) % 6, 6];
}

/* ---------------------------------------------------------------- draw helpers */
function drawSprite(sprite, cx, feetY, face, scale, alpha, rot) {
  const w = sprite.width, h = sprite.height;
  ctx.save();
  ctx.translate(cx, feetY);
  if (rot) ctx.rotate(rot);
  ctx.scale(face < 0 ? -1 : 1, 1);
  if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;
  const k = w / 120;   // the sprite is drawn at its own resolution, feet on the point, centred
  ctx.drawImage(sprite, -60 * k, -108 * k, w, h);
  ctx.restore();
}

function nearestTorch(x, y) {
  let best = null, bd = 1e9;
  for (const t of game.torches) {
    const d = Math.abs(t.x - x) + Math.abs(t.y - y) * 0.5;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function drawShadow(cx, feetY, w) {
  const t = nearestTorch(cx, feetY);
  const off = t ? clamp((cx - t.x) * 0.12, -12, 12) : 4;
  ctx.fillStyle = "rgba(0,0,0,0.34)";
  ctx.beginPath();
  ctx.ellipse(cx + off, feetY + 1, w * 0.75 + Math.abs(off) * 0.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTrapBrasero(tr) {
  const x = tr.x, y = tr.y;
  ctx.fillStyle = "#2a2a32"; ctx.fillRect(x - 14, y - 22, 28, 6);
  ctx.fillStyle = "#3a3a44"; ctx.fillRect(x - 3, y - 18, 6, 18);
  ctx.fillRect(x - 11, y - 3, 22, 3);
  ctx.fillStyle = "#4a3a30"; ctx.beginPath(); ctx.moveTo(x - 15, y - 22); ctx.lineTo(x + 15, y - 22); ctx.lineTo(x + 10, y - 30); ctx.lineTo(x - 10, y - 30); ctx.closePath(); ctx.fill();
  const t = game.time * 9 + tr.ph;
  const big = tr.on ? 1 : tr.warn ? 0.45 : 0.22;
  const hgt = 12 + big * 36 + Math.sin(t) * 3;
  const fl = (col, k, w2) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - w2, y - 30);
    ctx.quadraticCurveTo(x - w2 * 1.2, y - 30 - hgt * 0.6 * k, x + Math.sin(t * 1.3) * 3, y - 30 - hgt * k);
    ctx.quadraticCurveTo(x + w2 * 1.2, y - 30 - hgt * 0.6 * k, x + w2, y - 30);
    ctx.closePath(); ctx.fill();
  };
  fl("#d9531e", 1, 11); fl("#ff9a2e", 0.78, 8); fl("#ffe27a", 0.5, 5);
}

function drawTrapHerse(tr) {
  const x = tr.x, top = tr.top, floor = tr.y;
  const len = (floor - top);
  let yb;
  if (tr.st === "up") yb = top;
  else yb = top + len * tr.drop;
  const shakeX = tr.st === "rattle" ? Math.sin(game.time * 60) * 1.5 : 0;
  // warning mark on the floor
  if (tr.st === "rattle") {
    ctx.fillStyle = "rgba(255,70,50," + (0.25 + 0.25 * Math.sin(game.time * 20)) + ")";
    ctx.fillRect(x + 2, floor - 3, tr.w - 4, 3);
  }
  if (yb <= top + 2 && tr.st === "up") {
    // raised: only the lower teeth show in the slot
    ctx.fillStyle = "#2a2a30"; ctx.fillRect(x + 2, top, tr.w - 4, 10);
    return;
  }
  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.fillStyle = "#26262e"; ctx.fillRect(x + 1, top, 3, yb - top); ctx.fillRect(x + tr.w - 4, top, 3, yb - top);
  ctx.fillStyle = "#34343e";
  for (let b = 0; b < 3; b++) ctx.fillRect(x + 6 + b * 9, top, 3, yb - top);
  for (let yy = top + 8; yy < yb; yy += 22) ctx.fillRect(x + 1, yy, tr.w - 2, 3);
  ctx.fillStyle = "#cfd6e2";
  for (let b = 0; b < 3; b++) { ctx.beginPath(); ctx.moveTo(x + 6 + b * 9, yb); ctx.lineTo(x + 9 + b * 9, yb); ctx.lineTo(x + 7.5 + b * 9, yb + 8); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

function drawGate() {
  const x = (game.W - 4) * TILE;
  const top = game.level.open ? 0 : 2 * TILE;
  const bottom = 15 * TILE;
  const open = game.gateOpen;
  const raise = open ? Math.min(1, (game.gateAnim = (game.gateAnim || 0) + 0.02)) : (game.gateAnim = 0);
  const yb = bottom - (bottom - top) * raise;
  if (yb <= top + 4) { ctx.fillStyle = "#14141c"; ctx.fillRect(x, top, TILE, 12); return; }
  ctx.fillStyle = "#1c1c24"; ctx.fillRect(x - 2, top, TILE + 4, yb - top);
  ctx.fillStyle = "#3c3c48";
  for (let b = 0; b < 4; b++) ctx.fillRect(x + 2 + b * 8, top, 4, yb - top);
  for (let yy = top + 14; yy < yb; yy += 40) ctx.fillRect(x, yy, TILE, 4);
  ctx.fillStyle = "#d8dee9";
  for (let b = 0; b < 4; b++) { ctx.beginPath(); ctx.moveTo(x + 2 + b * 8, yb); ctx.lineTo(x + 6 + b * 8, yb); ctx.lineTo(x + 4 + b * 8, yb + 9); ctx.closePath(); ctx.fill(); }
  if (!open) { ctx.fillStyle = "rgba(255,80,60,0.12)"; ctx.fillRect(x - 6, top, TILE + 12, yb - top); }
}

function drawBridges() {
  game.bridges.forEach((b) => {
    if (b.broken) return;
    const x = b.c * TILE, y = b.r * TILE;
    const crack = b.crack || 0;
    const sag = b.stand > 0.1 ? Math.sin(game.time * 30) * Math.min(1.6, b.stand) : 0;
    ctx.fillStyle = "#9a6a38"; ctx.fillRect(x, y + sag, TILE, 9);
    ctx.fillStyle = "#c28a4e"; ctx.fillRect(x, y + sag, TILE, 3);
    ctx.fillStyle = "#4a2e14"; ctx.fillRect(x + 15, y + sag, 2, 9);
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x, y + 9 + sag, TILE, 2);
    if (b.stand > 0.5) { ctx.strokeStyle = "rgba(20,10,0,0.8)"; ctx.beginPath(); ctx.moveTo(x + 8, y + sag); ctx.lineTo(x + 14, y + 9 + sag); ctx.moveTo(x + 22, y + sag); ctx.lineTo(x + 18, y + 9 + sag); ctx.stroke(); }
    if (b.rebuilt > 0) { ctx.fillStyle = "rgba(255,255,255," + b.rebuilt + ")"; ctx.fillRect(x, y, TILE, 9); }
  });
}

function drawChest(ch) {
  const x = ch.x, y = ch.y;
  ctx.fillStyle = "#6b4423"; ctx.fillRect(x, y + 8, 30, 16);
  ctx.fillStyle = "#8a5a2c"; ctx.fillRect(x, y + 8, 30, 4);
  ctx.strokeStyle = "#14141c"; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 8.5, 29, 15);
  if (!ch.opened) {
    ctx.fillStyle = "#8a5a2c"; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.quadraticCurveTo(x + 15, y - 6, x + 30, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#e0b04a"; ctx.fillRect(x + 13, y + 6, 4, 8);
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x + 3, y + 10, 4, 2);
  } else {
    ctx.fillStyle = "#3a2410"; ctx.fillRect(x + 2, y + 10, 26, 6);
    ctx.fillStyle = "#8a5a2c"; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + 4, y - 8); ctx.lineTo(x + 30, y - 4); ctx.lineTo(x + 30, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function drawPickup(pk) {
  const x = pk.x, y = pk.y;
  if (pk.type === "denier") {
    const w = Math.abs(Math.cos(pk.t * 6 + x)) * 5 + 1.5;
    const r = 4 + Math.min(4, pk.v * 0.4);
    ctx.fillStyle = "#e8b830"; ctx.beginPath(); ctx.ellipse(x, y - 4, w * (r / 5), r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7a5410"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(x - 1, y - 4 - r + 1, 1.5, 3);
  } else if (pk.type === "arrow" || pk.type === "plant") {
    const a = pk.type === "plant" ? pk.ang : -0.6 + Math.sin(pk.t * 3) * 0.1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.strokeStyle = "#8a6a3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.fillStyle = "#d8dee9"; ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(14, 0); ctx.lineTo(8, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c0392b"; ctx.fillRect(-11, -3, 5, 2); ctx.fillRect(-11, 1, 5, 2);
    ctx.restore();
    if (pk.type === "arrow") { ctx.fillStyle = "rgba(255,255,200," + (0.2 + 0.15 * Math.sin(pk.t * 5)) + ")"; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); }
  } else if (pk.type === "heart") {
    ctx.fillStyle = "#e0405a"; ctx.beginPath();
    ctx.moveTo(x, y + 2); ctx.bezierCurveTo(x - 12, y - 8, x - 4, y - 14, x, y - 7); ctx.bezierCurveTo(x + 4, y - 14, x + 12, y - 8, x, y + 2); ctx.fill();
    ctx.strokeStyle = "#5a1020"; ctx.lineWidth = 1; ctx.stroke();
  } else if (pk.type === "ration") {
    ctx.fillStyle = "#c28a4e"; ctx.beginPath(); ctx.ellipse(x, y - 4, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#5a3410"; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = "#8a5a2c"; ctx.beginPath(); ctx.moveTo(x - 4, y - 8); ctx.lineTo(x - 2, y - 1); ctx.moveTo(x + 2, y - 9); ctx.lineTo(x + 4, y - 2); ctx.stroke();
  }
}

function drawProjectile(pr) {
  if (pr.kind === "orb") {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(art.glowCool, pr.x - 22, pr.y - 22, 44, 44);
    ctx.restore();
    ctx.fillStyle = "#e1c9ff"; ctx.beginPath(); ctx.arc(pr.x, pr.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7a4ac8"; ctx.beginPath(); ctx.arc(pr.x, pr.y, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (pr.kind === "wave") {
    ctx.save(); ctx.translate(pr.x, pr.y + 12);
    ctx.fillStyle = "rgba(220,200,160,0.85)";
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(0, -30, 12, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }
  const bolt = pr.kind === "bolt";
  const a = pr.ang || 0;
  ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(a);
  // motion streak
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-8, 0); ctx.stroke();
  ctx.strokeStyle = bolt ? "#4a3320" : "#8a6a3a"; ctx.lineWidth = bolt ? 3 : 2; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(8, 0); ctx.stroke();
  ctx.fillStyle = pr.fire ? "#ffb347" : "#e6ecf5"; ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(15, 0); ctx.lineTo(8, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pr.owner === "e" ? "#6a2a2a" : "#c0392b"; ctx.fillRect(-10, -3, 4, 2); ctx.fillRect(-10, 1, 4, 2);
  ctx.restore();
  if (pr.fire) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(art.glow, pr.x - 22, pr.y - 22, 44, 44); ctx.restore(); }
}

/* ---------------------------------------------------------------- frame */
function drawEntities() {
  // traps behind fighters
  for (const tr of game.traps) tr.type === "brasero" ? drawTrapBrasero(tr) : drawTrapHerse(tr);
  drawGate();
  for (const ch of game.chests) drawChest(ch);
  for (const pk of game.pickups) drawPickup(pk);

  // enemies
  for (const e of game.enemies) {
    const cx = e.x + e.w / 2, feet = e.y + e.h;
    const sc = e.h / 44;
    if (e.dead) {
      const a = Math.max(0, 1 - e.deadT / 0.6);
      const [an, k, fr, nf] = ["hurt", 0, 0, 1];
      drawSprite(getSprite("e", e.type, an, k, fr, nf, false), cx, feet, e.face, sc, a, e.face * Math.min(1.5, e.deadT * 4));
      continue;
    }
    const hov = e.def.flying ? Math.sin(e.hover * 3) * 3 : 0;
    if (!e.def.flying) drawShadow(cx, feet, e.w);
    else { ctx.fillStyle = "rgba(0,0,0,0.2)"; ctx.beginPath(); ctx.ellipse(cx, FLOOR_ROW * TILE, 14, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    const [an, k, fr, nf] = enemyAnim(e);
    const warn = (e.st === "windup" || e.st === "aim") && Math.floor(game.time * 14) % 2 === 0;
    const spr = getSprite("e", e.type, an, k, fr, nf, e.flash > 0 || warn);
    const spawnA = e.spawnT > 0 ? 0.35 + 0.5 * (1 - e.spawnT / 0.55) : 1;
    drawSprite(spr, cx, feet + hov, e.face, sc, spawnA);
    if (e.guarding) {
      ctx.strokeStyle = "rgba(180,210,255,0.5)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx + e.face * 12, e.y + e.h * 0.5, 18, e.face > 0 ? -1 : Math.PI - 1, e.face > 0 ? 1 : Math.PI + 1); ctx.stroke();
    }
    if (e.st === "windup" || e.st === "aim") {
      ctx.fillStyle = "#ff4a3a"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("!", cx, e.y - 8 - Math.sin(game.time * 20) * 2);
      if (e.def.ai === "ranged") { ctx.strokeStyle = "rgba(255,80,60,0.35)"; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(cx, e.y + 14); ctx.lineTo(cx + e.face * 130, e.y + 6); ctx.stroke(); ctx.setLineDash([]); }
      if (e.atkName === "slam") { ctx.fillStyle = "rgba(255,60,40,0.22)"; ctx.fillRect(cx - 100, FLOOR_ROW * TILE - 4, 200, 4); }
      // a low sweep is announced by a red strip at leg height (jump or roll it; ducking does not help)
      if (e.low && e.st === "windup" && e.def.ai !== "caster" && e.atkName !== "slam" && e.atkName !== "volley" && e.atkName !== "orbs") {
        const reach = e.atkName === "charge" ? e.def.reach * 0.7 : e.def.reach;
        const x0 = e.face > 0 ? cx : cx - reach;
        ctx.fillStyle = "rgba(255,70,50,0.28)"; ctx.fillRect(x0, feet - e.h * 0.5, reach, e.h * 0.5);
        ctx.strokeStyle = "rgba(255,120,90,0.7)"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeRect(x0 + 0.5, feet - e.h * 0.5, reach - 1, e.h * 0.5); ctx.setLineDash([]);
      }
    }
    if (e.burn > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(art.glow, cx - 24, e.y - 4, 48, 48); ctx.restore(); }
    if (e.hp < e.maxHp && !e.def.boss) {
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(cx - 14, e.y - 14, 28, 4);
      ctx.fillStyle = "#e05050"; ctx.fillRect(cx - 13, e.y - 13, 26 * Math.max(0, e.hp / e.maxHp), 2);
    }
  }

  // players
  for (const p of game.players) {
    const cx = p.x + p.w / 2, feet = p.y + p.h;
    if (p.dead) {
      drawShadow(cx, feet, 20);
      drawSprite(getSprite("p", p.orderId, "hurt", 0, 0, 1, false), cx, feet, p.face, 1, 0.5, p.face * 1.4);
      continue;
    }
    drawShadow(cx, feet, p.w);
    const [an, k, fr, nf] = playerAnim(p);
    const flash = p.invuln > 0 && p.state !== "dodge" && Math.floor(game.time * 18) % 2 === 0;
    const spr = getSprite("p", p.orderId, an, k, fr, nf, false);
    const rot = p.state === "dodge" ? p.face * (1 - p.dodgeT / 0.3) * Math.PI * 2 : 0;
    if (rot) { ctx.save(); ctx.translate(0, -20); drawSprite(spr, cx, feet, p.face, 1, 1, rot); ctx.restore(); }
    else drawSprite(spr, cx, feet, p.face, 1, flash ? 0.55 : 1);
    if (p.riposteT > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(game.time * 14); ctx.drawImage(art.glow, cx - 34, p.y - 8, 68, 68); ctx.restore(); }
    if (p.charge > 0.2) {
      ctx.fillStyle = "rgba(255,230,140," + Math.min(1, p.charge / 0.55) + ")";
      ctx.fillRect(cx - 12, p.y - 10, 24 * Math.min(1, p.charge / 0.55), 3);
      if (p.charge >= 0.55) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(art.glow, cx - 30, p.y - 4, 60, 60); ctx.restore(); }
    }
    if (p.state === "attack" && p.swing && p.swing.t >= p.swing.wind && p.swing.t < p.swing.wind + p.swing.act) {
      // arc of the blade with a specular glint
      const reach = p.order.reach + (p.swing.k === 2 ? 8 : 0);
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      const u = (p.swing.t - p.swing.wind) / p.swing.act;
      ctx.strokeStyle = "rgba(255,255,255," + (0.55 - u * 0.35) + ")"; ctx.lineWidth = 3;
      ctx.beginPath();
      const a0 = p.swing.k === 1 ? 0.9 : -1.2, a1 = p.swing.k === 1 ? -0.9 : 1.1;
      const ox = cx + p.face * 4, oy = p.y + (p.crouch ? 10 : 18);
      ctx.arc(ox, oy, reach * 0.8, p.face > 0 ? a0 : Math.PI - a0, p.face > 0 ? a1 : Math.PI - a1, p.face > 0 ? a1 < a0 : a1 > a0);
      ctx.stroke();
      ctx.drawImage(art.glow, cx + p.face * reach * 0.8 - 14, p.y + 18 - 14, 28, 28);
      ctx.restore();
    }
    if (p.state === "parry" && p.parryT < parryWindow(p)) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.8;
      ctx.drawImage(art.glow, cx + p.face * 14 - 20, p.y + 8, 40, 40);
      ctx.restore();
    }
    if (p.absorb > 0) { ctx.strokeStyle = "rgba(160,210,255,0.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, p.y + 22, 28, 0, Math.PI * 2); ctx.stroke(); }
    // player tag
    if (game.numPlayers > 1) {
      ctx.fillStyle = p.idx === 0 ? "#6fb1ff" : "#ff8a5c"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("J" + (p.idx + 1), cx, p.y - 14);
    }
  }
  drawBridges();
  for (const pr of game.projectiles) drawProjectile(pr);

  // particles
  for (const q of game.particles) {
    const a = Math.max(0, q.life / q.max);
    if (q.k === "spark" || q.k === "ember") {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = q.color; ctx.globalAlpha = a;
      ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      ctx.restore();
    } else if (q.k === "dust") {
      ctx.fillStyle = q.color + (a * 0.4).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (2 - a), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = q.color; ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.fillRect(q.x, q.y, q.size, q.size); ctx.globalAlpha = 1;
    }
  }
  ctx.textAlign = "center";
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.min(1, f.t * 2);
    ctx.font = "bold 14px sans-serif";
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.7)"; ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
}

function drawLights() {
  const th = art.th;
  const open = !art.interior;
  const amb = open ? 0.18 : th.name === "cistern" ? 0.55 : th.name === "keep" ? 0.52 : 0.46;
  const lc = art.light.getContext("2d");
  lc.globalCompositeOperation = "source-over";
  lc.clearRect(0, 0, VIEW_W / 2, VIEW_H / 2);
  lc.fillStyle = "rgba(4,4,14," + amb + ")";
  lc.fillRect(0, 0, VIEW_W / 2, VIEW_H / 2);
  lc.globalCompositeOperation = "destination-out";
  const camx = game.cam.x;
  const holeAt = (x, y, r, a) => { lc.globalAlpha = a; lc.drawImage(art.hole, (x - camx - r) / 2, (y - r) / 2, r, r); };
  for (const t of game.torches) {
    const fl = 0.85 + 0.15 * Math.sin(game.time * 11 + t.ph) + 0.08 * Math.sin(game.time * 23 + t.ph * 2);
    holeAt(t.x, t.y, 150 * fl, 1);
  }
  for (const tr of game.traps) if (tr.type === "brasero") holeAt(tr.x, tr.y - 30, tr.on ? 150 : 90, 1);
  for (const p of game.players) if (!p.dead) holeAt(p.x + p.w / 2, p.y + 20, 82, 0.8);
  for (const pr of game.projectiles) if (pr.kind === "orb" || pr.fire) holeAt(pr.x, pr.y, 60, 0.8);
  lc.globalAlpha = 1;
  lc.globalCompositeOperation = "source-over";
  ctx.drawImage(art.light, 0, 0, VIEW_W, VIEW_H);
  // warm additive glows
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const t of game.torches) {
    const fl = 0.8 + 0.2 * Math.sin(game.time * 11 + t.ph) + 0.1 * Math.sin(game.time * 23 + t.ph * 2);
    const sx = t.x - camx;
    if (sx < -120 || sx > VIEW_W + 120) continue;
    ctx.globalAlpha = 0.5 * fl;
    ctx.drawImage(art.glow, sx - 80, t.y - 70, 160, 160);
  }
  for (const tr of game.traps) if (tr.type === "brasero") {
    const sx = tr.x - camx; ctx.globalAlpha = tr.on ? 0.7 : 0.25;
    ctx.drawImage(art.glow, sx - 70, tr.y - 100, 140, 140);
  }
  ctx.restore();
}

function drawTorchFlames() {
  const camx = game.cam.x;
  for (const t of game.torches) {
    const sx = t.x;
    if (sx - camx < -20 || sx - camx > VIEW_W + 20) continue;
    const f = game.time * 12 + t.ph;
    ctx.fillStyle = "#ff8a2a";
    ctx.beginPath(); ctx.moveTo(sx - 5, t.y + 6); ctx.quadraticCurveTo(sx - 7, t.y - 6, sx + Math.sin(f) * 2, t.y - 14 - Math.sin(f * 1.7) * 2); ctx.quadraticCurveTo(sx + 7, t.y - 6, sx + 5, t.y + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath(); ctx.moveTo(sx - 2.5, t.y + 5); ctx.quadraticCurveTo(sx - 3, t.y - 2, sx, t.y - 8); ctx.quadraticCurveTo(sx + 3, t.y - 2, sx + 2.5, t.y + 5); ctx.closePath(); ctx.fill();
  }
}

function drawHud() {
  ctx.textAlign = "left";
  const panels = game.players;
  panels.forEach((p, i) => {
    const x = i === 0 ? 14 : VIEW_W - 14 - 190;
    const y = 12;
    ctx.fillStyle = "rgba(8,10,24,0.72)"; ctx.strokeStyle = i === 0 ? "#6fb1ff" : "#ff8a5c"; ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, 190, 60, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#f4ebd9"; ctx.font = "bold 12px sans-serif";
    ctx.fillText("J" + (i + 1) + " : " + p.order.name, x + 8, y + 15);
    // hp bar
    const hpw = 174;
    ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x + 8, y + 21, hpw, 9);
    ctx.fillStyle = p.hp / p.maxHp > 0.3 ? "#c0392b" : "#ff5a3a";
    ctx.fillRect(x + 9, y + 22, (hpw - 2) * Math.max(0, p.hp / p.maxHp), 7);
    ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(x + 9, y + 22, (hpw - 2) * Math.max(0, p.hp / p.maxHp), 2);
    // quiver
    for (let q = 0; q < p.quiverMax; q++) {
      ctx.fillStyle = q < p.quiver ? "#e6ecf5" : "rgba(255,255,255,0.18)";
      ctx.fillRect(x + 9 + q * 8, y + 35, 3, 12);
      ctx.fillStyle = q < p.quiver ? "#c0392b" : "rgba(255,255,255,0.1)";
      ctx.fillRect(x + 9 + q * 8, y + 45, 3, 2);
    }
    // ready dots
    ctx.fillStyle = p.dodgeCd <= 0 ? "#9be08a" : "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.arc(x + 118, y + 41, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.parryCd <= 0 ? "#6fb1ff" : "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.arc(x + 146, y + 41, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(244,235,217,0.8)"; ctx.font = "10px sans-serif";
    ctx.fillText("esq.", x + 108, y + 55); ctx.fillText("par.", x + 136, y + 55);
    if (game.mode !== "duel") { ctx.fillStyle = "#9be08a"; ctx.fillRect(x + 160, y + 36, 3, 11); ctx.fillRect(x + 156, y + 40, 11, 3); ctx.font = "bold 12px sans-serif"; ctx.fillText(String(game.rations), x + 170, y + 46); }
    if (p.dead) { ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x, y, 190, 60); ctx.fillStyle = "#ff9a9a"; ctx.font = "bold 12px sans-serif"; ctx.fillText(p.respawnT > 0 ? "Tombé : retour dans " + Math.ceil(p.respawnT) + " s" : "Tombé", x + 10, y + 34); }
  });
  // centre: stage, lives, deniers
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(8,10,24,0.65)";
  roundRect(ctx, VIEW_W / 2 - 150, 10, 300, 40, 6); ctx.fill();
  ctx.fillStyle = "#e8c870"; ctx.font = "bold 13px Georgia, serif";
  let title = game.level ? game.level.name : "";
  if (game.mode === "campaign") title = "Étape " + game.step + " sur 8 : " + title;
  if (game.mode === "survival") title = "Survie : vague " + game.survival.wave + "   Score " + game.survival.score;
  if (game.mode === "duel") title = "Duel : " + game.duel.wins[0] + " à " + game.duel.wins[1] + "  (manche " + game.duel.round + ")";
  ctx.fillText(title, VIEW_W / 2, 27);
  ctx.fillStyle = "#f4ebd9"; ctx.font = "11px sans-serif";
  const bits = [];
  if (game.mode !== "duel") bits.push("Vies : " + game.lives, "Deniers : " + saveData.deniers);
  if (game.mode === "campaign") bits.push(game.gateOpen ? "Herse levée" : "Ennemis : " + liveEnemyCount());
  ctx.fillText(bits.join("   "), VIEW_W / 2, 43);
  // boss bar
  const boss = game.enemies.find((e) => e.def.boss && !e.dead);
  if (boss) {
    const w = 360, x = VIEW_W / 2 - w / 2, y = VIEW_H - 34;
    ctx.fillStyle = "rgba(0,0,0,0.65)"; ctx.fillRect(x - 3, y - 3, w + 6, 18);
    ctx.fillStyle = "#7a1830"; ctx.fillRect(x, y, w * Math.max(0, boss.hp / boss.maxHp), 12);
    ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillRect(x, y, w * Math.max(0, boss.hp / boss.maxHp), 3);
    ctx.strokeStyle = "#e8c870"; ctx.lineWidth = 1.5; ctx.strokeRect(x - 2.5, y - 2.5, w + 5, 17);
    ctx.fillStyle = "#f4ebd9"; ctx.font = "bold 12px Georgia, serif"; ctx.fillText(boss.def.name, VIEW_W / 2, y - 7);
  }
  // banner
  if (game.banner.t > 0) {
    const t = game.banner.t, m = game.banner.max || 2.4;
    const a = Math.min(1, t * 2, (m - t) * 4);
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = "rgba(6,8,20,0.6)"; ctx.fillRect(0, 150, VIEW_W, 82);
    ctx.fillStyle = "#ffe9a0"; ctx.font = "bold 34px Georgia, serif";
    ctx.fillText(game.banner.text, VIEW_W / 2, 195);
    ctx.fillStyle = "#cfd6e2"; ctx.font = "15px sans-serif";
    ctx.fillText(game.banner.sub || "", VIEW_W / 2, 220);
    ctx.globalAlpha = 1;
  }
  // exit arrow when the gate is open
  if (game.gateOpen && game.mode === "campaign" && Math.floor(game.time * 2) % 2 === 0) {
    ctx.fillStyle = "#ffe9a0"; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "right";
    ctx.fillText("➤", VIEW_W - 20, VIEW_H / 2);
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

function renderGame() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!art.sky || !game.level) { ctx.fillStyle = "#070a18"; ctx.fillRect(0, 0, VIEW_W, VIEW_H); return; }
  warmStep(2.5);
  const camx = Math.round(game.cam.x);
  const sh = game.shake > 0 ? game.shake : 0;
  const sx = sh ? (Math.random() - 0.5) * sh : 0, sy = sh ? (Math.random() - 0.5) * sh : 0;
  // parallax: sky fixed, far 0.1, mid 0.4
  ctx.drawImage(art.sky, 0, 0);
  const fx = -((camx * 0.1) % 1024);
  ctx.drawImage(art.far, fx, 40 + sy * 0.2);
  ctx.drawImage(art.far, fx + 1024, 40 + sy * 0.2);
  const mx = -((camx * 0.4) % 512);
  for (let x = mx; x < VIEW_W; x += 512) ctx.drawImage(art.mid, Math.round(x + sx * 0.4), sy * 0.4);
  // action plane
  ctx.save();
  ctx.translate(-camx + sx, sy);
  ctx.drawImage(art.world, 0, 0);
  drawTorchFlames();
  drawEntities();
  ctx.restore();
  drawLights();
  // foreground with depth blur, parallax 1.3
  const gx = -((camx * 1.3) % 960);
  ctx.globalAlpha = 0.8;
  ctx.drawImage(art.front, Math.round(gx + sx * 1.5), sy * 1.2);
  ctx.drawImage(art.front, Math.round(gx + 960 + sx * 1.5), sy * 1.2);
  ctx.globalAlpha = 1;
  // coloured mist
  ctx.fillStyle = art.th.fog; ctx.fillRect(0, 300, VIEW_W, VIEW_H - 300);
  ctx.drawImage(art.vignette, 0, 0);
  if (game.state === "playing" || game.state === "paused" || game.state === "between" || game.state === "over") drawHud();
}
