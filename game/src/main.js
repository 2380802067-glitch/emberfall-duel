// Emberfall Duel entry point: canvas setup, mouse and keyboard input, the render loop,
// stepwise AI turns with readable pacing, and prompt messages that teach as you play.
import { CARD_DEFS } from './cards.js';
import {
  newCampaign, startBattle, playCard, playBlocker, attackWith, endPlayerTurn,
  aiStep, chooseReward, retryBattle, restartCampaign, newGamePlus,
} from './engine.js';
import { paint, layoutRegions, VIEW_W, VIEW_H } from './render.js';
import { buildShotScene } from './shots.js';
import { unlockAudio, playSfx, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const shotName = new URLSearchParams(location.search).get('shot');
const shot = shotName ? buildShotScene(shotName) : null;

let state;
const view = { mx: VIEW_W / 2, my: VIEW_H / 2, hoverHand: -1, time: performance.now(), prompt: '', aim: null };
if (shot) {
  state = shot.state;
  Object.assign(view, shot.view);
} else {
  state = newCampaign();
  startBattle(state); // a live table behind the title screen
  state.screen = 'title';
  state.banner = '';
}

let promptUntil = 0;
let nextAiAt = 0;

function say(message, seconds = 3.2) {
  view.prompt = message;
  promptUntil = performance.now() + seconds * 1000;
  status.textContent = message;
}

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const ox = rect.left + (rect.width - VIEW_W * scale) / 2;
  const oy = rect.top + (rect.height - VIEW_H * scale) / 2;
  return { x: (event.clientX - ox) / scale, y: (event.clientY - oy) / scale };
}

