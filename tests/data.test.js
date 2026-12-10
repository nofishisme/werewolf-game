const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');

test('角色配置为 9 人标准局', () => {
  const { ROLE_SETUP, ROLES } = WW.DATA;
  assert.strictEqual(ROLE_SETUP.length, 9);
  assert.strictEqual(ROLE_SETUP.filter(r => r === 'wolf').length, 3);
  assert.strictEqual(ROLE_SETUP.filter(r => r === 'villager').length, 3);
  ['seer', 'witch', 'hunter'].forEach(r => assert.ok(ROLE_SETUP.includes(r)));
  Object.values(ROLES).forEach(r => assert.ok(r.name && r.desc && ['wolf', 'good'].includes(r.camp)));
});

test('8 个 AI 人设与性格参数完整', () => {
  const { AI_PROFILES, PERSONALITIES } = WW.DATA;
  assert.strictEqual(AI_PROFILES.length, 8);
  assert.strictEqual(new Set(AI_PROFILES.map(p => p.name)).size, 8);
  AI_PROFILES.forEach(p => assert.ok(PERSONALITIES[p.personality], p.personality));
  Object.values(PERSONALITIES).forEach(p => {
    assert.ok(p.accuseChance >= 0 && p.accuseChance <= 1);
    assert.ok(p.strongBias >= 0 && p.strongBias <= 1);
    assert.ok(p.noise >= 0 && p.abstainChance >= 0 && p.abstainChance <= 0.2);
    assert.ok(Array.isArray(p.flavors) && p.flavors.length >= 3);
  });
});
