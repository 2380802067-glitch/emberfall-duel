// Duel engine for Emberfall Duel: campaign flow, turns, energy, block, burn, freeze,
// Ember combos, Guard/Swift keywords, telegraphed enemy intent and a readable AI that
// plays one visible step at a time. Pure state in, state out — rendering lives elsewhere.
import { CARD_DEFS, OPPONENTS, REWARD_POOL, STARTER_DECK } from './cards.js';

export const BOARD_LIMIT = 5;
export const HAND_LIMIT = 8;
let nextUid = 1;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function newCampaign(seed = (Math.random() * 1e9) | 0) {
  return {
    screen: 'title', help: false, muted: false, seed, rng: mulberry32(seed),
    battleIndex: 0, wins: 0, ngPlus: 0,
    playerDeck: STARTER_DECK.slice(), playerHp: 36, playerMaxHp: 36,
    battle: null, log: [], floats: [], sounds: [], banner: '',
    selectedHand: -1, selectedBoard: -1, rewardChoices: [],
    stats: { cardsPlayed: 0, damageDealt: 0, turns: 0, duelsWon: 0 },
  };
}

export function pushLog(state, text, color = '#e8dcc4') {
  state.log.push({ text, color });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function addFloat(state, anchor, text, color = '#ffd76a', big = false) {
  state.floats.push({ anchor, text, color, big, born: performance.now() });
}

function makeSide(name, hp, deckIds, rng) {
  return {
    name, hp, maxHp: hp, block: 0, burn: 0, energy: 0,
    deck: shuffle(deckIds, rng), hand: [], discard: [], board: [],
  };
}

export function maxEnergyFor(battleIndex) { return [3, 3, 4, 4, 5][Math.min(battleIndex, 4)]; }

export function startBattle(state) {
  const opp = OPPONENTS[state.battleIndex];
  const bonus = state.ngPlus * 8;
  state.battle = {
    opp, turn: 'player', turnCount: 1, maxEnergy: maxEnergyFor(state.battleIndex),
    player: makeSide('You, the Ember Challenger', state.playerHp, state.playerDeck, state.rng),
    enemy: makeSide(opp.name, opp.hp + bonus, opp.deck, state.rng),
    emberPlayed: { player: 0, enemy: 0 }, over: false, aiBusy: false,
  };
  state.battle.player.maxHp = state.playerMaxHp;
  state.screen = 'battle';
  state.selectedHand = -1; state.selectedBoard = -1;
  state.log = [];
  // The court duelist starts with creatures already on the table — you must answer them.
  for (const cardId of opp.startBoard || []) {
    const def = CARD_DEFS[cardId];
    state.battle.enemy.board.push({
      uid: nextUid++, cardId, name: def.name, el: def.el, atk: def.atk, hp: def.hp,
      maxHp: def.hp, kw: (def.kw || []).slice(), ready: false, frozen: false, justPlayed: false,
    });
  }
  drawCards(state, 'player', 4);
  drawCards(state, 'enemy', 5);
  beginTurn(state, 'player', true);
  pushLog(state, `Duel ${state.battleIndex + 1}: ${opp.name}, ${opp.title}.`, '#ffb37a');
  pushLog(state, `“${opp.taunt}”`, '#c9b896');
  state.banner = `DUEL ${state.battleIndex + 1} — ${opp.name.toUpperCase()}`;
  state.bannerUntil = performance.now() + 1800;
}

export function drawCards(state, sideName, count) {
  const side = state.battle[sideName];
  for (let i = 0; i < count; i++) {
    if (side.hand.length >= HAND_LIMIT) { pushLog(state, `${side.name}: hand is full.`); return; }
    if (side.deck.length === 0) {
      if (side.discard.length === 0) return;
      side.deck = shuffle(side.discard, state.rng);
      side.discard = [];
      pushLog(state, `${side.name} reshuffles the discard pile.`);
    }
    side.hand.push(side.deck.pop());
  }
  if (count > 0) state.sounds.push('draw');
}

function beginTurn(state, sideName, first = false) {
  const b = state.battle;
  const side = b[sideName];
  b.turn = sideName;
  b.emberPlayed[sideName] = 0;
  side.block = 0;
  side.energy = b.maxEnergy + (sideName === 'enemy' ? [0, 1, 1, 1, 2][state.battleIndex] : 0);
  if (side.burn > 0) {
    damageHero(state, sideName, side.burn, 'Burn');
    side.burn = Math.max(0, side.burn - 1);
    if (b.over) return;
  }
  for (const c of side.board) {
    if (c.frozen) { c.frozen = false; c.ready = false; pushLog(state, `${c.name} thaws out and cannot attack.`); }
    else c.ready = true;
    c.justPlayed = false;
  }
  if (!first) drawCards(state, sideName, 2);
  if (sideName === 'player') { b.turnCount += first ? 0 : 1; state.stats.turns += 1; }
}

export function damageHero(state, sideName, amount, source = '') {
  const side = state.battle[sideName];
  const blocked = Math.min(side.block, amount);
  side.block -= blocked;
  const dealt = amount - blocked;
  side.hp -= dealt;
  if (sideName === 'enemy') state.stats.damageDealt += dealt;
  addFloat(state, sideName === 'enemy' ? 'enemyHero' : 'playerHero',
    blocked > 0 && dealt === 0 ? `blocked ${blocked}` : `-${dealt}${blocked ? ` (blocked ${blocked})` : ''}`,
    sideName === 'enemy' ? '#ffd76a' : '#ff8a7a', dealt >= 6);
  state.sounds.push(dealt > 0 ? 'hit' : 'shield');
  if (source) pushLog(state, `${source} hits ${side.name} for ${dealt}${blocked ? ` (${blocked} blocked)` : ''}.`);
  checkBattleEnd(state);
  return dealt;
}

export function damageCreature(state, sideName, creature, amount) {
  creature.hp -= amount;
  addFloat(state, `${sideName}Board:${creature.uid}`, `-${amount}`, '#ffd76a', amount >= 5);
  state.sounds.push('hit');
  if (creature.hp <= 0) {
    const board = state.battle[sideName].board;
    const i = board.indexOf(creature);
    if (i >= 0) board.splice(i, 1);
    state.battle[sideName].discard.push(creature.cardId);
    pushLog(state, `${creature.name} is destroyed.`, '#ff9a7a');
    addFloat(state, `${sideName}Board:${creature.uid}`, '✕', '#ff6a55', true);
  }
}

function healHero(state, sideName, amount) {
  const side = state.battle[sideName];
  const healed = Math.min(amount, side.maxHp - side.hp);
  side.hp += healed;
  if (healed > 0) { addFloat(state, sideName === 'enemy' ? 'enemyHero' : 'playerHero', `+${healed} ♥`, '#8df09a'); state.sounds.push('heal'); }
}

export function guardsOf(side) { return side.board.filter((c) => c.kw.includes('guard')); }

// Why a hand card cannot be played right now, or '' when it can.
export function playBlocker(state, sideName, handIndex) {
  const b = state.battle;
  const side = b[sideName];
  const def = CARD_DEFS[side.hand[handIndex]];
  if (!def) return 'No card there.';
  if (b.over) return 'The duel is over.';
  if (def.cost > side.energy) return `Needs ${def.cost} Energy — you have ${side.energy}.`;
  if (def.type === 'creature' && side.board.length >= BOARD_LIMIT) return 'Your board is full (5 creatures).';
  if (def.target === 'ally' && side.board.length === 0) return 'Needs one of your creatures.';
  return '';
}

// target: { kind: 'hero' } | { kind: 'creature', side, uid } | null
export function playCard(state, sideName, handIndex, target = null) {
  const b = state.battle;
  const side = b[sideName];
  const foeName = sideName === 'player' ? 'enemy' : 'player';
  const foe = b[foeName];
  const cardId = side.hand[handIndex];
  const def = CARD_DEFS[cardId];
  const blocker = playBlocker(state, sideName, handIndex);
  if (blocker) return { ok: false, reason: blocker };
  if (def.target === 'enemy' && !target) return { ok: false, reason: 'Choose a target: an enemy creature or their hero.' };
  if (def.target === 'ally' && !target) return { ok: false, reason: 'Choose one of your creatures.' };
  if (def.target === 'creature' && !target) return { ok: false, reason: 'Choose a creature.' };

  const combo = def.el === 'ember' && b.emberPlayed[sideName] >= 1;
  side.hand.splice(handIndex, 1);
  side.energy -= def.cost;
  if (def.el === 'ember') b.emberPlayed[sideName] += 1;
  if (sideName === 'player') state.stats.cardsPlayed += 1;
  state.sounds.push('play');
  pushLog(state, `${sideName === 'player' ? 'You play' : `${foe.name === side.name ? '' : side.name} plays`} ${def.name}${combo ? ' — EMBER COMBO!' : ''}.`,
    combo ? '#ffb37a' : '#e8dcc4');

  if (def.type === 'creature') {
    const creature = {
      uid: nextUid++, cardId, name: def.name, el: def.el,
      atk: def.atk + (combo && def.fx?.comboAtk ? def.fx.comboAtk : 0),
      hp: def.hp, maxHp: def.hp, kw: (def.kw || []).slice(),
      ready: (def.kw || []).includes('swift'), frozen: false, justPlayed: true,
    };
    side.board.push(creature);
    addFloat(state, `${sideName}Board:${creature.uid}`, def.name, '#ffffff');
  } else {
    side.discard.push(cardId);
  }

  const fx = def.fx || {};
  const dmg = (fx.dmg || 0) + (combo && fx.comboDmg ? fx.comboDmg : 0);
  if (dmg > 0 && target) {
    if (target.kind === 'hero') damageHero(state, foeName, dmg, def.name);
    else {
      const victim = b[target.side].board.find((c) => c.uid === target.uid);
      if (victim) { pushLog(state, `${def.name} strikes ${victim.name} for ${dmg}.`); damageCreature(state, target.side, victim, dmg); }
    }
  }
  if (fx.dmgAll) {
    pushLog(state, `${def.name} scorches every enemy creature for ${fx.dmgAll}.`, '#ffb37a');
    for (const c of foe.board.slice()) damageCreature(state, foeName, c, fx.dmgAll);
  }
  if (fx.freeze && target?.kind === 'creature') {
    const victim = b[target.side].board.find((c) => c.uid === target.uid);
    if (victim && victim.hp > 0) { victim.frozen = true; victim.ready = false; pushLog(state, `${victim.name} is Frozen.`); }
  }
  if (fx.freezeAll) for (const c of foe.board) { c.frozen = true; c.ready = false; }
  if (fx.block) { side.block += fx.block; addFloat(state, sideName === 'enemy' ? 'enemyHero' : 'playerHero', `+${fx.block} Block`, '#9ad1ff'); state.sounds.push('shield'); }
  if (fx.heal) healHero(state, sideName, fx.heal);
  if (fx.energy) side.energy += fx.energy;
  if (fx.burn) { foe.burn += fx.burn; pushLog(state, `${foe.name} gains Burn ${fx.burn}.`); }
  if (fx.heroDmg) damageHero(state, foeName, fx.heroDmg, def.name);
  if (fx.selfDmg) damageHero(state, sideName, fx.selfDmg, def.name);
  if (fx.buffAtk || fx.buffHp) {
    const ally = side.board.find((c) => c.uid === target?.uid);
    if (ally) {
      ally.atk += fx.buffAtk || 0; ally.hp += fx.buffHp || 0; ally.maxHp += fx.buffHp || 0;
      addFloat(state, `${sideName}Board:${ally.uid}`, `+${fx.buffAtk}/+${fx.buffHp}`, '#8df09a', true);
      pushLog(state, `${ally.name} grows to ${ally.atk}/${ally.hp}.`);
    }
  }
  if (fx.draw) drawCards(state, sideName, fx.draw);
  checkBattleEnd(state);
  return { ok: true, combo };
}

export function attackBlocker(state, sideName, boardIndex, target) {
  const b = state.battle;
  const side = b[sideName];
  const foe = b[sideName === 'player' ? 'enemy' : 'player'];
  const attacker = side.board[boardIndex];
  if (!attacker) return 'No creature there.';
  if (attacker.frozen) return `${attacker.name} is Frozen.`;
  if (!attacker.ready) return attacker.justPlayed
    ? `${attacker.name} just arrived — it attacks next turn (Swift cards strike at once).`
    : `${attacker.name} already attacked this turn.`;
  const guards = guardsOf(foe);
  if (guards.length > 0) {
    if (target.kind === 'hero') return `Guard! You must attack ${guards[0].name} first.`;
    const victim = foe.board.find((c) => c.uid === target.uid);
    if (victim && !victim.kw.includes('guard')) return `Guard! You must attack ${guards[0].name} first.`;
  }
  return '';
}

export function attackWith(state, sideName, boardIndex, target) {
  const b = state.battle;
  const side = b[sideName];
  const foeName = sideName === 'player' ? 'enemy' : 'player';
  const foe = b[foeName];
  const attacker = side.board[boardIndex];
  const blocker = attackBlocker(state, sideName, boardIndex, target);
  if (blocker) return { ok: false, reason: blocker };
  attacker.ready = false;
  state.sounds.push('attack');
  if (target.kind === 'hero') {
    pushLog(state, `${attacker.name} attacks ${foe.name} for ${attacker.atk}.`);
    damageHero(state, foeName, attacker.atk, '');
  } else {
    const victim = foe.board.find((c) => c.uid === target.uid);
    if (!victim) return { ok: false, reason: 'That creature is gone.' };
    pushLog(state, `${attacker.name} (${attacker.atk}/${attacker.hp}) fights ${victim.name} (${victim.atk}/${victim.hp}).`);
    const back = victim.atk;
    damageCreature(state, foeName, victim, attacker.atk);
    if (attacker.hp > 0 && back > 0) damageCreature(state, sideName, attacker, back);
  }
  checkBattleEnd(state);
  return { ok: true };
}

// What the enemy is threatening next turn, shown to the player so it can be countered.
export function computeIntent(state) {
  const b = state.battle;
  if (!b || b.over) return null;
  const foe = b.enemy;
  const boardAtk = foe.board.reduce((s, c) => s + (c.frozen ? 0 : c.atk), 0);
  let spellDmg = 0; let summons = 0; let shield = 0; let energy = b.maxEnergy;
  const playable = foe.hand.map((id) => CARD_DEFS[id]).filter((d) => d.cost <= energy)
    .sort((a, z) => z.cost - a.cost);
  for (const def of playable) {
    if (def.cost > energy) continue;
    energy -= def.cost;
    if (def.type === 'creature') summons += 1;
    if (def.fx?.dmg) spellDmg += def.fx.dmg;
    if (def.fx?.dmgAll) spellDmg += def.fx.dmgAll;
    if (def.fx?.block) shield += def.fx.block;
  }
  return { boardAtk, spellDmg, summons, shield, total: boardAtk + spellDmg };
}

export function endPlayerTurn(state) {
  const b = state.battle;
  if (!b || b.over || b.turn !== 'player') return;
  state.selectedHand = -1; state.selectedBoard = -1;
  pushLog(state, `— ${b.enemy.name}'s turn —`, '#c9b896');
  beginTurn(state, 'enemy');
  b.aiBusy = true;
}

// One visible AI action per call; returns true while more actions remain.
export function aiStep(state) {
  const b = state.battle;
  if (!b || b.over) { finishEnemyTurn(state); return false; }
  const foe = b.enemy;
  const me = b.player;
  const agg = b.opp.aggression;

  // 1) Play the best affordable card.
  let best = null;
  foe.hand.forEach((cardId, i) => {
    const def = CARD_DEFS[cardId];
    if (def.cost > foe.energy) return;
    if (def.type === 'creature' && foe.board.length >= BOARD_LIMIT) return;
    if (def.target === 'ally' && foe.board.length === 0) return;
    let score = def.cost * 2;
    if (def.type === 'creature') score += def.atk + def.hp * 0.8;
    if (def.fx?.draw) score += def.fx.draw * 2.2;
    if (def.fx?.energy) score += 3;
    if (def.fx?.block) score += (foe.hp < foe.maxHp * 0.45 ? def.fx.block * 1.1 : def.fx.block * 0.35);
    if (def.fx?.heal) score += (foe.hp < foe.maxHp * 0.6 ? def.fx.heal : 0.5);
    if (def.fx?.dmgAll) score += me.board.length * def.fx.dmgAll * 0.9;
    if (def.fx?.freezeAll) score += me.board.filter((c) => c.ready).length * 3;
    if (def.fx?.dmg) score += def.fx.dmg * (agg + 0.4);
    if (def.fx?.buffAtk) score += 4;
    if (def.fx?.selfDmg && foe.hp <= def.fx.selfDmg + 2) score -= 50;
    if (!best || score > best.score) best = { i, def, score };
  });
  if (best && best.score > 0.5) {
    const def = best.def;
    let target = null;
    if (def.target === 'enemy') {
      const killable = me.board.filter((c) => c.hp <= (def.fx?.dmg || 0))
        .sort((a, z) => z.atk - a.atk)[0];
      const bigThreat = me.board.slice().sort((a, z) => z.atk - a.atk)[0];
      if (killable && (killable.atk >= 4 || agg < 0.35)) target = { kind: 'creature', side: 'player', uid: killable.uid };
      else if (bigThreat && bigThreat.atk >= 6 && def.fx?.dmg >= 4) target = { kind: 'creature', side: 'player', uid: bigThreat.uid };
      else target = { kind: 'hero' };
    } else if (def.target === 'creature') {
      const victim = me.board.slice().sort((a, z) => z.atk - a.atk)[0];
      target = victim ? { kind: 'creature', side: 'player', uid: victim.uid } : null;
      if (!target) { /* hold the freeze */ }
    } else if (def.target === 'ally') {
      const ally = foe.board.slice().sort((a, z) => z.hp - a.hp)[0];
      target = { kind: 'creature', side: 'enemy', uid: ally.uid };
    }
    if (def.target === 'none' || target) {
      playCard(state, 'enemy', best.i, target);
      return !b.over;
    }
  }

  // 2) Attack with one ready creature.
  const idx = foe.board.findIndex((c) => c.ready && !c.frozen);
  if (idx >= 0) {
    const attacker = foe.board[idx];
    const guards = guardsOf(me);
    let target = { kind: 'hero' };
    if (guards.length > 0) target = { kind: 'creature', side: 'player', uid: guards[0].uid };
    else {
      // Race the hero by default; only take trades that survive or remove a huge threat.
      const trade = me.board
        .filter((c) => c.hp <= attacker.atk
          && ((attacker.hp > c.atk && c.atk >= 3) || c.atk >= 6 || agg < 0.35))
        .sort((a, z) => z.atk - a.atk)[0];
      const lethal = me.hp + me.block <= foe.board.reduce((s, c) => s + (c.ready ? c.atk : 0), 0);
      if (trade && !lethal) target = { kind: 'creature', side: 'player', uid: trade.uid };
    }
    attackWith(state, 'enemy', idx, target);
    return !b.over;
  }

  finishEnemyTurn(state);
  return false;
}

function finishEnemyTurn(state) {
  const b = state.battle;
  if (!b) return;
  b.aiBusy = false;
  if (b.over) return;
  pushLog(state, '— Your turn —', '#ffd76a');
  beginTurn(state, 'player');
  state.sounds.push('turn');
}

export function checkBattleEnd(state) {
  const b = state.battle;
  if (!b || b.over) return;
  if (b.enemy.hp <= 0 && b.player.hp > 0) {
    b.over = true; b.aiBusy = false;
    state.wins += 1; state.stats.duelsWon += 1;
    state.playerHp = Math.max(1, b.player.hp);
    state.sounds.push('win');
    pushLog(state, `${b.enemy.name} falls! Duel won.`, '#ffd76a');
    if (state.battleIndex >= OPPONENTS.length - 1) {
      state.screen = 'victory';
    } else {
      state.rewardChoices = shuffle(REWARD_POOL, state.rng).slice(0, 3);
      state.screen = 'reward';
    }
  } else if (b.player.hp <= 0) {
    b.over = true; b.aiBusy = false;
    state.screen = 'defeat';
    state.sounds.push('lose');
    pushLog(state, 'You fall before the Ashen Court…', '#ff8a7a');
  }
}

// Reward screen: take a card into the deck (and heal 4), or skip to heal 8 instead.
export function chooseReward(state, choiceIndex) {
  if (choiceIndex >= 0) {
    const cardId = state.rewardChoices[choiceIndex];
    state.playerDeck.push(cardId);
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 4);
    pushLog(state, `Added ${CARD_DEFS[cardId].name} to your deck. Healed 4.`, '#8df09a');
  } else {
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 8);
    pushLog(state, 'You rest by the embers. Healed 8.', '#8df09a');
  }
  state.battleIndex += 1;
  startBattle(state);
}

export function retryBattle(state) {
  state.playerHp = state.playerMaxHp;
  startBattle(state);
}

export function restartCampaign(state) {
  const fresh = newCampaign((Math.random() * 1e9) | 0);
  fresh.muted = state.muted;
  Object.assign(state, fresh);
  startBattle(state);
}

export function newGamePlus(state) {
  state.ngPlus += 1;
  state.battleIndex = 0;
  state.wins = 0;
  state.playerHp = state.playerMaxHp;
  startBattle(state);
}
