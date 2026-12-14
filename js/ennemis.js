"use strict";

/* =========================================================================
   ENEMIES: AI, bosses, waves
   ========================================================================= */
function liveEnemyCount() { return game.enemies.filter((e) => !e.dead).length; }

function spawnEnemy(type, x, y, quiet) {
  const d = ENEMIES[type];
  const df = dcfg();
  const scale = df.enemyHp * (d.boss && game.numPlayers > 1 ? 1.5 : 1) * (game.mode === "survival" ? 1 + Math.min(0.9, game.survival.wave * 0.04) : 1);
  const hp = Math.max(1, Math.ceil(d.hp * scale));
  const e = {
    id: ++game.uid, type, def: d, x, y, w: d.w, h: d.h, vx: 0, vy: 0, face: -1, onGround: false,
    hp, maxHp: hp, st: "move", t: 0, tw: 0.5, cd: rr(0.5, 1.4), hitDone: false, stun: 0, flash: 0, guarding: false,
    dead: false, deadT: 0, anim: 0, stuckT: 0, lastX: x, jumpCd: 0, dropT: 0, spawnT: quiet ? 0 : 0.55, burn: 0, burnTick: 0,
    atkName: "", phase: 1, summonCd: rr(6, 10), guardHits: 0, dmg: d.dmg * df.enemyDmg, tele: df.tele, vyAir: 0, hover: rr(0, 6)
  };
  game.enemies.push(e);
  if (!quiet) {
    dust(x + d.w / 2, y + d.h, 8);
    spark(x + d.w / 2, y + d.h / 2, 10, "#e8d8ff");
  }
  return e;
}

function pickSpawn() {
  const pts = game.level.spawns;
  const alive = alivePlayers();
  const scored = pts.map((p) => {
    const px = p[0] * TILE;
    let dmin = 1e9;
    alive.forEach((q) => { dmin = Math.min(dmin, Math.abs(q.x - px) + Math.abs(q.y - (p[1] * TILE)) * 0.6); });
    return { p, d: dmin + rnd() * 80 };
  }).sort((a, b) => b.d - a.d);
  return scored[Math.floor(rnd() * Math.min(2, scored.length))].p;
}

function placeEnemy(type) {
  const d = ENEMIES[type];
  const sp = pickSpawn();
  const x = sp[0] * TILE + (TILE - d.w) / 2;
  const y = d.flying ? Math.max(40, sp[1] * TILE - 130 - d.h) : sp[1] * TILE - d.h;
  return spawnEnemy(type, x, y);
}

function queueWave(list) {
  const np = game.numPlayers;
  list.forEach(([type, n]) => {
    const boss = ENEMIES[type].boss;
    let count = n;
    if (!boss && np > 1) count = Math.ceil(n * 1.4);
    for (let i = 0; i < count; i++) game.spawnQueue.push({ type, t: 0.5 });
  });
  // shuffle regular enemies, keep bosses first
  game.spawnQueue.sort((a, b) => (ENEMIES[b.type].boss ? 1 : 0) - (ENEMIES[a.type].boss ? 1 : 0) || rnd() - 0.5);
}

