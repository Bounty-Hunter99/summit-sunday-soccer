// Attract mode and screenshot staging. The title screen runs a live
// AI-versus-AI match behind the menu, and the ?shot= scenes arrange real
// match states (a charged shot, a goal, the full-time panel) so the
// screenshots are renders of the game's own code.

import { PITCH } from './config.js';
import { placeBall } from './ball.js';
import { createMatch, sayText, startMatch } from './match.js';
import { makeRandom } from './random.js';

export function createDemoMatch() {
  const state = createMatch({ seed: 20261208, mode: 'quick', difficulty: 'pro', demo: true });
  startMatch(state);
  state.phase = 'play';
  state.clockMinutes = 23;
  state.score = [1, 1];
  return state;
}

// Arrange a named scene and return the match state to render.
export function stageScene(name) {
  const rng = makeRandom(77003);
  if (name === 'title') {
    const demo = createMatch({ rng, mode: 'quick', difficulty: 'pro', demo: true });
    startMatch(demo);
    demo.phase = 'play';
    demo.banner = null;
    demo.clockMinutes = 12;
    demo.score = [1, 0];
    return demo;
  }
  if (name === 'shootout') {
    const state = createMatch({ rng, mode: 'shootout', demo: true });
    startMatch(state);
    stageShootoutDecider(state);
    return state;
  }
  const state = createMatch({ rng, mode: 'cup', cupRound: 2, demo: true });
  startMatch(state);
  if (name === 'cover') {
    stageCoverAttack(state);
    return state;
  }
  if (name === 'goal') {
    stageGoalMoment(state);
    return state;
  }
  if (name === 'corner') {
    stageCornerCross(state);
    return state;
  }
  if (name === 'fulltime') {
    stageFullTime(state);
    return state;
  }
  state.phase = 'play';
  return state;
}

function setPlayer(state, team, index, x, y, facing) {
  const p = state.teams[team][index];
  p.x = x;
  p.y = y;
  if (facing !== undefined) p.facing = facing;
  return p;
}

// First half, Summit lead 1-0 and attack the right goal: the move
// reads left to right like a broadcast. Vale winds up a charged shot
// at the edge of the box, Rowan bends a run into the space behind the
// line, Bram overlaps on the far side, Kite offers the safe pass —
// shot trajectory, both lanes, the pressing ring and the screen zone
// all read in one frame, with the full pitch, both goals and both
// teams still in shot and nobody standing idle at the edges.
function stageCoverAttack(state) {
  state.half = 1;
  state.attackDir = [1, -1]; // Summit attack the right goal
  state.score = [1, 0];
  state.clockMinutes = 34.3;
  state.phase = 'play';
  state.banner = null;
  state.momentum = 0.38;
  state.stats[0] = { shots: 6, onTarget: 3, passes: 38, passOk: 31, tackles: 5, possession: 190, corners: 2, headers: 1, clearances: 1, freekicks: 1 };
  state.stats[1] = { shots: 3, onTarget: 1, passes: 29, passOk: 21, tackles: 7, possession: 140, corners: 1, headers: 0, clearances: 2, freekicks: 0 };
  sayText(state, 'Vale shapes to shoot — Rowan bends the run behind!');

  const midY = (PITCH.top + PITCH.bottom) / 2;
  // Summit (red, sash) attacking right, shape pushed into the final third.
  setPlayer(state, 0, 0, PITCH.left + 30, midY, 0); // Hart
  const overlap = setPlayer(state, 0, 1, 952, midY - 196, 0.15); // Bram overlapping far side
  setPlayer(state, 0, 2, 545, midY + 168, -0.2); // Flint holding the near side
  const safeOutlet = setPlayer(state, 0, 3, 745, midY - 118, 0.25); // Kite, the safe pass
  setPlayer(state, 0, 4, 688, midY + 150, -0.15); // Moss supporting under
  const runner = setPlayer(state, 0, 5, 960, midY - 99, 0.1); // Rowan bending in behind
  const striker = setPlayer(state, 0, 6, 862, midY + 34, 0.05); // Vale on the ball
  // Valley (blue, band) defending the right goal: hunter closing Vale,
  // screen in the through lane, line holding across the box.
  setPlayer(state, 1, 0, PITCH.right - 28, midY + 10, Math.PI); // Odo set
  const hunter = setPlayer(state, 1, 1, 904, midY + 2, Math.PI + 0.2); // Perrin pressing
  setPlayer(state, 1, 2, 1042, midY + 108, Math.PI - 0.2); // Slate covering far post
  setPlayer(state, 1, 3, 812, midY - 168, Math.PI + 0.3); // Marsh tracking Bram
  setPlayer(state, 1, 4, 798, midY + 178, Math.PI - 0.3); // Beck tucking in
  const screen = setPlayer(state, 1, 5, 972, midY + 30, Math.PI); // Tarn screening the lane
  setPlayer(state, 1, 6, 628, midY - 30, Math.PI); // Gorse dropping in
  // Running poses so the frame feels mid-move, not posed.
  for (const p of [runner, overlap, hunter]) {
    p.vx = 70;
    p.vy = -14;
    p.runPhase = 1.2;
  }
  for (const p of [safeOutlet, screen, state.teams[0][4]]) {
    p.vx = 90;
    p.vy = 20;
    p.runPhase = 0.7;
  }
  striker.vx = 46;
  striker.vy = 6;

  placeBall(state.ball, striker.x + 27, striker.y + 7);
  state.ball.owner = striker;
  state.ball.lastTouchTeam = 0;
  state.ball.vx = 46;
  state.ball.vy = 6;
  state.activeIndex = 6;
  state.shotCharge = 0.72;
  striker.stamina = 0.68;
  state.teams[0][5].stamina = 0.54;
  state.teams[0][1].stamina = 0.61;
  state.teams[0][3].stamina = 0.44;
  hunter.stamina = 0.38;
  screen.stamina = 0.71;
}

