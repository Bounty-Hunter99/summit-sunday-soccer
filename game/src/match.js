// The match itself: clock, score, phases (kickoff, play, goal, half-time,
// full-time, penalties), statistics and the commentary line. Rendering
// reads this state; input arrives as a plain action object from main.js.

import { COMMENTARY, CUP_ROUNDS, DIFFICULTY, MODES, PITCH } from './config.js';
import { ballSpeed, createBall, kickBall, passBallTo, placeBall, resetBallForKickoff, stepBall } from './ball.js';
import { createTeam, dribbleBallWith, movePlayerToward, nearestPlayer, resetTeamPositions, tryTackle, PLAYER_RADIUS } from './players.js';
import { COUNTER_PRESS_SECONDS, bestPassTarget, carrierDecision, counterPressJobs, goalPoint, keeperTarget, leadTargetForPass, overlapTarget, pressingJobs, supportTarget } from './ai.js';
import {
  cornerAttackSpots, cornerLandingSpot, freeKickAttackSpots, freeKickDeliveryTarget,
  freeKickIsShootingRange, freeKickWallSpots, headerChance, keeperCrossTarget, wallCoverage,
} from './setpieces.js';
import { clamp, distance, makeRandom } from './random.js';

export function createMatch(options = {}) {
  const rng = options.rng || makeRandom(options.seed ?? (Date.now() % 2147483647));
  const mode = options.mode || 'quick';
  const cupRound = options.cupRound || 0;
  const difficultyKey = mode === 'cup' ? CUP_ROUNDS[cupRound].difficulty : options.difficulty || 'pro';
  const state = {
    rng,
    mode,
    cupRound,
    difficultyKey,
    difficulty: DIFFICULTY[difficultyKey],
    phase: 'title',
    phaseTimer: 0,
    half: 1,
    clockMinutes: 0,
    halfSeconds: MODES[mode].halfSeconds || 75,
    score: [0, 0],
    teams: [createTeam(0, 1), createTeam(1, -1)],
    attackDir: [1, -1],
    ball: createBall(),
    humanTeam: 0,
    activeIndex: 10,
    shotCharge: 0,
    lastScorer: null,
    kickoffTeam: 0,
    restartTimer: 0,
    keeperHoldTimer: 0,
    passTarget: null,
    passFrom: null,
    commentary: { text: 'Welcome to the Summit Bowl.', timer: 6 },
    banner: null,
    confetti: [],
    stats: [freshStats(), freshStats()],
    shootout: null,
    penalty: null,
    corner: null,
    freekick: null,
    counterPress: { team: -1, timer: 0 }, // the turnover hunt window
    netRipple: { side: 0, timer: 0 }, // goal-net bulge after a goal
    crowdWave: 0, // seconds of Mexican wave left in the stand
    momentum: 0, // -1 (Valley on top) .. 1 (Summit on top), broadcast bar
    lastShooter: null,
    paused: false,
    demo: !!options.demo,
    time: 0,
  };
  return state;
}

function freshStats() {
  return { shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, possession: 0, corners: 0, headers: 0, clearances: 0, freekicks: 0 };
}

export function bumpMomentum(state, team, amount) {
  state.momentum = clamp(state.momentum + (team === 0 ? amount : -amount), -1, 1);
}

export function say(state, pool) {
  state.commentary = { text: state.rng.pick(COMMENTARY[pool]), timer: 4.5 };
}

export function sayText(state, text) {
  state.commentary = { text, timer: 4.5 };
}

export function startMatch(state) {
  state.score = [0, 0];
  state.stats = [freshStats(), freshStats()];
  state.half = 1;
  state.clockMinutes = 0;
  state.attackDir = [1, -1];
  state.kickoffTeam = state.rng.chance(0.5) ? 0 : 1;
  if (state.mode === 'shootout') {
    beginShootout(state);
    return;
  }
  resetForKickoff(state, state.kickoffTeam);
  say(state, 'kickoff');
}

function resetForKickoff(state, teamWithBall) {
  resetTeamPositions(state.teams[0], state.attackDir[0]);
  resetTeamPositions(state.teams[1], state.attackDir[1]);
  resetBallForKickoff(state.ball);
  const taker = state.teams[teamWithBall][10];
  taker.x = state.ball.x - state.attackDir[teamWithBall] * 14;
  taker.y = state.ball.y;
  state.ball.owner = taker;
  state.ball.lastTouchTeam = teamWithBall;
  state.phase = 'kickoff';
  state.phaseTimer = 1.6;
  state.restartTimer = 3.2; // protected seconds: no tackles off the restart
  state.banner = { text: state.half === 1 ? 'KICK OFF' : 'SECOND HALF', timer: 1.6 };
  state.shotCharge = 0;
  state.passTarget = null;
}

// Which team is counter-pressing right now, or -1. The telestration
// pulses the pressing ring while the window is open.
export function counterPressingTeam(state) {
  return state.counterPress && state.counterPress.timer > 0 ? state.counterPress.team : -1;
}

export function activePlayer(state) {
  return state.teams[state.humanTeam][state.activeIndex];
}

function switchActiveToNearest(state) {
  const mates = state.teams[state.humanTeam].filter((p) => p.role !== 'GK');
  const near = nearestPlayer(mates, state.ball);
  if (near) state.activeIndex = near.index;
}

function giveBall(state, player) {
  const previousTeam = state.ball.lastTouchTeam;
  state.ball.owner = player;
  state.ball.shotLive = false;
  state.ball.lastTouchTeam = player.team;
  state.ball.vx = 0;
  state.ball.vy = 0;
  // A change of possession in open play opens the counter-press: the
  // side that just lost it hunts for the next few seconds.
  if (state.phase === 'play' && previousTeam >= 0 && previousTeam !== player.team && player.role !== 'GK') {
    state.counterPress = { team: previousTeam, timer: COUNTER_PRESS_SECONDS };
  }
  if (player.team === state.humanTeam && player.role !== 'GK') state.activeIndex = player.index;
  if (state.passTarget === player && state.passFrom && state.passFrom.team === player.team) {
    state.stats[player.team].passOk += 1;
  }
  state.passTarget = null;
  state.passFrom = null;
}