function updateWaves(dt) {
  if (game.mode === "duel") return;
  const cap = dcfg().cap + (game.numPlayers > 1 ? 2 : 0);
  if (game.spawnQueue.length) {
    const q = game.spawnQueue[0];
    q.t -= dt;
    if (q.t <= 0 && liveEnemyCount() < cap) {
      placeEnemy(q.type);
      if (ENEMIES[q.type].boss) { sound.sfxBossRoar(); shake(8); banner(ENEMIES[q.type].name, game.level.latin, 2.6); }
      game.spawnQueue.shift();
      if (game.spawnQueue.length) game.spawnQueue[0].t = 0.55;
    }
    return;
  }
  const alive = liveEnemyCount();
  if (game.mode === "survival") {
    if (alive <= (game.survival.wave >= 4 ? 1 : 0)) {
      game.waveDelay -= dt;
      if (game.waveDelay <= 0) { nextSurvivalWave(); game.waveDelay = 2; }
    }
    return;
  }
  const waves = game.level.waves;
  if (game.waveIdx < waves.length) {
    if (game.waveIdx === 0 || alive <= 1) {
      game.waveDelay -= dt;
      if (game.waveDelay <= 0) {
        queueWave(waves[game.waveIdx]);
        game.waveIdx++;
        game.waveDelay = 1.4;
        const last = game.waveIdx === waves.length;
        banner(last && (ENEMIES[waves[game.waveIdx - 1][0][0]].boss) ? "Combat décisif" : "Vague " + game.waveIdx + " sur " + waves.length, game.level.name, 2.0);
        sound.sfxWave();
      }
    }
  } else if (alive === 0 && !game.gateOpen && game.mode === "campaign") {
    game.gateOpen = true;
    banner("La herse se lève", "Courez vers l'est", 3);
    sound.sfxGate();
    shake(5);
    debris((game.W - 4) * TILE + 16, 7 * TILE, 14, "#6a625a");
  }
}

function nextSurvivalWave() {
  const s = game.survival;
  s.wave++;
  const n = s.wave;
  const np = game.numPlayers;
  const list = [];
  const total = Math.min(10, 2 + Math.floor(n * 0.8)) + (np > 1 ? 2 : 0);
  const pool = ["pillard"];
  if (n >= 2) pool.push("mercenarius");
  if (n >= 3) pool.push("archer", "furieux");
  if (n >= 4) pool.push("sophiste");
  const counts = {};
  for (let i = 0; i < total; i++) { const t = pool[Math.floor(rnd() * pool.length)]; counts[t] = (counts[t] || 0) + 1; }
  Object.keys(counts).forEach((t) => list.push([t, counts[t]]));
  if (n % 5 === 0) list.push([n % 10 === 0 ? "grand_sophiste" : "capitaine", 1]);
  list.forEach(([type, c]) => { for (let i = 0; i < c; i++) game.spawnQueue.push({ type, t: 0.5 }); });
  game.spawnQueue.sort((a, b) => (ENEMIES[b.type].boss ? 1 : 0) - (ENEMIES[a.type].boss ? 1 : 0) || rnd() - 0.5);
  s.score += 25 * n;
  banner("Vague " + n, "Score " + s.score, 2);
  sound.sfxWave();
}

/* ---------------------------------------------------------------- hurt / kill */
function staggerEnemy(e, t, dirx) {
  if (e.dead) return;
  if (e.def.boss) t *= e.def.mini ? 0.45 : 0.3;
  e.stun = Math.max(e.stun, t);
  e.st = "move"; e.t = 0; e.atkName = ""; e.hitDone = true;
  e.cd = 0.5;
  e.vx = dirx * 170;
  e.vy = e.def.flying ? 0 : -140;
  e.flash = 0.2;
}

function hurtEnemy(e, dmg, src) {
  if (e.dead) return "miss";
  const ecx = e.x + e.w / 2;
  const fromDir = src.x >= ecx ? 1 : -1;
  if (e.guarding && !src.pierce && fromDir === e.face) {
    e.guardHits++;
    spark(ecx + fromDir * 14, e.y + 22, 9, "#dfe6f3");
    sound.sfxBlock();
    e.vx = -fromDir * 40;
    return "blocked";
  }
  if (e.guarding && src.breakGuard && fromDir === e.face) {
    staggerEnemy(e, 1.3, -fromDir);
    floater(ecx, e.y - 8, "Garde brisée", "#ffd166");
    spark(ecx + fromDir * 14, e.y + 22, 14, "#ffd166");
  }
  e.hp -= dmg;
  e.flash = 0.12;
  const shown = Math.round(dmg * 10) / 10;
  if (!src.silent) {
    floater(ecx, e.y - 4, String(shown), src.crit ? "#ffd166" : "#ffffff");
    spark(ecx, e.y + e.h / 2, src.crit ? 12 : 6, "#ffd8a8");
    sound.sfxHitEnemy(src.type === "sword");
  }
  if (src.fire) e.burn = 2.4;
  if (!e.def.boss) {
    e.vx = -fromDir * (src.kb || 150);
    if (!e.def.flying) e.vy = Math.min(e.vy, -110);
    if (e.st === "windup" || e.st === "aim") { e.st = "recover"; e.t = 0.35; e.hitDone = true; }
  } else {
    e.vx -= fromDir * (src.kb || 0) * 0.08;
  }
  if (e.hp <= 0) { killEnemy(e, src); return "dead"; }
  return "hit";
}

