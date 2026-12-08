// The stamina model: sprinting spends legs, jogging and standing buy
// them back, and a tired player's top speed drops. This is what makes
// pressing and overlapping real decisions instead of free running —
// every sprint is paid for later in the match.

import { clamp } from './random.js';

export const SPRINT_DRAIN = 0.16; // stamina per second at full sprint
export const JOG_RECOVER = 0.045; // stamina per second while jogging
export const WALK_RECOVER = 0.09; // stamina per second while standing off
export const SPRINT_FLOOR = 0.08; // below this a player cannot sprint

// Can this player still open their legs up?
export function canSprint(p) {
  return p.stamina > SPRINT_FLOOR;
}

// Top-speed multiplier from tiredness: a fresh player runs at full pace,
// a spent one at just under three-quarters.
export function tiredSpeedScale(p) {
  return 0.72 + 0.28 * p.stamina;
}

// Apply one tick of effort. `effort` is 'sprint', 'jog' or 'walk'.
export function applyEffort(p, effort, dt) {
  const delta = effort === 'sprint'
    ? -SPRINT_DRAIN * dt
    : effort === 'jog'
      ? JOG_RECOVER * dt
      : WALK_RECOVER * dt;
  p.stamina = clamp(p.stamina + delta, 0, 1);
  return p.stamina;
}

// How long a player can keep sprinting before hitting the floor.
export function sprintSecondsLeft(p) {
  return Math.max(0, (p.stamina - SPRINT_FLOOR) / SPRINT_DRAIN);
}

// The broadcast stamina colour: green while fresh, amber when the legs
// are going, red when a player is running on fumes.
export function staminaColour(p) {
  if (p.stamina > 0.5) return '#7ee787';
  if (p.stamina > 0.25) return '#f2c14e';
  return '#ff8a5c';
}
