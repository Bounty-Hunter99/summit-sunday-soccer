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

// Second half, Summit lead 2-1: a compact final-third attack. Vale winds
// up a charged shot at the edge of the box while Rowan bends a through
// run behind the line and Kite offers the safe pass — shot trajectory,
// both pass lanes and the pressing pair all read in one frame, with the
// full pitch, both goals and both teams still in shot.
function stageCoverAttack(state) {
  state.half = 2;
  state.attackDir = [-1, 1]; // Summit attack the left goal after the swap
  state.score = [2, 1];
  state.clockMinutes = 67.4;
  state.phase = 'play';
  state.banner = null;
  state.momentum = 0.42;
  state.stats[0] = { shots: 7, onTarget: 4, passes: 41, passOk: 34, tackles: 6, possession: 210, corners: 3, headers: 2, clearances: 1 };
  state.stats[1] = { shots: 5, onTarget: 2, passes: 33, passOk: 24, tackles: 8, possession: 150, corners: 2, headers: 1, clearances: 3 };
  sayText(state, 'Vale shapes to shoot — Rowan bends the run behind!');

  const midY = (PITCH.top + PITCH.bottom) / 2;
  // Summit (red) attacking left, block pushed up into the final third.
  setPlayer(state, 0, 0, PITCH.right - 30, midY, Math.PI);
  setPlayer(state, 0, 1, 980, midY - 170, Math.PI);
  setPlayer(state, 0, 2, 980, midY + 170, Math.PI);
  const safeOutlet = setPlayer(state, 0, 3, 540, midY - 150, Math.PI + 0.3); // Kite, the safe pass
  setPlayer(state, 0, 4, 600, midY + 190, Math.PI - 0.3);
  const runner = setPlayer(state, 0, 5, 268, midY + 122, Math.PI - 0.25); // Rowan, bending in behind
  const striker = setPlayer(state, 0, 6, 330, midY + 10, Math.PI - 0.1);
  // Valley (blue) defending the left goal: hunter on Vale, screen on the lane.
  setPlayer(state, 1, 0, PITCH.left + 28, midY - 22, 0);
  setPlayer(state, 1, 1, 300, midY - 52, 0.5); // Perrin pressing the shot
  setPlayer(state, 1, 2, 262, midY + 96, -0.3);
  setPlayer(state, 1, 3, 470, midY - 120, 0.2);
  setPlayer(state, 1, 4, 505, midY + 150, -0.2);
  setPlayer(state, 1, 5, 415, midY + 22, 0); // Tarn screening the through lane
  setPlayer(state, 1, 6, 680, midY - 40, 0);
  // Running poses so the frame feels mid-move, not posed.
  for (const p of [runner, safeOutlet, state.teams[1][1], state.teams[1][5], state.teams[0][4]]) {
    p.vx = -120;
    p.vy = 30;
    p.runPhase = 1.2;
  }
  striker.vx = -40;
  striker.vy = 6;

  placeBall(state.ball, striker.x - 26, striker.y + 6);
  state.ball.owner = striker;
  state.ball.lastTouchTeam = 0;
  state.ball.vx = -40;
  state.ball.vy = 6;
  state.activeIndex = 6;
  state.shotCharge = 0.72;
  striker.stamina = 0.68;
  state.teams[0][5].stamina = 0.54;
  state.teams[0][3].stamina = 0.44;
  state.teams[1][1].stamina = 0.38;
  state.teams[1][5].stamina = 0.71;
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

// The ball crosses the line: net bulging, scorer wheeling away, confetti.
function stageGoalMoment(state) {
  state.half = 1;
  state.attackDir = [1, -1];
  state.score = [1, 0];
  state.clockMinutes = 38.2;
  state.phase = 'goal';
  state.phaseTimer = 2.2;
  state.banner = { text: 'GOAL!', timer: 2.2 };
  sayText(state, 'GOAL! Vale bends it inside the far post — 1-0 Summit!');
  const midY = (PITCH.top + PITCH.bottom) / 2;
  setPlayer(state, 0, 0, PITCH.left + 26, midY, 0);
  setPlayer(state, 0, 1, 300, midY - 140, 0.3);
  setPlayer(state, 0, 2, 300, midY + 140, -0.3);
  setPlayer(state, 0, 3, 560, midY - 190, 0.2);
  setPlayer(state, 0, 4, 600, midY + 200, -0.2);
  const scorer = setPlayer(state, 0, 6, 1010, midY - 40, 0.5);
  scorer.celebrate = 2.2;
  setPlayer(state, 0, 5, 880, midY + 60, 0.3).celebrate = 1.8;
  setPlayer(state, 1, 0, PITCH.right - 18, midY + 30, Math.PI);
  state.teams[1][0].diveTimer = 0.6;
  state.teams[1][0].diveDir = 1;
  setPlayer(state, 1, 1, 1050, midY - 90, Math.PI);
  setPlayer(state, 1, 2, 1040, midY + 110, Math.PI);
  setPlayer(state, 1, 3, 760, midY - 150, Math.PI);
  setPlayer(state, 1, 4, 780, midY + 160, Math.PI);
  setPlayer(state, 1, 5, 700, midY, Math.PI);
  setPlayer(state, 1, 6, 520, midY - 30, Math.PI);
  placeBall(state.ball, PITCH.right + 12, midY - 34);
  state.ball.owner = null;
  state.ball.vx = 380;
  state.ball.vy = -120;
  state.ball.height = 0.3;
  state.ball.trail = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    state.ball.trail.push({ x: 980 + (PITCH.right + 12 - 980) * t, y: midY - 6 + (-28) * t - Math.sin(t * Math.PI) * 10 });
  }
  state.momentum = 0.55;
  for (let i = 0; i < 70; i++) {
    state.confetti.push({
      x: 120 + state.rng.next() * 1040,
      y: 150 + state.rng.next() * 160,
      vx: state.rng.range(-20, 20),
      vy: state.rng.range(30, 90),
      size: state.rng.range(3, 7),
      color: state.rng.pick(['#d7263d', '#f5f1e6', '#f2c14e']),
      life: 2.5,
      spin: state.rng.range(0, 6),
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
  state.stats[0] = { shots: 12, onTarget: 7, passes: 96, passOk: 79, tackles: 11, possession: 265, corners: 5, headers: 4, clearances: 2 };
  state.stats[1] = { shots: 8, onTarget: 3, passes: 74, passOk: 55, tackles: 9, possession: 205, corners: 3, headers: 2, clearances: 5 };
  state.momentum = 0.5;
  sayText(state, 'Full-time — Summit Athletic lift the Summit Cup!');
  const midY = (PITCH.top + PITCH.bottom) / 2;
  setPlayer(state, 0, 0, PITCH.right - 26, midY, Math.PI);
  setPlayer(state, 0, 1, 980, midY - 150, Math.PI);
  setPlayer(state, 0, 2, 980, midY + 150, Math.PI);
  setPlayer(state, 0, 3, 720, midY - 200, Math.PI);
  setPlayer(state, 0, 4, 740, midY + 210, Math.PI);
  setPlayer(state, 0, 5, 620, midY - 40, Math.PI).celebrate = 2;
  setPlayer(state, 0, 6, 640, midY + 60, Math.PI).celebrate = 2;
  setPlayer(state, 1, 0, PITCH.left + 26, midY, 0);
  setPlayer(state, 1, 1, 280, midY - 140, 0);
  setPlayer(state, 1, 2, 280, midY + 140, 0);
  setPlayer(state, 1, 3, 520, midY - 180, 0);
  setPlayer(state, 1, 4, 540, midY + 190, 0);
  setPlayer(state, 1, 5, 460, midY, 0);
  setPlayer(state, 1, 6, 660, midY - 90, 0);
  placeBall(state.ball, 640, midY);
}