// The shootout decider: Vale has just buried the fifth kick in the top
// corner, the keeper dives the wrong way, and the dots read SUM 3-2 VAL.
// Mode depth shown as action, not a menu.
function stageShootoutDecider(state) {
  const midY = (PITCH.top + PITCH.bottom) / 2;
  state.phase = 'penalty';
  state.banner = { text: 'TOP BIN!', timer: 3 };
  state.score = [0, 0];
  state.shootout = { kicks: [[true, true, false, true], [true, false, true, false]], turn: 0, round: 5, winner: null };
  state.penalty = { team: 0, inShootout: true, aim: -0.82, charge: 0.78, taken: true, result: 'scored', timer: 0.4 };
  state.attackDir = [1, -1];
  sayText(state, 'Vale buries it in the top corner — Summit lead the shootout 3-2!');

  // Attacking the right goal. Taker follow-through, keeper full stretch.
  const taker = setPlayer(state, 0, 6, PITCH.right - PITCH.spotDistance - 30, midY + 6, 0.15);
  taker.celebrate = 1.6;
  const keeper = setPlayer(state, 1, 0, PITCH.right - 16, midY + 34, Math.PI);
  keeper.diveTimer = 0.6;
  keeper.diveDir = 1;
  // Everyone else watches from the halfway line, arms linked.
  const watchY = [-165, -108, -54, 0, 54, 108, 165];
  setPlayer(state, 0, 0, 618, midY + watchY[0], 0);
  setPlayer(state, 0, 1, 626, midY + watchY[1], 0);
  setPlayer(state, 0, 2, 618, midY + watchY[2], 0).celebrate = 1.2;
  setPlayer(state, 0, 3, 626, midY + watchY[3], 0);
  setPlayer(state, 0, 4, 618, midY + watchY[4], 0).celebrate = 1.4;
  setPlayer(state, 0, 5, 626, midY + watchY[5], 0);
  setPlayer(state, 1, 1, 668, midY + watchY[1], Math.PI);
  setPlayer(state, 1, 2, 676, midY + watchY[2], Math.PI);
  setPlayer(state, 1, 3, 668, midY + watchY[3], Math.PI);
  setPlayer(state, 1, 4, 676, midY + watchY[4], Math.PI);
  setPlayer(state, 1, 5, 668, midY + watchY[5], Math.PI);
  setPlayer(state, 1, 6, 676, midY + watchY[6], Math.PI);

  // Ball in the top corner, trail back to the spot.
  const bx = PITCH.right + 10;
  const by = midY - PITCH.goalHalfWidth + 12;
  state.ball.x = bx;
  state.ball.y = by;
  state.ball.vx = 420;
  state.ball.vy = -260;
  state.ball.height = 0.5;
  state.ball.owner = null;
  state.ball.lastTouchTeam = 0;
  state.ball.trail = [];
  const spotX = PITCH.right - PITCH.spotDistance;
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    state.ball.trail.push({ x: spotX + (bx - spotX) * t, y: midY + (by - midY) * t - Math.sin(t * Math.PI) * 14 });
  }
  for (let i = 0; i < 50; i++) {
    state.confetti.push({
      x: 120 + state.rng.next() * 1040,
      y: 150 + state.rng.next() * 140,
      vx: state.rng.range(-20, 20),
      vy: state.rng.range(30, 90),
      size: state.rng.range(3, 7),
      color: state.rng.pick(['#d7263d', '#f5f1e6', '#f2c14e']),
      life: 2.5,
      spin: state.rng.range(0, 6),
    });
  }
}