function killEnemy(e, src, silent) {
  if (e.dead) return;
  e.dead = true;
  e.deadT = 0;
  e.st = "dead";
  const ecx = e.x + e.w / 2;
  if (!silent) {
    const d = e.def;
    const coins = Math.round(rr(d.coins[0], d.coins[1]));
    dropCoins(ecx, e.y + e.h / 2, coins, d.boss ? 220 : 110);
    const r = rnd();
    if (r < d.drop * 0.45) game.pickups.push({ type: "heart", x: ecx, y: e.y + 10, vx: rr(-50, 50), vy: -260, t: 0, life: 30 });
    else if (r < d.drop) game.pickups.push({ type: "arrow", x: ecx, y: e.y + 10, vx: rr(-50, 50), vy: -240, t: 0, life: 30 });
    if (rnd() < 0.03 && game.rations < RATION_MAX) game.pickups.push({ type: "ration", x: ecx, y: e.y + 10, vx: 0, vy: -260, t: 0, life: 30 });
    spark(ecx, e.y + e.h / 2, d.boss ? 36 : 14, "#ffd8a8");
    debris(ecx, e.y + e.h / 2, d.boss ? 18 : 8, d.armor);
    sound.sfxEnemyDie(!!d.boss);
    game.stageKills++;
    if (src && src.owner) { src.owner.kills++; src.owner.score += d.boss ? 100 : 10; }
    if (game.mode === "survival") game.survival.score += d.boss ? 150 : 12 + game.survival.wave;
    window.Salle.add("kills");
    if (d.boss) {
      hitstop(14); shake(12);
      floater(ecx, e.y - 20, d.mini ? "Mini-boss vaincu" : "Victoire !", "#ffd166");
      game.spawnQueue = [];
      if (d.boss === "usurpateur" || d.boss === "sophiste") game.enemies.forEach((o) => { if (o !== e && !o.dead && !o.def.boss) killEnemy(o, null, true); });
    }
  } else {
    spark(ecx, e.y + e.h / 2, 8, "#c9a6ff");
  }
}

