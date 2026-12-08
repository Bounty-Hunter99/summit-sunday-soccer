// Summit Sunday — Alpine Broadcast Soccer.
// Static configuration: pitch geometry, teams, formations and difficulty.
// Everything here is data; the simulation lives in ball.js, players.js,
// ai.js and match.js, and drawing lives in render.js and hud.js.

export const VIEW = { width: 1280, height: 800 };

// The pitch is drawn in a shallow broadcast tilt: the far touchline sits
// higher on screen and slightly narrower, like a TV camera above halfway.
export const PITCH = {
  left: 96,
  right: 1184,
  top: 176,
  bottom: 712,
  goalHalfWidth: 52,
  goalDepth: 26,
  boxDepth: 150,
  boxHalfWidth: 168,
  sixDepth: 62,
  sixHalfWidth: 92,
  spotDistance: 108,
  circleRadius: 86,
};

export const TEAMS = [
  {
    id: 'summit',
    name: 'Summit Athletic',
    short: 'SUM',
    shirt: '#d7263d',
    shirtDark: '#a31628',
    shorts: '#f5f1e6',
    socks: '#d7263d',
    keeperShirt: '#f2c14e',
    names: ['Hart', 'Bram', 'Flint', 'Crag', 'Wren', 'Moss', 'Kite', 'Rowan', 'Alder', 'Sorrel', 'Vale'],
  },
  {
    id: 'valley',
    name: 'Valley Rovers',
    short: 'VAL',
    shirt: '#2456c8',
    shirtDark: '#173a8a',
    shorts: '#17233d',
    socks: '#2456c8',
    keeperShirt: '#39c2a5',
    names: ['Odo', 'Perrin', 'Slate', 'Marsh', 'Beck', 'Tarn', 'Gorse', 'Fen', 'Hollis', 'Rook', 'Ash'],
  },
];

// 11-a-side shape per team (4-4-2), in normalised pitch coordinates
// (x toward the goal this team attacks, y across the pitch). Roles
// drive the AI jobs: the wide defenders overlap, the midfield four
// screen and support, the front two split the centre-backs.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.50, pace: 0.82, skill: 0.86 },
  { role: 'DF', x: 0.18, y: 0.14, pace: 0.92, skill: 0.76 },
  { role: 'DF', x: 0.15, y: 0.38, pace: 0.86, skill: 0.78 },
  { role: 'DF', x: 0.15, y: 0.62, pace: 0.86, skill: 0.78 },
  { role: 'DF', x: 0.18, y: 0.86, pace: 0.92, skill: 0.76 },
  { role: 'MF', x: 0.40, y: 0.12, pace: 0.97, skill: 0.85 },
  { role: 'MF', x: 0.36, y: 0.38, pace: 0.95, skill: 0.88 },
  { role: 'MF', x: 0.36, y: 0.62, pace: 0.95, skill: 0.88 },
  { role: 'MF', x: 0.40, y: 0.88, pace: 0.97, skill: 0.85 },
  { role: 'FW', x: 0.62, y: 0.38, pace: 1.03, skill: 0.92 },
  { role: 'FW', x: 0.62, y: 0.62, pace: 1.05, skill: 0.94 },
];

export const DIFFICULTY = {
  sunday: { label: 'Sunday League', aiPace: 0.86, aiPress: 0.55, aiShoot: 0.5, keeper: 0.55 },
  pro: { label: 'Pro', aiPace: 0.98, aiPress: 0.8, aiShoot: 0.72, keeper: 0.75 },
  elite: { label: 'Elite', aiPace: 1.08, aiPress: 1.0, aiShoot: 0.9, keeper: 0.9 },
};

export const MODES = {
  quick: { label: 'Quick Match', halves: 2, halfSeconds: 75 },
  cup: { label: 'Summit Cup', halves: 2, halfSeconds: 75 },
  shootout: { label: 'Penalty Shootout', halves: 0, halfSeconds: 0 },
};

export const CUP_ROUNDS = [
  { label: 'Quarter-final', difficulty: 'sunday' },
  { label: 'Semi-final', difficulty: 'pro' },
  { label: 'Summit Final', difficulty: 'elite' },
];

export const COMMENTARY = {
  kickoff: ['We are under way at the Summit Bowl.', 'The valley side get us started.'],
  pass: ['Neat and tidy in midfield.', 'They are stroking it about nicely.', 'Patient build-up from the back.'],
  through: ['Threaded through the gap!', 'What a ball into the channel!'],
  tackle: ['Crunching challenge, and the ball is won.', 'Timed to perfection.'],
  foul: ['The whistle goes — free kick.', 'That one was late. The referee saw it.'],
  shotWide: ['Dragged wide of the far post.', 'He leans back and skies it!'],
  save: ['Tipped round the post! What a stop.', 'The keeper stands tall and blocks it.'],
  post: ['Off the woodwork! So close.'],
  goal: ['GOAL! Buried inside the far post!', 'GOAL! The Summit Bowl erupts!', 'GOAL! Ice-cold finish!'],
  half: ['Half-time at the Summit Bowl.', 'The sides swap ends.'],
  full: ['Full-time — the whistle ends it.', 'That is the match.'],
};
