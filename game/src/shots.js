// Deterministic screenshot scenes behind ?shot=cover|battle|reward|victory|defeat|help.
// Each scene builds a real game state through the engine and arranges a mid-duel moment,
// so every screenshot is the game's own paint() rendering a position a player can reach.
import { CARD_DEFS } from './cards.js';
import { newCampaign, startBattle, pushLog } from './engine.js';

let uid = 9000;
function creature(cardId, atk, hp, ready = true) {
  const def = CARD_DEFS[cardId];
  return {
    uid: uid++, cardId, name: def.name, el: def.el,
    atk: atk ?? def.atk, hp: hp ?? def.hp, maxHp: def.hp,
    kw: (def.kw || []).slice(), ready, frozen: false, justPlayed: false,
  };
}

function arrangedDuel(battleIndex, seed) {
  const state = newCampaign(seed);
  state.battleIndex = battleIndex;
  state.playerDeck = state.playerDeck.concat(['flameLash', 'deepCurrent']);
  startBattle(state);
  state.banner = '';
  state.bannerUntil = 0;
  state.log = [];
  return state;
}

function coverScene() {
  const state = arrangedDuel(2, 1234567);
  const b = state.battle;
  b.player.board = [creature('emberKnight', 6, 4), creature('thornStag', 3, 5)];
  b.enemy.board = [creature('thornStag', 3, 2), creature('brambleCub', 1, 2)];
  b.player.hand = ['sparkBolt', 'reefWarden', 'wildGrowth', 'ashHound', 'tidalWall'];
  b.enemy.hand = ['barkSkin', 'thornStag', 'emberKnight', 'wildGrowth'];
  b.player.hp = 31; b.player.block = 6; b.player.energy = 3;
  b.enemy.hp = 24;
  pushLog(state, 'Wild Growth: Ember Knight grows to 6/4.', '#8df09a');
  pushLog(state, 'Bram Thornmantle plays Bramble Cub.');
  state.screen = 'title';
  return { state, view: {} };
}

function battleScene() {
  const state = arrangedDuel(3, 7654321);
  const b = state.battle;
  b.player.board = [creature('emberKnight', 4, 3), creature('reefWarden', 2, 6), creature('mistSprite', 1, 3)];
  b.enemy.board = [creature('nullReaper', 6, 3), creature('shadeAcolyte', 3, 1), creature('cinderImp', 2, 1)];
  b.player.hand = ['sparkBolt', 'frostSnap', 'thornStag', 'kindle', 'emberKnight'];
  b.enemy.hand = ['voidSpike', 'darkPact', 'nullReaper'];
  b.player.hp = 23; b.player.block = 8; b.player.energy = 4;
  b.enemy.hp = 19; b.enemy.burn = 2;
  b.turnCount = 6;
  state.selectedBoard = 0;
  pushLog(state, 'Vex plays Null Reaper (6/3).', '#ddb8ff');
  pushLog(state, 'You play Tidal Wall: +8 Block, draw a card.', '#9ad1ff');
  pushLog(state, 'Spark Bolt strikes Shade Acolyte for 3.');
  pushLog(state, '— Your turn —', '#ffd76a');
  const now = performance.now();
  state.floats = [
    { anchor: 'enemyHero', text: '-6', color: '#ffd76a', big: true, born: now - 250 },
    { anchor: `playerBoard:${b.player.board[0].uid}`, text: '+2/+2', color: '#8df09a', big: false, born: now - 450 },
  ];
  return {
    state,
    view: { aim: { x: 748, y: 70 }, prompt: 'Ember Knight ready — click Vex or a creature to attack. Mind the intent: 11 damage incoming!' },
  };
}

function rewardScene() {
  const state = arrangedDuel(1, 2468135);
  const b = state.battle;
  b.player.board = [creature('emberKnight', 4, 2), creature('mistSprite', 1, 3)];
  b.enemy.board = [];
  b.enemy.hp = 0;
  b.player.hp = 27;
  b.player.hand = ['barkSkin', 'ashHound'];
  b.enemy.hand = ['tidalWall'];
  state.playerHp = 27;
  state.rewardChoices = ['pyreGiant', 'winterVeil', 'groveTitan'];
  state.screen = 'reward';
  pushLog(state, 'Maris of the Reef falls! Duel won.', '#ffd76a');
  return { state, view: { mx: 748, my: 380 } };
}

function victoryScene() {
  const state = arrangedDuel(4, 1357924);
  const b = state.battle;
  b.player.board = [creature('pyreGiant', 7, 4), creature('reefWarden', 2, 3), creature('stormSerpent', 5, 4)];
  b.enemy.board = [];
  b.enemy.hp = 0;
  b.player.hp = 18;
  b.player.hand = ['sparkBolt', 'renewal'];
  b.enemy.hand = [];
  state.playerHp = 18;
  state.playerDeck = state.playerDeck.concat(['flameLash', 'winterVeil', 'pyreGiant', 'groveTitan']);
  state.stats = { cardsPlayed: 47, damageDealt: 186, turns: 31, duelsWon: 5 };
  state.screen = 'victory';
  pushLog(state, 'Queen Ashara falls! Duel won.', '#ffd76a');
  return { state, view: {} };
}

function defeatScene() {
  const state = arrangedDuel(3, 987654);
  const b = state.battle;
  b.player.board = [creature('mistSprite', 1, 1)];
  b.enemy.board = [creature('nullReaper', 6, 3), creature('shadeAcolyte', 3, 3)];
  b.player.hp = 0;
  b.enemy.hp = 21;
  b.player.hand = ['barkSkin'];
  state.stats = { cardsPlayed: 29, damageDealt: 94, turns: 19, duelsWon: 3 };
  state.screen = 'defeat';
  pushLog(state, 'You fall before the Ashen Court…', '#ff8a7a');
  return { state, view: {} };
}

export function buildShotScene(name) {
  if (name === 'cover') return coverScene();
  if (name === 'battle') return battleScene();
  if (name === 'reward') return rewardScene();
  if (name === 'victory') return victoryScene();
  if (name === 'defeat') return defeatScene();
  if (name === 'help') {
    const scene = battleScene();
    scene.state.help = true;
    scene.state.selectedBoard = -1;
    scene.view = {};
    return scene;
  }
  return null;
}
