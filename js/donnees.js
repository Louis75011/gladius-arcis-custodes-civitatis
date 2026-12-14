"use strict";

/* =========================================================================
   DATA: constants, orders, enemies, levels, campaign, armourer
   ========================================================================= */
const TILE = 32;
const ROWS = 17;
const VIEW_W = 960;
const VIEW_H = 544; // 17 rows of 32 px
const FLOOR_ROW = 15; // top surface of the ground
const SAVE_KEY = "gladius_arcis_save_v1";
const GRAVITY = 1800;
const MAX_FALL = 900;
const STEP = 1 / 60;
const PLAYER_H = 44; // standing body height
const CROUCH_H = 28; // crouched body height (feet stay where they are)
const CROUCH_SPEED = 0.42; // walking speed factor while crouched

/* ---- The three orders a player can serve in ---- */
const ORDERS = {
  custos: {
    id: "custos", name: "Custos", title: "Garde de la Citadelle",
    desc: "Équilibré : glaive court, bouclier d'ordonnance, arc moyen (5 flèches).",
    hp: 12, speed: 200, jump: 640, doubleJump: false,
    weapon: "glaive", dmg: [1, 1, 2], reach: 46, atkSpeed: 1.0,
    parryWin: 0.18, guardFrac: 0.3, shield: true,
    ammo: 5, ammoName: "flèche", shotCd: 0.5, shotSpeed: 620, shotGrav: 520, shotDmg: 1.2, reload: 0,
    cape: "#9b2335", armor: "#aab4c4", trim: "#e0b04a", plume: "#9b2335"
  },
  sagittarius: {
    id: "sagittarius", name: "Sagittarius", title: "Archer des Remparts",
    desc: "Agile : double saut léger, tir rapide, dague de parade (5 flèches, fenêtre de parade brève).",
    hp: 9, speed: 236, jump: 640, doubleJump: true,
    weapon: "dague", dmg: [1, 1, 1], reach: 32, atkSpeed: 1.35,
    parryWin: 0.11, guardFrac: 1, shield: false,
    ammo: 5, ammoName: "flèche", shotCd: 0.26, shotSpeed: 700, shotGrav: 480, shotDmg: 1.1, reload: 0,
    cape: "#2f6b4f", armor: "#8f9a78", trim: "#d8c27a", plume: "#2f6b4f"
  },
  miles: {
    id: "miles", name: "Miles Gravis", title: "Chevalier de l'Ordre",
    desc: "Robuste : épée longue à large allonge, garde renforcée, arbalète lourde (3 carreaux, rechargement lent).",
    hp: 16, speed: 166, jump: 600, doubleJump: false,
    weapon: "epee", dmg: [2, 2, 3], reach: 64, atkSpeed: 0.8,
    parryWin: 0.22, guardFrac: 0.1, shield: true,
    ammo: 3, ammoName: "carreau", shotCd: 0.9, shotSpeed: 880, shotGrav: 140, shotDmg: 3, reload: 1.4,
    cape: "#2b3f86", armor: "#c3c9d4", trim: "#f0d070", plume: "#f4f4f4"
  }
};
const ORDER_IDS = ["custos", "sagittarius", "miles"];

