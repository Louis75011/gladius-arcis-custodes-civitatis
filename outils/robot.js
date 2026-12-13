/* Scripted fighter used by the capture script: injected into the page, defines window.__robot(p, memo, G). */
window.__robot = function (p, memo, G) {
  const game = G.game;
  const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const decide = () => {
    const inp = Object.assign({}, G.NO_INPUT);
    const alive = game.pvp ? game.players.filter((q) => q !== p && !q.dead) : game.enemies.filter((e) => !e.dead && e.spawnT <= 0);
    const px = p.x + p.w / 2, py = p.y + p.h / 2;
    let target = null, bd = 1e9;
    for (const e of alive) {
      const d = Math.abs(e.x + e.w / 2 - px) + Math.abs(e.y + e.h / 2 - py) * 0.6;
      if (d < bd) { bd = d; target = e; }
    }
    if (p.hp <= p.maxHp * 0.4 && game.rations > 0 && memo.ration <= 0) { inp.rationP = true; memo.ration = 3; }
    memo.ration -= 1 / 60;
    if (!target) { if (game.gateOpen) inp.mx = 1; return inp; }
    const dx = target.x + target.w / 2 - px, dy = target.y + target.h / 2 - py;
    const dir = sign(dx);
    const reach = p.order.reach + target.w / 2;
    if (target.st === 'windup' && Math.abs(dx) < reach + 40 && memo.parryCd <= 0 && Math.abs(dy) < 50) { inp.parry = true; inp.parryP = true; memo.parryHold = 0.35; memo.parryCd = 0.9; }
    memo.parryCd -= 1 / 60;
    if (memo.parryHold > 0) { inp.parry = true; memo.parryHold -= 1 / 60; return inp; }
    if (Math.abs(dx) > reach * 0.85) inp.mx = dir; else if (Math.abs(dx) < reach * 0.4) inp.mx = -dir * 0.5;
    if ((dy < -50 && Math.abs(dx) < 140 && p.onGround) || (p.hitWall && p.onGround)) inp.jump = true;
    if (Math.abs(dx) <= reach + 6 && Math.abs(dy) < 60) { memo.atkT -= 1 / 60; if (memo.atkT <= 0) { inp.atkP = true; inp.atk = true; memo.atkT = 0.32; } }
    if (Math.abs(dx) > 160 && Math.abs(dx) < 420 && Math.abs(dy) < 50 && p.quiver > 0 && memo.shootCd <= 0) { inp.shootP = true; inp.shoot = true; memo.shootCd = 1.2; }
    memo.shootCd -= 1 / 60;
    return inp;
  };
  const r = decide();
  if (r.jump && !(memo.hold > 0)) { memo.hold = 0.34; r.jumpP = true; }
  else if (memo.hold > 0) { r.jump = true; r.jumpP = false; memo.hold -= 1 / 60; if (p.onGround && memo.hold < 0.3) memo.hold = 0; }
  return r;
};
