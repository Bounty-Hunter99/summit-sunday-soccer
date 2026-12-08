// Ball physics: rolling friction, post bounces, goal and out-of-play
// detection. Pure maths over a plain state object, so the node tests can
// exercise it without a browser.

import { PITCH } from './config.js';
import { clamp } from './random.js';

export const BALL_RADIUS = 11;
const FRICTION = 0.55; // fraction of speed kept per second while rolling
const POST_BOUNCE = 0.62;

export function createBall() {
  return {
    x: (PITCH.left + PITCH.right) / 2,
    y: (PITCH.top + PITCH.bottom) / 2,
    vx: 0,
    vy: 0,
    height: 0, // visual lift for shots that rise
    owner: null, // player currently dribbling, or null while loose
    cornerLive: false, // a corner cross is in flight toward the box
    shotLive: false,
    lastTouchTeam: -1,
    trail: [],
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function kickBall(ball, angle, power, lift = 0) {
  ball.vx = Math.cos(angle) * power;
  ball.vy = Math.sin(angle) * power;
  ball.height = lift;
  ball.owner = null;
}

export function passBallTo(ball, target, pace) {
  const angle = Math.atan2(target.y - ball.y, target.x - ball.x);
  const dist = Math.hypot(target.x - ball.x, target.y - ball.y);
  // Rolling friction eats speed exponentially; launch hard enough for
  // the ball to arrive in about a second, still moving for the receiver
  // to run onto, instead of crawling into an interception.
  const power = Math.min(800, Math.max(230, dist * 1.35)) * pace;
  kickBall(ball, angle, power, 0);
}

// Advance the loose ball one step. Returns an event string when the ball
// crosses a line: 'goal-left', 'goal-right', 'out-side', 'out-end', or
// 'post' when it rattles the woodwork.
export function stepBall(ball, dt) {
  if (ball.owner) {
    ball.trail.length = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const keep = Math.pow(FRICTION, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ballSpeed(ball) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.height = Math.max(0, ball.height - dt * 1.6);
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 14) ball.trail.shift();

  const midY = (PITCH.top + PITCH.bottom) / 2;
  const inGoalMouth = Math.abs(ball.y - midY) < PITCH.goalHalfWidth;

  // Goal posts: small circles at each end of both goal mouths.
  for (const postX of [PITCH.left, PITCH.right]) {
    for (const postY of [midY - PITCH.goalHalfWidth, midY + PITCH.goalHalfWidth]) {
      const dx = ball.x - postX;
      const dy = ball.y - postY;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < BALL_RADIUS + 4 && ballSpeed(ball) > 30) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * POST_BOUNCE;
        ball.vy = (ball.vy - 2 * dot * ny) * POST_BOUNCE;
        ball.x = postX + nx * (BALL_RADIUS + 5);
        ball.y = postY + ny * (BALL_RADIUS + 5);
        return 'post';
      }
    }
  }

  if (ball.x < PITCH.left - BALL_RADIUS) return inGoalMouth ? 'goal-left' : 'out-end';
  if (ball.x > PITCH.right + BALL_RADIUS) return inGoalMouth ? 'goal-right' : 'out-end';
  if (ball.y < PITCH.top - BALL_RADIUS || ball.y > PITCH.bottom + BALL_RADIUS) return 'out-side';
  return null;
}

export function resetBallForKickoff(ball) {
  ball.x = (PITCH.left + PITCH.right) / 2;
  ball.y = (PITCH.top + PITCH.bottom) / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.owner = null;
  ball.trail.length = 0;
}

export function placeBall(ball, x, y) {
  ball.x = clamp(x, PITCH.left + 4, PITCH.right - 4);
  ball.y = clamp(y, PITCH.top + 4, PITCH.bottom - 4);
  ball.vx = 0;
  ball.vy = 0;
  ball.owner = null;
  ball.trail.length = 0;
}
