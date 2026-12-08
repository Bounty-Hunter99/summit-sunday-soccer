// Panels and menus: penalty aim, shootout dots, the half-time and
// full-time statistics panels, the title screen and the pause card.
// The live broadcast furniture (scorebug, commentary, player card)
// lives in broadcast.js.

import { CUP_ROUNDS, DIFFICULTY, PITCH, TEAMS, VIEW } from './config.js';
import { matchWinner, possessionShare } from './match.js';
import { roundRect } from './render.js';

const INK = '#0d1526';

export function drawPenaltyAim(ctx, state) {
  const pen = state.penalty;
  if (!pen || pen.taken) return;
  const dir = state.attackDir[pen.team];
  const goalX = dir > 0 ? PITCH.right : PITCH.left;
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const aimY = midY + pen.aim * (PITCH.goalHalfWidth - 6);
  ctx.strokeStyle = '#ffe45e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(goalX, aimY, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(goalX - 19, aimY);
  ctx.lineTo(goalX + 19, aimY);
  ctx.moveTo(goalX, aimY - 19);
  ctx.lineTo(goalX, aimY + 19);
  ctx.stroke();
  ctx.fillStyle = 'rgba(10,18,34,0.85)';
  roundRect(ctx, VIEW.width / 2 - 240, VIEW.height - 104, 480, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Aim with ← →, hold SPACE for power, release to strike', VIEW.width / 2, VIEW.height - 82);
}

export function drawShootoutDots(ctx, state) {
  if (!state.shootout) return;
  const y = 128;
  const scored = [0, 1].map((t) => state.shootout.kicks[t].filter(Boolean).length);
  ctx.fillStyle = 'rgba(10,18,34,0.92)';
  roundRect(ctx, VIEW.width / 2 - 260, y - 38, 520, 66, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText(`SHOOTOUT · ${TEAMS[0].short} ${scored[0]} – ${scored[1]} ${TEAMS[1].short}`, VIEW.width / 2, y - 14);
  ctx.font = 'bold 13px system-ui, sans-serif';
  for (let team = 0; team < 2; team++) {
    const cx = VIEW.width / 2 + (team === 0 ? -150 : 150);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEAMS[team].short, cx - 86, y + 12);
    for (let i = 0; i < 5; i++) {
      const kick = state.shootout.kicks[team][i];
      ctx.beginPath();
      ctx.arc(cx - 52 + i * 26, y + 8, 9, 0, Math.PI * 2);
      ctx.fillStyle = kick === undefined ? 'rgba(255,255,255,0.3)' : kick ? '#7ee787' : '#d7263d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#0d1526';
      ctx.font = 'bold 11px system-ui, sans-serif';
      if (kick !== undefined) ctx.fillText(kick ? '✓' : '✕', cx - 52 + i * 26, y + 12);
      ctx.font = 'bold 13px system-ui, sans-serif';
    }
  }
}

function drawTrophy(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.moveTo(-22, -26);
  ctx.lineTo(22, -26);
  ctx.lineTo(18, 2);
  ctx.quadraticCurveTo(16, 16, 0, 18);
  ctx.quadraticCurveTo(-16, 16, -18, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-26, -14, 10, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(26, -14, 10, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
  ctx.fillStyle = '#c99327';
  ctx.fillRect(-4, 18, 8, 10);
  ctx.fillRect(-14, 28, 28, 5);
  ctx.fillStyle = '#fff6cf';
  ctx.beginPath();
  ctx.arc(-8, -14, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStatsPanel(ctx, state, title) {
  const w = 600;
  const h = 420;
  const x = (VIEW.width - w) / 2;
  const y = 188;
  ctx.fillStyle = 'rgba(10,18,34,0.94)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, y + 44);

  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short}`, VIEW.width / 2, y + 94);

  const cupWin = state.phase === 'fulltime' && state.mode === 'cup' && state.cupRound >= 2 && matchWinner(state) === state.humanTeam;
  if (cupWin) {
    drawTrophy(ctx, x + 62, y + 84);
    drawTrophy(ctx, x + w - 62, y + 84);
  }

  const [posA, posB] = possessionShare(state);
  const rows = [
    ['Possession', `${posA}%`, `${posB}%`, posA / 100],
    ['Shots', state.stats[0].shots, state.stats[1].shots, shareOf(state.stats[0].shots, state.stats[1].shots)],
    ['On target', state.stats[0].onTarget, state.stats[1].onTarget, shareOf(state.stats[0].onTarget, state.stats[1].onTarget)],
    ['Pass accuracy', passAcc(state, 0), passAcc(state, 1), shareOf(state.stats[0].passOk, state.stats[1].passOk)],
    ['Corners', state.stats[0].corners || 0, state.stats[1].corners || 0, shareOf(state.stats[0].corners || 0, state.stats[1].corners || 0)],
    ['Free kicks', state.stats[0].freekicks || 0, state.stats[1].freekicks || 0, shareOf(state.stats[0].freekicks || 0, state.stats[1].freekicks || 0)],
    ['Headers', state.stats[0].headers || 0, state.stats[1].headers || 0, shareOf(state.stats[0].headers || 0, state.stats[1].headers || 0)],
    ['Tackles won', state.stats[0].tackles, state.stats[1].tackles, shareOf(state.stats[0].tackles, state.stats[1].tackles)],
  ];
  ctx.font = '600 15.5px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 134 + i * 27;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(row[1]), x + 150, ry);
    ctx.textAlign = 'left';
    ctx.fillText(String(row[2]), x + w - 150, ry);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText(row[0], VIEW.width / 2, ry);
    const barW = 150;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW.width / 2 - barW / 2, ry + 7, barW, 5);
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillRect(VIEW.width / 2 - barW / 2, ry + 7, barW * row[3], 5);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillRect(VIEW.width / 2 - barW / 2 + barW * row[3], ry + 7, barW * (1 - row[3]), 5);
  });

  if (state.mode === 'cup') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    const bracket = CUP_ROUNDS.map((r, i) => `${r.label.replace('Summit ', '')}${i < state.cupRound ? ' ✓' : i === state.cupRound ? ' ●' : ''}`).join('  →  ');
    ctx.fillText(`SUMMIT CUP RUN:  ${bracket}`, VIEW.width / 2, y + h - 44);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '600 14px system-ui, sans-serif';
  if (state.phase === 'fulltime') {
    const winner = matchWinner(state);
    const line = state.mode === 'cup'
      ? winner === state.humanTeam
        ? state.cupRound >= 2 ? 'Summit champions! Press ENTER to lift the cup again.' : 'Through to the next round. Press ENTER to continue.'
        : 'Cup run over. Press ENTER to return to the title.'
      : winner === -1
        ? 'Honours even. Press ENTER for a rematch.'
        : winner === state.humanTeam
          ? 'Victory for Summit Athletic. Press ENTER for a rematch.'
          : 'Valley Rovers take it. Press ENTER for a rematch.';
    ctx.fillText(line, VIEW.width / 2, y + h - 20);
  } else {
    ctx.fillText('Second half coming up…', VIEW.width / 2, y + h - 20);
  }
}

function shareOf(a, b) {
  if (a + b === 0) return 0.5;
  return a / (a + b);
}

function passAcc(state, team) {
  const s = state.stats[team];
  if (s.passes === 0) return '—';
  return `${Math.round((s.passOk / s.passes) * 100)}%`;
}

export const MENU_ITEMS = [
  { id: 'quick', label: 'QUICK MATCH', sub: 'Two halves against the Valley Rovers' },
  { id: 'cup', label: 'SUMMIT CUP', sub: 'Quarter-final, semi, final — penalties if level' },
  { id: 'shootout', label: 'PENALTY SHOOTOUT', sub: 'Five kicks each from the spot' },
];

export function menuItemRect(index) {
  return { x: VIEW.width / 2 - 230, y: 398 + index * 74, w: 460, h: 62 };
}

export function drawTitle(ctx, state, menuIndex, difficultyKey) {
  ctx.fillStyle = 'rgba(8,14,28,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('SUMMIT SUNDAY', VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText('Alpine broadcast soccer · 11-a-side · Summit Athletic vs Valley Rovers', VIEW.width / 2, 186);

  // Crests.
  drawCrest(ctx, VIEW.width / 2 - 300, 250, TEAMS[0]);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('VS', VIEW.width / 2, 262);
  drawCrest(ctx, VIEW.width / 2 + 300, 250, TEAMS[1]);

  MENU_ITEMS.forEach((item, i) => {
    const r = menuItemRect(i);
    const selected = i === menuIndex;
    ctx.fillStyle = selected ? '#f2c14e' : 'rgba(10,18,34,0.88)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.fillStyle = selected ? INK : '#ffffff';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(item.label, VIEW.width / 2, r.y + 28);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#5a4a12' : '#9fb4d8';
    ctx.fillText(item.sub, VIEW.width / 2, r.y + 50);
  });

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`Difficulty: ${DIFFICULTY[difficultyKey].label}  (← → to change)`, VIEW.width / 2, 640);
  ctx.fillStyle = '#cfe0f5';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('Move WASD / arrows · Pass X · Through ball C · Shoot hold SPACE · Sprint SHIFT · Tackle X · Switch Q · Pause P', VIEW.width / 2, 672);
  ctx.fillText('Click a mode or press ENTER. Shape the move — passes, pressing and stamina win matches.', VIEW.width / 2, 698);
}

function drawCrest(ctx, cx, cy, team) {
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy - 40);
  ctx.lineTo(cx + 52, cy - 40);
  ctx.lineTo(cx + 52, cy + 12);
  ctx.quadraticCurveTo(cx + 52, cy + 44, cx, cy + 58);
  ctx.quadraticCurveTo(cx - 52, cy + 44, cx - 52, cy + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(team.short, cx, cy + 2);
  ctx.font = '600 10.5px system-ui, sans-serif';
  ctx.fillText(team.name.toUpperCase(), cx, cy + 24);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,14,28,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 380);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('P to resume · R to restart the match · M mute', VIEW.width / 2, 420);
}

export function drawControlsFooter(ctx, state) {
  if (state.phase === 'title') return;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('WASD move · X pass/tackle · C through · SPACE shoot (hold) · SHIFT sprint · Q switch', VIEW.width - 22, VIEW.height - 88);
}
