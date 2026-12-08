// Broadcast telestration: the analysis graphics a TV director draws
// over live play — passing lanes, the space a through ball attacks,
// the pressing ring, a shot's trajectory, set-piece zones. Drawn like
// television, not like a debug view: curved lanes and soft zones, no
// text tags, so the decision on the ball reads at a glance.

import { PITCH } from './config.js';
import { PLAYER_RADIUS } from './players.js';
import { bestTwoPassTargets, counterPressJobs, goalPoint, pressingJobs } from './ai.js';
import { counterPressingTeam } from './match.js';

export function drawBroadcastTelestration(ctx, state) {
  if (state.corner) drawSetPieceZones(ctx, state.corner.assignments, state.corner.landing, state.ball);
  if (state.freekick) drawFreeKickZones(ctx, state);

  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier || state.phase !== 'play') return;

  const dir = state.attackDir[carrier.team];
  const goal = goalPoint(dir);

  // The carrier's two outlets: the safe lane stays soft, the through
  // ball lights up the space behind the line it is played into.
  const lanes = bestTwoPassTargets(carrier, state.teams[carrier.team], state.teams[1 - carrier.team], dir);
  for (const lane of lanes) {
    if (lane.through) {
      drawThroughBallSpace(ctx, lane.target, dir);
      drawPassingLane(ctx, ball.x, ball.y, lane.target.x, lane.target.y, '#ffe45e', 3.4);
    } else {
      drawPassingLane(ctx, ball.x, ball.y, lane.target.x, lane.target.y, 'rgba(255,255,255,0.8)', 2.4);
    }
    drawReceiverRing(ctx, lane.mate, lane.through);
  }

  // The press: a ring closing on the hunter, a shaded screen zone on
  // the lane to goal. In a counter-press the ring pulses and the
  // squeeze man gets his own closing ring.
  const pressing = counterPressingTeam(state) === 1 - carrier.team;
  const jobs = pressing
    ? counterPressJobs(state.teams[1 - carrier.team], ball, state.attackDir[1 - carrier.team])
    : { ...pressingJobs(state.teams[1 - carrier.team], ball, state.attackDir[1 - carrier.team]), squeeze: null };
  if (jobs.hunter) drawPressingRing(ctx, jobs.hunter, state.time, pressing);
  if (jobs.screen) drawScreenZone(ctx, jobs.screen, carrier, goal);
  if (jobs.squeeze) drawPressingRing(ctx, jobs.squeeze, state.time, true);

  // A charged shot draws its flight to the far corner.
  if (state.shotCharge > 0.05) {
    const farPostY = goal.y + (carrier.y < goal.y ? PITCH.goalHalfWidth - 8 : -PITCH.goalHalfWidth + 8);
    drawShotTrajectory(ctx, ball.x, ball.y, goal.x, farPostY, state.shotCharge);
  }
}