/* ---------------------------------------------------------------- helpers */
function nearestPlayer(e) {
  let best = null, bd = 1e9;
  const ecx = e.x + e.w / 2;
  for (const p of game.players) {
    if (p.dead) continue;
    const d = Math.abs(p.x + p.w / 2 - ecx) + Math.abs(p.y - e.y) * 0.6;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function groundAhead(e, dir) {
  const px = e.x + e.w / 2 + dir * (e.w / 2 + 10);
  const c = Math.floor(px / TILE);
  const r0 = Math.floor((e.y + e.h + 2) / TILE);
  for (let r = r0; r <= r0 + 1; r++) {
    const ch = tileAt(c, r);
    if (isSolid(ch) || isOneWay(ch)) return true;
  }
  return false;
}

function walkToward(e, t, dt, mul) {
  const ecx = e.x + e.w / 2;
  const tcx = t.x + t.w / 2;
  const dx = tcx - ecx;
  const dir = sign(dx);
  const sp = e.def.speed * (mul || 1);
  e.face = dir || e.face;
  if (Math.abs(dx) < 8) { e.vx *= 0.8; } else e.vx = dir * sp;
  e.jumpCd -= dt;
  if (e.onGround) {
    const tf = t.y + t.h, ef = e.y + e.h;
    if (!groundAhead(e, dir) && tf <= ef + 40 && Math.abs(dx) > 8) { e.vx = 0; }
    if (e.hitWall === dir && e.jumpCd <= 0) { e.vy = -640; e.jumpCd = 0.8; }
    else if (tf < ef - 44 && Math.abs(dx) < 170 && e.jumpCd <= 0) { e.vy = -640; e.jumpCd = 1.0; }
    else if (tf > ef + 56 && Math.abs(dx) < 150 && standingOneWay(e)) { e.dropT = 0.25; }
    else if (!groundAhead(e, dir) && tf > ef + 56) { e.vx = dir * sp; } // walk off a ledge to follow
  }
}

/* A blow is "high" (the whole body of the enemy: a crouched player ducks under it) or "low" (e.low: the lower half
   only, a sweep at the legs that a crouched player still takes; it is avoided by jumping, rolling or parrying). */
function meleeStrike(e, reach, dmg, kb, extra) {
  const ecx = e.x + e.w / 2;
  const low = !!e.low;
  const box = { x: e.face > 0 ? ecx : ecx - reach, y: low ? e.y + e.h * 0.5 : e.y, w: reach, h: low ? e.h * 0.5 : e.h };
  let hit = false;
  for (const p of game.players) {
    if (p.dead || !overlap(box, p)) continue;
    if (!low && p.crouch) {
      if (!e.duckShown) { e.duckShown = true; floater(p.x + p.w / 2, p.y - 8, "Esquive", "#bfe3ff"); }
      continue;
    }
    const r = tryHitPlayer(p, e, dmg, Object.assign({ kb: kb || 230 }, extra || {}));
    if (r === "parry") { hit = true; }
    else if (r !== "miss") hit = true;
  }
  if (hit) e.hitDone = true;
  return hit;
}

function aimShot(sx, sy, tx, ty, speed, g) {
  const dx = tx - sx;
  const d = Math.max(20, Math.abs(dx));
  const up = -(ty - sy);
  const v2 = speed * speed;
  const disc = v2 * v2 - g * (g * d * d + 2 * up * v2);
  let th = 0.7;
  if (disc >= 0) th = Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  th = clamp(th, -0.4, 1.1);
  return { vx: sign(dx) * Math.cos(th) * speed, vy: -Math.sin(th) * speed };
}

function enemyShoot(e, kind, t, opts) {
  opts = opts || {};
  const ecx = e.x + e.w / 2, ey = e.y + e.h * 0.4;
  // arrows: aimed at the head of a standing target ("high": a crouched player lets them fly over), at the middle
  // of a crouched one (a low shot, which a standing player takes in the legs: jump it)
  const duck = !!t.crouch;
  const tx = t.x + t.w / 2 + (opts.spread || 0), ty = kind === "arrow" ? t.y + t.h * (duck ? 0.5 : 0.15) : t.y + t.h * 0.45;
  if (kind === "arrow") {
    const v = aimShot(ecx, ey, tx, ty, 520, 520);
    const err = rr(-0.02, 0.02);
    const sp = Math.hypot(v.vx, v.vy);
    const ang = Math.atan2(v.vy, v.vx) + err + (opts.ang || 0);
    game.projectiles.push({ kind: "arrow", owner: "e", x: ecx, y: ey, px: ecx, py: ey, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 520, dmg: e.dmg, life: 3, ang, high: !duck });
    sound.sfxBow(false, true);
  } else {
    const ang = Math.atan2(ty - ey, tx - ecx) + (opts.ang || 0);
    game.projectiles.push({ kind: "orb", owner: "e", x: ecx, y: ey, px: ecx, py: ey, vx: Math.cos(ang) * 205, vy: Math.sin(ang) * 205, g: 0, dmg: e.dmg, life: 4.5, ang });
    sound.sfxOrb();
  }
}

function shockwave(e, dmgMul) {
  const ecx = e.x + e.w / 2, y = e.y + e.h - 14;
  [-1, 1].forEach((dir) => {
    game.projectiles.push({ kind: "wave", owner: "e", x: ecx + dir * 24, y, px: ecx, py: y, vx: dir * 260, vy: 0, g: 0, dmg: e.dmg * (dmgMul || 1), life: 1.6 });
  });
  breakBridgesNear(e.x - 44, e.w + 88);
  shake(8);
  debris(ecx, e.y + e.h, 12, "#8a7a62");
  sound.sfxSlam();
}

/* ---------------------------------------------------------------- AI */
function updateEnemies(dt) {
  for (const e of game.enemies) {
    if (e.dead) { e.deadT += dt; e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt); e.vx *= 0.9; if (!e.def.flying) moveBody(e, dt, false); continue; }
    e.anim += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.burn > 0) {
      e.burn -= dt; e.burnTick -= dt;
      if (rnd() < 0.3) embers(e.x + e.w / 2, e.y + 6, 1);
      if (e.burnTick <= 0) { e.burnTick = 0.5; hurtEnemy(e, 0.5, { x: e.x + e.w / 2, pierce: true, silent: true, kb: 0, owner: null, type: "fire" }); if (e.dead) continue; }
    }
    if (e.spawnT > 0) { e.spawnT -= dt; e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt); moveBody(e, dt, false); continue; }
    e.dropT = Math.max(0, e.dropT - dt);
    if (e.stun > 0) {
      e.stun -= dt;
      e.vx *= 0.88;
      if (e.def.flying) { e.vy *= 0.9; } else e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
      moveBody(e, dt, e.def.flying || e.dropT > 0);
      continue;
    }
    const t = nearestPlayer(e);
    if (!t) { e.vx *= 0.85; if (!e.def.flying) e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt); moveBody(e, dt, e.def.flying); continue; }
    const ai = e.def.ai;
    if (ai === "melee" || ai === "guard") aiMelee(e, t, dt);
    else if (ai === "ranged") aiRanged(e, t, dt);
    else if (ai === "caster") aiCaster(e, t, dt);
    else aiBoss(e, t, dt);

    if (!e.def.flying) e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
    moveBody(e, dt, e.def.flying || e.dropT > 0);

    // fell into a pit: back to a spawn point
    if (e.y > ROWS * TILE + 30) {
      const sp = pickSpawn();
      e.x = sp[0] * TILE; e.y = sp[1] * TILE - e.h - 4; e.vx = 0; e.vy = 0;
      dust(e.x + e.w / 2, e.y + e.h, 6);
    }
    // anti-stuck: no progress for a long time and nobody close
    if (!e.def.boss && !e.def.flying) {
      if (Math.abs(e.x - e.lastX) > 24 || e.st !== "move") { e.lastX = e.x; e.stuckT = 0; }
      else {
        e.stuckT += dt;
        if (e.stuckT > 9) {
          const near = Math.abs(t.x - e.x) < 90 && Math.abs(t.y - e.y) < 60;
          if (!near) { const sp = pickSpawn(); e.x = sp[0] * TILE; e.y = sp[1] * TILE - e.h - 4; e.vx = 0; e.vy = 0; dust(e.x + e.w / 2, e.y + e.h, 6); }
          e.stuckT = 0; e.lastX = e.x;
        }
      }
    }
  }
  // gentle separation
  const list = game.enemies.filter((e) => !e.dead && !e.def.flying);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (Math.abs(a.y - b.y) < 30 && Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 2) {
      const s = a.x < b.x ? -1 : 1;
      a.x += s * 40 * dt; b.x -= s * 40 * dt;
    }
  }
  game.enemies = game.enemies.filter((e) => !(e.dead && e.deadT > 0.6));
}

