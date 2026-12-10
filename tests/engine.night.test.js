const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

const ROLES = ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'];
function makeEngine(opts = {}) {
  const e = new WW.GameEngine({ rng: mulberry32(opts.seed || 9) });
  e.setup({ humanSeat: opts.humanSeat === undefined ? null : opts.humanSeat, roles: ROLES });
  return e;
}

test('狼人多数决出刀；人类狼存活时其选择为刀口', () => {
  const e = makeEngine();
  e.beginNight();
  e.recordWolfVote(0, 4); e.recordWolfVote(1, 5); e.recordWolfVote(2, 5);
  assert.deepStrictEqual(e.resolveWolfKill(), { target: 5 });

  const e2 = makeEngine({ humanSeat: 0 });
  e2.beginNight();
  e2.recordWolfVote(1, 5); e2.recordWolfVote(2, 5); e2.recordWolfVote(0, 4);
  assert.deepStrictEqual(e2.resolveWolfKill(), { target: 4 });
});

test('女巫解药救人不产生死亡；同夜只能用一瓶药', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 4));
  e.resolveWolfKill();
  const wv = e.getViewFor(4); // 女巫在 seat 4
  assert.strictEqual(wv.self.witch.seenVictim, 4);
  e.recordWitchAction({ action: 'save' });
  assert.throws(() => e.recordWitchAction({ action: 'poison', poisonTarget: 7 }), /同一晚只能使用一瓶药/);
  const r = e.resolveNight();
  assert.deepStrictEqual(r.deaths, []);
  assert.strictEqual(e.players[4].alive, true);
  // 解药全局已用完
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 6));
  e.resolveWolfKill();
  assert.throws(() => e.recordWitchAction({ action: 'save' }), /解药已用完/);
});

test('毒药毒死目标；毒猎人不设开枪', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 7));
  e.resolveWolfKill();
  e.recordWitchAction({ action: 'poison', poisonTarget: 5 });
  const r = e.resolveNight();
  assert.deepStrictEqual(r.deaths.map(d => d.seat).sort(), [5, 7]);
  assert.strictEqual(e.pendingHunterShot, null);
  assert.strictEqual(e.players[5].alive, false);
  assert.strictEqual(e.players[5].revealedRole, 'hunter');
});

test('猎人被狼刀可开枪（pending 存在）', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 5));
  e.resolveWolfKill();
  e.recordWitchAction({ action: 'none' });
  e.resolveNight();
  assert.deepStrictEqual(e.pendingHunterShot, { seat: 5, kind: 'night' });
  assert.strictEqual(e.phase, 'hunter_shot');
  assert.strictEqual(e.getWinner(), null); // 待开枪期间禁止判胜
});

test('预言家查验私密且不可重复验/验自己', () => {
  const e = makeEngine();
  e.beginNight(); [0,1,2].forEach(s => e.recordWolfVote(s, 7));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(0);
  assert.deepStrictEqual(e.getViewFor(3).self.seerChecks, [{ target: 0, isWolf: true, day: 1 }]);
  assert.throws(() => e.recordSeerCheck(0), /该目标已查验过/);
  assert.throws(() => e.recordSeerCheck(3), /目标无效/);
  const r = e.resolveNight();
  assert.strictEqual(e.getViewFor(3).self.seerChecks.length, 1);
  assert.strictEqual(r.deaths[0].seat, 7);
});

test('同一目标被刀又被毒：双死因合并，猎人不能开枪', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 5));
  e.resolveWolfKill();
  e.recordWitchAction({ action: 'poison', poisonTarget: 5 });
  const r = e.resolveNight();
  assert.deepStrictEqual(r.deaths, [{ seat: 5, causes: ['wolf', 'poison'] }]);
  assert.strictEqual(e.pendingHunterShot, null);
  assert.strictEqual(e.players[5].alive, false);
});