function shoot(state, shooter, charge) {
  const dir = state.attackDir[shooter.team];
  const goal = goalPoint(dir);
  const distToGoal = distance(shooter, goal);
  const aimY = goal.y + clamp(shooter.facing > 0 ? 30 : -30, -40, 40) * (0.4 + charge * 0.6);
  const targetY = state.rng.range(goal.y - PITCH.goalHalfWidth + 8, goal.y + PITCH.goalHalfWidth - 8);
  // Long range and overcharged shots spray wider — some miss the frame.
  const spray = (distToGoal / 850 + (charge > 0.88 ? 0.14 : 0)) * PITCH.goalHalfWidth * 1.7;
  const blendY = aimY * 0.35 + targetY * 0.65 + state.rng.range(-spray, spray);
  const angle = Math.atan2(blendY - shooter.y, goal.x - shooter.x);
  const power = 520 + charge * 620;
  const wobble = (charge > 0.85 ? state.rng.range(-0.06, 0.06) : state.rng.range(-0.02, 0.02));
  kickBall(state.ball, angle + wobble, power, charge * 0.9);
  state.ball.lastTouchTeam = shooter.team;
  state.ball.shotLive = true;
  state.stats[shooter.team].shots += 1;
  bumpMomentum(state, shooter.team, 0.16);
  state.passTarget = null;
  state.passFrom = null;
  return 'shot';
}

function pass(state, passer, through) {
  const mates = state.teams[passer.team];
  const opponents = state.teams[1 - passer.team];
  const mate = bestPassTarget(passer, mates, opponents, state.attackDir[passer.team], through);
  if (!mate) return;
  const target = leadTargetForPass(mate, through, state.attackDir[passer.team]);
  passBallTo(state.ball, target, through ? 1.25 : 1);
  state.ball.lastTouchTeam = passer.team;
  state.stats[passer.team].passes += 1;
  state.passTarget = mate;
  state.passFrom = passer;
  state.recentPasser = passer;
  state.recentPassTimer = 0.45;
  if (through) say(state, 'through');
  else if (state.rng.chance(0.3)) say(state, 'pass');
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  bumpMomentum(state, scoringTeam, 0.45);
  state.corner = null;
  state.ball.cornerLive = false;
  if (state.ball.shotLive) {
    state.stats[scoringTeam].onTarget += 1;
    state.ball.shotLive = false;
  }
  const scorer = state.ball.lastTouchTeam === scoringTeam ? state.lastShooter : null;
  state.lastScorer = scorer;
  if (scorer) {
    scorer.celebrate = 2.4;
    scorer.kneeSlide = 1.1; // wheeling away on his knees toward the crowd
  }
  // The net bulges and the stand throws a Mexican wave.
  state.netRipple = { side: state.attackDir[scoringTeam] > 0 ? 1 : -1, timer: 1.4 };
  state.crowdWave = 3.2;
  state.counterPress = { team: -1, timer: 0 };
  state.phase = 'goal';
  state.phaseTimer = 2.8;
  state.banner = { text: 'GOAL!', timer: 2.8 };
  say(state, 'goal');
  burstConfetti(state, scoringTeam);
  state.kickoffTeam = 1 - scoringTeam;
}

function burstConfetti(state, team) {
  const colors = team === 0 ? ['#d7263d', '#f5f1e6', '#f2c14e'] : ['#2456c8', '#f5f1e6', '#39c2a5'];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: state.rng.range(PITCH.left, PITCH.right),
      y: state.rng.range(PITCH.top - 60, PITCH.top + 40),
      vx: state.rng.range(-30, 30),
      vy: state.rng.range(40, 130),
      size: state.rng.range(3, 7),
      color: state.rng.pick(colors),
      life: state.rng.range(1.6, 3),
      spin: state.rng.range(0, Math.PI * 2),
    });
  }
}

function onOutOfPlay(state, kind) {
  const ball = state.ball;
  const last = ball.lastTouchTeam;
  const midY = (PITCH.top + PITCH.bottom) / 2;
  if (kind === 'out-side') {
    const team = 1 - last;
    const y = ball.y < midY ? PITCH.top + 6 : PITCH.bottom - 6;
    placeBall(ball, ball.x, y);
    const taker = nearestPlayer(state.teams[team].filter((p) => p.role !== 'GK'), ball);
    taker.x = ball.x;
    taker.y = y + (ball.y < midY ? 14 : -14);
    giveBall(state, taker);
    sayText(state, 'Throw-in. Play restarts quickly.');
    return;
  }
  // Behind a goal: corner if the defending side touched last, else goal kick.
  const defendingTeam = ball.x < (PITCH.left + PITCH.right) / 2
    ? (state.attackDir[0] > 0 ? 0 : 1)
    : (state.attackDir[0] > 0 ? 1 : 0);
  if (last === defendingTeam) {
    const team = 1 - defendingTeam;
    const fromTop = ball.y < midY;
    beginCorner(state, team, fromTop);
  } else {
    const keeper = state.teams[defendingTeam][0];
    placeBall(ball, keeper.x + state.attackDir[defendingTeam] * 20, keeper.y);
    giveBall(state, keeper);
    state.keeperHoldTimer = 1.1;
    sayText(state, 'Goal kick. The keeper takes his time.');
  }
}

// --- Corner routine ------------------------------------------------------
// Setup: taker on the arc, three attackers split near-post / penalty-spot
// / far-post, one lurking on the edge; defenders mark man-to-man and the
// keeper shades the near post. Then the cross swings to the penalty-spot
// corridor and the header is contested: attacker wins it and heads at
// goal, defender wins it and clears to the edge, keeper claims anything
// dropping in the six-yard box.

