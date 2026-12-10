const test = require('node:test');
const assert = require('node:assert');
const { playGame } = require('./helpers/autoplay.js');

test('100 局种子化全 AI 对局：全部终止、两种阵营均可获胜', () => {
  const winners = new Set();
  for (let seed = 1; seed <= 100; seed++) {
    const r = playGame(seed);
    assert.ok(['good', 'wolves'].includes(r.winner), `seed ${seed}`);
    assert.ok(r.day <= 25, `seed ${seed} day=${r.day}`);
    winners.add(r.winner);
  }
  assert.deepStrictEqual([...winners].sort(), ['good', 'wolves']);
});
