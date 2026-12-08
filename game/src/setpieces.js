// Set-piece geometry: where corners and free kicks are aimed, where
// attackers split the box, where the wall stands, and who wins the
// header. Pure positions and chances — match.js runs the routines, the
// broadcast telestration draws the zones these functions name.

import { PITCH } from './config.js';
import { clamp } from './random.js';
import { goalPoint, ownGoalPoint } from './ai.js';

// --- Corners -------------------------------------------------------------
// A corner is a rehearsed play, not a loose ball: the taker swings it to
// the penalty-spot corridor while three attackers split the box (near
// post, penalty spot, far post) and the defence marks man-to-man with
// the keeper shading the near post.

export function cornerLandingSpot(attackDir, fromTop) {
  const goal = goalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  // Aim just beyond the penalty spot, bending away from the near post.
  return {
    x: goal.x - attackDir * (PITCH.spotDistance + 14),
    y: midY + (fromTop ? 26 : -26),
  };
}

export function cornerAttackSpots(attackDir, fromTop) {
  const goal = goalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const nearSign = fromTop ? -1 : 1;
  return [
    { role: 'near-post', x: goal.x - attackDir * 34, y: midY + nearSign * (PITCH.goalHalfWidth - 10) },
    { role: 'penalty-spot', x: goal.x - attackDir * PITCH.spotDistance, y: midY },
    { role: 'far-post', x: goal.x - attackDir * 44, y: midY - nearSign * (PITCH.goalHalfWidth + 16) },
    { role: 'edge', x: goal.x - attackDir * (PITCH.boxDepth + 26), y: midY },
  ];
}

// --- Free kicks ----------------------------------------------------------
// A foul outside the box becomes a rehearsed routine too: a three-man
// wall on the line to goal, the keeper guarding the far side, and the
// taker choosing between bending it over the wall or whipping a cross
// to the far-post corridor for the header contest.

export const WALL_DISTANCE = 92; // the ten-yard line, in pitch pixels
export const WALL_SIZE = 3;

export function freeKickWallSpots(spot, attackDir, count = WALL_SIZE) {
  const goal = goalPoint(attackDir);
  const dx = goal.x - spot.x;
  const dy = goal.y - spot.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const wallX = spot.x + ux * WALL_DISTANCE;
  const wallY = spot.y + uy * WALL_DISTANCE;
  const spots = [];
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * 21;
    spots.push({
      x: clamp(wallX - uy * off, PITCH.left + 10, PITCH.right - 10),
      y: clamp(wallY + ux * off, PITCH.top + 10, PITCH.bottom - 10),
    });
  }
  return spots;
}

// Where a whipped free kick lands: the far-post corridor, beyond the
// wall side, so the header contest happens away from the keeper.
export function freeKickDeliveryTarget(spot, attackDir) {
  const goal = goalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const farSign = spot.y < midY ? 1 : -1;
  return {
    x: goal.x - attackDir * (PITCH.spotDistance + 6),
    y: midY + farSign * (PITCH.goalHalfWidth - 6),
  };
}

export function freeKickAttackSpots(spot, attackDir) {
  const goal = goalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const farSign = spot.y < midY ? 1 : -1;
  return [
    { role: 'far-post', x: goal.x - attackDir * 40, y: midY + farSign * (PITCH.goalHalfWidth - 4) },
    { role: 'penalty-spot', x: goal.x - attackDir * PITCH.spotDistance, y: midY },
    { role: 'edge', x: goal.x - attackDir * (PITCH.boxDepth + 30), y: midY - farSign * 40 },
  ];
}

// Close enough and central enough to bend it over the wall directly?
export function freeKickIsShootingRange(spot, attackDir) {
  const goal = goalPoint(attackDir);
  const dist = Math.hypot(goal.x - spot.x, goal.y - spot.y);
  return dist < 330 && Math.abs(spot.y - goal.y) < 190;
}

// How much of the goal the wall covers from the taker's view: the
// direct shot has to bend around or over it, so a well-set wall pushes
// the finish toward the far corner and the keeper's side.
export function wallCoverage(spot, attackDir) {
  const goal = goalPoint(attackDir);
  const dist = Math.hypot(goal.x - spot.x, goal.y - spot.y);
  const angle = Math.abs(Math.atan2(spot.y - goal.y, Math.abs(goal.x - spot.x)));
  return clamp(0.62 - dist / 1400 - angle * 0.25, 0.18, 0.6);
}

// --- The header contest ----------------------------------------------------
// How likely the attacker wins the header: skill and a free run beat a
// tight marker; a defender goalside and close usually clears it.
export function headerChance(attacker, markerDist) {
  const base = 0.2 + attacker.skill * 0.24;
  const marking = clamp((markerDist - 18) / 110, -0.2, 0.22);
  return clamp(base + marking, 0.06, 0.8);
}

// Keeper positioning against a cross: shade the near post while the ball
// is wide, then attack anything dropping inside the six-yard box.
export function keeperCrossTarget(keeper, ball, attackDir, fromTop) {
  const goal = ownGoalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const nearSign = fromTop ? -1 : 1;
  const ballDist = Math.hypot(ball.x - goal.x, ball.y - goal.y);
  if (ballDist < PITCH.sixDepth + 40 && Math.abs(ball.y - midY) < PITCH.sixHalfWidth) {
    // Come and claim it.
    return { x: ball.x, y: ball.y, claim: true };
  }
  return {
    x: goal.x + (attackDir > 0 ? 14 : -14),
    y: clamp(midY + nearSign * (PITCH.goalHalfWidth * 0.55), midY - PITCH.goalHalfWidth, midY + PITCH.goalHalfWidth),
    claim: false,
  };
}