function aiMelee(e, t, dt) {
  const d = e.def;
  const ecx = e.x + e.w / 2, tcx = t.x + t.w / 2;
  const dx = tcx - ecx;
  const dist = Math.abs(dx);
  const dy = Math.abs((t.y + t.h) - (e.y + e.h));
  e.guarding = false;
  switch (e.st) {
    case "move":
      e.cd -= dt;
      e.face = dx >= 0 ? 1 : -1;
      if (dist > d.reach * 0.75 || dy > 50) walkToward(e, t, dt);
      else e.vx *= 0.8;
      if (d.guard && dist < 260 && dy < 80) e.guarding = true;
      if (dist <= d.reach + 12 && dy < 46 && e.cd <= 0) {
        e.st = "windup"; e.tw = d.windup * e.tele; e.t = e.tw; e.guarding = false;
        // a low sweep when the knife is a low one, or when the target ducks (it answers the crouch)
        e.low = !!d.lowBlow || (t.crouch && rnd() < 0.65);
        e.duckShown = false;
        sound.sfxTelegraph();
      }
      break;
    case "windup":
      e.vx = -e.face * 18;
      e.t -= dt;
      if (e.t <= 0) { e.st = "strike"; e.t = d.active; e.hitDone = false; e.vx = e.face * (e.type === "furieux" ? 160 : 110); sound.sfxSwing(1, false, true); }
      break;
    case "strike":
      e.t -= dt;
      if (!e.hitDone) meleeStrike(e, d.reach, e.dmg, 230);
      if (e.t <= 0) { e.st = "recover"; e.t = d.recover; }
      break;
    case "recover":
      e.vx *= 0.8;
      e.t -= dt;
      if (e.t <= 0) { e.st = "move"; e.cd = rr(0.2, 0.8); }
      break;
    default: e.st = "move";
  }
}

