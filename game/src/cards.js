// Card catalogue for Emberfall Duel: four elements, each told apart by colour AND shape,
// creatures with keywords, spells that strike, shield, draw, heal or empower, and Ember
// combo cards that grow stronger when another Ember card was played earlier in the turn.

export const ELEMENTS = {
  ember: { label: 'Ember', shape: '▲', color: '#ff7a33', dark: '#8a2f10', glow: '#ffb37a' },
  tide:  { label: 'Tide',  shape: '●', color: '#3fa9e0', dark: '#144a73', glow: '#a5dcff' },
  thorn: { label: 'Thorn', shape: '✦', color: '#58c26a', dark: '#1d5c2c', glow: '#b2f0bc' },
  void:  { label: 'Void',  shape: '◆', color: '#b06fe8', dark: '#4b2173', glow: '#ddb8ff' },
};

// fx keys the engine understands: dmg, dmgAll, block, draw, heal, energy, burn,
// freeze (one creature), freezeAll, buffAtk, buffHp, comboDmg, comboBlock, comboAtk.
// target: 'none' (plays at once), 'enemy' (enemy creature or hero),
//         'ally' (your creature), 'creature' (any creature).
export const CARD_DEFS = {
  // ---- Ember: aggression and combos ----
  cinderImp:   { name: 'Cinder Imp',    cost: 1, el: 'ember', type: 'creature', atk: 2, hp: 1, kw: ['swift'], text: 'Swift. Strikes the turn it arrives.' },
  ashHound:    { name: 'Ash Hound',     cost: 2, el: 'ember', type: 'creature', atk: 3, hp: 2, kw: [], text: 'Combo: +2 Attack if an Ember card came first.', fx: { comboAtk: 2 } },
  emberKnight: { name: 'Ember Knight',  cost: 3, el: 'ember', type: 'creature', atk: 4, hp: 4, kw: [], text: 'A blade that never cools.' },
  pyreGiant:   { name: 'Pyre Giant',    cost: 5, el: 'ember', type: 'creature', atk: 7, hp: 6, kw: [], text: 'The court holds its breath.' },
  sparkBolt:   { name: 'Spark Bolt',    cost: 1, el: 'ember', type: 'spell', target: 'enemy', text: 'Deal 3 damage. Combo: deal 5 instead.', fx: { dmg: 3, comboDmg: 2 } },
  flameLash:   { name: 'Flame Lash',    cost: 2, el: 'ember', type: 'spell', target: 'enemy', text: 'Deal 4 damage and Burn 2.', fx: { dmg: 4, burn: 2 } },
  wildfire:    { name: 'Wildfire',      cost: 4, el: 'ember', type: 'spell', target: 'none', text: 'Deal 3 damage to ALL enemy creatures.', fx: { dmgAll: 3 } },
  kindle:      { name: 'Kindle',        cost: 0, el: 'ember', type: 'spell', target: 'none', text: 'Gain 1 Energy. Draw a card.', fx: { energy: 1, draw: 1 } },
  // ---- Tide: control, freeze, card flow ----
  mistSprite:  { name: 'Mist Sprite',   cost: 1, el: 'tide', type: 'creature', atk: 1, hp: 3, kw: [], text: 'When played, draw a card.', fx: { draw: 1 } },
  reefWarden:  { name: 'Reef Warden',   cost: 3, el: 'tide', type: 'creature', atk: 2, hp: 6, kw: ['guard'], text: 'Guard. Enemies must strike it first.' },
  stormSerpent:{ name: 'Storm Serpent', cost: 4, el: 'tide', type: 'creature', atk: 5, hp: 4, kw: ['swift'], text: 'Swift. It rides the squall in.' },
  frostSnap:   { name: 'Frost Snap',    cost: 1, el: 'tide', type: 'spell', target: 'creature', text: 'Deal 2 damage and Freeze a creature.', fx: { dmg: 2, freeze: 1 } },
  deepCurrent: { name: 'Deep Current',  cost: 2, el: 'tide', type: 'spell', target: 'none', text: 'Draw 3 cards.', fx: { draw: 3 } },
  tidalWall:   { name: 'Tidal Wall',    cost: 2, el: 'tide', type: 'spell', target: 'none', text: 'Gain 8 Block. Draw a card.', fx: { block: 8, draw: 1 } },
  winterVeil:  { name: 'Winter Veil',   cost: 3, el: 'tide', type: 'spell', target: 'none', text: 'Freeze ALL enemy creatures. Gain 4 Block.', fx: { freezeAll: 1, block: 4 } },
  // ---- Thorn: growth, healing, sturdy bodies ----
  brambleCub:  { name: 'Bramble Cub',   cost: 1, el: 'thorn', type: 'creature', atk: 1, hp: 2, kw: [], text: 'When played, gain 3 Block.', fx: { block: 3 } },
  thornStag:   { name: 'Thorn Stag',    cost: 3, el: 'thorn', type: 'creature', atk: 3, hp: 5, kw: [], text: 'When played, heal 3.', fx: { heal: 3 } },
  groveTitan:  { name: 'Grove Titan',   cost: 5, el: 'thorn', type: 'creature', atk: 5, hp: 9, kw: ['guard'], text: 'Guard. A walking forest.' },
  barkSkin:    { name: 'Bark Skin',     cost: 1, el: 'thorn', type: 'spell', target: 'none', text: 'Gain 6 Block.', fx: { block: 6 } },
  wildGrowth:  { name: 'Wild Growth',   cost: 2, el: 'thorn', type: 'spell', target: 'ally', text: 'Give a creature +3 Attack and +3 Health.', fx: { buffAtk: 3, buffHp: 3 } },
  renewal:     { name: 'Renewal',       cost: 2, el: 'thorn', type: 'spell', target: 'none', text: 'Heal 7. Draw a card.', fx: { heal: 7, draw: 1 } },
  // ---- Void: heavy hits at a price ----
  shadeAcolyte:{ name: 'Shade Acolyte', cost: 2, el: 'void', type: 'creature', atk: 3, hp: 3, kw: [], text: 'When played, deal 2 damage to the enemy hero.', fx: { heroDmg: 2 } },
  nullReaper:  { name: 'Null Reaper',   cost: 4, el: 'void', type: 'creature', atk: 6, hp: 3, kw: [], text: 'It collects what the fire leaves.' },
  voidSpike:   { name: 'Void Spike',    cost: 2, el: 'void', type: 'spell', target: 'enemy', text: 'Deal 6 damage. Lose 2 Health.', fx: { dmg: 6, selfDmg: 2 } },
  darkPact:    { name: 'Dark Pact',     cost: 1, el: 'void', type: 'spell', target: 'none', text: 'Draw 2 cards. Lose 2 Health.', fx: { draw: 2, selfDmg: 2 } },
  eclipse:     { name: 'Eclipse',       cost: 5, el: 'void', type: 'spell', target: 'none', text: 'Deal 5 damage to ALL enemy creatures.', fx: { dmgAll: 5 } },
};

