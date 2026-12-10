const test = require('node:test');
const assert = require('node:assert');
const { mulberry32 } = require('./helpers/rng.js');

test('mulberry32 同种子同序列，值域 [0,1)', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.strictEqual(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});