function aiRanged(e, t, dt) {
  const d = e.def;
  const ecx = e.x + e.w / 2, tcx = t.x + t.w / 2;
  const dx = tcx - ecx;
  const dist = Math.abs(dx);
  const dy = Math.abs((t.y + t.h) - (e.y + e.h));
  switch (e.st) {
    case "move":
      e.cd -= dt;
      e.face = dx >= 0 ? 1 : -1;
      if (dist < 190) { e.vx = -e.face * d.speed * 1.1; if (!groundAhead(e, -e.face) || e.hitWall) e.vx = 0; }
      else if (dist > 400 || dy > 90) walkToward(e, t, dt, 0.9);
      else e.vx *= 0.8;
      if (e.cd <= 0 && dist < d.range && dy < 140) { e.st = "aim"; e.tw = d.windup * e.tele; e.t = e.tw; sound.sfxTelegraph(); }
      break;
    case "aim":
      e.vx *= 0.7;
      e.face = dx >= 0 ? 1 : -1;
      e.t -= dt;
      if (e.t <= 0) { enemyShoot(e, "arrow", t); e.st = "recover"; e.t = d.recover; }
      break;
    case "recover":
      e.vx *= 0.8;
      e.t -= dt;
      if (e.t <= 0) { e.st = "move"; e.cd = d.shootCd * rr(0.8, 1.3); }
      break;
    default: e.st = "move";
  }
}

function hoverTo(e, tx, ty, dt, sp) {
  const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2;
  const dx = tx - ecx, dy = ty - ecy;
  const dd = Math.hypot(dx, dy) || 1;
  const s = Math.min(sp, dd * 3);
  e.vx += (dx / dd * s - e.vx) * Math.min(1, dt * 4);
  e.vy += (dy / dd * s - e.vy) * Math.min(1, dt * 4);
}

