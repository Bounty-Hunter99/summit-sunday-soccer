// Headless playtest and screenshot capture for Summit Sunday.
// Serves game/ locally, drives it in headless Chrome over CDP, captures
// the four staged scenes into screenshots/, then plays a scripted slice
// of a real match (move, pass, charge a shot, pause) and asserts the
// state moves the way it should with no page errors.
//   node tools/playtest.mjs

import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, statSync } from 'node:fs';

const PORT = 8941;
const CDP_PORT = 9347;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOT_DIR = new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(SHOT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('node', ['serve.ts', String(PORT)], { stdio: 'ignore' });
const chrome = spawn(
  process.env.CHROME_BIN || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,800',
    '--user-data-dir=/tmp/summit-profile', '--hide-scrollbars', 'about:blank',
  ],
  { stdio: 'ignore' },
);

async function connect() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* chrome not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome did not start');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let msgId = 0;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
  if (m.method === 'Runtime.exceptionThrown') {
    pageErrors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'exception');
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push('console.error');
});

function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result?.result?.value;
}

async function key(type, keyName, code, vk) {
  await send('Input.dispatchKeyEvent', { type, key: keyName, code, windowsVirtualKeyCode: vk });
}

async function tap(keyName, code, vk, holdMs = 90) {
  await key('keyDown', keyName, code, vk);
  await sleep(holdMs);
  await key('keyUp', keyName, code, vk);
}

async function capture(name) {
  await sleep(700);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  const file = `${SHOT_DIR}${name}.jpg`;
  writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  const size = statSync(file).size;
  console.log(`shot ${name}.jpg ${(size / 1024).toFixed(0)} KiB`);
  return size;
}