// A curved passing lane with an arrowhead, bowed away from the
// nearest defender's side the way a broadcast analyst draws it.
export function drawPassingLane(ctx, x0, y0, x1, y1, color, width) {
  const c = laneCurvePoint(x0, y0, x1, y1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(c.x, c.y, x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  const a = Math.atan2(y1 - c.y, x1 - c.x);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 + Math.cos(a) * 6, y1 + Math.sin(a) * 6);
  ctx.lineTo(x1 - Math.cos(a - 0.45) * 17, y1 - Math.sin(a - 0.45) * 17);
  ctx.lineTo(x1 - Math.cos(a + 0.45) * 17, y1 - Math.sin(a + 0.45) * 17);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The control point of a lane's curve: offset perpendicular to the
// pass, scaled by its length, so longer lanes bow more.
export function laneCurvePoint(x0, y0, x1, y1) {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(46, len * 0.16);
  return { x: mx - (dy / len) * bow, y: my + (dx / len) * bow };
}

// The space a through ball attacks: a soft gold ellipse behind the
// defensive line, stretched along the run.
export function drawThroughBallSpace(ctx, target, attackDir) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,228,94,0.16)';
  ctx.strokeStyle = 'rgba(255,228,94,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 52, 30, attackDir > 0 ? 0.2 : -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawReceiverRing(ctx, mate, through) {
  ctx.save();
  ctx.strokeStyle = through ? '#ffe45e' : 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(mate.x, mate.y + PLAYER_RADIUS + 5, PLAYER_RADIUS + 8, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// The hunter's ring: tight and still in a normal press, pulsing while
// the counter-press window is open.
export function drawPressingRing(ctx, p, time, counterPressing) {
  const pulse = counterPressing ? Math.sin(time * 9) * 2.4 : 0;
  ctx.save();
  ctx.strokeStyle = counterPressing ? '#ff5a3c' : 'rgba(255,90,60,0.8)';
  ctx.lineWidth = counterPressing ? 3.4 : 2.6;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_RADIUS + 5, PLAYER_RADIUS + 10 + pulse, 10 + pulse * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Closing chevrons above the hunter, broadcast-style.
  ctx.fillStyle = '#ff5a3c';
  const bob = counterPressing ? Math.sin(time * 9) * 2 : 0;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 50 + bob);
  ctx.lineTo(p.x - 9, p.y - 62 + bob);
  ctx.lineTo(p.x + 9, p.y - 62 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The screen's job made visible: a shaded zone on the lane between
// carrier and goal that the screening defender is closing.
export function drawScreenZone(ctx, screen, carrier, goal) {
  const zx = carrier.x + (goal.x - carrier.x) * 0.3;
  const zy = carrier.y + (goal.y - carrier.y) * 0.3;
  ctx.save();
  ctx.fillStyle = 'rgba(255,90,60,0.13)';
  ctx.strokeStyle = 'rgba(255,90,60,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(zx, zy, 46, 30, Math.atan2(goal.y - carrier.y, goal.x - carrier.x), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// A charged shot's flight: a rising arc to the far corner with a
// target ring where the finish is aimed.
export function drawShotTrajectory(ctx, x0, y0, x1, y1, charge) {
  ctx.save();
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(255,228,94,0.95)');
  grad.addColorStop(1, '#ff5a3c');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 - 30 - charge * 34;
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffe45e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x1, y1, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe45e';
  ctx.beginPath();
  ctx.arc(x1, y1, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Corner zones: soft rings on the three attacking spots and the arc
// of the cross into its landing corridor.
export function drawSetPieceZones(ctx, assignments, landing, ball) {
  ctx.save();
  for (const a of assignments) {
    ctx.strokeStyle = 'rgba(255,228,94,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(a.spot.x, a.spot.y, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,228,94,0.1)';
    ctx.fill();
  }
  ctx.strokeStyle = '#ffe45e';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  const mx = (ball.x + landing.x) / 2;
  const my = (ball.y + landing.y) / 2 - 42;
  ctx.quadraticCurveTo(mx, my, landing.x, landing.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ff5a3c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(landing.x, landing.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Free-kick zones: the wall's shadow on the goal and the delivery
// corridor when the cross is the chosen route.
export function drawFreeKickZones(ctx, state) {
  const fk = state.freekick;
  const dir = state.attackDir[fk.team];
  const goal = goalPoint(dir);
  ctx.save();
  if (fk.wall && fk.wall.length) {
    const wx = fk.wall.reduce((s, p) => s + p.x, 0) / fk.wall.length;
    const wy = fk.wall.reduce((s, p) => s + p.y, 0) / fk.wall.length;
    ctx.fillStyle = 'rgba(255,90,60,0.12)';
    ctx.beginPath();
    ctx.moveTo(wx, wy - 34);
    ctx.lineTo(goal.x, goal.y - PITCH.goalHalfWidth);
    ctx.lineTo(goal.x, goal.y + PITCH.goalHalfWidth);
    ctx.lineTo(wx, wy + 34);
    ctx.closePath();
    ctx.fill();
  }
  if (!fk.direct && fk.stage === 'setup') {
    ctx.strokeStyle = '#ffe45e';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(state.ball.x, state.ball.y);
    const mx = (state.ball.x + fk.landing.x) / 2;
    const my = (state.ball.y + fk.landing.y) / 2 - 40;
    ctx.quadraticCurveTo(mx, my, fk.landing.x, fk.landing.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.arc(fk.landing.x, fk.landing.y, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