function aiCaster(e, t, dt) {
  const d = e.def;
  const ecx = e.x + e.w / 2, tcx = t.x + t.w / 2;
  const dx = tcx - ecx;
  const dist = Math.abs(dx);
  e.hover += dt;
  switch (e.st) {
    case "move": {
      e.cd -= dt;
      e.face = dx >= 0 ? 1 : -1;
      const want = dist < 200 ? ecx - e.face * 80 : dist > 330 ? ecx + e.face * 80 : ecx;
      const ty = Math.max(70, t.y - 70 + Math.sin(e.hover * 1.5) * 18);
      hoverTo(e, want, ty + e.h / 2, dt, d.speed);
      if (e.cd <= 0 && dist < d.range) { e.st = "aim"; e.tw = d.windup * e.tele; e.t = e.tw; sound.sfxTelegraph(); }
      break;
    }
    case "aim":
      e.vx *= 0.85; e.vy *= 0.85;
      e.face = dx >= 0 ? 1 : -1;
      e.t -= dt;
      if (e.t <= 0) { enemyShoot(e, "orb", t); e.st = "recover"; e.t = d.recover; }
      break;
    case "recover":
      e.vx *= 0.9; e.vy *= 0.9;
      e.t -= dt;
      if (e.t <= 0) { e.st = "move"; e.cd = d.shootCd * rr(0.8, 1.2); }
      break;
    default: e.st = "move";
  }
}

/* ---- bosses: attacks are small scripts: windup (visible), act, recover ---- */
const BOSS_ATK = {
  swing: { wind: 0.7, act: 0.16, rec: 0.7 },
  slam: { wind: 0.95, act: 0.1, rec: 0.95 },
  charge: { wind: 0.62, act: 0.5, rec: 0.85 },
  volley: { wind: 0.85, act: 0.1, rec: 0.7 },
  orbs: { wind: 0.9, act: 0.1, rec: 0.75 },
  summon: { wind: 1.0, act: 0.1, rec: 0.9 },
  leap: { wind: 0.75, act: 1.1, rec: 0.8 },
  blink: { wind: 0.5, act: 0.1, rec: 0.4 }
};

function bossPick(e, dist, hpr) {
  const kind = e.def.boss;
  const adds = game.enemies.filter((o) => !o.dead && !o.def.boss).length;
  const r = rnd();
  if (kind === "capitaine") {
    if (dist > 260) return "charge";
    if (dist < 120) return hpr < 0.5 ? (r < 0.55 ? "slam" : "swing") : (r < 0.35 ? "slam" : "swing");
    return r < 0.5 ? "charge" : "swing";
  }
  if (kind === "sophiste") {
    if (e.summonCd <= 0 && adds < 3) return "summon";
    return r < 0.55 ? "orbs" : r < 0.8 ? "blink" : "orbs";
  }
  // usurpateur
  const ph = e.phase;
  if (ph >= 2 && e.summonCd <= 0 && adds < 3) return "summon";
  if (ph >= 3 && dist > 150 && r < 0.4) return "leap";
  if (ph >= 2 && dist > 200 && r < 0.55) return "volley";
  if (dist > 280) return ph >= 3 ? "leap" : "charge";
  if (dist < 130) return r < 0.7 ? "swing" : (ph >= 2 ? "slam" : "swing");
  return r < 0.5 ? "charge" : "swing";
}

