// Drawing the world: alpine backdrop, crowd, pitch markings, players and
// the ball. Broadcast framing — a shallow tilt, floodlit morning light,
// kits you can tell apart at a glance.

import { PITCH, TEAMS, VIEW } from './config.js';
import { BALL_RADIUS, ballSpeed } from './ball.js';
import { PLAYER_RADIUS } from './players.js';
import { bestTwoPassTargets, goalPoint, pressingJobs } from './ai.js';

export function drawBackdrop(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, 190);
  sky.addColorStop(0, '#7fb2e5');
  sky.addColorStop(0.6, '#bcd9f2');
  sky.addColorStop(1, '#e8f2e4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Snow-capped peaks behind the far stand.
  ctx.fillStyle = '#5d7fa6';
  peak(ctx, -40, 190, 330, 52);
  peak(ctx, 250, 190, 470, 26);
  peak(ctx, 620, 190, 420, 44);
  peak(ctx, 960, 190, 380, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  peakCap(ctx, 250, 190, 470, 26);
  peakCap(ctx, 960, 190, 380, 30);

  // Morning sun, top right.
  const sun = ctx.createRadialGradient(1140, 52, 6, 1140, 52, 90);
  sun.addColorStop(0, 'rgba(255,244,190,0.95)');
  sun.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(1020, 0, 260, 170);

  drawStand(ctx, state);
  drawFloodlights(ctx);
}

function peak(ctx, x, baseY, width, topY) {
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x + width / 2, topY);
  ctx.lineTo(x + width, baseY);
  ctx.closePath();
  ctx.fill();
}

function peakCap(ctx, x, baseY, width, topY) {
  const cx = x + width / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 34, topY + 30);
  ctx.lineTo(cx, topY);
  ctx.lineTo(cx + 34, topY + 30);
  ctx.lineTo(cx + 14, topY + 22);
  ctx.lineTo(cx, topY + 32);
  ctx.lineTo(cx - 14, topY + 22);
  ctx.closePath();
  ctx.fill();
}

const CROWD_COLORS = ['#d7263d', '#f5f1e6', '#2456c8', '#f2c14e', '#39c2a5', '#e8e8e8', '#8a5a44', '#31435f'];

function drawStand(ctx, state) {
  const top = 118;
  const bottom = PITCH.top - 4;
  ctx.fillStyle = '#26324a';
  ctx.fillRect(0, top, VIEW.width, bottom - top);
  ctx.fillStyle = '#1b2438';
  ctx.fillRect(0, top, VIEW.width, 8);
  // Rows of supporters; they bounce harder after a goal.
  const excitement = state.phase === 'goal' ? 5 : 1.6;
  for (let row = 0; row < 4; row++) {
    const y = top + 16 + row * 11;
    for (let x = 8; x < VIEW.width; x += 13) {
      const seed = (x * 7 + row * 131) % CROWD_COLORS.length;
      const bounce = Math.sin(state.time * 3 + x * 0.11 + row) * excitement;
      ctx.fillStyle = CROWD_COLORS[seed];
      ctx.beginPath();
      ctx.arc(x, y + bounce * 0.4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Flags along the stand.
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 140;
    const wave = Math.sin(state.time * 2.4 + i * 1.3) * 3;
    ctx.strokeStyle = '#dfe6f2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, top + 4);
    ctx.lineTo(x, top - 22);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? TEAMS[1].shirt : TEAMS[0].shirt;
    ctx.beginPath();
    ctx.moveTo(x, top - 22);
    ctx.lineTo(x + 26, top - 17 + wave);
    ctx.lineTo(x, top - 11);
    ctx.closePath();
    ctx.fill();
  }
  // Advertising boards between stand and pitch.
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(0, bottom, VIEW.width, 6);
}

function drawFloodlights(ctx) {
  for (const x of [70, VIEW.width - 70]) {
    ctx.strokeStyle = '#3a4763';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.lineTo(x, 66);
    ctx.stroke();
    ctx.fillStyle = '#2c3750';
    ctx.fillRect(x - 22, 44, 44, 22);
    ctx.fillStyle = '#fff6cf';
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) ctx.fillRect(x - 18 + i * 14, 48 + j * 9, 9, 6);
    }
  }
}

