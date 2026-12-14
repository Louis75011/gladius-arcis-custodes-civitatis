"use strict";

/* =========================================================================
   INPUT: keyboard (same J1 / J2 layout as Turris Invicta) and gamepads
   ========================================================================= */
const keysDown = new Set();
const keysJustPressed = new Set();
const keysJustReleased = new Set();
let prevPadButtons = [[], []];
const NO_INPUT = {
  mx: 0, my: 0, jump: false, jumpP: false, atk: false, atkP: false, parry: false, parryP: false,
  shoot: false, shootP: false, dodgeP: false, rationP: false
};

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (!keysDown.has(e.code)) keysJustPressed.add(e.code);
  keysDown.add(e.code);
  if (e.code === "KeyF" && !e.repeat && !e.ctrlKey && !e.metaKey) toggleFullscreen();
  if (e.code.startsWith("Arrow") && game.state !== "playing" && game.state !== "paused" && !(window.Salle && window.Salle.isOpen())) {
    moveMenuFocus(e.code === "ArrowUp" || e.code === "ArrowLeft" ? -1 : 1);
  }
});

window.addEventListener("keyup", (e) => {
  keysDown.delete(e.code);
  keysJustReleased.add(e.code);
});

window.addEventListener("blur", () => { keysDown.clear(); });

/* Connected pads in index order. The first one plays player 1, the second one player 2; any of them drives the menus. */
function getConnectedGamepads() {
  if (!navigator.getGamepads) return [];
  const raw = Array.from(navigator.getGamepads());
  const real = raw.filter((p) => p && p.connected);
  // The Steam Deck also exposes virtual pads (Steam Input): keep the real ones when there are some
  const physical = real.filter((p) => !/virtual/i.test(p.id || ""));
  return physical.length ? physical : real.slice(0, 2);
}

function pollInputs() {
  const pads = getConnectedGamepads();
  const padsEl = document.getElementById("hud-pads");
  if (padsEl) padsEl.textContent = String(pads.length);
  if ((window.SalleIntro && window.SalleIntro.active()) || (window.Salle && window.Salle.isOpen())) {
    // the intro or the pause menu owns the pads: only keep the button memory current, so that a press that closed
    // them is not replayed in the game or in a menu
    // keep the button memory current so a press that closed the menu is not replayed
    pads.forEach((pad, idx) => { prevPadButtons[idx] = pad.buttons.map((b) => b.pressed); });
    keysJustPressed.clear();
    keysJustReleased.clear();
    return { list: [NO_INPUT, NO_INPUT] };
  }
  const solo = game.numPlayers === 1;
  const p1 = buildPlayerInput(1, solo, pads[0] || null, 0);
  const p2 = buildPlayerInput(2, false, pads[1] || null, 1);
  if (game.state !== "playing" && game.state !== "paused" && pads.length) {
    handleMenuGamepadNav(pads); // every connected pad can drive the menus
  }
  pads.forEach((pad, idx) => { prevPadButtons[idx] = pad.buttons.map((b) => b.pressed); });
  keysJustPressed.clear();
  keysJustReleased.clear();
  return { list: [p1, p2] };
}