/* ---- Enemies (corrosive factions) ---- */
const ENEMIES = {
  pillard: {
    name: "Pillard", ai: "melee", w: 22, h: 44, hp: 3, speed: 96, dmg: 1, reach: 38,
    windup: 0.5, active: 0.12, recover: 0.75, coins: [1, 3], drop: 0.2,
    body: "#7a4a2b", armor: "#5a4630", trim: "#b8892f", weapon: "hache"
  },
  furieux: {
    name: "Furieux", ai: "melee", lowBlow: true, w: 20, h: 40, hp: 2, speed: 175, dmg: 1, reach: 32,
    windup: 0.3, active: 0.1, recover: 0.55, coins: [1, 2], drop: 0.1,
    body: "#8a2d2d", armor: "#6b2020", trim: "#d98a5a", weapon: "couteau"
  },
  mercenarius: {
    name: "Mercenarius", ai: "guard", w: 24, h: 46, hp: 6, speed: 78, dmg: 2, reach: 46,
    windup: 0.58, active: 0.14, recover: 0.8, coins: [2, 4], drop: 0.3, guard: true,
    body: "#4a5a72", armor: "#7d8ba0", trim: "#c9a24a", weapon: "epee"
  },
  archer: {
    name: "Archer pillard", ai: "ranged", w: 20, h: 42, hp: 2, speed: 74, dmg: 1, reach: 0,
    windup: 0.7, active: 0.05, recover: 0.5, shootCd: 2.3, range: 460, coins: [1, 3], drop: 0.15,
    body: "#5d5a3a", armor: "#4a4630", trim: "#a9a04a", weapon: "arc"
  },
  sophiste: {
    name: "Sophiste", ai: "caster", w: 22, h: 44, hp: 3, speed: 70, dmg: 1, reach: 0, flying: true,
    windup: 0.75, active: 0.05, recover: 0.6, shootCd: 2.8, range: 420, coins: [2, 4], drop: 0.2,
    body: "#5b3a7a", armor: "#3b2552", trim: "#c9a6ff", weapon: "baton"
  },
  capitaine: {
    name: "Capitaine pillard", ai: "boss", boss: "capitaine", mini: true, w: 38, h: 58, hp: 24, speed: 92, dmg: 2, reach: 62,
    windup: 0.7, active: 0.16, recover: 0.8, coins: [18, 26], drop: 1,
    body: "#6b3b25", armor: "#3d3a3a", trim: "#d1a347", weapon: "hache"
  },
  grand_sophiste: {
    name: "Grand Sophiste", ai: "boss", boss: "sophiste", mini: true, flying: true, w: 34, h: 56, hp: 30, speed: 80, dmg: 1, reach: 0,
    windup: 0.8, active: 0.05, recover: 0.7, coins: [22, 30], drop: 1,
    body: "#3d2a66", armor: "#241846", trim: "#e1c9ff", weapon: "baton"
  },
  usurpateur: {
    name: "L'Usurpateur", ai: "boss", boss: "usurpateur", w: 42, h: 64, hp: 64, speed: 100, dmg: 2, reach: 70,
    windup: 0.66, active: 0.16, recover: 0.7, coins: [60, 80], drop: 1,
    body: "#4a1530", armor: "#2a1020", trim: "#e8b830", weapon: "epee"
  }
};

/* ---- Levels: a small description turned into a tile grid ---- */
/*  '#' stone  '=' one-way platform  'b' wooden bridge  'L' ladder top (platform)  'H' ladder  'G' portcullis  */
const THEMES = {
  dusk:     { name: "dusk", sky: ["#2a2150", "#c2603a", "#f0b05a"], far: "#3a2c55", mid: "#2b2142", stone: "#8d8272", stoneDark: "#5f564a", trim: "#b9a98a", glow: "#ffb45a", fog: "rgba(255,170,90,0.10)", kind: "rampart" },
  hall:     { name: "hall", sky: ["#0c1230", "#1a2350", "#2a2f66"], far: "#161d44", mid: "#1d2554", stone: "#7b7566", stoneDark: "#4c473f", trim: "#c8b27a", glow: "#ffa84a", fog: "rgba(80,100,200,0.08)", kind: "arches" },
  cloister: { name: "cloister", sky: ["#1b2c3a", "#36564a", "#8aa57a"], far: "#233b3a", mid: "#2a4a40", stone: "#9a9684", stoneDark: "#676353", trim: "#d3c796", glow: "#ffd98a", fog: "rgba(140,200,150,0.09)", kind: "cloister" },
  aqueduct: { name: "aqueduct", sky: ["#3a1f4a", "#c4507a", "#ffb870"], far: "#4a2a5a", mid: "#3a2448", stone: "#a09076", stoneDark: "#6d6050", trim: "#d9c394", glow: "#ffc070", fog: "rgba(255,160,140,0.10)", kind: "aqueduct" },
  chapel:   { name: "chapel", sky: ["#190f33", "#2b1a52", "#4a2a7a"], far: "#241548", mid: "#301c5c", stone: "#85796a", stoneDark: "#554c42", trim: "#e0c27a", glow: "#ffb050", fog: "rgba(160,110,255,0.10)", kind: "chapel" },
  cistern:  { name: "cistern", sky: ["#06161c", "#0d2a33", "#16444c"], far: "#0d2a33", mid: "#12363f", stone: "#6f7a78", stoneDark: "#424b4a", trim: "#9fc0b8", glow: "#8fe6d0", fog: "rgba(80,200,200,0.10)", kind: "cistern" },
  bell:     { name: "bell", sky: ["#070a1c", "#121a3e", "#233062"], far: "#10163a", mid: "#161f4a", stone: "#80796c", stoneDark: "#4e493f", trim: "#d8c080", glow: "#ffcf70", fog: "rgba(120,140,255,0.08)", kind: "bell" },
  keep:     { name: "keep", sky: ["#14061c", "#2c0e36", "#5a1a48"], far: "#220a2e", mid: "#34103e", stone: "#6f6070", stoneDark: "#443848", trim: "#e8b830", glow: "#ff9a40", fog: "rgba(220,60,120,0.10)", kind: "throne" },
  lice:     { name: "lice", sky: ["#0a1535", "#16295e", "#2c4a8c"], far: "#14224c", mid: "#1c2f66", stone: "#8a8576", stoneDark: "#58554a", trim: "#e8c870", glow: "#ffbf60", fog: "rgba(120,170,255,0.08)", kind: "arches" }
};

