// Canvas renderer for Emberfall Duel: the Ashen Court table, element cards told apart by
// colour and shape, hero portraits, telegraphed intent, battle log, floating damage,
// and the title / reward / victory / defeat / help screens. One paint() draws every
// screen from state, so screenshots are real frames of the game itself.
import { CARD_DEFS, ELEMENTS, KEYWORD_TEXT, OPPONENTS } from './cards.js';
import { computeIntent, playBlocker } from './engine.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const CX = 748; // centre of the table (right of the sidebar)
const HAND_W = 134;
const HAND_H = 196;
const BOARD_W = 122;
const BOARD_H = 162;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", Arial, Helvetica, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 'bold', font = SANS) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, maxWidth, size, weight = 'normal') {
  ctx.font = `${weight} ${size}px ${SANS}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function hashOf(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

// ---------- geometry shared by paint() and mouse input ----------

export function handCardRects(state) {
  const n = state.battle ? state.battle.player.hand.length : 0;
  const spacing = n <= 1 ? 0 : Math.min(122, 690 / (n - 1));
  const total = spacing * (n - 1);
  return Array.from({ length: n }, (_, i) => ({
    x: CX + 40 - total / 2 - HAND_W / 2 + i * spacing,
    y: 516 + Math.abs(i - (n - 1) / 2) * 5,
    w: HAND_W, h: HAND_H,
    angle: (i - (n - 1) / 2) * 0.035,
  }));
}

function boardRects(state, sideName) {
  const side = state.battle[sideName];
  const n = side.board.length;
  const spacing = 134;
  const y = sideName === 'enemy' ? 148 : 332;
  return Array.from({ length: n }, (_, i) => ({
    x: CX - (spacing * (n - 1)) / 2 - BOARD_W / 2 + i * spacing,
    y, w: BOARD_W, h: BOARD_H,
  }));
}

export function layoutRegions(state) {
  const regions = [];
  const add = (id, x, y, w, h, extra = {}) => regions.push({ id, x, y, w, h, ...extra });
  if (state.screen === 'title') {
    add('play', CX - 150, 470, 300, 62);
    add('help', CX - 150, 544, 300, 46);
    add('sound', 1186, 618, 74, 40);
  } else if (state.screen === 'battle' && state.battle) {
    add('enemyHero', CX - 170, 12, 340, 112);
    add('playerHero', 232, 532, 204, 164);
    boardRects(state, 'enemy').forEach((r, i) => add('enemyBoard', r.x, r.y, r.w, r.h, { index: i }));
    boardRects(state, 'player').forEach((r, i) => add('playerBoard', r.x, r.y, r.w, r.h, { index: i }));
    handCardRects(state).forEach((r, i) => add('hand', r.x, r.y - 40, r.w, r.h + 40, { index: i }));
    add('endTurn', 1104, 540, 156, 66);
    add('help', 1104, 618, 74, 40);
    add('sound', 1186, 618, 74, 40);
  } else if (state.screen === 'reward') {
    state.rewardChoices.forEach((_, i) => add('reward', CX - 330 + i * 230, 238, 200, 280, { index: i }));
    add('skipReward', CX - 170, 548, 340, 52);
  } else if (state.screen === 'victory') {
    add('ngplus', CX - 320, 560, 300, 58);
    add('restart', CX + 20, 560, 300, 58);
  } else if (state.screen === 'defeat') {
    add('retry', CX - 320, 520, 300, 58);
    add('restart', CX + 20, 520, 300, 58);
  }
  if (state.help) add('closeHelp', CX - 110, 612, 220, 48);
  return regions;
}

// ---------- background: the Ashen Court ----------

function paintBackground(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#241118');
  grad.addColorStop(0.45, '#33161f');
  grad.addColorStop(1, '#160b10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Arched windows with ember glow behind the table.
  for (let i = 0; i < 5; i++) {
    const x = 300 + i * 230;
    const glow = ctx.createRadialGradient(x, 190, 10, x, 190, 190);
    glow.addColorStop(0, 'rgba(255,140,60,0.20)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 190, 0, 380, 420);
    ctx.fillStyle = 'rgba(20,8,12,0.85)';
    rr(ctx, x - 52, 36, 104, 250, 52); ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,100,0.35)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, 40); ctx.lineTo(x, 282);
    ctx.moveTo(x - 50, 150); ctx.lineTo(x + 50, 150);
    ctx.strokeStyle = 'rgba(255,180,100,0.18)'; ctx.stroke();
  }
  // The table: a broad felt ellipse with a gold rim.
  const felt = ctx.createRadialGradient(CX, 330, 80, CX, 330, 560);
  felt.addColorStop(0, '#274d42');
  felt.addColorStop(0.75, '#1b3830');
  felt.addColorStop(1, '#12261f');
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(CX, 336, 520, 252, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(201,162,77,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(CX, 336, 496, 232, 0, 0, Math.PI * 2); ctx.stroke();
  // Rising embers.
  for (let i = 0; i < 46; i++) {
    const seed = hashOf(`ember${i}`);
    const x = 230 + (seed % 1020);
    const speed = 14 + (seed % 22);
    const y = VIEW_H - ((seed % 720) + (time / 1000) * speed) % 740;
    const r = 1 + (seed % 3);
    ctx.fillStyle = `rgba(255,${140 + (seed % 80)},60,${0.25 + (seed % 50) / 100})`;
    ctx.beginPath(); ctx.arc(x + Math.sin(time / 900 + i) * 8, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- portraits ----------

function paintPortrait(ctx, x, y, r, hue, style, defeated = false) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  const bg = ctx.createRadialGradient(x, y - r * 0.4, 4, x, y, r * 1.3);
  bg.addColorStop(0, defeated ? '#3a3a3a' : hue);
  bg.addColorStop(1, '#12080d');
  ctx.fillStyle = bg;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Cloak and shoulders.
  ctx.fillStyle = defeated ? '#222' : '#1d1024';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.85, y + r);
  ctx.quadraticCurveTo(x, y + r * 0.05, x + r * 0.85, y + r);
  ctx.closePath(); ctx.fill();
  // Hood / helm.
  ctx.fillStyle = defeated ? '#2c2c2c' : '#2c1836';
  ctx.beginPath(); ctx.arc(x, y - r * 0.12, r * 0.52, Math.PI, 0); ctx.fill();
  ctx.fillRect(x - r * 0.52, y - r * 0.12, r * 1.04, r * 0.3);
  // Face in shadow with glowing eyes.
  ctx.fillStyle = '#0d060a';
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.02, r * 0.34, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  if (!defeated) {
    ctx.fillStyle = '#ffd76a';
    ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(x - r * 0.14, y - r * 0.06, r * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.14, y - r * 0.06, r * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Crown, horns or circlet by style.
  ctx.strokeStyle = defeated ? '#555' : '#e8c268';
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  if (style === 'ember') { // crown spikes
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(x + i * r * 0.2, y - r * 0.52);
      ctx.lineTo(x + i * r * 0.22, y - r * (0.78 - Math.abs(i) * 0.08));
    }
  } else if (style === 'void') { // curved horns
    ctx.moveTo(x - r * 0.42, y - r * 0.4);
    ctx.quadraticCurveTo(x - r * 0.85, y - r * 0.75, x - r * 0.6, y - r * 1.0);
    ctx.moveTo(x + r * 0.42, y - r * 0.4);
    ctx.quadraticCurveTo(x + r * 0.85, y - r * 0.75, x + r * 0.6, y - r * 1.0);
  } else if (style === 'thorn') { // antlers
    for (const s of [-1, 1]) {
      ctx.moveTo(x + s * r * 0.3, y - r * 0.5);
      ctx.lineTo(x + s * r * 0.62, y - r * 0.95);
      ctx.moveTo(x + s * r * 0.46, y - r * 0.72);
      ctx.lineTo(x + s * r * 0.78, y - r * 0.8);
    }
  } else { // tide circlet with a pearl
    ctx.arc(x, y - r * 0.28, r * 0.44, Math.PI * 1.15, Math.PI * 1.85);
  }
  ctx.stroke();
  if (style === 'tide' && !defeated) {
    ctx.fillStyle = '#dff4ff';
    ctx.beginPath(); ctx.arc(x, y - r * 0.72, r * 0.09, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

// ---------- cards ----------

function paintCardArt(ctx, x, y, w, h, def) {
  const el = ELEMENTS[def.el];
  const seed = hashOf(def.name);
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, el.dark);
  sky.addColorStop(1, '#140a10');
  ctx.fillStyle = sky;
  rr(ctx, x, y, w, h, 6); ctx.fill();
  // Moon / sun disc and ridge line.
  ctx.fillStyle = el.glow;
  ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(x + w * (0.72 - (seed % 20) / 100), y + h * 0.26, h * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(10,5,8,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  for (let i = 0; i <= 4; i++) ctx.lineTo(x + (w / 4) * i, y + h * (0.62 + ((seed >> i) % 22) / 100));
  ctx.lineTo(x + w, y + h);
  ctx.closePath(); ctx.fill();
  // Element glyph, big and unmistakable.
  ctx.globalAlpha = 0.9;
  text(ctx, el.shape, x + w * 0.3, y + h * 0.34, h * 0.42, el.color);
  ctx.globalAlpha = 1;
  if (def.type === 'creature') {
    // A silhouetted beast: body, head, horns or wings by seed.
    const bx = x + w / 2; const by = y + h * 0.78; const s = h / 82;
    ctx.fillStyle = '#170a12';
    ctx.beginPath(); ctx.ellipse(bx, by, 26 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 24 * s, by - 12 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#170a12'; ctx.lineWidth = 4.5 * s; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 24 * s, by - 4 * s);
    ctx.quadraticCurveTo(bx - 40 * s, by - 20 * s, bx - 34 * s, by - 30 * s);
    ctx.moveTo(bx - 12 * s, by + 10 * s); ctx.lineTo(bx - 12 * s, by + 20 * s);
    ctx.moveTo(bx + 14 * s, by + 10 * s); ctx.lineTo(bx + 14 * s, by + 20 * s);
    if (seed % 2 === 0) { // horns
      ctx.moveTo(bx + 20 * s, by - 20 * s); ctx.lineTo(bx + 14 * s, by - 34 * s);
      ctx.moveTo(bx + 29 * s, by - 20 * s); ctx.lineTo(bx + 34 * s, by - 34 * s);
    } else { // wing
      ctx.moveTo(bx - 4 * s, by - 10 * s);
      ctx.quadraticCurveTo(bx - 30 * s, by - 42 * s, bx - 8 * s, by - 44 * s);
    }
    ctx.stroke();
    ctx.fillStyle = el.glow;
    ctx.beginPath(); ctx.arc(bx + 27 * s, by - 14 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  }
}

export function paintCard(ctx, x, y, w, h, def, opts = {}) {
  const el = ELEMENTS[def.el];
  ctx.save();
  if (opts.angle) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(opts.angle); ctx.translate(-w / 2, -h / 2); x = 0; y = 0; }
  ctx.shadowColor = opts.glow ? el.color : 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = opts.glow ? 22 : 10;
  ctx.shadowOffsetY = 4;
  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, '#f3e5c3');
  body.addColorStop(1, '#d9c08d');
  ctx.fillStyle = body;
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.selected ? '#ffd76a' : el.dark;
  ctx.lineWidth = opts.selected ? 4 : 2.5;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  // Element band across the top.
  ctx.fillStyle = el.color;
  rr(ctx, x + 4, y + 4, w - 8, h * 0.16, 8); ctx.fill();
  text(ctx, el.shape, x + w - 16, y + h * 0.085, 17, '#ffffff');
  // Name on one line, shrunk to fit between the cost gem and the element glyph.
  let nameSize = Math.min(19, 16 * (w / 134));
  ctx.font = `bold ${nameSize}px ${SANS}`;
  while (ctx.measureText(def.name).width > w - 62 && nameSize > 10) {
    nameSize -= 0.5;
    ctx.font = `bold ${nameSize}px ${SANS}`;
  }
  text(ctx, def.name, x + w / 2 + 10, y + h * 0.085, nameSize, '#241118');
  // Cost gem.
  ctx.fillStyle = '#1d4e89';
  ctx.beginPath(); ctx.arc(x + 19, y + 19, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, String(def.cost), x + 19, y + 20, 20, '#ffffff');
  // Art window.
  paintCardArt(ctx, x + 8, y + h * 0.19, w - 16, h * 0.35, def);
  // Type line.
  const kw = (def.kw || []).map((k) => k[0].toUpperCase() + k.slice(1)).join(' · ');
  text(ctx, `${el.label} ${def.type === 'creature' ? 'Creature' : 'Spell'}${kw ? ` · ${kw}` : ''}`,
    x + w / 2, y + h * 0.575, Math.min(14, 12 * (w / 134)), el.dark);
  // Rules text, scaled with the card so board cards stay legible without clipping.
  const ruleSize = Math.min(14.5, 12 * (w / 134));
  const lines = wrapText(ctx, def.text, w - 18, ruleSize).slice(0, 3);
  lines.forEach((line, i) => text(ctx, line, x + w / 2, y + h * 0.635 + i * (ruleSize + 2), ruleSize, '#3a2a18', 'center', 'normal'));
  // Attack / Health badges.
  if (def.type === 'creature') {
    const atk = opts.atk ?? def.atk;
    const hp = opts.hp ?? def.hp;
    ctx.fillStyle = '#b8860b';
    ctx.beginPath(); ctx.arc(x + 20, y + h - 20, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, `⚔${atk}`, x + 20, y + h - 19, 16, '#ffffff');
    ctx.fillStyle = opts.hurt ? '#c0392b' : '#8e2323';
    ctx.beginPath(); ctx.arc(x + w - 20, y + h - 20, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb3a8'; ctx.stroke();
    text(ctx, `♥${hp}`, x + w - 20, y + h - 19, 16, '#ffffff');
  }
  if (opts.dim) {
    ctx.fillStyle = 'rgba(16,8,12,0.55)';
    rr(ctx, x, y, w, h, 12); ctx.fill();
  }
  if (opts.frozen) {
    ctx.fillStyle = 'rgba(140,210,255,0.35)';
    rr(ctx, x, y, w, h, 12); ctx.fill();
    text(ctx, '❄ FROZEN', x + w / 2, y + h * 0.46, 19, '#eaf7ff');
  }
  ctx.restore();
}

function paintCardBack(ctx, x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle); ctx.translate(-w / 2, -h / 2);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#4a1f33'); grad.addColorStop(1, '#2a1220');
  ctx.fillStyle = grad;
  rr(ctx, 0, 0, w, h, 10); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.5;
  rr(ctx, 5, 5, w - 10, h - 10, 8); ctx.stroke();
  text(ctx, '▲', w / 2, h / 2 - 6, Math.min(40, w * 0.5), '#ff8a4d');
  if (w >= 68) text(ctx, 'EMBERFALL', w / 2, h / 2 + 26, Math.min(13, w * 0.16), '#e8c268', 'center', 'bold', SERIF);
  ctx.restore();
}

// ---------- sidebar: campaign ladder + battle log ----------

function paintSidebar(ctx, state) {
  ctx.fillStyle = 'rgba(18,8,13,0.92)';
  ctx.fillRect(0, 0, 216, VIEW_H);
  ctx.strokeStyle = 'rgba(201,162,77,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(216, 0); ctx.lineTo(216, VIEW_H); ctx.stroke();
  text(ctx, 'EMBERFALL', 108, 30, 21, '#e8c268', 'center', 'bold', SERIF);
  text(ctx, 'D U E L', 108, 54, 15, '#ff9a4d', 'center', 'bold', SERIF);
  text(ctx, state.ngPlus > 0 ? `The Ashen Court · Trial ${state.ngPlus + 1}` : 'The Ashen Court', 108, 78, 12.5, '#c9b896', 'center', 'normal');
  // Ladder of five duelists.
  OPPONENTS.forEach((opp, i) => {
    const y = 108 + i * 44;
    const done = i < state.battleIndex || (i === state.battleIndex && (state.screen === 'victory' || state.screen === 'reward'));
    const current = i === state.battleIndex && !done;
    ctx.fillStyle = current ? 'rgba(255,138,61,0.20)' : 'rgba(255,255,255,0.04)';
    rr(ctx, 12, y - 18, 192, 38, 8); ctx.fill();
    if (current) { ctx.strokeStyle = '#ff9a4d'; ctx.lineWidth = 1.5; rr(ctx, 12, y - 18, 192, 38, 8); ctx.stroke(); }
    paintPortrait(ctx, 34, y + 1, 15, opp.hue, opp.style, done);
    text(ctx, `${i + 1}. ${opp.name}`, 56, y - 6, 12.5, done ? '#8a7a5f' : '#f0e2c4', 'left');
    text(ctx, done ? 'Defeated ✓' : current ? `${opp.title} · ♥ ${opp.hp}` : opp.title, 56, y + 10, 11, done ? '#6f624d' : '#c9b896', 'left', 'normal');
  });
  // Battle log.
  const logY = 344;
  text(ctx, 'BATTLE LOG', 16, logY, 12, '#e8c268', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  rr(ctx, 10, logY + 12, 196, 330, 8); ctx.fill();
  const lines = [];
  for (const entry of state.log.slice(-16)) {
    for (const line of wrapText(ctx, entry.text, 182, 11.5)) lines.push({ line, color: entry.color });
  }
  lines.slice(-24).forEach((entry, i) => {
    text(ctx, entry.line, 17, logY + 28 + i * 13.5, 11.5, entry.color, 'left', 'normal');
  });
}

// ---------- heroes, boards, hand ----------

function paintHeroPanel(ctx, state, sideName, x, y, w, h, portraitStyle, hue) {
  const side = state.battle[sideName];
  const isEnemy = sideName === 'enemy';
  ctx.fillStyle = 'rgba(18,8,13,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = isEnemy ? '#a8552f' : '#3f8f7a'; ctx.lineWidth = 2.5;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  paintPortrait(ctx, x + (isEnemy ? 52 : 46), y + h / 2, Math.min(44, h / 2 - 8), hue, portraitStyle, side.hp <= 0);
  const tx = x + (isEnemy ? 108 : 96);
  text(ctx, isEnemy ? side.name : 'You', tx, y + 22, 17, '#f5e9cd', 'left');
  text(ctx, isEnemy ? state.battle.opp.title : 'Ember Challenger', tx, y + 42, 12, '#c9b896', 'left', 'normal');
  // Health bar with big readable numbers.
  const barW = w - (isEnemy ? 122 : 110);
  const barY = y + 56;
  ctx.fillStyle = '#3a1414';
  rr(ctx, tx, barY, barW, 22, 6); ctx.fill();
  const frac = Math.max(0, side.hp / side.maxHp);
  ctx.fillStyle = frac > 0.35 ? '#c0392b' : '#ff5544';
  if (frac > 0) { rr(ctx, tx, barY, Math.max(14, barW * frac), 22, 6); ctx.fill(); }
  text(ctx, `♥ ${Math.max(0, side.hp)} / ${side.maxHp}`, tx + barW / 2, barY + 11, 15, '#ffffff');
  // Block and Burn chips.
  let chipX = tx;
  if (side.block > 0) {
    ctx.fillStyle = '#1d4e89'; rr(ctx, chipX, barY + 28, 86, 24, 7); ctx.fill();
    text(ctx, `⛨ Block ${side.block}`, chipX + 43, barY + 40, 13, '#dff0ff');
    chipX += 94;
  }
  if (side.burn > 0) {
    ctx.fillStyle = '#8a2f10'; rr(ctx, chipX, barY + 28, 76, 24, 7); ctx.fill();
    text(ctx, `Burn ${side.burn}`, chipX + 38, barY + 40, 13, '#ffd9b0');
  }
  if (!isEnemy) {
    // Energy orbs.
    const b = state.battle;
    text(ctx, 'ENERGY', tx, y + h - 44, 11, '#9ad1ff', 'left');
    for (let i = 0; i < Math.max(b.maxEnergy, side.energy); i++) {
      const ox = tx + 14 + i * 30;
      const oy = y + h - 20;
      ctx.fillStyle = i < side.energy ? '#3fa9e0' : 'rgba(90,110,130,0.35)';
      ctx.beginPath(); ctx.arc(ox, oy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 2; ctx.stroke();
      if (i < side.energy) text(ctx, '◆', ox, oy + 1, 11, '#ffffff');
    }
    text(ctx, `${side.energy}/${b.maxEnergy}`, tx + 24 + Math.max(b.maxEnergy, side.energy) * 30, y + h - 20, 15, '#bfe0ff', 'left');
  }
}

function paintIntent(ctx, state) {
  const intent = computeIntent(state);
  if (!intent) return;
  const x = CX + 196; const y = 16;
  ctx.fillStyle = 'rgba(60,18,10,0.92)';
  rr(ctx, x, y, 252, 92, 12); ctx.fill();
  ctx.strokeStyle = '#ff7a33'; ctx.lineWidth = 2; rr(ctx, x, y, 252, 92, 12); ctx.stroke();
  text(ctx, '⚠ ENEMY INTENT', x + 126, y + 18, 14, '#ffb37a');
  const parts = [];
  if (intent.boardAtk > 0) parts.push(`⚔ ${intent.boardAtk} attack`);
  if (intent.spellDmg > 0) parts.push(`✦ ${intent.spellDmg} spell dmg`);
  if (intent.summons > 0) parts.push(`♟ summons ${intent.summons}`);
  if (intent.shield > 0) parts.push(`⛨ +${intent.shield} block`);
  const intentLine = parts.length ? parts.join('  ·  ') : 'Gathering strength…';
  let intentSize = 15.5;
  ctx.font = `bold ${intentSize}px ${SANS}`;
  while (ctx.measureText(intentLine).width > 236 && intentSize > 10) {
    intentSize -= 0.5;
    ctx.font = `bold ${intentSize}px ${SANS}`;
  }
  text(ctx, intentLine, x + 126, y + 44, intentSize, '#ffffff');
  text(ctx, intent.total >= state.battle.player.hp + state.battle.player.block
    ? 'LETHAL next turn — block or kill!'
    : `Threatens ${intent.total} damage next turn`, x + 126, y + 70, 12.5,
    intent.total >= state.battle.player.hp + state.battle.player.block ? '#ff8a7a' : '#c9b896', 'center', 'normal');
}

function paintBoard(ctx, state, sideName, view) {
  const side = state.battle[sideName];
  const rects = boardRects(state, sideName);
  // Empty-slot ghosts so the board reads as a board.
  const y = sideName === 'enemy' ? 148 : 332;
  for (let i = 0; i < 5; i++) {
    const x = CX - 134 * 2 - BOARD_W / 2 + i * 134;
    ctx.strokeStyle = 'rgba(255,235,200,0.14)';
    ctx.lineWidth = 1.5;
    rr(ctx, x, y, BOARD_W, BOARD_H, 12); ctx.stroke();
  }
  side.board.forEach((creature, i) => {
    const r = rects[i];
    const def = CARD_DEFS[creature.cardId];
    const readyGlow = sideName === 'player' && creature.ready && !creature.frozen
      && state.battle.turn === 'player' && state.screen === 'battle';
    paintCard(ctx, r.x, r.y, r.w, r.h, def, {
      atk: creature.atk, hp: creature.hp, hurt: creature.hp < creature.maxHp,
      glow: readyGlow, selected: sideName === 'player' && state.selectedBoard === i,
      frozen: creature.frozen,
    });
    if (readyGlow) { ctx.fillStyle = '#58c26a'; ctx.beginPath(); ctx.arc(r.x + r.w - 8, r.y + 8, 7, 0, Math.PI * 2); ctx.fill(); text(ctx, '⚔', r.x + r.w - 8, r.y + 9, 10, '#ffffff'); }
    if (creature.kw.includes('guard')) {
      ctx.fillStyle = '#1d4e89';
      rr(ctx, r.x + r.w / 2 - 32, r.y + r.h - 25, 64, 20, 7); ctx.fill();
      text(ctx, '⛨ GUARD', r.x + r.w / 2, r.y + r.h - 14, 12, '#dff0ff');
    } else if (creature.justPlayed && !creature.ready && sideName === 'player') {
      text(ctx, 'arriving…', r.x + r.w / 2, r.y + r.h + 12, 11.5, '#c9b896', 'center', 'normal');
    }
    void view;
  });
  if (side.board.length === 0) {
    text(ctx, sideName === 'enemy' ? '— no enemy creatures —' : '— your creatures will stand here —',
      CX, y + BOARD_H / 2, 14, 'rgba(240,226,196,0.45)', 'center', 'normal');
  }
}

function paintHand(ctx, state, view) {
  const side = state.battle.player;
  const rects = handCardRects(state);
  const order = rects.map((_, i) => i)
    .sort((a, b) => (a === view.hoverHand || a === state.selectedHand ? 1 : 0)
      - (b === view.hoverHand || b === state.selectedHand ? 1 : 0));
  for (const i of order) {
    const r = rects[i];
    const def = CARD_DEFS[side.hand[i]];
    const lifted = i === view.hoverHand || i === state.selectedHand;
    const playable = state.screen === 'battle' && state.battle.turn === 'player'
      && !playBlocker(state, 'player', i);
    const scale = lifted ? 1.14 : 1;
    const w = r.w * scale; const h = r.h * scale;
    paintCard(ctx, r.x + (r.w - w) / 2, r.y - (lifted ? 52 : 0) - (h - r.h),
      w, h, def, {
        angle: lifted ? 0 : r.angle,
        glow: playable,
        selected: i === state.selectedHand,
        dim: state.screen === 'battle' && !playable && state.battle.turn === 'player',
      });
    // Keyboard shortcut chip.
    ctx.fillStyle = 'rgba(18,8,13,0.85)';
    ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h - 6, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, String(i + 1), r.x + r.w / 2, r.y + r.h - 5, 12, '#e8c268');
  }
}

function paintButton(ctx, x, y, w, h, label, opts = {}) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (opts.primary) { grad.addColorStop(0, '#ff9a4d'); grad.addColorStop(1, '#d95f1e'); }
  else if (opts.danger) { grad.addColorStop(0, '#a83a2e'); grad.addColorStop(1, '#7c241a'); }
  else { grad.addColorStop(0, '#4a3049'); grad.addColorStop(1, '#2e1c30'); }
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.primary ? '#ffd9a8' : '#c9a24d'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 18, '#ffffff');
}

function paintPiles(ctx, state) {
  const b = state.battle;
  // Enemy hand backs + deck, top-left of the table.
  b.enemy.hand.slice(0, 7).forEach((_, i) => {
    paintCardBack(ctx, 246 + i * 34, 22, 62, 88, (i - 3) * 0.05);
  });
  text(ctx, `Enemy hand: ${b.enemy.hand.length}`, 246 + 3 * 34 + 31, 126, 12, '#c9b896', 'center', 'normal');
  // Player deck / discard, right side.
  paintCardBack(ctx, 1118, 356, 72, 102, 0.04);
  text(ctx, `Deck ${b.player.deck.length}`, 1154, 472, 13, '#f0e2c4');
  ctx.fillStyle = 'rgba(18,8,13,0.75)';
  rr(ctx, 1202, 356, 62, 102, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.6)'; ctx.stroke();
  text(ctx, '✕', 1233, 396, 24, '#c9b896');
  text(ctx, `Grave ${b.player.discard.length}`, 1233, 472, 12.5, '#c9b896');
  // Turn + score strip.
  text(ctx, `Turn ${b.turnCount} · Duel ${state.battleIndex + 1} of 5 · Deck ${state.playerDeck.length} cards · glowing creatures are READY to attack`,
    CX, 321, 13, '#e8dcc4', 'center', 'normal');
}

// ---------- floating numbers, banner, targeting arrow ----------

function anchorPoint(state, anchor) {
  if (anchor === 'enemyHero') return { x: CX + 128, y: 44 };
  if (anchor === 'playerHero') return { x: 350, y: 580 };
  const [sideName, uidStr] = anchor.split(':');
  const side = state.battle?.[sideName === 'enemyBoard' ? 'enemy' : 'player'];
  if (!side) return { x: CX, y: 330 };
  const idx = side.board.findIndex((c) => c.uid === Number(uidStr));
  const y = sideName === 'enemyBoard' ? 148 : 332;
  if (idx < 0) return { x: CX, y: y + 60 };
  const rects = boardRects(state, sideName === 'enemyBoard' ? 'enemy' : 'player');
  return { x: rects[idx].x + BOARD_W / 2, y: rects[idx].y + 92 };
}

function paintFloats(ctx, state, time) {
  for (const f of state.floats) {
    const age = (time - f.born) / 1000;
    if (age < 0 || age > 1.6) continue;
    const p = anchorPoint(state, f.anchor);
    ctx.globalAlpha = Math.max(0, 1 - age / 1.6);
    ctx.font = `bold ${f.big ? 34 : 24}px ${SANS}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,4,6,0.9)';
    const y = p.y - age * 46;
    ctx.strokeText(f.text, p.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, y);
    ctx.globalAlpha = 1;
  }
}