function aiBoss(e, t, dt) {
  const d = e.def;
  const kind = d.boss;
  const ecx = e.x + e.w / 2, tcx = t.x + t.w / 2;
  const dx = tcx - ecx;
  const dist = Math.abs(dx);
  const hpr = e.hp / e.maxHp;
  e.phase = hpr > 0.66 ? 1 : hpr > 0.33 ? 2 : 3;
  const spd = 1 + (e.phase - 1) * 0.12;
  e.summonCd -= dt;
  const flying = !!d.flying;
  if (flying) e.hover += dt;

  if (e.st === "move") {
    e.cd -= dt;
    e.face = dx >= 0 ? 1 : -1;
    if (flying) {
      const want = dist < 230 ? ecx - e.face * 90 : dist > 340 ? ecx + e.face * 90 : ecx;
      hoverTo(e, want, Math.max(80, t.y - 60 + Math.sin(e.hover * 1.4) * 22) + e.h / 2, dt, d.speed * spd);
    } else if (dist > d.reach * 0.7) walkToward(e, t, dt, spd);
    else e.vx *= 0.8;
    if (e.cd <= 0 && e.onGround !== undefined) {
      const name = bossPick(e, dist, hpr);
      e.atkName = name;
      e.st = "windup";
      e.tw = BOSS_ATK[name].wind * e.tele;
      e.t = e.tw;
      e.hitDone = false;
      // the ram and the leap are low; the swing turns low against a crouching target
      e.low = name === "charge" || name === "leap" || (name === "swing" && t.crouch && rnd() < 0.65);
      e.duckShown = false;
      sound.sfxTelegraph(true);
    }
    return;
  }
  const a = BOSS_ATK[e.atkName] || BOSS_ATK.swing;
  if (e.st === "windup") {
    e.vx *= 0.85; if (flying) e.vy *= 0.85;
    e.face = dx >= 0 ? 1 : -1;
    e.t -= dt;
    if (e.t <= 0) {
      e.st = "act"; e.t = a.act; e.hitDone = false;
      bossStart(e, t);
    }
    return;
  }
  if (e.st === "act") {
    e.t -= dt;
    bossAct(e, t, dt);
    if (e.t <= 0) { e.st = "recover"; e.t = a.rec / spd; e.vx *= 0.3; }
    return;
  }
  if (e.st === "recover") {
    e.vx *= 0.85; if (flying) e.vy *= 0.85;
    e.t -= dt;
    if (e.t <= 0) { e.st = "move"; e.cd = (kind === "usurpateur" ? 0.6 : 0.9) / spd * rr(0.7, 1.3); }
  }
}

function bossStart(e, t) {
  const kind = e.atkName;
  const ecx = e.x + e.w / 2;
  if (kind === "swing") { sound.sfxSwing(2, false, true); e.vx = e.face * 120; }
  else if (kind === "slam") { shockwave(e); }
  else if (kind === "charge") { e.vx = e.face * 400; sound.sfxSwing(2, true, true); }
  else if (kind === "volley") {
    [-0.22, 0, 0.22].forEach((a) => enemyShoot(e, "arrow", t, { ang: a }));
  } else if (kind === "orbs") {
    [-0.35, 0, 0.35].forEach((a) => enemyShoot(e, "orb", t, { ang: a }));
  } else if (kind === "summon") {
    const type = e.def.boss === "usurpateur" ? (e.phase >= 3 ? "furieux" : "pillard") : "furieux";
    for (let i = 0; i < 2; i++) { const s = placeEnemy(type); if (s) { s.cd = 0.8; } }
    sound.sfxWave();
    e.summonCd = 14;
  } else if (kind === "leap") {
    e.vy = -820;
    e.vx = clamp((t.x + t.w / 2 - ecx) * 1.1, -380, 380);
    e.leapAir = true;
    sound.sfxSwing(2, true, true);
  } else if (kind === "blink") {
    spark(ecx, e.y + e.h / 2, 24, "#e1c9ff");
    const sp = pickSpawn();
    e.x = sp[0] * TILE + 4; e.y = Math.max(60, sp[1] * TILE - 150 - e.h);
    e.vx = 0; e.vy = 0;
    spark(e.x + e.w / 2, e.y + e.h / 2, 24, "#e1c9ff");
    sound.sfxOrb();
  }
}

function bossAct(e, t, dt) {
  const kind = e.atkName;
  if (kind === "swing") {
    if (!e.hitDone) meleeStrike(e, e.def.reach, e.dmg, 280);
  } else if (kind === "charge") {
    if (!e.hitDone) meleeStrike(e, e.def.reach * 0.7, e.dmg, 300);
    e.vx = e.face * 400;
    if (e.hitWall) { e.t = Math.min(e.t, 0.05); }
    if (!e.def.flying && !groundAhead(e, e.face)) { e.t = Math.min(e.t, 0.05); }
  } else if (kind === "leap") {
    if (e.onGround && e.vy >= 0 && e.t < 1.0) { shockwave(e, 1); e.t = 0; e.vx = 0; e.leapAir = false; }
    if (!e.hitDone && !e.onGround) meleeStrike(e, 40, e.dmg, 260);
    if (e.t <= 0.02 && !e.onGround) e.t = 0.05;
  }
}