const LEVELS = {
  muri: {
    id: "muri", name: "Remparts Extérieurs", latin: "Muri Exteriores", w: 48, open: true, theme: "dusk",
    lore: "Les pillards escaladent les murs de la Cité. Tenez les remparts.",
    pits: [[15, 19]],
    plats: [[15, 19, 15, "b"], [6, 10, 13, "="], [13, 17, 11, "="], [21, 25, 13, "="], [28, 32, 11, "="], [35, 39, 13, "="], [41, 44, 11, "="], [24, 28, 9, "="]],
    blocks: [[31, 32, 14, 14]],
    ladders: [[8, 13, 14]],
    traps: [{ t: "brasero", x: 25 }],
    torches: [[4, 12], [12, 10], [22, 12], [30, 10], [38, 12], [44, 10]],
    chests: [[8, 13], [30, 11], [43, 11]],
    spawns: [[2, 15], [41, 15], [15, 11], [37, 13]],
    waves: [[["pillard", 2]], [["pillard", 2], ["archer", 1]], [["furieux", 2], ["archer", 1], ["pillard", 1]]]
  },
  porta: {
    id: "porta", name: "Porte de la Citadelle", latin: "Porta Arcis", w: 52, open: false, theme: "hall",
    lore: "La herse vous barre le passage : il faut vaincre la garnison de pillards.",
    plats: [[5, 9, 13, "="], [12, 16, 11, "="], [19, 23, 13, "="], [26, 30, 13, "="], [24, 28, 11, "="], [33, 37, 11, "="], [40, 44, 13, "="]],
    blocks: [[17, 18, 14, 14], [38, 39, 14, 14]],
    ladders: [[35, 11, 14]],
    traps: [{ t: "herse", x: 22 }, { t: "brasero", x: 31 }, { t: "herse", x: 41 }],
    torches: [[3, 11], [10, 9], [20, 11], [31, 11], [42, 11], [47, 11]],
    chests: [[7, 13], [35, 11]],
    spawns: [[2, 15], [46, 15], [14, 11], [42, 13]],
    waves: [[["pillard", 3]], [["mercenarius", 1], ["pillard", 2]], [["mercenarius", 2], ["archer", 2]]]
  },
  armamentarium: {
    id: "armamentarium", name: "Salle d'Armes", latin: "Armamentarium", w: 52, open: false, theme: "hall",
    lore: "Des râteliers d'armes à perte de vue : les mercenaires s'y sont servis.",
    plats: [[4, 9, 13, "="], [12, 17, 13, "="], [8, 13, 11, "="], [20, 26, 11, "="], [24, 29, 9, "="], [29, 35, 13, "="], [38, 44, 13, "="], [40, 46, 11, "="]],
    blocks: [[19, 20, 14, 14]],
    ladders: [[21, 11, 14], [47, 11, 14]],
    traps: [{ t: "brasero", x: 18 }, { t: "brasero", x: 36 }, { t: "herse", x: 31 }],
    torches: [[3, 11], [11, 9], [22, 9], [34, 11], [43, 9], [49, 11]],
    chests: [[10, 11], [27, 9], [45, 11]],
    spawns: [[2, 15], [46, 15], [16, 13], [33, 13]],
    waves: [[["mercenarius", 2]], [["furieux", 3], ["archer", 1]], [["mercenarius", 2], ["pillard", 2], ["archer", 1]]]
  },
  claustrum: {
    id: "claustrum", name: "Cloître Assiégé", latin: "Claustrum Obsessum", w: 52, open: true, theme: "cloister",
    lore: "Les sophistes ont troublé la paix du cloître. Rendez-lui ses moines et son silence.",
    plats: [[4, 8, 12, "="], [11, 15, 11, "="], [19, 23, 12, "="], [26, 30, 10, "="], [33, 37, 12, "="], [41, 46, 11, "="], [22, 27, 8, "="]],
    blocks: [[9, 10, 13, 14], [17, 18, 13, 14], [24, 25, 13, 14], [31, 32, 13, 14], [39, 40, 13, 14]],
    ladders: [[44, 11, 14]],
    traps: [{ t: "brasero", x: 28 }, { t: "brasero", x: 14 }],
    torches: [[5, 11], [13, 10], [21, 11], [28, 9], [35, 11], [44, 10]],
    chests: [[6, 12], [28, 10], [43, 11]],
    spawns: [[2, 15], [46, 15], [13, 11], [35, 12]],
    waves: [[["pillard", 2], ["sophiste", 1]], [["mercenarius", 1], ["sophiste", 2]], [["furieux", 2], ["sophiste", 2], ["archer", 1]]]
  },
  aqueductus: {
    id: "aqueductus", name: "Aqueduc des Anciens", latin: "Aqueductus", w: 56, open: true, theme: "aqueduct",
    lore: "Le Capitaine des pillards tient l'aqueduc. Franchissez les ponts de bois, sans vous y attarder.",
    pits: [[11, 15], [28, 33], [44, 48]],
    plats: [[11, 15, 15, "b"], [28, 33, 15, "b"], [44, 48, 15, "b"], [5, 9, 13, "="], [18, 23, 13, "="], [20, 24, 11, "="], [36, 41, 13, "="], [38, 43, 11, "="], [50, 53, 13, "="]],
    blocks: [[25, 26, 14, 14]],
    ladders: [[7, 13, 14], [52, 13, 14]],
    traps: [{ t: "brasero", x: 35 }],
    torches: [[3, 12], [8, 11], [21, 9], [26, 12], [40, 9], [47, 12], [52, 11]],
    chests: [[7, 13], [22, 11], [41, 11]],
    spawns: [[2, 15], [50, 15], [21, 13], [39, 13]],
    waves: [[["pillard", 3], ["archer", 2]], [["mercenarius", 2], ["furieux", 2]], [["capitaine", 1]]]
  },
  sacellum: {
    id: "sacellum", name: "Chapelle Haute", latin: "Sacellum Altum", w: 52, open: false, theme: "chapel",
    lore: "Sous les vitraux, des sophistes profanent l'autel. Chassez-les.",
    plats: [[4, 8, 13, "="], [11, 15, 11, "="], [18, 22, 13, "="], [25, 30, 11, "="], [27, 32, 9, "="], [34, 38, 13, "="], [41, 46, 11, "="], [14, 19, 9, "="]],
    blocks: [[23, 24, 14, 14]],
    ladders: [[6, 13, 14], [43, 11, 14]],
    traps: [{ t: "brasero", x: 21 }, { t: "brasero", x: 40 }],
    torches: [[3, 12], [9, 10], [16, 8], [29, 8], [36, 12], [47, 10]],
    chests: [[6, 13], [29, 9], [44, 11]],
    spawns: [[2, 15], [46, 15], [13, 11], [36, 13]],
    waves: [[["sophiste", 2], ["pillard", 2]], [["mercenarius", 2], ["sophiste", 2]], [["furieux", 3], ["sophiste", 2], ["archer", 2]]]
  },
  cisterna: {
    id: "cisterna", name: "Citerne Profonde", latin: "Cisterna", w: 52, open: false, theme: "cistern",
    lore: "L'eau noire de la citerne cache des assaillants. Surveillez les ponts.",
    pits: [[9, 13], [24, 29], [38, 42]],
    plats: [[9, 13, 15, "b"], [24, 29, 15, "b"], [38, 42, 15, "b"], [4, 8, 13, "="], [15, 20, 12, "="], [16, 21, 10, "="], [31, 36, 13, "="], [32, 37, 11, "="], [44, 48, 13, "="]],
    blocks: [[22, 22, 14, 14]],
    ladders: [[6, 13, 14], [46, 13, 14]],
    traps: [{ t: "herse", x: 17 }, { t: "herse", x: 34 }],
    torches: [[3, 12], [11, 11], [18, 8], [27, 12], [35, 9], [45, 11]],
    chests: [[6, 13], [18, 10], [46, 13]],
    spawns: [[2, 15], [46, 15], [17, 12], [34, 13]],
    waves: [[["pillard", 3], ["furieux", 2]], [["archer", 3], ["mercenarius", 1]], [["mercenarius", 2], ["furieux", 3], ["sophiste", 1]]]
  },
  campanile: {
    id: "campanile", name: "Escalier du Beffroi", latin: "Campanile", w: 44, open: false, theme: "bell",
    lore: "Tout en haut, le Grand Sophiste sonne un glas qui n'est pas celui de la Cité.",
    plats: [[3, 8, 13, "="], [11, 16, 11, "="], [19, 24, 13, "="], [27, 32, 11, "="], [34, 39, 13, "="], [6, 11, 9, "="], [15, 20, 9, "="], [24, 30, 7, "="], [33, 38, 9, "="], [10, 15, 7, "="]],
    blocks: [],
    ladders: [[9, 9, 14], [31, 7, 14], [36, 9, 14]],
    traps: [{ t: "brasero", x: 22 }],
    torches: [[2, 11], [13, 9], [22, 11], [29, 5], [37, 11], [41, 9]],
    chests: [[4, 13], [27, 7], [36, 9]],
    spawns: [[2, 15], [38, 15], [13, 11], [29, 11], [8, 9]],
    waves: [[["archer", 2], ["sophiste", 2]], [["furieux", 3], ["mercenarius", 2]], [["grand_sophiste", 1]]]
  },
  custodes: {
    id: "custodes", name: "Salle des Gardes", latin: "Cella Custodum", w: 56, open: false, theme: "hall",
    lore: "Les mercenaires sans foi ont pris la salle des gardes. La Cité attend leur défaite.",
    plats: [[4, 9, 13, "="], [12, 17, 11, "="], [20, 25, 13, "="], [28, 33, 11, "="], [24, 28, 9, "="], [36, 41, 13, "="], [44, 50, 11, "="], [8, 13, 9, "="]],
    blocks: [[18, 19, 14, 14], [34, 35, 14, 14], [42, 43, 14, 14]],
    ladders: [[14, 11, 14], [46, 11, 14]],
    traps: [{ t: "herse", x: 22 }, { t: "brasero", x: 30 }, { t: "herse", x: 39 }, { t: "brasero", x: 52 }],
    torches: [[3, 11], [10, 7], [22, 11], [29, 9], [38, 11], [47, 9], [53, 11]],
    chests: [[6, 13], [30, 11], [48, 11]],
    spawns: [[2, 15], [50, 15], [15, 11], [31, 11], [38, 13]],
    waves: [[["mercenarius", 3], ["archer", 2]], [["furieux", 4], ["pillard", 2]], [["capitaine", 1], ["mercenarius", 2]]]
  },
  turris: {
    id: "turris", name: "Donjon Central", latin: "Turris Maior", w: 40, open: false, theme: "keep",
    lore: "L'Usurpateur siège dans le donjon, entouré de ses hommes. La Citadelle se joue ici.",
    plats: [[2, 9, 13, "="], [29, 35, 13, "="], [11, 17, 11, "="], [22, 28, 11, "="], [17, 22, 9, "="]],
    blocks: [],
    ladders: [[5, 13, 14], [34, 13, 14]],
    traps: [{ t: "brasero", x: 14 }, { t: "brasero", x: 25 }],
    torches: [[2, 11], [10, 9], [19, 7], [28, 9], [37, 11]],
    chests: [[4, 13], [32, 13]],
    spawns: [[2, 15], [34, 15], [14, 11], [24, 11]],
    waves: [[["usurpateur", 1]]]
  },
  lice: {
    id: "lice", name: "Lice d'Honneur", latin: "Lista Honoris", w: 30, open: false, theme: "lice", arena: true,
    lore: "Une lice pour les duels d'honneur : à armes égales.",
    plats: [[3, 8, 13, "="], [21, 26, 13, "="], [10, 19, 11, "="], [1, 5, 11, "="], [24, 28, 11, "="], [12, 17, 9, "="]],
    blocks: [],
    ladders: [],
    traps: [{ t: "brasero", x: 15 }],
    torches: [[2, 12], [14, 7], [27, 12], [15, 5]],
    chests: [],
    spawns: [[3, 15], [26, 15], [14, 11], [6, 13], [23, 13]],
    waves: []
  }
};

