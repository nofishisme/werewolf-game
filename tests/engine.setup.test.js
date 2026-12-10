const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

test('setup 随机发牌，角色数量正确', () => {
  const e = new WW.GameEngine({ rng: mulberry32(1) });
  e.setup({});
  assert.deepStrictEqual(
    e.players.map(p => p.role).sort(),
    ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'].sort()
  );
  assert.strictEqual(e.players.filter(p => p.isHuman).length, 1);
  assert.strictEqual(e.day, 0);
  assert.strictEqual(e.phase, 'setup');
});

test('指定 roles/humanSeat/humanRole 时精确生效', () => {
  const e = new WW.GameEngine({ rng: mulberry32(2) });
  e.setup({ humanSeat: 0, humanRole: 'seer', roles: ['villager','wolf','wolf','wolf','seer','witch','hunter','villager','villager'] });
  assert.strictEqual(e.players[0].role, 'seer');
  assert.ok(e.players[0].isHuman);
  assert.strictEqual(e.players.filter(p => p.isHuman).length, 1);
});

test('getViewFor 不泄露未公开身份与私密信息', () => {
  const e = new WW.GameEngine({ rng: mulberry32(3) });
  e.setup({ humanSeat: 0, roles: ['villager','wolf','wolf','wolf','seer','witch','hunter','villager','villager'] });
  const v = e.getViewFor(0);
  assert.strictEqual(v.players.length, 9);
  v.players.forEach(p => {
    assert.ok(!('role' in p));
    assert.strictEqual(p.revealedRole, null);
  });
  assert.strictEqual(v.self.role, 'villager');
  assert.deepStrictEqual(v.self.teammates, []);
  assert.deepStrictEqual(v.self.seerChecks, []);
  assert.strictEqual(v.self.witch, null);
  // 狼队友只对狼可见：
  const wolfView = e.getViewFor(1);
  assert.deepStrictEqual(wolfView.self.teammates.sort(), [2, 3]);
  // 预言家的私密验人记录只在本人视图，且视图与引擎状态不共享引用：
  const seerView = e.getViewFor(4);
  assert.ok(Array.isArray(seerView.self.seerChecks));
  seerView.self.seerChecks.push({ target: 0, isWolf: false, day: 1 });
  assert.strictEqual(e.getViewFor(4).self.seerChecks.length, 0);
});
