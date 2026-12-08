// Node tests for the pure simulation modules: ball physics, passing,
// tackling, keeper positioning and a full AI-versus-AI match soak test
// that asserts the match completes with sane statistics.
//   node tools/test.mjs

import { createBall, kickBall, stepBall, ballSpeed } from '../game/src/ball.js';
import { createMatch, startMatch, updateMatch, possessionShare } from '../game/src/match.js';
import { keeperTarget, bestPassTarget } from '../game/src/ai.js';
import { tryTackle } from '../game/src/players.js';
import { makeRandom } from '../game/src/random.js';
import { PITCH } from '../game/src/config.js';

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log('ok  ', name);
  } else {
    failed += 1;
    console.log('FAIL', name);
  }
}

// Ball rolls to a stop under friction.
{
  const ball = createBall();
  kickBall(ball, 0, 400);
  let event = null;
  for (let i = 0; i < 600 && !event; i++) event = stepBall(ball, 1 / 60);
  check('ball stops or leaves play', ballSpeed(ball) < 5 || event !== null);
}

// A shot into the goal mouth reports a goal.
{
  const ball = createBall();
  ball.x = PITCH.right - 60;
  ball.y = (PITCH.top + PITCH.bottom) / 2;
  kickBall(ball, 0, 700);
  let event = null;
  for (let i = 0; i < 120 && !event; i++) event = stepBall(ball, 1 / 60);
  check('goal detected', event === 'goal-right');
}

// A shot wide of the post goes out behind.
{
  const ball = createBall();
  ball.x = PITCH.right - 60;
  ball.y = PITCH.top + 30;
  kickBall(ball, 0, 700);
  let event = null;
  for (let i = 0; i < 120 && !event; i++) event = stepBall(ball, 1 / 60);
  check('wide shot is out-end', event === 'out-end');
}

// Keeper shades toward the ball side of the goal.
{
  const keeper = { x: PITCH.left + 20, y: 444 };
  const ball = createBall();
  ball.x = 500;
  ball.y = 300;
  const target = keeperTarget(keeper, ball, 1, false);
  check('keeper tracks ball angle', target.y < 444 && target.x > PITCH.left);
}

// Pass target prefers an open forward team-mate over the keeper.
{
  const carrier = { x: 600, y: 444, team: 0, role: 'MF' };
  const mates = [
    carrier,
    { x: 130, y: 444, role: 'GK' },
    { x: 800, y: 380, role: 'FW' },
    { x: 640, y: 600, role: 'DF' },
  ];
  const opponents = [{ x: 650, y: 590 }, { x: 400, y: 300 }];
  const mate = bestPassTarget(carrier, mates, opponents, 1, false);
  check('pass finds the forward', mate && mate.role === 'FW');
}

// Tackle outcomes stay within the known set and front tackles can win.
{
  const rng = makeRandom(42);
  const carrier = { x: 600, y: 444, facing: 0, skill: 0.8 };
  const tackler = { x: 622, y: 444, skill: 0.9 };
  const outcomes = new Set();
  for (let i = 0; i < 60; i++) outcomes.add(tryTackle(tackler, carrier, rng));
  check('tackle outcomes sane', outcomes.has('won') && [...outcomes].every((o) => ['won', 'foul', 'missed'].includes(o)));
}

// Full AI-versus-AI match soak: two halves complete, stats accumulate,
// the clock ends at 90 and nobody leaves the pitch bounds badly.
{
  const state = createMatch({ seed: 1234, mode: 'quick', difficulty: 'pro', demo: true });
  startMatch(state);
  const noInput = { move: { x: 0, y: 0, active: false }, sprint: false, pass: false, through: false, tackle: false, switchPlayer: false, shootHeld: false, shootReleased: false };
  let steps = 0;
  while (state.phase !== 'fulltime' && steps < 60 * 60 * 6) {
    updateMatch(state, 1 / 60, noInput);
    steps += 1;
  }
  check('match reaches full-time', state.phase === 'fulltime');
  check('clock ends at 90', Math.abs(state.clockMinutes - 90) < 0.01);
  const totalShots = state.stats[0].shots + state.stats[1].shots;
  check('shots were taken', totalShots > 2);
  const totalPasses = state.stats[0].passes + state.stats[1].passes;
  check('passes were played', totalPasses > 10);
  const [a, b] = possessionShare(state);
  check('possession adds up', a + b >= 99 && a + b <= 101);
  const allInside = [...state.teams[0], ...state.teams[1]].every(
    (p) => p.x > PITCH.left - 60 && p.x < PITCH.right + 60 && p.y > PITCH.top - 40 && p.y < PITCH.bottom + 40,
  );
  check('players stay around the pitch', allInside);
  console.log(`  soak: score ${state.score[0]}-${state.score[1]}, shots ${totalShots}, passes ${totalPasses}, steps ${steps}`);
}

// Shootout resolves to a winner.
{
  const state = createMatch({ seed: 99, mode: 'shootout', demo: true });
  startMatch(state);
  const noInput = { move: { x: 0, y: 0, active: false }, sprint: false, pass: false, through: false, tackle: false, switchPlayer: false, shootHeld: false, shootReleased: false };
  let steps = 0;
  while (state.phase !== 'fulltime' && steps < 60 * 120) {
    updateMatch(state, 1 / 60, noInput);
    steps += 1;
  }
  check('shootout finds a winner', state.phase === 'fulltime' && state.shootout.winner !== null);
  console.log(`  shootout kicks: ${state.shootout.kicks[0].join(',')} vs ${state.shootout.kicks[1].join(',')}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