// The ball is in the net: Vale knee-slides toward the crowd, team-mates
// converge, the keeper is still on the turf, the net bulges and the
// stand throws its wave — the crowd reacting to the ball crossing the
// line, with the scorer strap naming the finisher.
function stageGoalMoment(state) {
  state.half = 2;
  state.attackDir = [1, -1];
  state.score = [2, 0];
  state.clockMinutes = 61.1;
  state.phase = 'goal';
  state.phaseTimer = 2.2;
  state.banner = { text: 'GOAL!', timer: 2.2 };
  state.netRipple = { side: 1, timer: 1.1 };
  state.crowdWave = 3.0;
  sayText(state, 'GOAL! Vale slides it home — the Summit Bowl erupts!');
  const midY = (PITCH.top + PITCH.bottom) / 2;
  setPlayer(state, 0, 0, PITCH.left + 26, midY, 0);
  setPlayer(state, 0, 1, 330, midY - 150, 0.3).celebrate = 1.6;
  setPlayer(state, 0, 2, 330, midY + 150, -0.3);
  setPlayer(state, 0, 3, 590, midY - 190, 0.2).celebrate = 1.8;
  setPlayer(state, 0, 4, 640, midY + 200, -0.2);
  const scorer = setPlayer(state, 0, 6, 1002, midY + 96, 0.9);
  scorer.celebrate = 2.2;
  scorer.kneeSlide = 1.05;
  const runner = setPlayer(state, 0, 5, 918, midY + 30, 0.4);
  runner.celebrate = 1.9;
  runner.vx = 130;
  runner.vy = 40;
  runner.runPhase = 1.1;
  state.lastScorer = scorer;
  setPlayer(state, 1, 0, PITCH.right - 20, midY + 36, Math.PI);
  state.teams[1][0].diveTimer = 0.55;
  state.teams[1][0].diveDir = 1;
  setPlayer(state, 1, 1, 1062, midY - 96, Math.PI);
  setPlayer(state, 1, 2, 1050, midY + 116, Math.PI);
  setPlayer(state, 1, 3, 770, midY - 150, Math.PI);
  setPlayer(state, 1, 4, 790, midY + 160, Math.PI);
  setPlayer(state, 1, 5, 705, midY, Math.PI);
  setPlayer(state, 1, 6, 520, midY - 30, Math.PI);
  placeBall(state.ball, PITCH.right + 13, midY - 30);
  state.ball.owner = null;
  state.ball.vx = 380;
  state.ball.vy = -120;
  state.ball.height = 0.3;
  state.ball.trail = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    state.ball.trail.push({ x: 966 + (PITCH.right + 13 - 966) * t, y: midY + 60 - 90 * t - Math.sin(t * Math.PI) * 12 });
  }
  state.momentum = 0.62;
  for (let i = 0; i < 80; i++) {
    state.confetti.push({
      x: 120 + state.rng.next() * 1040,
      y: 150 + state.rng.next() * 170,
      vx: state.rng.range(-20, 20),
      vy: state.rng.range(30, 90),
      size: state.rng.range(3, 7),
      color: state.rng.pick(['#d7263d', '#f5f1e6', '#f2c14e']),
      life: 2.5,
      spin: state.rng.range(0, 6),
    });
  }
}