export function drawPitch(ctx) {
  const { left, right, top, bottom } = PITCH;
  // Mown stripes.
  const stripes = 12;
  const stripeW = (right - left) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#3f9e4d' : '#47ab55';
    ctx.fillRect(left + i * stripeW, top, stripeW + 1, bottom - top);
  }
  // Surround apron.
  ctx.fillStyle = '#35853f';
  ctx.fillRect(0, bottom, VIEW.width, VIEW.height - bottom);
  ctx.fillRect(0, top, left, bottom - top);
  ctx.fillRect(right, top, VIEW.width - right, bottom - top);

  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.beginPath();
  ctx.moveTo(midX, top);
  ctx.lineTo(midX, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, PITCH.circleRadius, 0, Math.PI * 2);
  ctx.stroke();
  spot(ctx, midX, midY);

  drawBox(ctx, left, 1, midY);
  drawBox(ctx, right, -1, midY);
  drawGoal(ctx, left, -1, midY);
  drawGoal(ctx, right, 1, midY);

  // Corner arcs.
  for (const [cx, cy, a0] of [[left, top, 0], [right, top, Math.PI / 2], [right, bottom, Math.PI], [left, bottom, -Math.PI / 2]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function spot(ctx, x, y) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBox(ctx, goalX, inward, midY) {
  const boxX = goalX + inward * PITCH.boxDepth;
  ctx.strokeRect(
    Math.min(goalX, boxX), midY - PITCH.boxHalfWidth,
    PITCH.boxDepth, PITCH.boxHalfWidth * 2,
  );
  const sixX = goalX + inward * PITCH.sixDepth;
  ctx.strokeRect(
    Math.min(goalX, sixX), midY - PITCH.sixHalfWidth,
    PITCH.sixDepth, PITCH.sixHalfWidth * 2,
  );
  const spotX = goalX + inward * PITCH.spotDistance;
  spot(ctx, spotX, midY);
  ctx.beginPath();
  ctx.arc(spotX, midY, 52, inward > 0 ? -0.95 : Math.PI - 0.95, inward > 0 ? 0.95 : Math.PI + 0.95);
  ctx.stroke();
}

function drawGoal(ctx, goalX, outward, midY) {
  const x0 = outward > 0 ? goalX : goalX - PITCH.goalDepth;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, midY - PITCH.goalHalfWidth, PITCH.goalDepth, PITCH.goalHalfWidth * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const gx = x0 + (PITCH.goalDepth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, midY - PITCH.goalHalfWidth);
    ctx.lineTo(gx, midY + PITCH.goalHalfWidth);
    ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const gy = midY - PITCH.goalHalfWidth + (PITCH.goalHalfWidth * 2 / 7) * i;
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x0 + PITCH.goalDepth, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(goalX, midY - PITCH.goalHalfWidth);
  ctx.lineTo(goalX, midY + PITCH.goalHalfWidth);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const py of [midY - PITCH.goalHalfWidth, midY + PITCH.goalHalfWidth]) {
    ctx.beginPath();
    ctx.arc(goalX, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawBall(ctx, ball) {
  // Motion trail so a struck ball reads at speed.
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.08 + (i / ball.trail.length) * 0.3})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  // Speed streaks behind a struck ball.
  const speed = ballSpeed(ball);
  if (speed > 180) {
    const ux = ball.vx / speed;
    const uy = ball.vy / speed;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const off of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(ball.x - ux * 16 - uy * off, ball.y - uy * 16 + ux * off);
      ctx.lineTo(ball.x - ux * (28 + speed * 0.03) - uy * off, ball.y - uy * (28 + speed * 0.03) + ux * off);
      ctx.stroke();
    }
  }
  const lift = ball.height * 20;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + lift * 0.4, ball.y + 6, BALL_RADIUS * (1 - ball.height * 0.25), BALL_RADIUS * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = BALL_RADIUS * 1.3 * (1 + ball.height * 0.22);
  // Glow ring so the ball never gets lost against the kits.
  ctx.strokeStyle = 'rgba(255,228,94,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r + 3.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22304a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#22304a';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + ball.x * 0.02;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.68, ball.y - lift + Math.sin(a) * r * 0.68, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPlayer(ctx, p, isActive, hasBall, state = null) {
  const team = TEAMS[p.team];
  const shirt = p.role === 'GK' ? team.keeperShirt : team.shirt;
  const shirtDark = p.role === 'GK' ? '#c99327' : team.shirtDark;
  const running = Math.hypot(p.vx, p.vy) > 12;
  const stride = running ? Math.sin(p.runPhase) * 5 : 0;
  const dive = p.diveTimer > 0 ? (p.diveDir || 1) * 16 : 0;
  const celebrateLift = p.celebrate > 0 ? Math.abs(Math.sin(p.celebrate * 7)) * 7 : 0;
  const x = p.x;
  const y = p.y - celebrateLift;
  const shooting = hasBall && state && state.shotCharge > 0.05;
  const SCALE = 1.42;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, p.y + PLAYER_RADIUS + 5, PLAYER_RADIUS * 1.15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive || hasBall) {
    // Ball-carrier / controlled ring: double ring with a direction tick.
    ctx.strokeStyle = hasBall ? '#ffe45e' : 'rgba(255,228,94,0.8)';
    ctx.lineWidth = hasBall ? 4 : 3;
    ctx.beginPath();
    ctx.ellipse(x, p.y + PLAYER_RADIUS + 5, PLAYER_RADIUS + 11, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, p.y + PLAYER_RADIUS + 5, PLAYER_RADIUS + 16, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    const tx = x + Math.cos(p.facing) * (PLAYER_RADIUS + 14);
    const ty = p.y + PLAYER_RADIUS + 5 + Math.sin(p.facing) * 10;
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(p.facing) * 8, ty + Math.sin(p.facing) * 4);
    ctx.lineTo(tx - Math.sin(p.facing) * 5, ty + Math.cos(p.facing) * 3);
    ctx.lineTo(tx + Math.sin(p.facing) * 5, ty - Math.cos(p.facing) * 3);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(x, p.y);
  ctx.scale(SCALE, SCALE);
  ctx.translate(-x, -p.y);
  if (p.diveTimer > 0) {
    // Full-stretch dive: the whole body tips toward the ball side.
    ctx.translate(x, y + 10);
    ctx.rotate((p.diveDir || 1) * 1.05);
    ctx.translate(-x, -(y + 10));
  }
  // Lean into the run / wind up the shot.
  const lean = shooting ? -0.12 : running ? Math.max(-0.1, Math.min(0.1, p.vx * 0.0004)) : 0;
  if (lean) {
    ctx.translate(x, y + 8);
    ctx.rotate(lean);
    ctx.translate(-x, -(y + 8));
  }

  // Legs and socks. A charged shot winds the striking leg back.
  ctx.strokeStyle = team.socks;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (shooting) {
    const back = Math.cos(p.facing) >= 0 ? -1 : 1;
    ctx.moveTo(x - 4, y + 6);
    ctx.lineTo(x - 6, y + PLAYER_RADIUS + 3);
    ctx.moveTo(x + 4, y + 6);
    ctx.lineTo(x + 4 + back * 13, y + 10);
    ctx.lineTo(x + 4 + back * 17, y + 16);
  } else {
    ctx.moveTo(x - 4, y + 6);
    ctx.lineTo(x - 5 - stride * 0.5, y + PLAYER_RADIUS + 3);
    ctx.moveTo(x + 4, y + 6);
    ctx.lineTo(x + 5 + stride * 0.5, y + PLAYER_RADIUS + 3);
  }
  ctx.stroke();

  // Shorts.
  ctx.fillStyle = team.shorts;
  roundRect(ctx, x - 8, y + 1, 16, 8, 3);
  ctx.fill();

  // Shirt with a darker side panel and the squad number.
  ctx.fillStyle = shirt;
  roundRect(ctx, x - 10, y - 13, 20, 16, 6);
  ctx.fill();
  ctx.fillStyle = shirtDark;
  roundRect(ctx, x + 3, y - 13, 7, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.index + 1), x - 2, y - 1);

  // Arms: out for balance while running, up in celebration, stretched on a dive.
  ctx.strokeStyle = shirtDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (p.celebrate > 0) {
    ctx.moveTo(x - 9, y - 9);
    ctx.lineTo(x - 15, y - 20);
    ctx.moveTo(x + 9, y - 9);
    ctx.lineTo(x + 15, y - 20);
  } else if (p.diveTimer > 0) {
    ctx.moveTo(x - 9, y - 8);
    ctx.lineTo(x - 14, y - 8 + dive * 0.5);
    ctx.moveTo(x + 9, y - 8);
    ctx.lineTo(x + 14, y - 8 + dive * 0.5);
  } else {
    ctx.moveTo(x - 9, y - 9);
    ctx.lineTo(x - 13, y - 2 + stride * 0.4);
    ctx.moveTo(x + 9, y - 9);
    ctx.lineTo(x + 13, y - 2 - stride * 0.4);
  }
  ctx.stroke();

  // Head.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(x, y - 19, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath();
  ctx.arc(x, y - 21.5, 6.2, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Name tag for the ball carrier and the controlled player.
  if (hasBall || isActive) {
    ctx.font = 'bold 12.5px system-ui, sans-serif';
    const label = `${p.name.toUpperCase()} · ${p.role}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(10,18,34,0.88)';
    roundRect(ctx, x - w / 2, y - 56, w, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, y - 42);
  }

  // Stamina bar, labelled for the carrier so the sprint cost reads.
  const bw = 38;
  const by = p.y + PLAYER_RADIUS + 14;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = p.stamina > 0.35 ? '#7ee787' : '#ffb454';
  ctx.fillRect(x - bw / 2, by, bw * p.stamina, 5);
  if (hasBall || isActive) {
    ctx.font = 'bold 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,18,34,0.85)';
    const label = `STAMINA ${Math.round(p.stamina * 100)}%`;
    const w = ctx.measureText(label).width + 8;
    roundRect(ctx, x - w / 2, by + 7, w, 13, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, by + 17);
  }
}

// Broadcast tactical overlay: the decision on the ball, drawn. A charged
// shot shows its trajectory to the far post; the carrier's pass and
// through-ball lanes are arrowed; the pressing hunter and screening
// defender are marked; a corner shows its three attacking zones and the
// cross arc. This is the same logic the AI plays by, made visible.
export function drawTacticalOverlay(ctx, state) {
  const ball = state.ball;
  const carrier = ball.owner;

  if (state.corner) {
    drawCornerOverlay(ctx, state);
  }

  if (carrier && state.phase === 'play') {
    const dir = state.attackDir[carrier.team];
    const goal = goalPoint(dir);
    // Pass lanes.
    const lanes = bestTwoPassTargets(carrier, state.teams[carrier.team], state.teams[1 - carrier.team], dir);
    for (const lane of lanes) {
      drawLaneArrow(ctx, ball.x, ball.y, lane.target.x, lane.target.y, lane.through ? '#ffe45e' : 'rgba(255,255,255,0.85)', lane.through ? 'THROUGH' : 'PASS');
      ctx.strokeStyle = lane.through ? '#ffe45e' : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lane.mate.x, lane.mate.y + PLAYER_RADIUS + 5, PLAYER_RADIUS + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Pressing jobs of the defending team.
    const { hunter, screen } = pressingJobs(state.teams[1 - carrier.team], ball, state.attackDir[1 - carrier.team]);
    if (hunter) drawPressMark(ctx, hunter, carrier, 'PRESS');
    if (screen) drawPressMark(ctx, screen, carrier, 'SCREEN');
    // Shot trajectory while charging.
    if (state.shotCharge > 0.05) {
      const farPostY = goal.y + (carrier.y < goal.y ? PITCH.goalHalfWidth - 8 : -PITCH.goalHalfWidth + 8);
      drawShotArc(ctx, ball.x, ball.y, goal.x, farPostY, state.shotCharge);
    }
  } else if (!carrier && ball.cornerLive && state.corner) {
    // handled by corner overlay
  }
}

function drawLaneArrow(ctx, x0, y0, x1, y1, color, label) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 6]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - 0.42) * 16, y1 - Math.sin(a - 0.42) * 16);
  ctx.lineTo(x1 - Math.cos(a + 0.42) * 16, y1 - Math.sin(a + 0.42) * 16);
  ctx.closePath();
  ctx.fill();
  const a2 = Math.atan2(y1 - y0, x1 - x0);
  const mx = (x0 + x1) / 2 - Math.sin(a2) * 18;
  const my = (y0 + y1) / 2 + Math.cos(a2) * 18 - 6;
  ctx.font = 'bold 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(10,18,34,0.85)';
  roundRect(ctx, mx - w / 2, my - 10, w, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, mx, my + 1);
  ctx.restore();
}

function drawShotArc(ctx, x0, y0, x1, y1, charge) {
  ctx.save();
  ctx.strokeStyle = '#ff5a3c';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 - 26 - charge * 30;
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffe45e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x1, y1, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1 - 17, y1);
  ctx.lineTo(x1 + 17, y1);
  ctx.moveTo(x1, y1 - 17);
  ctx.lineTo(x1, y1 + 17);
  ctx.stroke();
  ctx.restore();
}

function drawPressMark(ctx, p, carrier, label) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,90,60,0.75)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(carrier.x, carrier.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Chevron over the presser.
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 52);
  ctx.lineTo(p.x - 9, p.y - 64);
  ctx.lineTo(p.x + 9, p.y - 64);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(label).width + 8;
  ctx.fillStyle = 'rgba(10,18,34,0.85)';
  roundRect(ctx, p.x - w / 2, p.y - 80, w, 13, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, p.x, p.y - 70);
  ctx.restore();
}

function drawCornerOverlay(ctx, state) {
  const c = state.corner;
  ctx.save();
  for (const a of c.assignments) {
    ctx.strokeStyle = 'rgba(255,228,94,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(a.spot.x, a.spot.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,18,34,0.85)';
    const label = a.spot.role.toUpperCase().replace('-', ' ');
    const w = ctx.measureText(label).width + 8;
    roundRect(ctx, a.spot.x - w / 2, a.spot.y - 34, w, 13, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, a.spot.x, a.spot.y - 24);
  }
  // Cross arc from the flag to the landing corridor.
  ctx.strokeStyle = '#ffe45e';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(state.ball.x, state.ball.y);
  const mx = (state.ball.x + c.landing.x) / 2;
  const my = (state.ball.y + c.landing.y) / 2 - 40;
  ctx.quadraticCurveTo(mx, my, c.landing.x, c.landing.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(c.landing.x, c.landing.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.spin);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
