// Broadcast furniture: the scorebug with its possession and momentum
// bars, the live commentary lower-third, the player card (stamina and
// the shot-power meter live here, like a TV graphic, not floating over
// the play) and the big centre banners.

import { CUP_ROUNDS, PITCH, TEAMS, VIEW } from './config.js';
import { clockText, possessionShare } from './match.js';
import { roundRect } from './render.js';
import { staminaColour } from './stamina.js';

const PAPER = '#f7f4ea';

export function drawScorebug(ctx, state) {
  const x = 22;
  const y = 18;
  ctx.fillStyle = 'rgba(10,18,34,0.92)';
  roundRect(ctx, x, y, 398, 92, 10);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(x, y + 44, 398, 3);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb4d8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  const context = state.mode === 'cup'
    ? `SUMMIT CUP · ${CUP_ROUNDS[state.cupRound].label.toUpperCase()}`
    : state.mode === 'shootout'
      ? 'PENALTY SHOOTOUT'
      : 'SUMMIT SUNDAY · QUICK MATCH';
  ctx.fillText(context, x + 14, y + 18);

  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(x + 14, y + 24, 10, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS[0].short, x + 30, y + 40);
  ctx.fillText(String(state.score[0]), x + 92, y + 40);
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('–', x + 114, y + 40);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(state.score[1]), x + 132, y + 40);
  ctx.fillText(TEAMS[1].short, x + 156, y + 40);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(x + 202, y + 24, 10, 18);

  // Clock and half.
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 22px ui-monospace, monospace';
  ctx.fillText(state.mode === 'shootout' ? 'PENS' : clockText(state), x + 230, y + 40);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(state.mode === 'shootout' ? '' : state.half === 1 ? '1ST HALF' : '2ND HALF', x + 318, y + 40);

  // Possession + momentum broadcast bar (shootouts show the round instead).
  if (state.mode === 'shootout') {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#f2c14e';
    const round = state.shootout ? Math.max(state.shootout.kicks[0].length, state.shootout.kicks[1].length) + 1 : 1;
    ctx.fillText(`ROUND ${Math.min(5, round)} OF 5 · FIVE KICKS EACH`, x + 14, y + 66);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('Aim with ← → · hold SPACE for power', x + 14, y + 82);
    return;
  }
  const [posA, posB] = possessionShare(state);
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('POSSESSION', x + 14, y + 62);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${posA}%`, x + 92, y + 62);
  ctx.fillText(`${posB}%`, x + 340, y + 62);
  const barX = x + 128;
  const barW = 200;
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(barX, y + 54, barW * (posA / 100), 7);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(barX + barW * (posA / 100), y + 54, barW * (posB / 100), 7);
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('MOMENTUM', x + 14, y + 80);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(barX, y + 72, barW, 7);
  const mom = Math.max(-1, Math.min(1, state.momentum || 0));
  const mid = barX + barW / 2;
  ctx.fillStyle = mom >= 0 ? TEAMS[0].shirt : TEAMS[1].shirt;
  if (mom >= 0) ctx.fillRect(mid, y + 72, (barW / 2) * mom, 7);
  else ctx.fillRect(mid + (barW / 2) * mom, y + 72, -(barW / 2) * mom, 7);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mid - 1, y + 70, 2, 11);
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(mom >= 0.05 ? 'SUM ON TOP' : mom <= -0.05 ? 'VAL ON TOP' : 'EVEN', x + 384, y + 80);
  ctx.textAlign = 'left';
}

// The player card: who you are controlling, how much legs he has left,
// and — while a shot is charging — the power meter with its sweet-spot
// band, all in one broadcast graphic at the bottom of the screen.
export function drawPlayerCard(ctx, state, player) {
  if (!player || state.phase === 'title') return;
  const charging = state.shotCharge > 0.02 && state.ball.owner === player;
  const x = 22;
  const h = charging ? 92 : 64;
  const y = VIEW.height - 54 - h;
  ctx.fillStyle = 'rgba(10,18,34,0.92)';
  roundRect(ctx, x, y, 262, h, 10);
  ctx.fill();
  ctx.fillStyle = TEAMS[player.team].shirt;
  ctx.fillRect(x, y, 8, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText(`${player.name.toUpperCase()} · ${player.role}`, x + 18, y + 24);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText('STAMINA', x + 18, y + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 84, y + 34, 120, 8);
  ctx.fillStyle = staminaColour(player);
  ctx.fillRect(x + 84, y + 34, 120 * player.stamina, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(`${Math.round(player.stamina * 100)}%`, x + 210, y + 42);
  if (charging) {
    drawShotPowerMeter(ctx, state.shotCharge, x + 18, y + 54, 226);
  } else {
    const carrier = state.ball.owner;
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '600 11px system-ui, sans-serif';
    const note = carrier === player
      ? 'On the ball — X pass · C through · SPACE shoot'
      : carrier && carrier.team !== player.team
        ? 'Defending — X tackle · Q switch to the presser'
        : 'Off the ball — make the run, call for it';
    ctx.fillText(note, x + 18, y + 57);
  }
}

// The shot-power meter: green bends in, gold flies true, red sprays.
export function drawShotPowerMeter(ctx, charge, x, y, w) {
  ctx.fillStyle = '#9fb4d8';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText('SHOT POWER', x, y + 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(`${Math.round(charge * 100)}%`, x + w - 34, y + 8);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7ee787');
  grad.addColorStop(0.65, '#f2c14e');
  grad.addColorStop(1, '#d7263d');
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x, y + 13, w, 9);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y + 13, w * charge, 9);
  // Sweet-spot band: full power sprays, the green-to-gold zone bends in.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x + w * 0.55, y + 11.5, w * 0.3, 12);
}

export function drawCommentary(ctx, state) {
  if (state.commentary.timer <= 0) return;
  const text = state.commentary.text;
  ctx.font = '600 17px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 96;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 52;
  ctx.fillStyle = 'rgba(10,18,34,0.88)';
  roundRect(ctx, x, y, w, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#d7263d';
  roundRect(ctx, x, y, 62, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIVE', x + 31, y + 23);
  ctx.textAlign = 'left';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(text, x + 76, y + 24);
}

export function drawBanner(ctx, state) {
  if (!state.banner) return;
  const text = state.banner.text;
  const scale = text === 'GOAL!' ? 1 + Math.sin(Math.min(1, (2.8 - state.banner.timer)) * Math.PI) * 0.12 : 1;
  ctx.save();
  ctx.translate(VIEW.width / 2, 330);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(10,18,34,0.85)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = text === 'GOAL!' ? '#ffe45e' : PAPER;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Scorer lower-third after a goal: the broadcast names the finisher
// and the minute, the way television does.
export function drawScorerStrap(ctx, state) {
  if (state.phase !== 'goal' || !state.lastScorer) return;
  const scorer = state.lastScorer;
  const minute = Math.floor(state.clockMinutes) + 1;
  const text = `${scorer.name.toUpperCase()} ${minute}'`;
  ctx.font = '900 20px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 130;
  const x = (VIEW.width - w) / 2;
  const y = 402;
  ctx.fillStyle = 'rgba(10,18,34,0.92)';
  roundRect(ctx, x, y, w, 40, 8);
  ctx.fill();
  ctx.fillStyle = TEAMS[scorer.team].shirt;
  ctx.fillRect(x, y, 10, 40);
  ctx.fillStyle = '#f2c14e';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GOAL', x + 22, y + 27);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText(text, x + 86, y + 28);
}
