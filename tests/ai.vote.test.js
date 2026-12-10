const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('村民跟随可信预言家投查杀目标', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: { speeches: [
      { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 4, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  assert.strictEqual(WW.AI.decideVote(v, () => 0.5), 4);
});

test('狼人投票绝不指向队友，优先声称预言家的好人', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
    memory: { speeches: [
      { seat: 4, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 0, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  const t = WW.AI.decideVote(v, () => 0.5);
  assert.strictEqual(t, 4);
});

test('弃票概率由性格控制', () => {
  const v = makeView({ self: { seat: 0, role: 'villager', personality: 'silent' } });
  assert.strictEqual(WW.AI.decideVote(v, () => 0.01), null);  // silent abstainChance=0.1
  assert.notStrictEqual(WW.AI.decideVote(v, () => 0.5), null);
});