export function beginCorner(state, team, fromTop) {
  const dir = state.attackDir[team];
  const goal = goalPoint(dir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const cx = dir > 0 ? PITCH.right - 10 : PITCH.left + 10;
  const cy = fromTop ? PITCH.top + 10 : PITCH.bottom - 10;
  placeBall(state.ball, cx, cy);
  state.ball.cornerLive = false;

  const attackers = state.teams[team].filter((p) => p.role !== 'GK');
  const taker = attackers.reduce((best, p) => (p.role === 'MF' && (p.index === 5 || p.index === 8) ? p : best), attackers[4]);
  taker.x = cx - dir * 18;
  taker.y = cy + (fromTop ? 18 : -18);
  taker.facing = Math.atan2(midY - cy, goal.x - cx);

  const spots = cornerAttackSpots(dir, fromTop);
  const runners = attackers.filter((p) => p !== taker);
  // Strongest headers take the box spots: FW first, then the tall MF.
  const ordered = [...runners].sort((a, b) => b.skill - a.skill);
  const assignments = [];
  spots.forEach((spot, i) => {
    const p = ordered[i];
    if (!p) return;
    p.x = spot.x - dir * 10; // on the spot, ready to attack the cross
    p.y = spot.y + (i % 2 ? 10 : -10);
    p.facing = dir > 0 ? 0 : Math.PI;
    assignments.push({ player: p, spot });
  });
  for (const p of ordered.slice(spots.length)) {
    p.x = goal.x - dir * (PITCH.boxDepth + 70);
    p.y = midY + (p.index % 2 ? 90 : -90);
  }

  const defenders = state.teams[1 - team].filter((p) => p.role !== 'GK');
  const markers = [];
  assignments.forEach((a, i) => {
    const marker = defenders[i];
    if (!marker) return;
    marker.x = a.spot.x + dir * 14; // goalside, a step behind the run
    marker.y = a.spot.y + 12;
    marker.facing = dir > 0 ? Math.PI : 0;
    markers.push({ player: marker, mark: a.player, spot: a.spot });
  });
  for (const p of defenders.slice(assignments.length)) {
    p.x = goal.x - dir * (PITCH.boxDepth - 16);
    p.y = midY + (p.index % 2 ? 60 : -60);
  }
  const keeper = state.teams[1 - team][0];
  const kt = keeperCrossTarget(keeper, state.ball, state.attackDir[1 - team], fromTop);
  keeper.x = kt.x;
  keeper.y = kt.y;

  state.corner = {
    team, fromTop, taker, assignments, markers,
    landing: cornerLandingSpot(dir, fromTop),
    stage: 'setup', timer: 1.15, resolved: null,
  };
  state.stats[team].corners += 1;
  bumpMomentum(state, team, 0.1);
  state.phase = 'corner';
  state.banner = { text: 'CORNER', timer: 1.4 };
  sayText(state, team === 0 ? 'Corner to Summit — Vale and Rowan pile into the box!' : 'Corner to Valley — Summit mark up in the box.');
  state.shotCharge = 0;
}

function takeCorner(state) {
  const c = state.corner;
  const ball = state.ball;
  const angle = Math.atan2(c.landing.y - ball.y, c.landing.x - ball.x);
  const dist = distance(ball, c.landing);
  // Swing it in with lift; friction carries it to the corridor in ~1s.
  kickBall(ball, angle, dist * 1.55, 0.85);
  ball.lastTouchTeam = c.team;
  ball.cornerLive = true;
  ball.shotLive = false;
  c.stage = 'flight';
  c.timer = 1.05;
  sayText(state, 'Swung in toward the penalty spot…');
}

function resolveCorner(state) {
  const c = state.corner;
  const dir = state.attackDir[c.team];
  const goal = goalPoint(dir);
  const keeper = state.teams[1 - c.team][0];
  const landing = c.landing;
  const headerMan = c.assignments
    .map((a) => a.player)
    .sort((a, b) => distance(a, landing) - distance(b, landing))[0];
  const marker = c.markers
    .map((m) => m.player)
    .sort((a, b) => distance(a, landing) - distance(b, landing))[0];
  // Separation at the landing spot: the attacker who gets there first
  // with the marker a stride behind wins the header.
  const attDist = headerMan ? distance(headerMan, landing) : 200;
  const markDist = marker ? distance(marker, landing) : 200;
  const markerDist = clamp(markDist - attDist + 20, 4, 160);
  const keeperClaim = distance(keeper, landing) < 72 && Math.abs(landing.x - goal.x) < PITCH.spotDistance + 30;

  state.ball.cornerLive = false;
  if (keeperClaim && state.rng.chance(0.55 + state.difficulty.keeper * 0.3)) {
    c.resolved = 'claimed';
    keeper.diveTimer = 0.5;
    keeper.diveDir = Math.sign(landing.y - keeper.y) || 1;
    placeBall(state.ball, keeper.x + state.attackDir[keeper.team] * 22, keeper.y);
    giveBall(state, keeper);
    state.keeperHoldTimer = 1.2;
    sayText(state, 'Claimed by the keeper — brave through the crowd!');
    state.corner = null;
    state.phase = 'play';
    state.restartTimer = 1.0;
    return;
  }
  if (headerMan && state.rng.chance(headerChance(headerMan, markerDist))) {
    c.resolved = 'header';
    headerMan.x = landing.x - dir * 6;
    headerMan.y = landing.y;
    headerMan.jump = 0.55; // leaping to meet it
    if (marker) marker.jump = 0.5;
    state.stats[c.team].headers += 1;
    state.stats[c.team].shots += 1;
    state.lastShooter = headerMan;
    // A third of headers glance wide of the post.
    const wide = state.rng.chance(0.34) ? (state.rng.chance(0.5) ? 1 : -1) * state.rng.range(58, 86) : state.rng.range(-PITCH.goalHalfWidth + 10, PITCH.goalHalfWidth - 10);
    const targetY = goal.y + wide;
    const angle = Math.atan2(targetY - landing.y, goal.x - landing.x);
    state.ball.x = landing.x;
    state.ball.y = landing.y;
    kickBall(state.ball, angle, 640, 0.35);
    state.ball.lastTouchTeam = c.team;
    state.ball.shotLive = true;
    bumpMomentum(state, c.team, 0.14);
    sayText(state, `${headerMan.name} rises highest — header at goal!`);
    state.corner = null;
    state.phase = 'play';
    state.restartTimer = 1.0;
    return;
  }
  c.resolved = 'cleared';
  if (marker) {
    state.stats[marker.team].clearances += 1;
    state.ball.x = landing.x;
    state.ball.y = landing.y;
    const clearAngle = Math.atan2((landing.y < goal.y ? -1 : 1) * 0.7, -dir);
    kickBall(state.ball, clearAngle, 520, 0.4);
    state.ball.lastTouchTeam = marker.team;
    sayText(state, `${marker.name} heads it clear to the edge of the box!`);
  }
  state.corner = null;
  state.phase = 'play';
  state.restartTimer = 1.0;
}

function updateCorner(state, dt) {
  const c = state.corner;
  if (!c) { state.phase = 'play'; return; }
  c.timer -= dt;
  if (c.stage === 'setup') {
    // Attackers drift onto their spots, markers stay touch-tight.
    for (const a of c.assignments) movePlayerToward(a.player, a.spot.x, a.spot.y, dt, false);
    for (const m of c.markers) movePlayerToward(m.player, m.spot.x - state.attackDir[c.team] * 6, m.spot.y + 8, dt, false);
    if (c.timer <= 0) takeCorner(state);
    return;
  }
  // Flight: everyone attacks the landing spot, keeper reads the cross.
  stepBall(state.ball, dt);
  for (const a of c.assignments) movePlayerToward(a.player, c.landing.x, c.landing.y, dt, true);
  for (const m of c.markers) movePlayerToward(m.player, c.landing.x, c.landing.y, dt, true);
  const keeper = state.teams[1 - c.team][0];
  const kt = keeperCrossTarget(keeper, state.ball, state.attackDir[1 - c.team], c.fromTop);
  movePlayerToward(keeper, kt.x, kt.y, dt, kt.claim);
  if (c.timer <= 0 || distance(state.ball, c.landing) < 26) resolveCorner(state);
}

function onFoul(state, fouledTeam, spot) {
  const dir = state.attackDir[fouledTeam];
  const goal = goalPoint(dir);
  const inBox = Math.abs(spot.x - goal.x) < PITCH.boxDepth && Math.abs(spot.y - goal.y) < PITCH.boxHalfWidth;
  say(state, 'foul');
  if (inBox) {
    beginPenalty(state, fouledTeam, false);
    return;
  }
  beginFreeKick(state, fouledTeam, spot);
}

// --- Free-kick routine -----------------------------------------------------
// Setup: a three-man wall on the ten-yard line, the keeper guarding the
// far side, attackers splitting the far-post corridor. The taker then
// bends it over the wall when the range is on, or whips a cross in for
// the same header contest a corner produces.

export function beginFreeKick(state, team, spot) {
  const dir = state.attackDir[team];
  const goal = goalPoint(dir);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const ballSpot = {
    x: clamp(spot.x, PITCH.left + 16, PITCH.right - 16),
    y: clamp(spot.y, PITCH.top + 16, PITCH.bottom - 16),
  };
  placeBall(state.ball, ballSpot.x, ballSpot.y);
  state.ball.cornerLive = false;

  const attackers = state.teams[team].filter((p) => p.role !== 'GK');
  const taker = [...attackers].sort((a, b) => b.skill - a.skill)[0];
  taker.x = ballSpot.x - dir * 20;
  taker.y = ballSpot.y + 8;
  taker.facing = Math.atan2(goal.y - ballSpot.y, goal.x - ballSpot.x);

  const spots = freeKickAttackSpots(ballSpot, dir);
  const runners = attackers.filter((p) => p !== taker).sort((a, b) => b.skill - a.skill);
  const assignments = [];
  spots.forEach((s, i) => {
    const p = runners[i];
    if (!p) return;
    p.x = s.x - dir * 8;
    p.y = s.y;
    p.facing = dir > 0 ? 0 : Math.PI;
    assignments.push({ player: p, spot: s });
  });
  for (const p of runners.slice(spots.length)) {
    p.x = ballSpot.x - dir * 90;
    p.y = midY + (p.index % 2 ? 110 : -110);
  }

  const defenders = state.teams[1 - team].filter((p) => p.role !== 'GK');
  const wallSpots = freeKickWallSpots(ballSpot, dir);
  const wall = [];
  wallSpots.forEach((s, i) => {
    const p = defenders[i];
    if (!p) return;
    p.x = s.x;
    p.y = s.y;
    p.facing = dir > 0 ? Math.PI : 0;
    wall.push(p);
  });
  const markers = [];
  assignments.forEach((a, i) => {
    const marker = defenders[wall.length + i];
    if (!marker) return;
    marker.x = a.spot.x + dir * 12;
    marker.y = a.spot.y + 10;
    marker.facing = dir > 0 ? Math.PI : 0;
    markers.push({ player: marker, mark: a.player, spot: a.spot });
  });
  const keeper = state.teams[1 - team][0];
  const farSign = ballSpot.y < midY ? 1 : -1;
  keeper.x = goal.x - dir * 14;
  keeper.y = clamp(midY + farSign * (PITCH.goalHalfWidth * 0.6), midY - PITCH.goalHalfWidth, midY + PITCH.goalHalfWidth);

  state.freekick = {
    team, spot: ballSpot, taker, wall, assignments, markers,
    landing: freeKickDeliveryTarget(ballSpot, dir),
    shooting: freeKickIsShootingRange(ballSpot, dir),
    stage: 'setup', timer: 1.25,
  };
  state.stats[team].freekicks += 1;
  bumpMomentum(state, team, 0.08);
  state.phase = 'freekick';
  state.banner = { text: 'FREE KICK', timer: 1.4 };
  sayText(state, team === 0 ? 'Free kick to Summit — the wall shuffles into place…' : 'Free kick to Valley — Summit set the wall.');
  state.shotCharge = 0;
}

function takeFreeKick(state) {
  const fk = state.freekick;
  const ball = state.ball;
  const dir = state.attackDir[fk.team];
  const goal = goalPoint(dir);
  fk.stage = 'flight';
  fk.timer = 1.05;
  if (fk.shooting && state.rng.chance(0.62)) {
    // Bend it over the wall toward the far corner; the wall covers the
    // near side, so the finish has to beat the keeper's far reach.
    fk.direct = true;
    // The wall does its job when the bend is not quite enough.
    fk.blocked = state.rng.chance(wallCoverage(fk.spot, dir) * 0.55);
    const farY = goal.y + (fk.spot.y < goal.y ? 1 : -1) * (PITCH.goalHalfWidth - 10);
    const angle = Math.atan2(farY - ball.y, goal.x - ball.x);
    kickBall(ball, angle, 760, 0.55);
    ball.lastTouchTeam = fk.team;
    ball.shotLive = true;
    state.lastShooter = fk.taker;
    state.stats[fk.team].shots += 1;
    sayText(state, `${fk.taker.name} bends it over the wall!`);
    return;
  }
  fk.direct = false;
  const angle = Math.atan2(fk.landing.y - ball.y, fk.landing.x - ball.x);
  const dist = distance(ball, fk.landing);
  kickBall(ball, angle, dist * 1.5, 0.8);
  ball.lastTouchTeam = fk.team;
  ball.cornerLive = true;
  ball.shotLive = false;
  sayText(state, 'Whipped in toward the far post…');
}

function resolveFreeKick(state) {
  const fk = state.freekick;
  const dir = state.attackDir[fk.team];
  const goal = goalPoint(dir);
  // Whipped cross: the same header contest as a corner, at the far post.
  const landing = fk.landing;
  const headerMan = fk.assignments.map((a) => a.player).sort((a, b) => distance(a, landing) - distance(b, landing))[0];
  const marker = fk.markers.map((m) => m.player).sort((a, b) => distance(a, landing) - distance(b, landing))[0];
  const attDist = headerMan ? distance(headerMan, landing) : 200;
  const markDist = marker ? distance(marker, landing) : 200;
  const markerDist = clamp(markDist - attDist + 20, 4, 160);
  state.ball.cornerLive = false;
  if (headerMan && state.rng.chance(headerChance(headerMan, markerDist))) {
    headerMan.x = landing.x - dir * 6;
    headerMan.y = landing.y;
    headerMan.jump = 0.55;
    if (marker) marker.jump = 0.5;
    state.stats[fk.team].headers += 1;
    state.stats[fk.team].shots += 1;
    state.lastShooter = headerMan;
    const wide = state.rng.chance(0.34) ? (state.rng.chance(0.5) ? 1 : -1) * state.rng.range(58, 86) : state.rng.range(-PITCH.goalHalfWidth + 10, PITCH.goalHalfWidth - 10);
    const angle = Math.atan2(goal.y + wide - landing.y, goal.x - landing.x);
    state.ball.x = landing.x;
    state.ball.y = landing.y;
    kickBall(state.ball, angle, 640, 0.35);
    state.ball.lastTouchTeam = fk.team;
    state.ball.shotLive = true;
    bumpMomentum(state, fk.team, 0.14);
    sayText(state, `${headerMan.name} meets it at the far post!`);
  } else if (marker) {
    state.stats[marker.team].clearances += 1;
    state.ball.x = landing.x;
    state.ball.y = landing.y;
    kickBall(state.ball, Math.atan2((landing.y < goal.y ? -1 : 1) * 0.7, -dir), 520, 0.4);
    state.ball.lastTouchTeam = marker.team;
    sayText(state, `${marker.name} heads the free kick clear!`);
  }
  state.freekick = null;
  state.phase = 'play';
  state.restartTimer = 1.0;
}

function updateFreeKick(state, dt) {
  const fk = state.freekick;
  if (!fk) { state.phase = 'play'; return; }
  fk.timer -= dt;
  if (fk.stage === 'setup') {
    for (const a of fk.assignments) movePlayerToward(a.player, a.spot.x, a.spot.y, dt, false);
    for (const m of fk.markers) movePlayerToward(m.player, m.spot.x - state.attackDir[fk.team] * 4, m.spot.y + 6, dt, false);
    if (fk.timer <= 0) takeFreeKick(state);
    return;
  }
  const event = stepBall(state.ball, dt);
  if (fk.direct) {
    // Blocked by the wall: the deflection spins loose for the edge man.
    if (fk.blocked) {
      const w = fk.wall[1] || fk.wall[0];
      if (w && distance(state.ball, w) < 30) {
        kickBall(state.ball, Math.atan2((w.y < goalPoint(state.attackDir[fk.team]).y ? -1 : 1) * 0.8, -state.attackDir[fk.team]), 380, 0.3);
        state.ball.lastTouchTeam = w.team;
        state.ball.shotLive = false;
        sayText(state, 'Into the wall! The block spins loose…');
        state.freekick = null;
        state.phase = 'play';
        return;
      }
    }
    // Otherwise a direct shot resolves through the goal/save/out paths.
    if (event === 'goal-left' || event === 'goal-right') {
      const scoringTeam = event === 'goal-right' ? (state.attackDir[0] > 0 ? 0 : 1) : (state.attackDir[0] > 0 ? 1 : 0);
      state.freekick = null;
      onGoal(state, scoringTeam);
      return;
    }
    const keeper = state.teams[1 - fk.team][0];
    if (updateKeeperSave(state, keeper, dt)) {
      state.freekick = null;
      state.phase = 'play';
      return;
    }
    if (event === 'out-end' || event === 'out-side' || fk.timer <= -0.6) {
      state.freekick = null;
      if (event) onOutOfPlay(state, event);
      else state.phase = 'play';
    }
    return;
  }
  for (const a of fk.assignments) movePlayerToward(a.player, fk.landing.x, fk.landing.y, dt, true);
  for (const m of fk.markers) movePlayerToward(m.player, fk.landing.x, fk.landing.y, dt, true);
  if (fk.timer <= 0 || distance(state.ball, fk.landing) < 26) resolveFreeKick(state);
}

function beginPenalty(state, team, inShootout) {
  const dir = state.attackDir[team];
  const goal = goalPoint(dir);
  const spotX = goal.x - dir * PITCH.spotDistance;
  resetTeamPositions(state.teams[0], state.attackDir[0]);
  resetTeamPositions(state.teams[1], state.attackDir[1]);
  const keeper = state.teams[1 - team][0];
  keeper.x = goal.x - dir * 10;
  keeper.y = goal.y;
  const taker = state.teams[team][10];
  taker.x = spotX - dir * 26;
  taker.y = goal.y;
  placeBall(state.ball, spotX, goal.y);
  state.penalty = { team, inShootout, aim: 0, charge: 0, taken: false, result: null, timer: 0 };
  state.phase = 'penalty';
  state.banner = { text: inShootout ? 'PENALTY' : 'PENALTY!', timer: 1.6 };
}

function takePenalty(state) {
  const pen = state.penalty;
  const dir = state.attackDir[pen.team];
  const goal = goalPoint(dir);
  const keeper = state.teams[1 - pen.team][0];
  const aimY = goal.y + pen.aim * (PITCH.goalHalfWidth - 6);
  const angle = Math.atan2(aimY - state.ball.y, goal.x - state.ball.x);
  kickBall(state.ball, angle, 640 + pen.charge * 420, pen.charge * 0.5);
  state.ball.lastTouchTeam = pen.team;
  state.lastShooter = state.teams[pen.team][10];
  pen.taken = true;
  pen.timer = 0;
  // The keeper commits to a side.
  const keeperGuess = state.rng.range(-1, 1);
  keeper.diveTimer = 0.7;
  keeper.diveDir = keeperGuess;
  const reach = 0.35 + state.difficulty.keeper * 0.45;
  const saved = Math.abs(keeperGuess - pen.aim) < reach * (1 - pen.charge * 0.35);
  pen.result = saved ? 'saved' : Math.abs(pen.aim) > 1.02 ? 'missed' : 'scored';
  if (saved) {
    state.ball.vx *= -0.25;
    state.ball.vy = keeperGuess * 260;
  }
}

function finishPenalty(state) {
  const pen = state.penalty;
  if (pen.inShootout) {
    state.shootout.kicks[pen.team].push(pen.result === 'scored');
    state.penalty = null;
    advanceShootout(state);
    return;
  }
  state.penalty = null;
  if (pen.result === 'scored') {
    onGoal(state, pen.team);
  } else {
    say(state, 'save');
    const keeper = state.teams[1 - pen.team][0];
    placeBall(state.ball, keeper.x + state.attackDir[1 - pen.team] * 24, keeper.y);
    giveBall(state, keeper);
    state.keeperHoldTimer = 1;
    state.phase = 'play';
  }
}

function beginShootout(state) {
  state.shootout = { kicks: [[], []], turn: 0, round: 1, winner: null };
  state.phase = 'shootout';
  state.banner = { text: 'PENALTY SHOOTOUT', timer: 2 };
  beginPenalty(state, 0, true);
}

function advanceShootout(state) {
  const so = state.shootout;
  const scored = [so.kicks[0].filter(Boolean).length, so.kicks[1].filter(Boolean).length];
  const taken = [so.kicks[0].length, so.kicks[1].length];
  const remaining = [Math.max(0, 5 - taken[0]), Math.max(0, 5 - taken[1])];
  let winner = null;
  if (taken[0] >= 5 && taken[1] >= 5) {
    if (scored[0] !== scored[1]) winner = scored[0] > scored[1] ? 0 : 1;
  } else if (scored[0] > scored[1] + remaining[1]) winner = 0;
  else if (scored[1] > scored[0] + remaining[0]) winner = 1;
  if (winner !== null) {
    so.winner = winner;
    state.phase = 'fulltime';
    state.banner = { text: winner === state.humanTeam ? 'YOU WIN THE SHOOTOUT' : 'SHOOTOUT LOST', timer: 4 };
    burstConfetti(state, winner);
    return;
  }
  so.turn = taken[0] <= taken[1] ? 0 : 1;
  so.round = Math.max(taken[0], taken[1]) + 1;
  beginPenalty(state, so.turn, true);
}

function endHalf(state) {
  if (state.half === 1) {
    state.phase = 'halftime';
    state.phaseTimer = 4;
    state.banner = { text: 'HALF-TIME', timer: 4 };
    say(state, 'half');
  } else {
    endMatch(state);
  }
}

function endMatch(state) {
  say(state, 'full');
  if (state.mode === 'cup' && state.score[0] === state.score[1]) {
    sayText(state, 'Level at full-time — penalties decide the cup tie.');
    beginShootout(state);
    return;
  }
  state.phase = 'fulltime';
  state.banner = { text: 'FULL-TIME', timer: 4 };
  const winner = state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1;
  if (winner >= 0) burstConfetti(state, winner);
}

export function matchWinner(state) {
  if (state.shootout && state.shootout.winner !== null) return state.shootout.winner;
  if (state.score[0] === state.score[1]) return -1;
  return state.score[0] > state.score[1] ? 0 : 1;
}

function updateKeeperSave(state, keeper, dt) {
  const ball = state.ball;
  if (ball.owner) return false;
  if (ball.justSaved > 0) return false; // one save per shot: no re-trigger while a parry travels
  const goal = goalPoint(state.attackDir[1 - keeper.team]);
  const headingToGoal = Math.sign(ball.vx) === Math.sign(goal.x - ball.x) && Math.abs(ball.vx) > 60;
  if (!headingToGoal) return false;
  const d = distance(keeper, ball);
  const reach = PLAYER_RADIUS + 30 + state.difficulty.keeper * 22;
  if (d < reach && Math.abs(ball.y - keeper.y) < 74) {
    keeper.diveTimer = 0.65;
    keeper.diveDir = Math.sign(ball.y - keeper.y) || 1;
    ball.justSaved = 0.6;
    const catchChance = 0.42 + state.difficulty.keeper * 0.32 - ballSpeed(ball) / 5000;
    if (ball.shotLive) {
      state.stats[1 - keeper.team].onTarget += 1;
      ball.shotLive = false;
    }
    if (state.rng.chance(clamp(catchChance, 0.1, 0.8))) {
      giveBall(state, keeper);
      state.keeperHoldTimer = 1.2;
      say(state, 'save');
    } else if (state.rng.chance(0.55)) {
      // Tipped round the post: aim the deflection beyond the far side of
      // the post so it crosses behind, keeper touched last — corner.
      const midY = (PITCH.top + PITCH.bottom) / 2;
      const targetY = midY + keeper.diveDir * (PITCH.goalHalfWidth + 42);
      ball.vx = Math.sign(ball.vx) * state.rng.range(230, 300);
      ball.vy = (targetY - ball.y) * 7;
      ball.lastTouchTeam = keeper.team;
      sayText(state, 'Tipped round the post — corner ball!');
    } else {
      ball.vx = -ball.vx * 0.35;
      ball.vy = keeper.diveDir * state.rng.range(180, 320);
      ball.lastTouchTeam = keeper.team;
      say(state, 'save');
    }
    return true;
  }
  return false;
}

function updateLooseBallPickups(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = ballSpeed(ball);
  for (const team of state.teams) {
    for (const p of team) {
      if (p.role === 'GK') continue; // keepers handled by the save logic / slow balls
      if (p === state.recentPasser && state.recentPassTimer > 0) continue;
      const d = distance(p, ball);
      const isReceiver = p === state.passTarget;
      // The named receiver takes a first touch from further out; an
      // interceptor must be right in the lane and set for the ball.
      const controlRadius = isReceiver ? PLAYER_RADIUS + 26 : PLAYER_RADIUS + 6;
      if (d > controlRadius) continue;
      if (!isReceiver && state.passTarget && p.team !== state.passTarget.team && speed > 430) {
        const facingBall = Math.cos(p.facing - Math.atan2(ball.y - p.y, ball.x - p.x)) > 0.55;
        if (!facingBall) continue;
      }
      if (speed > 620 && !isReceiver) {
        if (state.rng.chance(0.55)) {
          ball.vx *= -0.3;
          ball.vy += state.rng.range(-160, 160);
          ball.lastTouchTeam = p.team;
        }
        continue;
      }
      giveBall(state, p);
      return;
    }
  }
  // A slow ball at the keeper's feet is gathered.
  for (const team of state.teams) {
    const keeper = team[0];
    if (distance(keeper, ball) < PLAYER_RADIUS + 12 && speed < 240) {
      giveBall(state, keeper);
      state.keeperHoldTimer = 1.1;
      return;
    }
  }
}

function updateTeamAI(state, teamIndex, dt, humanActions) {
  const mates = state.teams[teamIndex];
  const opponents = state.teams[1 - teamIndex];
  const dir = state.attackDir[teamIndex];
  const ball = state.ball;
  const carrier = ball.owner;
  const teamHasBall = carrier && carrier.team === teamIndex;
  const isHumanTeam = teamIndex === state.humanTeam && !state.demo;
  const paceScale = teamIndex === state.humanTeam ? 1 : state.difficulty.aiPace;

  const counterPressing = counterPressingTeam(state) === teamIndex;
  const jobs = teamHasBall
    ? { hunter: null, screen: null, squeeze: null }
    : counterPressing
      ? counterPressJobs(mates, ball, dir)
      : { ...pressingJobs(mates, ball, dir), squeeze: null };
  const { hunter, screen, squeeze } = jobs;

  for (const p of mates) {
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.celebrate = Math.max(0, p.celebrate - dt);
    p.jump = Math.max(0, (p.jump || 0) - dt);
    p.kneeSlide = Math.max(0, (p.kneeSlide || 0) - dt);

    if (p === carrier) {
      updateCarrier(state, p, dt, isHumanTeam ? humanActions : null, paceScale);
      continue;
    }
    if (p.role === 'GK') {
      const target = keeperTarget(p, ball, dir, !carrier);
      movePlayerToward(p, target.x, target.y, dt * paceScale, false);
      continue;
    }
    if (isHumanTeam && p.index === state.activeIndex) {
      updateHumanRunner(state, p, dt, humanActions);
      continue;
    }
    let target;
    let sprint = false;
    if (p === hunter && carrier) {
      // Defend goal-side: run to a point between carrier and goal, then
      // step in — chasing from behind only concedes fouls.
      const goal = goalPoint(state.attackDir[1 - teamIndex]);
      const gx = goal.x - carrier.x;
      const gy = goal.y - carrier.y;
      const gl = Math.hypot(gx, gy) || 1;
      const close = distance(p, carrier) < PLAYER_RADIUS * 2.7;
      target = close
        ? { x: carrier.x, y: carrier.y }
        : { x: carrier.x + (gx / gl) * 36, y: carrier.y + (gy / gl) * 36 };
      sprint = distance(p, target) > 30;
      // Jockey first: step in only point-blank and goal-side, and
      // never during a restart's protected seconds. In the
      // counter-press the hunter recovers faster between challenges
      // instead of lunging from behind and conceding fouls.
      const goalSide = (p.x - carrier.x) * Math.sign(goal.x - carrier.x) > 0;
      const tackleRange = distance(p, carrier) < PLAYER_RADIUS * 2.0;
      if (tackleRange && p.tackleCooldown <= 0 && state.restartTimer <= 0 && goalSide) {
        attemptTackle(state, p, carrier, counterPressing ? 0.7 : 1);
      }
    } else if (p === squeeze && carrier) {
      // The counter-press third man: squeeze the blind side so the
      // carrier's turn runs into a second challenge.
      target = { x: carrier.x - dir * 30, y: carrier.y + (p.y < carrier.y ? -34 : 34) };
      sprint = true;
    } else if (p === screen && carrier) {
      const goal = goalPoint(state.attackDir[1 - teamIndex]);
      target = { x: carrier.x + (goal.x - carrier.x) * 0.3, y: carrier.y + (goal.y - carrier.y) * 0.3 };
    } else if (!carrier) {
      // The named receiver comes to meet the pass; the nearest other
      // team-mate chases a loose ball.
      const near = nearestPlayer(mates.filter((m) => m.role !== 'GK'), ball);
      if (p === state.passTarget) {
        target = { x: ball.x, y: ball.y };
        sprint = true;
      } else {
        target = p === near ? { x: ball.x, y: ball.y } : supportTarget(p, ball, false, dir);
        sprint = p === near;
      }
    } else {
      // The overlap: a full-back sprints beyond his winger once the
      // attack is set, turning the wide pass into a two-against-one.
      const overlap = teamHasBall ? overlapTarget(p, carrier, dir) : null;
      if (overlap) {
        target = overlap;
        sprint = true;
      } else {
        target = supportTarget(p, ball, teamHasBall, dir);
        sprint = teamHasBall && p.role === 'FW';
      }
    }
    movePlayerToward(p, target.x, target.y, dt * paceScale, sprint);
  }
}

function attemptTackle(state, tackler, carrier, cooldownScale = 1) {
  tackler.tackleCooldown = 3.0 * cooldownScale;
  const result = tryTackle(tackler, carrier, state.rng);
  if (result === 'won') {
    state.stats[tackler.team].tackles += 1;
    giveBall(state, tackler);
    say(state, 'tackle');
  } else if (result === 'foul') {
    onFoul(state, carrier.team, { x: carrier.x, y: carrier.y });
  }
}

function updateCarrier(state, carrier, dt, humanActions, paceScale) {
  const dir = state.attackDir[carrier.team];
  const opponents = state.teams[1 - carrier.team];
  if (carrier.role === 'GK') {
    if (state.keeperHoldTimer > 0) {
      state.keeperHoldTimer -= dt;
      return;
    }
    pass(state, carrier, state.rng.chance(0.3));
    return;
  }
  if (humanActions) {
    const mv = humanActions.move;
    if (mv.active) {
      movePlayerToward(carrier, carrier.x + mv.x * 120, carrier.y + mv.y * 120, dt, humanActions.sprint);
    } else {
      carrier.vx = 0;
      carrier.vy = 0;
    }
    if (humanActions.shootReleased && state.shotCharge > 0.05) {
      state.lastShooter = carrier;
      shoot(state, carrier, state.shotCharge);
      state.shotCharge = 0;
      return;
    }
    if (humanActions.shootHeld) state.shotCharge = clamp(state.shotCharge + dt / 0.85, 0, 1);
    else if (!humanActions.shootReleased) state.shotCharge = 0;
    if (humanActions.pass) pass(state, carrier, false);
    else if (humanActions.through) pass(state, carrier, true);
    return;
  }
  // AI carrier: decide a few times a second, not every tick, so moves
  // have shape instead of pinballing.
  carrier.decideTimer = (carrier.decideTimer || 0) - dt;
  if (carrier.decideTimer > 0) {
    const goal = goalPoint(dir);
    const weave = Math.sin(state.time * 2.1 + carrier.index * 1.7) * 46;
    movePlayerToward(carrier, goal.x, goal.y + weave, dt * paceScale, state.rng.chance(0.3));
    return;
  }
  carrier.decideTimer = state.rng.range(0.22, 0.4);
  const rushed = counterPressingTeam(state) === 1 - carrier.team;
  const decision = carrierDecision(carrier, state.ball, opponents, dir, state.difficulty, state.rng, rushed);
  if (decision === 'shoot') {
    state.lastShooter = carrier;
    shoot(state, carrier, state.rng.range(0.45, 0.95));
    return;
  }
  if (decision === 'pass' || decision === 'through') {
    pass(state, carrier, decision === 'through');
    return;
  }
  const goal = goalPoint(dir);
  const weave = Math.sin(state.time * 2.1 + carrier.index * 1.7) * 46;
  movePlayerToward(carrier, goal.x, goal.y + weave, dt * paceScale, state.rng.chance(0.4));
}

function updateHumanRunner(state, p, dt, humanActions) {
  const mv = humanActions.move;
  if (mv.active) {
    movePlayerToward(p, p.x + mv.x * 120, p.y + mv.y * 120, dt, humanActions.sprint);
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  const carrier = state.ball.owner;
  if (carrier && carrier.team !== p.team && humanActions.tackle && p.tackleCooldown <= 0) {
    attemptTackle(state, p, carrier);
  }
  if (humanActions.switchPlayer) {
    const mates = state.teams[p.team].filter((m) => m.role !== 'GK' && m.index !== p.index);
    const near = nearestPlayer(mates, state.ball);
    if (near) state.activeIndex = near.index;
  }
}

export function updateMatch(state, dt, humanActions) {
  state.time += dt;
  if (state.commentary.timer > 0) state.commentary.timer -= dt;
  if (state.banner) {
    state.banner.timer -= dt;
    if (state.banner.timer <= 0) state.banner = null;
  }
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.spin += dt * 4;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);
  if (state.paused) return;

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) state.phase = 'play';
    return;
  }
  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    if (state.netRipple.timer > 0) state.netRipple.timer -= dt;
    if (state.crowdWave > 0) state.crowdWave -= dt;
    for (const team of state.teams) {
      for (const p of team) {
        p.celebrate = Math.max(0, p.celebrate - dt);
        p.jump = Math.max(0, (p.jump || 0) - dt);
        p.kneeSlide = Math.max(0, (p.kneeSlide || 0) - dt);
        if (p.kneeSlide > 0) {
          // Sliding toward the corner flag on his knees.
          p.x += Math.cos(p.facing) * 90 * dt;
          p.y += Math.sin(p.facing) * 90 * dt;
        }
      }
    }
    if (state.phaseTimer <= 0) resetForKickoff(state, state.kickoffTeam);
    return;
  }
  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      state.attackDir = [-1, 1];
      resetForKickoff(state, 1 - state.kickoffTeam);
    }
    return;
  }
  if (state.phase === 'penalty') {
    updatePenalty(state, dt, humanActions);
    return;
  }
  if (state.phase === 'corner') {
    state.clockMinutes += (dt / state.halfSeconds) * 45;
    updateCorner(state, dt);
    return;
  }
  if (state.phase === 'freekick') {
    state.clockMinutes += (dt / state.halfSeconds) * 45;
    updateFreeKick(state, dt);
    return;
  }
  if (state.phase !== 'play') return;

  // Clock: a half of real seconds maps to 45 match minutes.
  state.clockMinutes += (dt / state.halfSeconds) * 45;
  const halfLimit = state.half === 1 ? 45 : 90;
  if (state.clockMinutes >= halfLimit) {
    state.clockMinutes = halfLimit;
    endHalf(state);
    return;
  }

  if (state.restartTimer > 0) state.restartTimer -= dt;
  if (state.recentPassTimer > 0) state.recentPassTimer -= dt;
  if (state.ball.justSaved > 0) state.ball.justSaved -= dt;
  if (state.counterPress.timer > 0) state.counterPress.timer -= dt;
  if (state.netRipple.timer > 0) state.netRipple.timer -= dt;
  if (state.crowdWave > 0) state.crowdWave -= dt;
  if (state.ball.owner) state.stats[state.ball.owner.team].possession += dt;
  // Momentum drifts back toward the possession balance between attacks.
  const [posA] = possessionShare(state);
  const momentumTarget = (posA - 50) / 90;
  state.momentum += (momentumTarget - state.momentum) * Math.min(1, dt * 0.12);

  updateTeamAI(state, 0, dt, humanActions);
  if (state.phase !== 'play') return; // a foul may have moved us to a penalty
  updateTeamAI(state, 1, dt, humanActions);
  if (state.phase !== 'play') return;

  const ball = state.ball;
  if (ball.owner) {
    dribbleBallWith(ball.owner, ball, dt);
  } else {
    const event = stepBall(ball, dt);
    if (event === 'post') say(state, 'post');
    else if (event === 'goal-left' || event === 'goal-right') {
      const scoringTeam = event === 'goal-right'
        ? (state.attackDir[0] > 0 ? 0 : 1)
        : (state.attackDir[0] > 0 ? 1 : 0);
      onGoal(state, scoringTeam);
      return;
    } else if (event === 'out-side' || event === 'out-end') {
      onOutOfPlay(state, event);
    }
    for (const team of state.teams) updateKeeperSave(state, team[0], dt);
    updateLooseBallPickups(state);
    if (!ball.owner && ballSpeed(ball) < 6) switchActiveToNearest(state);
  }
}

