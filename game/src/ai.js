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
// shifted toward the ball, pushed up when their team has it. The whole
// block slides ball-side, so the team stays compact around the play
// instead of stretching across the pitch.
export function supportTarget(p, ball, teamHasBall, attackDir) {
  const shift = shapeShift(ball);
  const push = teamHasBall ? attackDir * 46 : -attackDir * 22;
  return {
    x: clamp(p.homeX + shift.x + push, PITCH.left + 8, PITCH.right - 8),
    y: clamp(p.homeY + shift.y, PITCH.top + 8, PITCH.bottom - 8),
  };
}

// The block's slide toward the ball: stronger across the pitch than
// along it, which is what keeps the far side tucked in.
export function shapeShift(ball) {
  return {
    x: (ball.x - (PITCH.left + PITCH.right) / 2) * 0.34,
    y: (ball.y - (PITCH.top + PITCH.bottom) / 2) * 0.3,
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
// Inside a counter-press the carrier is rushed: the pass comes earlier
// and the through ball is on sooner, because the hunt is already there.
export function carrierDecision(carrier, ball, opponents, attackDir, difficulty, rng, counterPressing = false) {
  const goal = goalPoint(attackDir);
  const distToGoal = distance(carrier, goal);
  const pressure = pressureOnCarrier(carrier, opponents, counterPressing);
  const shootingRange = 285 * (0.65 + difficulty.aiShoot * 0.5);
  const angleOk = Math.abs(carrier.y - goal.y) < 210;
  if (distToGoal < shootingRange && angleOk && rng.chance(0.26 + difficulty.aiShoot * 0.34)) return 'shoot';
  if (pressure > 0.55 && rng.chance(0.65)) return rng.chance(counterPressing ? 0.42 : 0.3) ? 'through' : 'pass';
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

// --- Counter-pressing ------------------------------------------------------
// The five seconds after a turnover are the best pressing window in
// football: the side that just lost the ball hunts it straight back
// while the new carrier is still turning. match.js opens the window on
// every change of possession; these helpers say who hunts and how hard.

export const COUNTER_PRESS_SECONDS = 4.5;

export function counterPressJobs(defenders, ball, attackDir) {
  const { hunter, screen } = pressingJobs(defenders, ball, attackDir);
  // A third man joins the hunt in the counter-press: the nearest of the
  // rest squeezes the carrier's blind side.
  const outfield = defenders.filter((p) => p.role !== 'GK' && p !== hunter && p !== screen);
  const squeeze = nearestPlayer(outfield, ball);
  return { hunter, screen, squeeze };
}

// How rushed the carrier is: inside a counter-press the safe decision
// has to come a beat earlier, which is where turnovers breed.
export function pressureOnCarrier(carrier, opponents, counterPressing) {
  const nearest = nearestPlayer(opponents, carrier);
  if (!nearest) return 0;
  const d = distance(nearest, carrier);
  const base = clamp(1 - d / 190, 0, 1);
  return clamp(base * (counterPressing ? 1.18 : 1), 0, 1);
}

// --- Overlapping runs --------------------------------------------------------
// When a wide team-mate has the ball in the final third, the full-back
// on that side sprints beyond him toward the byline: the overlap turns
// a safe wide pass into a two-against-one and a cutback chance.

export function overlapTarget(p, carrier, attackDir) {
  if (!carrier || carrier.team !== p.team) return null;
  if (p.role !== 'DF') return null;
  const midY = (PITCH.top + PITCH.bottom) / 2;
  // Only the wide full-backs overlap; the centre-backs hold the line.
  if (Math.abs(p.homeY - midY) < 120) return null;
  const sameSide = Math.sign(p.homeY - midY) === Math.sign(carrier.y - midY) || Math.abs(carrier.y - midY) < 70;
  if (!sameSide) return null;
  const goal = goalPoint(attackDir);
  const carrierProgress = (carrier.x - (attackDir > 0 ? PITCH.left : PITCH.right)) * attackDir;
  const pitchLength = PITCH.right - PITCH.left;
  if (carrierProgress < pitchLength * 0.52) return null; // only once the attack is set
  const beyond = carrier.x + attackDir * 150;
  return {
    x: clamp(beyond, PITCH.left + 12, PITCH.right - 12),
    y: clamp(carrier.y + Math.sign(p.homeY - midY || 1) * 96, PITCH.top + 14, PITCH.bottom - 14),
    goalX: goal.x,
  };
}
