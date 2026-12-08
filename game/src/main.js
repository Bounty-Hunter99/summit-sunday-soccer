// Boot and game loop: wires input, match simulation, rendering and
// sound together, and runs the title-screen attract match behind the menu.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { activePlayer, beginCorner, beginFreeKick, createMatch, matchWinner, startMatch, updateMatch } from './match.js';
import { drawBackdrop, drawBall, drawConfetti, drawPitch, drawPlayer } from './render.js';
import { drawBroadcastTelestration } from './telestration.js';
import { drawBanner, drawCommentary, drawPlayerCard, drawScorebug, drawScorerStrap } from './broadcast.js';
import {
  MENU_ITEMS, drawControlsFooter, drawPause,
  drawPenaltyAim, drawShootoutDots, drawStatsPanel,
  drawTitle, menuItemRect,
} from './hud.js';
import { createDemoMatch, stageScene } from './demo.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const input = createInput(canvas);
const audio = createAudio();

const shotScene = new URLSearchParams(location.search).get('shot');
let demo = createDemoMatch();
let match = null;
let screen = 'title'; // 'title' | 'match'
let menuIndex = 0;
let difficultyKey = 'pro';
let lastPhase = '';
let lastScore = [0, 0];

if (shotScene) {
  match = stageScene(shotScene);
  screen = shotScene === 'title' ? 'title' : 'match';
  if (shotScene === 'title') demo = match;
  window.__summit = { get state() { return match; }, staged: shotScene };
} else {
  window.__summit = {
    get state() { return match || demo; },
    get screen() { return screen; },
    start(mode) { beginMode(mode || 'quick'); },
    forceCorner(team = 0, fromTop = true) { if (match) beginCorner(match, team, fromTop); },
    forceFreeKick(team = 0, x = 900, y = 380) { if (match) beginFreeKick(match, team, { x, y }); },
  };
}

function beginMode(mode) {
  const cupRound = mode === 'cup' && match && match.mode === 'cup' && match.phase === 'fulltime' && matchWinner(match) === match.humanTeam
    ? Math.min(2, match.cupRound + 1)
    : 0;
  match = createMatch({ mode, difficulty: difficultyKey, cupRound });
  startMatch(match);
  screen = 'match';
  lastPhase = '';
  lastScore = [0, 0];
  audio.unlock();
  audio.whistle();
}

function humanActions() {
  return {
    move: input.moveVector(),
    sprint: input.isHeld('shift'),
    pass: input.wasPressed('x') || input.wasPressed('j'),
    through: input.wasPressed('c') || input.wasPressed('l'),
    tackle: input.wasPressed('x') || input.wasPressed('j'),
    switchPlayer: input.wasPressed('q') || input.wasPressed('tab'),
    shootHeld: input.isHeld(' ') || input.isHeld('k'),
    shootReleased: !input.isHeld(' ') && !input.isHeld('k') && wasShootHeld,
  };
}

let wasShootHeld = false;

function handleTitleInput() {
  if (input.wasPressed('arrowdown') || input.wasPressed('s')) menuIndex = (menuIndex + 1) % MENU_ITEMS.length;
  if (input.wasPressed('arrowup') || input.wasPressed('w')) menuIndex = (menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
  const order = ['sunday', 'pro', 'elite'];
  if (input.wasPressed('arrowright') || input.wasPressed('d')) difficultyKey = order[Math.min(2, order.indexOf(difficultyKey) + 1)];
  if (input.wasPressed('arrowleft') || input.wasPressed('a')) difficultyKey = order[Math.max(0, order.indexOf(difficultyKey) - 1)];
  if (input.wasPressed('enter') || input.wasPressed(' ')) beginMode(MENU_ITEMS[menuIndex].id);
  if (input.mouse.clicked) {
    MENU_ITEMS.forEach((item, i) => {
      const r = menuItemRect(i);
      const m = input.mouse;
      if (m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h) beginMode(item.id);
    });
  }
}

function handleMatchKeys() {
  if (input.wasPressed('p')) match.paused = !match.paused;
  if (input.wasPressed('m')) audio.toggleMute();
  if (input.wasPressed('r') && !match.demo) beginMode(match.mode);
  if (match.phase === 'fulltime' && (input.wasPressed('enter') || input.mouse.clicked)) {
    if (match.mode === 'cup' && matchWinner(match) === match.humanTeam && match.cupRound < 2) beginMode('cup');
    else if (match.mode === 'cup' && matchWinner(match) === match.humanTeam) { screen = 'title'; match = null; }
    else if (match.mode === 'cup') { screen = 'title'; match = null; }
    else beginMode(match.mode);
  }
}

function playPhaseSounds(state) {
  if (state.phase !== lastPhase) {
    if (state.phase === 'goal') audio.cheer();
    if (state.phase === 'halftime') audio.whistle();
    if (state.phase === 'fulltime') audio.whistle(true);
    if (state.phase === 'penalty') audio.whistle();
    lastPhase = state.phase;
  }
  if (state.score[0] + state.score[1] !== lastScore[0] + lastScore[1]) {
    lastScore = [...state.score];
  }
}

function drawWorld(state) {
  drawBackdrop(ctx, state);
  drawPitch(ctx, state);
  const players = [...state.teams[0], ...state.teams[1]].sort((a, b) => a.y - b.y);
  const active = state.demo && state.shotCharge <= 0.02 ? null : activePlayer(state);
  drawBroadcastTelestration(ctx, state);
  for (const p of players) {
    drawPlayer(ctx, p, p === active, state.ball.owner === p, state);
  }
  drawBall(ctx, state.ball);
  drawConfetti(ctx, state);
}

function draw(state) {
  drawWorld(state);
  drawScorebug(ctx, state);
  drawShootoutDots(ctx, state);
  if (screen === 'match') {
    drawPenaltyAim(ctx, state);
    drawBanner(ctx, state);
    drawScorerStrap(ctx, state);
    if (state.phase === 'halftime') drawStatsPanel(ctx, state, 'HALF-TIME');
    if (state.phase === 'fulltime') drawStatsPanel(ctx, state, state.shootout ? 'SHOOTOUT RESULT' : 'FULL-TIME');
    if (['play', 'kickoff', 'corner', 'freekick'].includes(state.phase)) {
      drawPlayerCard(ctx, state, state.ball.owner && state.ball.owner.team === state.humanTeam ? state.ball.owner : activePlayer(state));
    }
    drawCommentary(ctx, state);
    drawControlsFooter(ctx, state);
    if (state.paused) drawPause(ctx);
  } else {
    drawTitle(ctx, state, menuIndex, difficultyKey);
  }
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (shotScene) {
    // Staged scenes advance a touch so crowd and confetti feel alive,
    // but the arranged moment stays put.
    match.time += dt;
    draw(match);
    input.endFrame();
    requestAnimationFrame(frame);
    return;
  }
  if (screen === 'title') {
    handleTitleInput();
    updateMatch(demo, dt, null);
    if (demo.phase === 'fulltime') demo = createDemoMatch();
    draw(demo);
  } else {
    handleMatchKeys();
    const actions = humanActions();
    updateMatch(match, dt, actions);
    wasShootHeld = actions.shootHeld;
    playPhaseSounds(match);
    draw(match);
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