/* ---- Campaign: 8 steps, a choice of two rooms at steps 3 and 5 ---- */
const CAMPAIGN = [
  { step: 1, choices: ["muri"] },
  { step: 2, choices: ["porta"] },
  { step: 3, choices: ["armamentarium", "claustrum"] },
  { step: 4, choices: ["aqueductus"] },
  { step: 5, choices: ["sacellum", "cisterna"] },
  { step: 6, choices: ["campanile"] },
  { step: 7, choices: ["custodes"] },
  { step: 8, choices: ["turris"] }
];

/* ---- Armourer of the Guild ---- */
const UPGRADES = [
  { id: "blade", name: "Tranchant du glaive", maxLevel: 3, costs: [60, 120, 200], desc: "+20 % de dégâts à l'épée par niveau." },
  { id: "bow", name: "Tension de l'arc", maxLevel: 3, costs: [50, 100, 170], desc: "+20 % de dégâts de tir et un trait de plus au carquois par niveau." },
  { id: "guard", name: "Solidité de la garde", maxLevel: 3, costs: [60, 120, 200], desc: "+2 points de vie et une parade plus longue de 0,02 s par niveau." }
];
const RATION_COST = 40;
const RATION_MAX = 5;
const RELICS = [
  { id: "fire", name: "Flèches enflammées", cost: 220, desc: "Vos flèches brûlent : +50 % de dégâts et l'ennemi continue de brûler un instant." },
  { id: "stun", name: "Riposte étourdissante", cost: 260, desc: "Une parade réussie étourdit tous les ennemis proches." },
  { id: "purse", name: "Bourse accrue", cost: 150, desc: "+35 % de deniers gagnés." }
];
const BLESSINGS = [
  { id: "georges", name: "Bénédiction de saint Georges", cost: 80, desc: "Prochaine étape : +25 % de dégâts." },
  { id: "cecile", name: "Bénédiction de sainte Cécile", cost: 80, desc: "Prochaine étape : esquive plus fréquente et pas plus vifs." },
  { id: "sebastien", name: "Bénédiction de saint Sébastien", cost: 80, desc: "Prochaine étape : +2 traits au carquois, les traits plantés se ramassent plus loin." },
  { id: "michel", name: "Bénédiction de saint Michel", cost: 100, desc: "Prochaine étape : les trois premiers coups reçus sont absorbés." }
];

const DIFF = {
  facile:    { enemyHp: 0.75, enemyDmg: 0.7, tele: 1.25, lives: 5, cap: 5 },
  normal:    { enemyHp: 1.0, enemyDmg: 1.0, tele: 1.0, lives: 3, cap: 6 },
  difficile: { enemyHp: 1.3, enemyDmg: 1.3, tele: 0.85, lives: 2, cap: 8 }
};

function defaultSave() {
  return {
    deniers: 60,
    upgrades: { blade: 0, bow: 0, guard: 0 },
    rations: 1,
    relics: [],
    blessings: [],
    run: null, // { step, routes: {3:'A'|'B',5:...}, lives }
    maxStep: 1,
    completed: 0,
    p1Order: "custos",
    p2Order: "sagittarius",
    bestSurvival: 0
  };
}