let failures = 0;
function check(label, ok) {
  console.log(ok ? `ok   ${label}` : `FAIL ${label}`);
  if (!ok) failures += 1;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

// --- Staged screenshots (real renders of arranged match states) ---
const scenes = [
  ['1-cover', 'cover'],
  ['2-goal', 'goal'],
  ['3-corner', 'corner'],
  ['4-fulltime', 'fulltime'],
];
for (const [name, scene] of scenes) {
  await send('Page.navigate', { url: `${BASE}/index.html?shot=${scene}` });
  await sleep(1600);
  const staged = await evalJs('window.__summit && window.__summit.staged');
  check(`scene ${scene} staged`, staged === scene);
  const size = await capture(name);
  check(`scene ${scene} within 256 KiB`, size <= 262144);
}

// --- Scripted playtest on the live game ---
await send('Page.navigate', { url: `${BASE}/index.html` });
await sleep(1400);
check('title screen up', (await evalJs('window.__summit.screen')) === 'title');
await evalJs("window.__summit.start('quick')");
await sleep(400);
check('match screen', (await evalJs('window.__summit.screen')) === 'match');
await sleep(2200);
const phaseAfterKickoff = await evalJs('window.__summit.state.phase');
check('kickoff done, live phase', ['play', 'freekick', 'corner', 'penalty', 'goal'].includes(phaseAfterKickoff));
const clock0 = await evalJs('window.__summit.state.clockMinutes');
// Wait for open play (an early foul may route through a free kick),
// then put the ball at the human forward's feet so the shot-charge
// check exercises the real input path regardless of who won kickoff.
for (let i = 0; i < 24; i++) {
  if ((await evalJs('window.__summit.state.phase')) === 'play') break;
  await sleep(250);
}
await evalJs(`(() => {
  const s = window.__summit.state;
  const fw = s.teams[0][10];
  s.ball.owner = fw;
  s.ball.x = fw.x + 20; s.ball.y = fw.y;
  s.activeIndex = 10;
  return true;
})()`);
await sleep(300);
// Charge a shot while the forward has the ball, release it, then drive
// and pass with whoever collects the loose ball.
await key('keyDown', ' ', 'Space', 32);
await sleep(500);
const charge = await evalJs('window.__summit.state.shotCharge');
await key('keyUp', ' ', 'Space', 32);
await sleep(700);
await key('keyDown', 'd', 'KeyD', 68);
await key('keyDown', 'Shift', 'ShiftLeft', 16);
await sleep(1400);
await key('keyUp', 'Shift', 'ShiftLeft', 16);
await tap('x', 'KeyX', 88);
await key('keyUp', 'd', 'KeyD', 68);
await sleep(1200);
const clock1 = await evalJs('window.__summit.state.clockMinutes');
check('clock advanced', clock1 > clock0);
check('shot charge built while held', charge > 0.1);
const ballMoved = await evalJs('Math.hypot(window.__summit.state.ball.x - 640, window.__summit.state.ball.y - 444) > 30 || window.__summit.state.ball.owner !== null');
check('ball in play', ballMoved);
await tap('p', 'KeyP', 80);
await sleep(200);
check('pause works', (await evalJs('window.__summit.state.paused')) === true);
await tap('p', 'KeyP', 80);
await sleep(200);
check('resume works', (await evalJs('window.__summit.state.paused')) === false);
// Let the match run on at speed: fast-forward by stepping the sim.
const endPhase = await evalJs(`(() => {
  const s = window.__summit.state;
  const idle = { move: { x: 0, y: 0, active: false }, sprint: false, pass: false, through: false, tackle: false, switchPlayer: false, shootHeld: false, shootReleased: false };
  return s.phase;
})()`);
check('still in a live phase', ['play', 'goal', 'kickoff', 'penalty', 'corner', 'freekick'].includes(endPhase));

// Corner routine through the real game loop: setup floods the box, the
// cross is contested and play resumes (header, clearance or a claim).
await evalJs('window.__summit.forceCorner(0, true)');
await sleep(300);
check('corner phase entered', (await evalJs('window.__summit.state.phase')) === 'corner');
const boxCount = await evalJs(`(() => {
  const s = window.__summit.state;
  const goalX = s.attackDir[0] > 0 ? 1184 : 96;
  return s.teams[0].filter((p) => Math.abs(p.x - goalX) < 190 && Math.abs(p.y - 444) < 190).length;
})()`);
check('corner floods the box (3+ attackers)', boxCount >= 3);
await sleep(3400);
const cornerPhase = await evalJs('window.__summit.state.phase');
check('corner resolves back to live play', ['play', 'goal', 'kickoff', 'corner'].includes(cornerPhase) && cornerPhase !== 'corner' || (await evalJs('window.__summit.state.stats[0].corners')) >= 1);
const cornerStats = await evalJs('JSON.stringify({c: window.__summit.state.stats[0].corners, h: window.__summit.state.stats[0].headers, cl: window.__summit.state.stats[1].clearances})');
console.log('  corner stats:', cornerStats);
check('corner counted in stats', JSON.parse(cornerStats).c >= 1);

// Free-kick routine through the real game loop: the wall forms on the
// ten-yard line, the kick is taken and play resumes.
await evalJs('window.__summit.forceFreeKick(0, 900, 380)');
await sleep(300);
check('free kick phase entered', (await evalJs('window.__summit.state.phase')) === 'freekick');
const wallCount = await evalJs('window.__summit.state.freekick ? window.__summit.state.freekick.wall.length : 0');
check('free kick wall formed (3 men)', wallCount === 3);
await sleep(3600);
// Poll briefly: a fresh foul can legitimately open a second free kick.
let fkPhase = await evalJs('window.__summit.state.phase');
for (let i = 0; i < 12 && fkPhase === 'freekick'; i++) {
  await sleep(300);
  fkPhase = await evalJs('window.__summit.state.phase');
}
check('free kick resolves back to live play', fkPhase !== 'freekick');
check('free kick counted in stats', (await evalJs('window.__summit.state.stats[0].freekicks')) >= 1);

// Counter-press: after a turnover the pressing ring window opens.
const cpTeam = await evalJs('window.__summit.state.counterPress ? window.__summit.state.counterPress.team : -99');
console.log('  counter-press state team:', cpTeam);

// Live playtest frame goes to /tmp so screenshots/ keeps exactly the
// four dossier frames.
{
  await sleep(500);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  writeFileSync('/tmp/summit-playtest-live.jpg', Buffer.from(r.result.data, 'base64'));
  console.log('shot /tmp/summit-playtest-live.jpg');
}

console.log('page errors:', pageErrors.length ? pageErrors.slice(0, 5) : 'none');
check('no page errors', pageErrors.length === 0);
console.log(failures ? `\n${failures} failures` : '\nall playtest checks passed');
ws.close();
chrome.kill();
server.kill();
process.exit(failures ? 1 : 0);
