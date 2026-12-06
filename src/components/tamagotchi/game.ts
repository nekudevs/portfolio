import type { MonId, Pose } from "./types";

export const SAVE_KEY = "tamagotchi:v2";
const LEGACY_KEY = "tamagotchiState";

// Points per minute while the pet is being watched.
const HUNGER_RATE = 1;
const HAPPINESS_RATE = 1.5;
const ENERGY_RATE = 0.5;
const SLEEP_REGEN = 5;
const POOP_EVERY_MIN = 8;
const MAX_POOP = 3;
const POOP_HAPPINESS_PENALTY = 0.5; // per poop, per minute

// While away the pet ages at a fraction of the normal speed.
export const AWAY_MULTIPLIER = 0.05;
// Away decay never takes a stat below this, so a pet can't die while nobody is looking.
export const AWAY_FLOOR = 10;
// A tick gap longer than this means the browser throttled the tab, so treat it as away time.
export const MAX_ACTIVE_GAP_MS = 5_000;

export type ShellId = "stone" | "rose" | "sky" | "mint" | "amber" | "purple";

export const SHELLS: { id: ShellId; label: string; body: string; edge: string }[] = [
  { id: "stone", label: "Stone", body: "#d6d3d1", edge: "#a8a29e" },
  { id: "rose", label: "Rose", body: "#fda4af", edge: "#e5758a" },
  { id: "sky", label: "Sky", body: "#7dd3fc", edge: "#38a9de" },
  { id: "mint", label: "Mint", body: "#6ee7b7", edge: "#2fbf8a" },
  { id: "amber", label: "Amber", body: "#fcd34d", edge: "#d9a91a" },
  // xterm-256 colour 135, the accent used in the terminal status line.
  { id: "purple", label: "Purple Dusk", body: "#af5fff", edge: "#8a3fd9" },
];

export interface Pet {
  mon: MonId;
  name: string;
  shell: ShellId;
  hunger: number;
  happiness: number;
  energy: number;
  poop: number;
  poopTimer: number; // minutes accumulated towards the next poop
  isSleeping: boolean;
  isAlive: boolean;
  bornAt: number;
  endedAt: number | null;
  lastUpdated: number;
}

export interface SaveData {
  version: 2;
  pet: Pet | null;
  bestAgeMs: number;
  lastShell: ShellId;
}

export type Mode = "active" | "away";

const clamp = (n: number) => Math.min(100, Math.max(0, n));

export function createPet(mon: MonId, name: string, shell: ShellId, now = Date.now()): Pet {
  return {
    mon,
    name: name.trim() || "Pet",
    shell,
    hunger: 100,
    happiness: 100,
    energy: 100,
    poop: 0,
    poopTimer: 0,
    isSleeping: false,
    isAlive: true,
    bornAt: now,
    endedAt: null,
    lastUpdated: now,
  };
}

// Lower a stat by `delta`, but in away mode never push it under the floor.
function drain(value: number, delta: number, mode: Mode) {
  const next = value - delta;
  if (mode === "active") return clamp(next);
  return clamp(Math.max(next, Math.min(value, AWAY_FLOOR)));
}

/** Pure: returns the pet after `elapsedMs` has passed. */
export function advance(pet: Pet, elapsedMs: number, mode: Mode, now = Date.now()): Pet {
  if (!pet.isAlive || elapsedMs <= 0) return { ...pet, lastUpdated: now };

  const minutes = (elapsedMs / 60_000) * (mode === "away" ? AWAY_MULTIPLIER : 1);

  let { hunger, happiness, energy, poop, poopTimer, isSleeping } = pet;

  hunger = drain(hunger, minutes * HUNGER_RATE * (isSleeping ? 0.2 : 1), mode);

  if (isSleeping) {
    energy = clamp(energy + minutes * SLEEP_REGEN);
    if (energy >= 100) isSleeping = false;
  } else {
    energy = drain(energy, minutes * ENERGY_RATE, mode);
    poopTimer += minutes;
    while (poopTimer >= POOP_EVERY_MIN) {
      poopTimer -= POOP_EVERY_MIN;
      poop = Math.min(MAX_POOP, poop + 1);
    }
    happiness = drain(happiness, minutes * (HAPPINESS_RATE + poop * POOP_HAPPINESS_PENALTY), mode);
  }

  const isAlive = hunger > 0;
  return {
    ...pet,
    hunger,
    happiness,
    energy,
    poop,
    poopTimer,
    isSleeping,
    isAlive,
    endedAt: isAlive ? null : now,
    lastUpdated: now,
  };
}

export const feed = (p: Pet): Pet =>
  p.isAlive && !p.isSleeping ? { ...p, hunger: clamp(p.hunger + 15) } : p;

export const play = (p: Pet): Pet =>
  p.isAlive && !p.isSleeping && p.energy >= 10
    ? { ...p, happiness: clamp(p.happiness + 20), energy: clamp(p.energy - 10) }
    : p;

export const toggleSleep = (p: Pet): Pet => (p.isAlive ? { ...p, isSleeping: !p.isSleeping } : p);

export const clean = (p: Pet): Pet =>
  p.isAlive && !p.isSleeping && p.poop > 0
    ? { ...p, poop: 0, poopTimer: 0, happiness: clamp(p.happiness + 5) }
    : p;

export const cuddle = (p: Pet): Pet =>
  p.isAlive && !p.isSleeping ? { ...p, happiness: clamp(p.happiness + 3) } : p;

export function ageMs(pet: Pet, now = Date.now()) {
  return (pet.endedAt ?? now) - pet.bornAt;
}

export function formatAge(ms: number) {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "<1 min";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function poseFor(pet: Pet, excited: boolean): Pose {
  if (!pet.isAlive) return "dead";
  if (pet.isSleeping) return "sleep";
  if (excited) return "happy";
  if (pet.hunger < 30) return "hungry";
  if (pet.energy < 30) return "tired";
  if (pet.happiness > 75) return "happy";
  return "idle";
}

export function speechFor(pet: Pet): string {
  if (!pet.isAlive) return "...";
  if (pet.isSleeping) return "zzz";
  if (pet.hunger < 30) return "Hungry...";
  if (pet.poop > 1) return "It's messy!";
  if (pet.energy < 30) return "So sleepy";
  if (pet.happiness < 30) return "Play with me?";
  if (pet.happiness > 75) return "Happy!";
  return "Hi!";
}

export function defaultSave(): SaveData {
  return { version: 2, pet: null, bestAgeMs: 0, lastShell: "stone" };
}

/** Loads the save and applies the time spent away. Safe on the server (returns an empty save). */
export function loadSave(now = Date.now()): SaveData {
  if (typeof window === "undefined") return defaultSave();
  try {
    window.localStorage.removeItem(LEGACY_KEY);
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const data = JSON.parse(raw) as SaveData;
    if (data.version !== 2) return defaultSave();
    if (data.pet?.isAlive) {
      data.pet = advance(data.pet, now - data.pet.lastUpdated, "away", now);
    }
    return data;
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be full or blocked; the game still works for the session.
  }
}
