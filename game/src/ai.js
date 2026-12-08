// Team AI: who presses, who supports, where the keeper stands, and what
// an AI ball-carrier decides to do. The human's team-mates use the same
// support logic, so shaping a move works on both sides of the ball.

import { PITCH } from './config.js';
import { clamp, distance } from './random.js';
import { nearestPlayer } from './players.js';

export function goalPoint(attackDir) {
  const midY = (PITCH.top + PITCH.bottom) / 2;
  return { x: attackDir > 0 ? PITCH.right : PITCH.left, y: midY };
}

export function ownGoalPoint(attackDir) {
  const midY = (PITCH.top + PITCH.bottom) / 2;
  return { x: attackDir > 0 ? PITCH.left : PITCH.right, y: midY };
}

// Where a player without the ball should drift: their formation slot
// shifted toward the ball, pushed up when their team has it.
export function supportTarget(p, ball, teamHasBall, attackDir) {
  const shiftX = (ball.x - (PITCH.left + PITCH.right) / 2) * 0.34;
  const shiftY = (ball.y - (PITCH.top + PITCH.bottom) / 2) * 0.22;
  const push = teamHasBall ? attackDir * 46 : -attackDir * 22;
  return {
    x: clamp(p.homeX + shiftX + push, PITCH.left + 8, PITCH.right - 8),
    y: clamp(p.homeY + shiftY, PITCH.top + 8, PITCH.bottom - 8),
  };
}

// The keeper guards the line, tracking the ball's angle, and steps out
// when a loose ball rolls close.
export function keeperTarget(keeper, ball, attackDir, ballLoose) {
  const goal = ownGoalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const ballDist = distance(ball, goal);
  const stepOut = ballLoose && ballDist < 170 ? 44 : 16;
  const angle = Math.atan2(ball.y - midY, Math.abs(ball.x - goal.x) + 60);
  return {
    x: goal.x + (attackDir > 0 ? stepOut : -stepOut),
    y: clamp(midY + Math.tan(angle) * stepOut * 1.6, midY - PITCH.goalHalfWidth - 8, midY + PITCH.goalHalfWidth + 8),
  };
}

// Pick the two defenders with pressing jobs: the nearest hunts the ball,
// the second blocks the lane to goal. Everyone else holds shape.
export function pressingJobs(defenders, ball, attackDir) {
  const outfield = defenders.filter((p) => p.role !== 'GK');
  const hunter = nearestPlayer(outfield, ball);
  const goal = ownGoalPoint(attackDir);
  let screen = null;
  let screenScore = Infinity;
  for (const p of outfield) {
    if (p === hunter) continue;
    const lane = {
      x: ball.x + (goal.x - ball.x) * 0.38,
      y: ball.y + (goal.y - ball.y) * 0.38,
    };
    const score = distance(p, lane);
    if (score < screenScore) {
      screenScore = score;
      screen = p;
    }
  }
  return { hunter, screen };
}

// What an AI carrier does this tick: 'shoot', 'pass', 'through' or 'dribble'.
export function carrierDecision(carrier, ball, opponents, attackDir, difficulty, rng) {
  const goal = goalPoint(attackDir);
  const distToGoal = distance(carrier, goal);
  const pressure = nearestPlayer(opponents, carrier);
  const pressureDist = pressure ? distance(pressure, carrier) : 999;
  const shootingRange = 250 * (0.65 + difficulty.aiShoot * 0.5);
  const angleOk = Math.abs(carrier.y - goal.y) < 200;
  if (distToGoal < shootingRange && angleOk && rng.chance(0.2 + difficulty.aiShoot * 0.3)) return 'shoot';
  if (pressureDist < 62 && rng.chance(0.6)) return rng.chance(0.3) ? 'through' : 'pass';
  if (distToGoal > 430 && rng.chance(0.16)) return 'pass';
  if (rng.chance(0.05)) return 'pass';
  return 'dribble';
}

// Best team-mate to pass to: open, ahead of the ball, not the keeper
// unless the carrier is under heavy pressure.
export function bestPassTarget(carrier, mates, opponents, attackDir, through = false) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    if (mate === carrier) continue;
    const ahead = (mate.x - carrier.x) * attackDir;
    const openness = Math.min(...opponents.map((o) => distance(o, mate)));
    let score = openness * 1.4 + ahead * 0.9 - distance(carrier, mate) * 0.25;
    if (through) score += ahead * 1.6;
    if (mate.role === 'GK') score -= 260;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function leadTargetForPass(mate, through, attackDir) {
  // Lead the receiver: aim where they will be, a stride in front.
  const lead = through ? 130 : 42;
  return {
    x: clamp(mate.x + attackDir * lead + (mate.vx || 0) * 0.35, PITCH.left + 10, PITCH.right - 10),
    y: clamp(mate.y + (mate.vy || 0) * 0.35, PITCH.top + 10, PITCH.bottom - 10),
  };
}

// The carrier's two best outlets, ranked the same way pass() ranks them:
// the safest pass and the through ball into the channel. The broadcast
// overlay draws both lanes so the decision on the ball is visible.
export function bestTwoPassTargets(carrier, mates, opponents, attackDir) {
  const through = bestPassTarget(carrier, mates, opponents, attackDir, true);
  // The safe outlet is the best *other* mate, so both lanes are real
  // options rather than the same run drawn twice.
  const others = mates.filter((m) => m !== through);
  const safe = bestPassTarget(carrier, others, opponents, attackDir, false);
  const out = [];
  if (safe) out.push({ mate: safe, through: false, target: leadTargetForPass(safe, false, attackDir) });
  if (through) out.push({ mate: through, through: true, target: leadTargetForPass(through, true, attackDir) });
  return out;
}

// --- Corner routines -----------------------------------------------------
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

// How likely the attacker wins the header: skill and a free run beat a
// tight marker; a defender goalside and close usually clears it.
export function headerChance(attacker, markerDist) {
  const base = 0.26 + attacker.skill * 0.3;
  const marking = clamp((markerDist - 18) / 110, -0.2, 0.22);
  return clamp(base + marking, 0.08, 0.85);
}

// Keeper positioning against a cross: shade the near post while the ball
// is wide, then attack anything dropping inside the six-yard box.
export function keeperCrossTarget(keeper, ball, attackDir, fromTop) {
  const goal = ownGoalPoint(attackDir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const nearSign = fromTop ? -1 : 1;
  const ballDist = distance(ball, goal);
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
