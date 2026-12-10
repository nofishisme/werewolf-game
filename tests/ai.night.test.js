const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('怀疑度：被可信预言家查杀者最高', () => {
  const v = makeView({
    day: 2,
    memory: {
      speeches: [
        { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 4, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
        { seat: 4, day: 1, kind: 'speech', claim: { role: 'villager', checkTarget: null, checkResult: null }, accusation: { target: 2, strength: 'strong' }, stance: null, note: '', text: '' },
      ], votes: [], deaths: [],
    },
    self: { seat: 0, role: 'villager', personality: 'steady' },
  });
  const susp = WW.AI.computeSuspicion(v, mulberry32(1));
  assert.ok(susp[4] >= 40);
  assert.ok(susp[4] > susp[2] + 20);
});

test('狼人刀口：优先声称预言家的好人，绝不刀队友', () => {
  const v = makeView({
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
    memory: { speeches: [
      { seat: 4, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 0, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  const target = WW.AI.decideWolfKill(v, () => 0.5); // 固定中值，避开 2% 空刀判定
  assert.strictEqual(target, 4);
  assert.ok(![0, 1, 2].includes(target));
});

test('女巫：首夜有解药会救人；无解药时按怀疑度下毒', () => {
  const v = makeView({
    self: { seat: 4, role: 'witch', personality: 'steady', witch: { antidoteLeft: true, poisonLeft: true, seenVictim: 7 } },
  });
  const strongRng = () => 0.1;
  assert.deepStrictEqual(WW.AI.decideWitchAction(v, strongRng), { action: 'save', poisonTarget: null });
  const noVictim = makeView({
    self: { seat: 4, role: 'witch', personality: 'steady', witch: { antidoteLeft: false, poisonLeft: true, seenVictim: 7 } },
  });
  noVictim.memory.speeches = [
    { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 6, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
  ];
  assert.deepStrictEqual(WW.AI.decideWitchAction(noVictim, () => 0.1), { action: 'poison', poisonTarget: 6 });
});

test('预言家验人：不重复、不验自己', () => {
  const v = makeView({
    self: { seat: 3, role: 'seer', personality: 'steady', seerChecks: [{ target: 1, isWolf: false, day: 1 }] },
  });
  const t = WW.AI.decideSeerCheck(v, mulberry32(3));
  assert.notStrictEqual(t, 3);
  assert.notStrictEqual(t, 1);
  assert.strictEqual(v.players[t].alive, true);
});