function buildPlayerInput(num, allowArrowsForP1, pad, padIdx) {
  const i = { mx: 0, my: 0, jump: false, jumpP: false, atk: false, atkP: false, parry: false, parryP: false, shoot: false, shootP: false, dodgeP: false, rationP: false };
  const down = (c) => keysDown.has(c);
  const just = (c) => keysJustPressed.has(c);
  if (num === 1) {
    if (down("KeyA") || down("KeyQ") || (allowArrowsForP1 && down("ArrowLeft"))) i.mx -= 1;
    if (down("KeyD") || (allowArrowsForP1 && down("ArrowRight"))) i.mx += 1;
    if (down("KeyW") || down("KeyZ") || (allowArrowsForP1 && down("ArrowUp"))) i.my -= 1;
    if (down("KeyS") || (allowArrowsForP1 && down("ArrowDown"))) i.my += 1;
    i.jump = down("Space");
    i.jumpP = just("Space");
    i.shoot = down("KeyE") || down("KeyG");
    i.shootP = just("KeyE") || just("KeyG");
    i.dodgeP = just("ShiftLeft") || just("KeyR");
    i.atk = down("KeyC");
    i.atkP = just("KeyC");
    i.parry = down("KeyV");
    i.parryP = just("KeyV");
    i.rationP = just("KeyX");
  } else {
    if (down("ArrowLeft")) i.mx -= 1;
    if (down("ArrowRight")) i.mx += 1;
    if (down("ArrowUp")) i.my -= 1;
    if (down("ArrowDown")) i.my += 1;
    i.jump = down("Enter") || down("KeyM");
    i.jumpP = just("Enter") || just("KeyM");
    i.shoot = down("KeyK") || down("ControlRight");
    i.shootP = just("KeyK") || just("ControlRight");
    i.dodgeP = just("KeyL") || just("Numpad0");
    i.atk = down("KeyJ") || down("Numpad1");
    i.atkP = just("KeyJ") || just("Numpad1");
    i.parry = down("KeyI") || down("Numpad2");
    i.parryP = just("KeyI") || just("Numpad2");
    i.rationP = just("KeyU") || just("Numpad3");
  }
  if (pad) {
    const axX = pad.axes[0] || 0;
    const axY = pad.axes[1] || 0;
    if (Math.abs(axX) > 0.28) i.mx = axX > 0 ? 1 : -1;
    if (Math.abs(axY) > 0.28) i.my = axY > 0 ? 1 : -1;
    if (pad.buttons[14] && pad.buttons[14].pressed) i.mx = -1;
    if (pad.buttons[15] && pad.buttons[15].pressed) i.mx = 1;
    if (pad.buttons[12] && pad.buttons[12].pressed) i.my = -1;
    if (pad.buttons[13] && pad.buttons[13].pressed) i.my = 1;
    const prev = prevPadButtons[padIdx] || [];
    const b = (n) => !!(pad.buttons[n] && pad.buttons[n].pressed);
    const edge = (...ns) => ns.some((n) => b(n)) && !ns.some((n) => prev[n]);
    // A jump, X or RT shoot, Y sword, LT guard, B or bumpers dodge, Back ration (same pad layout as Turris Invicta)
    if (b(0)) i.jump = true;
    if (edge(0)) i.jumpP = true;
    if (b(2) || b(7)) i.shoot = true;
    if (edge(2, 7)) i.shootP = true;
    if (b(3)) i.atk = true;
    if (edge(3)) i.atkP = true;
    if (b(6)) i.parry = true;
    if (edge(6)) i.parryP = true;
    if (edge(1, 4, 5)) i.dodgeP = true;
    if (edge(8)) i.rationP = true;
  }
  return i;
}

let lastMenuNavTime = 0;
/* Menus, setup, map, armourer, settings: any pad moves the focus (cross or left stick) and validates (A).
   B presses the "back" button of the screen when it has one. Presses are read per pad, so two pads never hide each other. */
function handleMenuGamepadNav(pads) {
  const now = performance.now();
  const visibleOverlay = document.querySelector(".overlay:not(.hidden)");
  if (!visibleOverlay) return;
  let up = false, down = false, left = false, right = false, confirm = false, back = false;
  pads.forEach((pad, idx) => {
    const bt = (n) => !!(pad.buttons[n] && pad.buttons[n].pressed);
    const prev = prevPadButtons[idx] || [];
    up = up || bt(12) || (pad.axes[1] || 0) < -0.5;
    down = down || bt(13) || (pad.axes[1] || 0) > 0.5;
    left = left || bt(14) || (pad.axes[0] || 0) < -0.5;
    right = right || bt(15) || (pad.axes[0] || 0) > 0.5;
    confirm = confirm || (bt(0) && !prev[0]);
    back = back || (bt(1) && !prev[1]);
  });
  if (now < menuLockUntil) return; // the screen has just opened
  const focusables = Array.from(visibleOverlay.querySelectorAll("button:not(:disabled)")).filter((el) => el.offsetParent !== null);
  if (!focusables.length) return;
  let idx = focusables.findIndex((el) => el.classList.contains("focused"));
  if (idx === -1) idx = 0;
  if (confirm) {
    focusables[idx].click();
    lastMenuNavTime = now;
    return;
  }
  if (back) {
    const b = visibleOverlay.querySelector("[data-back]:not(.hidden):not(:disabled)");
    if (b) { b.click(); lastMenuNavTime = now; return; }
  }
  if (now - lastMenuNavTime < 180) return;
  const step = (dir) => {
    focusables[idx].classList.remove("focused");
    idx = (idx + dir + focusables.length) % focusables.length;
    focusables[idx].classList.add("focused");
    focusables[idx].focus({ preventScroll: true });
    focusables[idx].scrollIntoView({ block: "nearest" });
    lastMenuNavTime = now;
  };
  if (up || left) step(-1);
  else if (down || right) step(1);
}