function paintTargetArrow(ctx, state, view) {
  if (state.screen !== 'battle' || !state.battle) return;
  let from = null;
  if (state.selectedBoard >= 0) {
    const rects = boardRects(state, 'player');
    const r = rects[state.selectedBoard];
    if (r) from = { x: r.x + r.w / 2, y: r.y + 30 };
  } else if (state.selectedHand >= 0) {
    const r = handCardRects(state)[state.selectedHand];
    if (r) from = { x: r.x + r.w / 2, y: r.y - 30 };
  }
  if (!from) return;
  const to = view.aim || { x: view.mx, y: view.my };
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4; ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo((from.x + to.x) / 2 - 170, Math.min(from.y, to.y) - 40, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(to.x, to.y, 9, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'choose a target', from.x * 0.25 + ((from.x + to.x) / 2 - 170) * 0.5 + to.x * 0.25, from.y * 0.25 + (Math.min(from.y, to.y) - 40) * 0.5 + to.y * 0.25 - 18, 15, '#ffd76a');
}

// ---------- screens ----------

function paintBattle(ctx, state, view) {
  paintSidebar(ctx, state);
  paintPiles(ctx, state);
  paintHeroPanel(ctx, state, 'enemy', CX - 170, 12, 340, 112, state.battle.opp.style, state.battle.opp.hue);
  paintIntent(ctx, state);
  paintBoard(ctx, state, 'enemy', view);
  paintBoard(ctx, state, 'player', view);
  paintHeroPanel(ctx, state, 'player', 232, 532, 204, 164, 'tide', '#3f8f7a');
  paintHand(ctx, state, view);
  const yourTurn = state.battle.turn === 'player' && !state.battle.over;
  paintButton(ctx, 1104, 540, 156, 66, yourTurn ? 'END TURN ▸' : 'Enemy turn…',
    { primary: yourTurn, size: 19 });
  text(ctx, 'Space', 1182, 622, 11, '#c9b896', 'center', 'normal');
  paintButton(ctx, 1104, 618, 74, 40, '? Help', { size: 14 });
  paintButton(ctx, 1186, 618, 74, 40, state.muted ? '♪ Off' : '♪ On', { size: 14 });
  if (view.prompt) {
    ctx.fillStyle = 'rgba(18,8,13,0.92)';
    const w = Math.min(760, 40 + view.prompt.length * 8.4);
    rr(ctx, CX - w / 2, 500, w, 34, 9); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.5; rr(ctx, CX - w / 2, 500, w, 34, 9); ctx.stroke();
    text(ctx, view.prompt, CX, 518, 15, '#ffe9a8', 'center', 'normal');
  }
  paintTargetArrow(ctx, state, view);
  paintFloats(ctx, state, view.time);
  if (state.banner && view.time < (state.bannerUntil || 0)) {
    const fade = Math.min(1, ((state.bannerUntil - view.time) / 500));
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(14,6,10,0.78)';
    ctx.fillRect(216, 286, VIEW_W - 216, 76);
    text(ctx, state.banner, CX, 324, 34, '#ffd76a', 'center', 'bold', SERIF);
    ctx.globalAlpha = 1;
  }
}

function dim(ctx, alpha = 0.55) {
  ctx.fillStyle = `rgba(10,4,8,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function paintTitle(ctx, state, view) {
  paintBattle(ctx, state, view);
  dim(ctx, 0.42);
  // Title plaque over the table — hand and opponent stay visible around it.
  ctx.fillStyle = 'rgba(22,9,16,0.92)';
  rr(ctx, CX - 400, 128, 800, 330, 20); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(ctx, CX - 400, 128, 800, 330, 20); ctx.stroke();
  text(ctx, '▲ ● ✦ ◆', CX, 168, 22, '#ff9a4d');
  text(ctx, 'EMBERFALL DUEL', CX, 222, 64, '#ffd76a', 'center', 'bold', SERIF);
  text(ctx, 'Cards of the Ashen Court', CX, 268, 24, '#f0e2c4', 'center', 'normal', SERIF);
  text(ctx, 'Out-duel five court champions. Build your deck after every victory.',
    CX, 308, 17, '#c9b896', 'center', 'normal');
  text(ctx, 'Ember combos ▲ · Tide freezes ● · Thorn grows ✦ · Void strikes ◆',
    CX, 340, 16, '#e8dcc4', 'center', 'normal');
  text(ctx, 'Read the enemy intent, spend Energy wisely, and mind the Guard.',
    CX, 368, 15, '#c9b896', 'center', 'normal');
  paintButton(ctx, CX - 150, 470, 300, 62, '⚔  BEGIN THE DUEL', { primary: true, size: 21 });
  paintButton(ctx, CX - 150, 544, 300, 46, 'How to play', { size: 17 });
}

function paintReward(ctx, state, view) {
  paintBattle(ctx, state, view);
  dim(ctx, 0.62);
  text(ctx, 'DUEL WON!', CX, 84, 48, '#ffd76a', 'center', 'bold', SERIF);
  text(ctx, `${state.battle.opp.name} falls. Choose a card for your deck — and heal 4.`,
    CX, 128, 19, '#f0e2c4', 'center', 'normal');
  text(ctx, `Your deck: ${state.playerDeck.length} cards · Health ${state.playerHp}/${state.playerMaxHp} · Next: ${OPPONENTS[state.battleIndex + 1].name}`,
    CX, 158, 15, '#c9b896', 'center', 'normal');
  state.rewardChoices.forEach((cardId, i) => {
    const def = CARD_DEFS[cardId];
    const x = CX - 330 + i * 230;
    const hover = view.mx >= x && view.mx <= x + 200 && view.my >= 238 && view.my <= 518;
    paintCard(ctx, x, 238 - (hover ? 12 : 0), 200, 280, def, { glow: true, selected: hover });
    text(ctx, `Press ${i + 1} or click`, x + 100, 534, 13, '#c9b896', 'center', 'normal');
  });
  paintButton(ctx, CX - 170, 548, 340, 52, 'Skip — rest and heal 8 instead', { size: 16 });
}

function paintVictory(ctx, state, view) {
  paintBattle(ctx, state, view);
  dim(ctx, 0.6);
  // Golden rays.
  ctx.save();
  ctx.translate(CX, 300);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.fillStyle = 'rgba(255,205,90,0.10)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(560, -46); ctx.lineTo(560, 46);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  text(ctx, '★', CX, 118, 64, '#ffd76a');
  text(ctx, 'VICTORY!', CX, 196, 76, '#ffd76a', 'center', 'bold', SERIF);
  text(ctx, 'Queen Ashara kneels. The Ashen Court is yours, Ember Challenger.',
    CX, 252, 20, '#f5e9cd', 'center', 'normal', SERIF);
  // Stats plaque.
  ctx.fillStyle = 'rgba(22,9,16,0.92)';
  rr(ctx, CX - 330, 292, 660, 218, 16); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.5; rr(ctx, CX - 330, 292, 660, 218, 16); ctx.stroke();
  const rows = [
    ['Duels won', `${state.stats.duelsWon} of 5`],
    ['Cards played', String(state.stats.cardsPlayed)],
    ['Damage dealt', String(state.stats.damageDealt)],
    ['Turns taken', String(state.stats.turns)],
    ['Final deck', `${state.playerDeck.length} cards`],
    ['Health remaining', `${state.playerHp} / ${state.playerMaxHp}`],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 2; const row = Math.floor(i / 2);
    const x = CX - 300 + col * 330;
    const y = 336 + row * 62;
    text(ctx, label, x, y, 15, '#c9b896', 'left', 'normal');
    text(ctx, value, x, y + 26, 24, '#ffffff', 'left');
  });
  paintButton(ctx, CX - 320, 560, 300, 58, '⚔  HARDER TRIAL (NG+)', { primary: true, size: 18 });
  paintButton(ctx, CX + 20, 560, 300, 58, 'New run', { size: 18 });
}

function paintDefeat(ctx, state, view) {
  paintBattle(ctx, state, view);
  dim(ctx, 0.68);
  paintPortrait(ctx, CX, 168, 74, state.battle.opp.hue, state.battle.opp.style, false);
  text(ctx, 'DEFEAT', CX, 292, 72, '#ff6a55', 'center', 'bold', SERIF);
  text(ctx, `${state.battle.opp.name} wins this duel.`, CX, 348, 21, '#f5e9cd', 'center', 'normal', SERIF);
  text(ctx, `“${state.battle.opp.taunt}”`, CX, 384, 18, '#c9b896', 'center', 'normal', SERIF);
  text(ctx, `You reached duel ${state.battleIndex + 1} of 5 · ${state.stats.duelsWon} duels won · ${state.stats.damageDealt} damage dealt`,
    CX, 432, 16, '#e8dcc4', 'center', 'normal');
  text(ctx, 'Tip: watch the ENEMY INTENT panel — Block before a big turn, and freeze their biggest creature.',
    CX, 464, 15, '#ffb37a', 'center', 'normal');
  paintButton(ctx, CX - 320, 520, 300, 58, '↻  RETRY THIS DUEL', { primary: true, size: 19 });
  paintButton(ctx, CX + 20, 520, 300, 58, 'Restart campaign', { size: 18 });
}

function paintHelp(ctx, state) {
  dim(ctx, 0.72);
  ctx.fillStyle = 'rgba(22,9,16,0.97)';
  rr(ctx, CX - 470, 52, 940, 616, 18); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(ctx, CX - 470, 52, 940, 616, 18); ctx.stroke();
  text(ctx, 'HOW TO PLAY', CX, 94, 36, '#ffd76a', 'center', 'bold', SERIF);
  const colX = [CX - 430, CX + 30];
  const left = [
    ['Goal', 'Beat 5 court duelists in a row. Your Health carries between duels; win one to add a card to your deck.'],
    ['Your turn', 'Energy refills each turn. Click a glowing card (or press 1–8) to play it. Spells and buffs then ask for a target — click a creature or a hero portrait.'],
    ['Attacking', 'Click one of your READY creatures, then an enemy creature or their portrait. Creatures fight back with their Attack. New creatures wait a turn unless Swift.'],
    ['Block & Burn', 'Block absorbs damage, then fades at the start of your next turn. Burn deals damage each turn and ticks down.'],
  ];
  const right = [
    ['Keywords', `${KEYWORD_TEXT.swift} ${KEYWORD_TEXT.guard} Frozen creatures miss their attack.`],
    ['Elements', '▲ Ember combos grow when chained in one turn. ● Tide freezes and draws. ✦ Thorn heals and grows. ◆ Void hits hardest, at a price.'],
    ['Enemy intent', 'The orange panel telegraphs next turn’s damage. Block, freeze, or kill the threat before it lands.'],
    ['Controls', 'Mouse: click cards, creatures, portraits. Keys: 1–8 play a card, Space ends turn, H help, M mute, Esc cancels.'],
  ];
  [left, right].forEach((col, ci) => {
    let y = 142;
    for (const [head, body] of col) {
      text(ctx, head, colX[ci], y, 18, '#ffb37a', 'left');
      const lines = wrapText(ctx, body, 400, 15);
      lines.forEach((line, i) => text(ctx, line, colX[ci], y + 26 + i * 20, 15, '#e8dcc4', 'left', 'normal'));
      y += 40 + lines.length * 20 + 16;
    }
  });
  paintButton(ctx, CX - 110, 612, 220, 48, 'Close (H)', { primary: true, size: 17 });
  void state;
}

export function paint(ctx, state, view) {
  paintBackground(ctx, view.time);
  if (!state.battle) return;
  if (state.screen === 'title') paintTitle(ctx, state, view);
  else if (state.screen === 'reward') paintReward(ctx, state, view);
  else if (state.screen === 'victory') paintVictory(ctx, state, view);
  else if (state.screen === 'defeat') paintDefeat(ctx, state, view);
  else paintBattle(ctx, state, view);
  if (state.help) paintHelp(ctx, state);
}
