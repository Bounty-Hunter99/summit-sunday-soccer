// The match itself: clock, score, phases (kickoff, play, goal, half-time,
// full-time, penalties), statistics and the commentary line. Rendering
// reads this state; input arrives as a plain action object from main.js.

import { COMMENTARY, CUP_ROUNDS, DIFFICULTY, MODES, PITCH } from './config.js';
import { ballSpeed, createBall, kickBall, passBallTo, placeBall, resetBallForKickoff, stepBall } from './ball.js';
import { createTeam, dribbleBallWith, movePlayerToward, nearestPlayer, resetTeamPositions, tryTackle, PLAYER_RADIUS } from './players.js';
import { bestPassTarget, carrierDecision, goalPoint, keeperTarget, leadTargetForPass, pressingJobs, supportTarget } from './ai.js';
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
    activeIndex: 6,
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
    paused: false,
    demo: !!options.demo,
    time: 0,
  };
  return state;
}

function freshStats() {
  return { shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, possession: 0 };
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
  const taker = state.teams[teamWithBall][6];
  taker.x = state.ball.x - state.attackDir[teamWithBall] * 14;
  taker.y = state.ball.y;
  state.ball.owner = taker;
  state.ball.lastTouchTeam = teamWithBall;
  state.phase = 'kickoff';
  state.phaseTimer = 1.6;
  state.banner = { text: state.half === 1 ? 'KICK OFF' : 'SECOND HALF', timer: 1.6 };
  state.shotCharge = 0;
  state.passTarget = null;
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
  state.ball.owner = player;
  state.ball.shotLive = false;
  state.ball.lastTouchTeam = player.team;
  state.ball.vx = 0;
  state.ball.vy = 0;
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
  if (state.ball.shotLive) {
    state.stats[scoringTeam].onTarget += 1;
    state.ball.shotLive = false;
  }
  const scorer = state.ball.lastTouchTeam === scoringTeam ? state.lastShooter : null;
  state.lastScorer = scorer;
  if (scorer) scorer.celebrate = 2.4;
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
    const cx = ball.x < (PITCH.left + PITCH.right) / 2 ? PITCH.left + 8 : PITCH.right - 8;
    const cy = ball.y < midY ? PITCH.top + 8 : PITCH.bottom - 8;
    placeBall(ball, cx, cy);
    const taker = nearestPlayer(state.teams[team].filter((p) => p.role !== 'GK'), ball);
    taker.x = cx + (cx < 640 ? 16 : -16);
    taker.y = cy + (cy < midY ? 16 : -16);
    giveBall(state, taker);
    sayText(state, 'Corner ball — bodies pile into the box.');
  } else {
    const keeper = state.teams[defendingTeam][0];
    placeBall(ball, keeper.x + state.attackDir[defendingTeam] * 20, keeper.y);
    giveBall(state, keeper);
    state.keeperHoldTimer = 1.1;
    sayText(state, 'Goal kick. The keeper takes his time.');
  }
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
  placeBall(state.ball, spot.x, spot.y);
  const taker = nearestPlayer(state.teams[fouledTeam].filter((p) => p.role !== 'GK'), spot);
  taker.x = spot.x - dir * 16;
  taker.y = spot.y;
  giveBall(state, taker);
  state.restartTimer = 0.9;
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
  const taker = state.teams[team][6];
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
  state.lastShooter = state.teams[pen.team][6];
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
  const goal = goalPoint(state.attackDir[1 - keeper.team]);
  const headingToGoal = Math.sign(ball.vx) === Math.sign(goal.x - ball.x) && Math.abs(ball.vx) > 60;
  if (!headingToGoal) return false;
  const d = distance(keeper, ball);
  const reach = PLAYER_RADIUS + 36 + state.difficulty.keeper * 26;
  if (d < reach && Math.abs(ball.y - keeper.y) < 82) {
    keeper.diveTimer = 0.65;
    keeper.diveDir = Math.sign(ball.y - keeper.y) || 1;
    const catchChance = 0.42 + state.difficulty.keeper * 0.32 - ballSpeed(ball) / 5000;
    if (ball.shotLive) {
      state.stats[1 - keeper.team].onTarget += 1;
      ball.shotLive = false;
    }
    if (state.rng.chance(clamp(catchChance, 0.1, 0.8))) {
      giveBall(state, keeper);
      state.keeperHoldTimer = 1.2;
      say(state, 'save');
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

  const { hunter, screen } = teamHasBall ? { hunter: null, screen: null } : pressingJobs(mates, ball, dir);

  for (const p of mates) {
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.celebrate = Math.max(0, p.celebrate - dt);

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
      // Jockey first: only step in from the goal side or point-blank.
      const goalSide = (p.x - carrier.x) * Math.sign(goal.x - carrier.x) > 0;
      if (close && p.tackleCooldown <= 0 && (goalSide || distance(p, carrier) < PLAYER_RADIUS * 1.7)) {
        attemptTackle(state, p, carrier);
      }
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
      target = supportTarget(p, ball, teamHasBall, dir);
      sprint = teamHasBall && p.role === 'FW';
    }
    movePlayerToward(p, target.x, target.y, dt * paceScale, sprint);
  }
}

function attemptTackle(state, tackler, carrier) {
  tackler.tackleCooldown = 1.7;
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
  const decision = carrierDecision(carrier, state.ball, opponents, dir, state.difficulty, state.rng);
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
    for (const team of state.teams) {
      for (const p of team) p.celebrate = Math.max(0, p.celebrate - dt);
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
  if (state.ball.owner) state.stats[state.ball.owner.team].possession += dt;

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