export function cardDef(id) { return CARD_DEFS[id]; }

// The 16-card deck every run starts with: a fair mix of all four elements.
export const STARTER_DECK = [
  'cinderImp', 'cinderImp', 'ashHound', 'emberKnight', 'sparkBolt', 'sparkBolt', 'kindle',
  'mistSprite', 'reefWarden', 'frostSnap', 'tidalWall',
  'brambleCub', 'thornStag', 'barkSkin', 'wildGrowth',
  'shadeAcolyte',
];

// Stronger cards offered as a 1-of-3 reward after each won duel (deck-building).
export const REWARD_POOL = [
  'pyreGiant', 'wildfire', 'flameLash', 'stormSerpent', 'winterVeil', 'deepCurrent',
  'groveTitan', 'renewal', 'nullReaper', 'voidSpike', 'darkPact', 'eclipse',
  'emberKnight', 'reefWarden', 'thornStag', 'ashHound',
];

// Five escalating duelists of the Ashen Court. Each has a themed deck the AI pilots
// differently (aggression 0..1 steers face-vs-trade and spell targeting).
export const OPPONENTS = [
  { name: 'Pippa the Spark', title: 'Court Page', hp: 27, aggression: 0.55, hue: '#ff9a4d', style: 'ember',
    deck: ['cinderImp', 'cinderImp', 'ashHound', 'sparkBolt', 'kindle', 'brambleCub', 'mistSprite', 'emberKnight', 'sparkBolt', 'ashHound', 'barkSkin', 'cinderImp', 'emberKnight', 'flameLash', 'wildfire'],
    startBoard: ['cinderImp'],
    taunt: 'First to blink, first to burn!' },
  { name: 'Maris of the Reef', title: 'Tide Warden', hp: 38, aggression: 0.3, hue: '#4db8e8', style: 'tide',
    deck: ['mistSprite', 'mistSprite', 'reefWarden', 'frostSnap', 'tidalWall', 'brambleCub', 'thornStag', 'deepCurrent', 'reefWarden', 'frostSnap', 'barkSkin', 'stormSerpent', 'winterVeil', 'reefWarden', 'wildfire'],
    startBoard: ['mistSprite'],
    taunt: 'The tide always collects.' },
  { name: 'Bram Thornmantle', title: 'Grove Champion', hp: 48, aggression: 0.45, hue: '#6fce7d', style: 'thorn',
    deck: ['brambleCub', 'brambleCub', 'thornStag', 'barkSkin', 'wildGrowth', 'ashHound', 'emberKnight', 'renewal', 'thornStag', 'reefWarden', 'groveTitan', 'barkSkin', 'thornStag', 'wildGrowth', 'eclipse'],
    startBoard: ['brambleCub'],
    taunt: 'Roots remember every insult.' },
  { name: 'Vex, the Hollow', title: 'Void Confessor', hp: 56, aggression: 0.7, hue: '#c48bf0', style: 'void',
    deck: ['shadeAcolyte', 'shadeAcolyte', 'voidSpike', 'darkPact', 'nullReaper', 'cinderImp', 'flameLash', 'ashHound', 'voidSpike', 'mistSprite', 'nullReaper', 'kindle', 'eclipse', 'shadeAcolyte', 'wildfire'],
    startBoard: ['shadeAcolyte'],
    taunt: 'Confess, and be unmade gently.' },
  { name: 'Queen Ashara', title: 'Sovereign of Embers', hp: 70, aggression: 0.6, hue: '#ffb347', style: 'ember',
    deck: ['emberKnight', 'pyreGiant', 'wildfire', 'flameLash', 'ashHound', 'cinderImp', 'stormSerpent', 'winterVeil', 'groveTitan', 'voidSpike', 'kindle', 'sparkBolt', 'pyreGiant', 'reefWarden', 'eclipse', 'emberKnight', 'wildfire'],
    startBoard: ['emberKnight', 'cinderImp'],
    taunt: 'Kneel, or be kindling.' },
];

export const KEYWORD_TEXT = {
  swift: 'Swift — can attack the turn it is played.',
  guard: 'Guard — enemies must attack this creature first.',
};