function regionAt(x, y) {
  const regions = layoutRegions(state);
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

function drainSounds() {
  while (state.sounds.length > 0) playSfx(state.sounds.shift());
}

function afterAction(result) {
  drainSounds();
  if (result && !result.ok) {
    playSfx('error');
    say(result.reason);
    return false;
  }
  state.selectedHand = -1;
  state.selectedBoard = -1;
  if (state.screen === 'battle' && state.battle.turn === 'player') {
    say('Your turn. Play cards, attack with READY creatures, then End Turn.', 2.4);
  }
  return true;
}

function tryPlayHand(index) {
  const b = state.battle;
  if (!b || b.turn !== 'player' || b.over) return;
  const def = CARD_DEFS[b.player.hand[index]];
  if (!def) return;
  const blocker = playBlocker(state, 'player', index);
  if (blocker) { playSfx('error'); say(blocker); return; }
  if (def.target === 'none') {
    afterAction(playCard(state, 'player', index, null));
  } else {
    state.selectedHand = state.selectedHand === index ? -1 : index;
    state.selectedBoard = -1;
    playSfx('click');
    if (state.selectedHand >= 0) {
      say(def.target === 'ally'
        ? `${def.name}: click one of your creatures.`
        : `${def.name}: click an enemy creature or their portrait.`, 4);
    }
  }
}

function handleClick(x, y) {
  unlockAudio();
  const region = regionAt(x, y);
  if (state.help) {
    if (region?.id === 'closeHelp') { state.help = false; playSfx('click'); }
    return;
  }
  if (!region) {
    state.selectedHand = -1;
    state.selectedBoard = -1;
    return;
  }
  const b = state.battle;
  switch (region.id) {
    case 'play':
      playSfx('play');
      state.battleIndex = 0; state.wins = 0;
      state.playerHp = state.playerMaxHp;
      startBattle(state);
      say('Your turn. Click a glowing card to play it.', 3.5);
      break;
    case 'help': state.help = true; playSfx('click'); break;
    case 'sound':
      state.muted = !state.muted;
      setMuted(state.muted);
      playSfx('click');
      break;
    case 'endTurn':
      if (b.turn === 'player' && !b.over) {
        endPlayerTurn(state);
        nextAiAt = performance.now() + 650;
        say(`${b.enemy.name} is thinking…`, 2);
      }
      break;
    case 'hand': tryPlayHand(region.index); break;
    case 'playerBoard': {
      const creature = b.player.board[region.index];
      if (state.selectedHand >= 0) {
        afterAction(playCard(state, 'player', state.selectedHand,
          { kind: 'creature', side: 'player', uid: creature.uid }));
      } else if (creature.frozen) { playSfx('error'); say(`${creature.name} is Frozen and cannot attack.`); }
      else if (!creature.ready) {
        playSfx('error');
        say(creature.justPlayed
          ? `${creature.name} just arrived — it attacks next turn (Swift strikes at once).`
          : `${creature.name} already attacked this turn.`);
      } else {
        state.selectedBoard = state.selectedBoard === region.index ? -1 : region.index;
        playSfx('click');
        if (state.selectedBoard >= 0) say(`${creature.name} ready — click an enemy creature or their portrait to attack.`, 4);
      }
      break;
    }
    case 'enemyBoard': {
      const creature = b.enemy.board[region.index];
      if (state.selectedHand >= 0) {
        afterAction(playCard(state, 'player', state.selectedHand,
          { kind: 'creature', side: 'enemy', uid: creature.uid }));
      } else if (state.selectedBoard >= 0) {
        afterAction(attackWith(state, 'player', state.selectedBoard,
          { kind: 'creature', side: 'enemy', uid: creature.uid }));
      } else say(`${creature.name}: ${creature.atk} Attack, ${creature.hp} Health${creature.kw.length ? `, ${creature.kw.join(', ')}` : ''}.`);
      break;
    }
    case 'enemyHero':
      if (state.selectedHand >= 0) {
        afterAction(playCard(state, 'player', state.selectedHand, { kind: 'hero' }));
      } else if (state.selectedBoard >= 0) {
        afterAction(attackWith(state, 'player', state.selectedBoard, { kind: 'hero' }));
      } else say(`${b.enemy.name}: ${b.enemy.hp} Health, ${b.enemy.block} Block. Watch the intent panel!`);
      break;
    case 'playerHero':
      say(`You: ${b.player.hp} Health, ${b.player.block} Block, ${b.player.energy} Energy.`);
      break;
    case 'reward': playSfx('win'); chooseReward(state, region.index); break;
    case 'skipReward': playSfx('heal'); chooseReward(state, -1); break;
    case 'retry': playSfx('play'); retryBattle(state); break;
    case 'restart': playSfx('play'); restartCampaign(state); break;
    case 'ngplus': playSfx('win'); newGamePlus(state); break;
    default: break;
  }
  drainSounds();
}

canvas.addEventListener('pointermove', (event) => {
  const p = toGameCoords(event);
  view.mx = p.x; view.my = p.y;
  const region = regionAt(p.x, p.y);
  view.hoverHand = region?.id === 'hand' ? region.index : -1;
  canvas.style.cursor = region ? 'pointer' : 'default';
});
canvas.addEventListener('pointerdown', (event) => {
  if (shot) return;
  const p = toGameCoords(event);
  handleClick(p.x, p.y);
});

window.addEventListener('keydown', (event) => {
  if (shot) return;
  unlockAudio();
  const key = event.key.toLowerCase();
  if (key === 'h') { state.help = !state.help; return; }
  if (key === 'm') { state.muted = !state.muted; setMuted(state.muted); return; }
  if (key === 'escape') {
    state.help = false;
    state.selectedHand = -1;
    state.selectedBoard = -1;
    return;
  }
  if (state.help) return;
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) {
    event.preventDefault();
    handleClick(VIEW_W / 2 + 100, 500);
    return;
  }
  if (state.screen === 'reward' && ['1', '2', '3'].includes(key)) {
    chooseReward(state, Number(key) - 1);
    drainSounds();
    return;
  }
  if (state.screen !== 'battle') return;
  if (key === ' ') {
    event.preventDefault();
    if (state.battle.turn === 'player' && !state.battle.over) {
      endPlayerTurn(state);
      nextAiAt = performance.now() + 650;
    }
  } else if (/^[1-8]$/.test(key)) {
    tryPlayHand(Number(key) - 1);
  }
});

function frame(now) {
  view.time = now;
  if (!shot && view.prompt && now > promptUntil && state.selectedHand < 0 && state.selectedBoard < 0) {
    view.prompt = '';
  }
  if (!shot && state.screen === 'battle' && state.battle?.aiBusy && now >= nextAiAt) {
    const more = aiStep(state);
    drainSounds();
    nextAiAt = now + 780;
    if (!more && state.screen === 'battle') {
      say('Your turn. Play cards, attack with READY creatures, then End Turn.', 2.6);
    }
  }
  state.floats = state.floats.filter((f) => now - f.born < 1700);
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d060a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  paint(ctx, state, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
