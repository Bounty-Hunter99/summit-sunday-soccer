// Players: creation from the formation table, movement with stamina,
// dribbling touch and tackling. Team thinking lives in ai.js.

import { FORMATION, PITCH, TEAMS } from './config.js';
import { clamp, distance } from './random.js';
import { applyEffort, canSprint, tiredSpeedScale } from './stamina.js';

export const PLAYER_RADIUS = 15;
const BASE_SPEED = 228; // pixels per second at pace 1.0
const SPRINT_BOOST = 1.38;

export function pitchPoint(team, slot, attackDir) {
  // slot.x runs toward the attacked goal; mirror it for the team defending
  // the right-hand goal so both shapes face the right way.
  const fx = attackDir > 0 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.left + fx * (PITCH.right - PITCH.left),
    y: PITCH.top + slot.y * (PITCH.bottom - PITCH.top),
  };
}

export function createTeam(teamIndex, attackDir) {
  const def = TEAMS[teamIndex];
  return FORMATION.map((slot, i) => {
    const home = pitchPoint(teamIndex, slot, attackDir);
    return {
      team: teamIndex,
      index: i,
      role: slot.role,
      name: def.names[i],
      x: home.x,
      y: home.y,
      homeX: home.x,
      homeY: home.y,
      vx: 0,
      vy: 0,
      facing: attackDir > 0 ? 0 : Math.PI,
      pace: slot.pace,
      skill: slot.skill,
      stamina: 1,
      runPhase: Math.random() * Math.PI * 2,
      tackleCooldown: 0,
      diveTimer: 0,
      celebrate: 0,
      jump: 0, // seconds left in a header jump, drawn as a leap
      kneeSlide: 0, // seconds left in a scorer's knee-slide celebration
    };
  });
}

export function resetTeamPositions(players, attackDir) {
  for (const p of players) {
    const home = pitchPoint(p.team, FORMATION[p.index], attackDir);
    p.homeX = home.x;
    p.homeY = home.y;
    p.x = home.x;
    p.y = home.y;
    p.vx = 0;
    p.vy = 0;
    p.tackleCooldown = 0;
    p.diveTimer = 0;
  }
}

// Move a player toward a target point. Sprinting drains stamina and a
// tired player is slower, which is what makes pressing a real decision.
export function movePlayerToward(p, targetX, targetY, dt, wantSprint) {
  const dx = targetX - p.x;
  const dy = targetY - p.y;
  const dist = Math.hypot(dx, dy);
  const sprinting = wantSprint && canSprint(p) && dist > 26;
  const speed = BASE_SPEED * p.pace * tiredSpeedScale(p) * (sprinting ? SPRINT_BOOST : 1);
  if (dist > 2) {
    const step = Math.min(dist, speed * dt);
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.x += (dx / dist) * step;
    p.y += (dy / dist) * step;
    p.facing = Math.atan2(dy, dx);
    p.runPhase += dt * (sprinting ? 13 : 9);
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  applyEffort(p, sprinting ? 'sprint' : dist > 26 ? 'jog' : 'walk', dt);
  p.x = clamp(p.x, PITCH.left - 30, PITCH.right + 30);
  p.y = clamp(p.y, PITCH.top - 16, PITCH.bottom + 16);
  return sprinting;
}

export function dribbleBallWith(p, ball, dt) {
  // Keep the ball a stride ahead of the dribbler, knocked on in bursts.
  const ahead = PLAYER_RADIUS + 10;
  const tx = p.x + Math.cos(p.facing) * ahead;
  const ty = p.y + Math.sin(p.facing) * ahead;
  const pull = Math.min(1, dt * 14);
  ball.x += (tx - ball.x) * pull;
  ball.y += (ty - ball.y) * pull;
  ball.vx = p.vx;
  ball.vy = p.vy;
}

export function nearestPlayer(players, point, exclude = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p === exclude) continue;
    const d = distance(p, point);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function tryTackle(tackler, carrier, rng) {
  // Returns 'won', 'foul' or 'missed'. Only a challenge from directly
  // behind the carrier's run is a foul; side-on tackles can win cleanly.
  const d = distance(tackler, carrier);
  if (d > PLAYER_RADIUS * 2.8) return 'missed';
  const behind = Math.cos(carrier.facing - Math.atan2(tackler.y - carrier.y, tackler.x - carrier.x)) < -0.72;
  const clean = rng.chance(0.5 + tackler.skill * 0.28 - carrier.skill * 0.18);
  if (clean && !behind) return 'won';
  // A challenge from behind is a foul only when it actually catches
  // the man; often the carrier rides it and the referee waves play on.
  if (behind && rng.chance(0.4)) return 'foul';
  if (!behind && rng.chance(0.06)) return 'foul';
  return 'missed';
}