// The corner cross in flight: the ball hangs over the penalty spot with
// its shadow far below it, three attackers leap against their markers
// and the keeper reaches through the crowd — set-piece depth and a
// rising ball in one frame.
function stageCornerCross(state) {
  state.half = 1;
  state.attackDir = [1, -1];
  state.score = [0, 0];
  state.clockMinutes = 22.6;
  state.phase = 'corner';
  state.banner = { text: 'CORNER', timer: 1.4 };
  state.momentum = 0.3;
  sayText(state, 'Swung in toward the penalty spot — Vale rises!');
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const landing = { x: PITCH.right - 122, y: midY + 26 };
  const taker = setPlayer(state, 0, 3, PITCH.right - 28, PITCH.top + 30, 2.4);
  const nearPost = setPlayer(state, 0, 6, PITCH.right - 52, midY - 44, 0);
  nearPost.jump = 0.5;
  const spotMan = setPlayer(state, 0, 5, landing.x - 8, landing.y, 0);
  spotMan.jump = 0.52;
  const farPost = setPlayer(state, 0, 4, PITCH.right - 60, midY + 74, 0);
  farPost.jump = 0.44;
  setPlayer(state, 0, 0, PITCH.left + 28, midY, 0);
  setPlayer(state, 0, 1, 640, midY - 210, 0.2);
  setPlayer(state, 0, 2, PITCH.right - 196, midY + 6, 0); // edge of the box
  const keeper = setPlayer(state, 1, 0, PITCH.right - 34, midY - 26, Math.PI);
  keeper.diveTimer = 0.5;
  keeper.diveDir = 1;
  const markNear = setPlayer(state, 1, 1, PITCH.right - 38, midY - 30, Math.PI);
  markNear.jump = 0.46;
  const markSpot = setPlayer(state, 1, 2, landing.x + 12, landing.y + 12, Math.PI);
  markSpot.jump = 0.48;
  setPlayer(state, 1, 3, PITCH.right - 48, midY + 88, Math.PI);
  setPlayer(state, 1, 4, 880, midY - 150, Math.PI);
  setPlayer(state, 1, 5, 900, midY + 170, Math.PI);
  setPlayer(state, 1, 6, 700, midY - 40, Math.PI);
  state.corner = {
    team: 0, fromTop: true, taker,
    assignments: [
      { player: nearPost, spot: { role: 'near-post', x: PITCH.right - 34, y: midY - 42 } },
      { player: spotMan, spot: { role: 'penalty-spot', x: PITCH.right - 108, y: midY } },
      { player: farPost, spot: { role: 'far-post', x: PITCH.right - 44, y: midY + 68 } },
    ],
    markers: [],
    landing,
    stage: 'flight', timer: 0.4, resolved: null,
  };
  // Ball at the top of its arc, trail sweeping back to the flag.
  state.ball.x = landing.x - 54;
  state.ball.y = landing.y - 118;
  state.ball.vx = 260;
  state.ball.vy = 190;
  state.ball.height = 0.92;
  state.ball.owner = null;
  state.ball.cornerLive = true;
  state.ball.lastTouchTeam = 0;
  state.ball.trail = [];
  for (let i = 0; i < 14; i++) {
    const t = i / 14;
    state.ball.trail.push({
      x: (PITCH.right - 10) + (state.ball.x - (PITCH.right - 10)) * t,
      y: (PITCH.top + 10) + (state.ball.y - (PITCH.top + 10)) * t - Math.sin(t * Math.PI) * 46,
    });
  }
}

function stageFullTime(state) {
  state.half = 2;
  state.attackDir = [-1, 1];
  state.score = [3, 1];
  state.clockMinutes = 90;
  state.phase = 'fulltime';
  state.banner = null;
  state.crowdWave = 3.0;
  state.stats[0] = { shots: 12, onTarget: 7, passes: 96, passOk: 79, tackles: 11, possession: 265, corners: 5, headers: 4, clearances: 2, freekicks: 3 };
  state.stats[1] = { shots: 8, onTarget: 3, passes: 74, passOk: 55, tackles: 9, possession: 205, corners: 3, headers: 2, clearances: 5, freekicks: 2 };
  state.momentum = 0.5;
  sayText(state, 'Full-time — Summit Athletic lift the Summit Cup!');
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const midX = (PITCH.left + PITCH.right) / 2;
  // The winners gather in front of the panel for the trophy lift.
  setPlayer(state, 0, 6, midX, 648, Math.PI).celebrate = 2.4;
  setPlayer(state, 0, 5, midX - 52, 630, Math.PI).celebrate = 2.2;
  setPlayer(state, 0, 3, midX + 54, 632, Math.PI).celebrate = 2.3;
  setPlayer(state, 0, 4, midX - 100, 652, Math.PI).celebrate = 2.1;
  setPlayer(state, 0, 1, midX + 102, 654, Math.PI).celebrate = 2.0;
  setPlayer(state, 0, 2, midX - 148, 634, Math.PI).celebrate = 1.9;
  setPlayer(state, 0, 0, midX + 150, 636, Math.PI).celebrate = 2.0;
  setPlayer(state, 1, 0, PITCH.left + 26, midY, 0);
  setPlayer(state, 1, 1, 280, midY - 140, 0);
  setPlayer(state, 1, 2, 280, midY + 140, 0);
  setPlayer(state, 1, 3, 430, midY - 190, 0);
  setPlayer(state, 1, 4, 360, midY + 196, 0);
  setPlayer(state, 1, 5, 380, midY, 0);
  setPlayer(state, 1, 6, 860, midY - 120, 0);
  placeBall(state.ball, midX, 684);
  for (let i = 0; i < 80; i++) {
    state.confetti.push({
      x: 120 + state.rng.next() * 1040,
      y: 150 + state.rng.next() * 170,
      vx: state.rng.range(-20, 20),
      vy: state.rng.range(30, 90),
      size: state.rng.range(3, 7),
      color: state.rng.pick(['#d7263d', '#f5f1e6', '#f2c14e']),
      life: 2.5,
      spin: state.rng.range(0, 6),
    });
  }
}