function updatePenalty(state, dt, humanActions) {
  const pen = state.penalty;
  if (!pen) return;
  if (pen.taken) {
    pen.timer += dt;
    stepBall(state.ball, dt);
    const keeper = state.teams[1 - pen.team][0];
    keeper.y += (pen.aim * 60 - (keeper.y - (PITCH.top + PITCH.bottom) / 2)) * dt * 2 * (keeper.diveDir >= 0 ? 1 : 1);
    if (pen.timer > 1.5) finishPenalty(state);
    return;
  }
  const humanShooting = pen.team === state.humanTeam && !state.demo;
  if (humanShooting) {
    if (humanActions.move.x !== 0) pen.aim = clamp(pen.aim + humanActions.move.x * dt * 2.2, -1.15, 1.15);
    if (humanActions.shootHeld) pen.charge = clamp(pen.charge + dt / 0.7, 0, 1);
    if (humanActions.shootReleased && pen.charge > 0.03) takePenalty(state);
  } else {
    pen.aim = state.rng.range(-0.92, 0.92);
    pen.charge = state.rng.range(0.4, 0.9);
    pen.timer += dt;
    if (pen.timer > 1.1) takePenalty(state);
  }
}

export function clockText(state) {
  const total = Math.floor(state.clockMinutes * 60);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function possessionShare(state) {
  const a = state.stats[0].possession;
  const b = state.stats[1].possession;
  if (a + b < 0.01) return [50, 50];
  return [Math.round((a / (a + b)) * 100), Math.round((b / (a + b)) * 100)];
}
