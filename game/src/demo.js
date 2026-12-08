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

// Second half, Summit lead 2-1, the forward is winding up a shot at the
// edge of the box with runners either side — the whole game in one frame.
function stageCoverAttack(state) {
  state.half = 2;
  state.attackDir = [-1, 1]; // Summit attack the left goal after the swap
  state.score = [2, 1];
  state.clockMinutes = 67.4;
  state.phase = 'play';
  state.banner = null;
  state.stats[0] = { shots: 7, onTarget: 4, passes: 41, passOk: 34, tackles: 6, possession: 210 };
  state.stats[1] = { shots: 5, onTarget: 2, passes: 33, passOk: 24, tackles: 8, possession: 150 };
  sayText(state, 'Vale shapes to shoot — the Summit Bowl holds its breath!');

  const midY = (PITCH.top + PITCH.bottom) / 2;
  // Summit (red) attacking left.
  setPlayer(state, 0, 0, PITCH.right - 26, midY, Math.PI);
  setPlayer(state, 0, 1, 1010, midY - 150, Math.PI);
  setPlayer(state, 0, 2, 1010, midY + 150, Math.PI);
  setPlayer(state, 0, 3, 760, midY - 210, Math.PI + 0.4);
  setPlayer(state, 0, 4, 790, midY + 215, Math.PI - 0.4);
  setPlayer(state, 0, 5, 560, midY - 90, Math.PI + 0.2);
  const striker = setPlayer(state, 0, 6, 318, midY + 26, Math.PI - 0.12);
  // Valley (blue) defending the left goal.
  setPlayer(state, 1, 0, PITCH.left + 30, midY - 18, 0);
  setPlayer(state, 1, 1, 268, midY - 66, 0.4);
  setPlayer(state, 1, 2, 252, midY + 84, -0.3);
  setPlayer(state, 1, 3, 470, midY - 160, 0.2);
  setPlayer(state, 1, 4, 500, midY + 180, -0.2);
  setPlayer(state, 1, 5, 420, midY + 30, 0);
  setPlayer(state, 1, 6, 700, midY + 6, 0);

  placeBall(state.ball, striker.x - 22, striker.y + 4);
  state.ball.owner = striker;
  state.ball.lastTouchTeam = 0;
  state.activeIndex = 6;
  state.shotCharge = 0.68;
  state.teams[0][5].stamina = 0.62;
  state.teams[0][3].stamina = 0.44;
  state.teams[1][1].stamina = 0.38;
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
  state.stats[0] = { shots: 12, onTarget: 7, passes: 96, passOk: 79, tackles: 11, possession: 265 };
  state.stats[1] = { shots: 8, onTarget: 3, passes: 74, passOk: 55, tackles: 9, possession: 205 };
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
