"use strict";

let saveData = loadSave();

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const base = defaultSave();
    const merged = { ...base, ...parsed, upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) } };
    if (!Array.isArray(merged.relics)) merged.relics = [];
    if (!Array.isArray(merged.blessings)) merged.blessings = [];
    return merged;
  } catch (e) {
    return defaultSave();
  }
}

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
  } catch (e) {
    // storage unavailable: play on
  }
}
