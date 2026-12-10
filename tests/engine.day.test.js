const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

const ROLES = ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'];
const EMPTY = { claim: null, accusation: null, stance: null, note: '', text: '' };
function makeEngine(seed = 5) {
  const e = new WW.GameEngine({ rng: mulberry32(seed) });
  e.setup({ humanSeat: null, roles: ROLES });
  return e;
}
function toDiscussion(e) {
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 8));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(1);
  e.resolveNight();
  e.recordLastWords(8, EMPTY);       // 首夜死者遗言
  return e.beginDiscussion();
}

test('发言从死者下一位开始，顺序发言，未发言不能投票', () => {
  const e = makeEngine();
  const order = toDiscussion(e);     // 死者 seat8，下一位存活者 seat0
  assert.strictEqual(order[0], 0);
  assert.strictEqual(order.length, 8);
  assert.throws(() => e.beginVote(), /发言|阶段/);
  assert.throws(() => e.recordSpeech(order[1], EMPTY), /发言/);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  assert.strictEqual(e.phase, 'voting');
});

test('平票（2:2）无人出局，票型排序正确', () => {
  const e = makeEngine();
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  e.recordVote(0, 1); e.recordVote(1, 0);
  e.recordVote(2, 1); e.recordVote(3, 0);
  order.filter(s => s >= 4).forEach(s => e.recordVote(s, null));
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, null);
  assert.deepStrictEqual(r.tally.map(t => [t.seat, t.count]), [[0, 2], [1, 2]]);
  assert.deepStrictEqual(r.tally[0].voters, [1, 3]);
  assert.strictEqual(e.players[0].alive, true);
  assert.strictEqual(e.players[1].alive, true);
});

test('全弃票无人出局，进入下一夜不卡死；第二夜死亡无遗言', () => {
  const e = makeEngine();
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  order.forEach(s => e.recordVote(s, null));
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, null);
  assert.strictEqual(e.phase, 'exile');
  e.beginNight();
  assert.strictEqual(e.day, 2);
  [0,1,2].forEach(s => e.recordWolfVote(s, 6));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(7);
  e.resolveNight();
  assert.deepStrictEqual(e.pendingLastWords, []);   // 第二夜死者无遗言
});

test('放逐猎人可开枪；被枪杀者无遗言资格', () => {
  const e = makeEngine();
  // 让猎人 seat5 在白天被投出：
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  order.filter(s => s !== 5).forEach(s => e.recordVote(s, 5));
  e.recordVote(5, 0);
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, 5);
  assert.deepStrictEqual(e.pendingHunterShot, { seat: 5, kind: 'vote' });
  assert.strictEqual(e.getWinner(), null);
  const shot = e.recordHunterShot(1);
  assert.deepStrictEqual(shot.deaths, [{ seat: 1, causes: ['hunter_shot'] }]);
  assert.strictEqual(e.players[1].alive, false);
  assert.strictEqual(e.getWinner(), null);    // 还剩 2 狼
  assert.deepStrictEqual(e.pendingLastWords, [5]);  // 只有被放逐的猎人有遗言
  e.recordLastWords(5, EMPTY);
  assert.deepStrictEqual(e.pendingLastWords, []);
});

test('胜负优先级：狼全灭 > 屠边', () => {
  const e = makeEngine();
  // 白盒构造：所有狼与所有神职死亡，村民全存活 → 狼全灭判好人胜
  e.players.forEach(p => { if (['wolf','seer','witch','hunter'].includes(p.role)) { p.alive = false; p.revealedRole = p.role; } });
  assert.strictEqual(e.getWinner(), 'good');
  // 反向：狼存活 + 神全灭 → 狼胜
  const e2 = makeEngine();
  e2.players.forEach(p => { if (['seer','witch','hunter'].includes(p.role)) { p.alive = false; p.revealedRole = p.role; } });
  assert.strictEqual(e2.getWinner(), 'wolves');
});

test('猎人枪杀最后一狼立即判好人胜', () => {
  const e = makeEngine();
  // 白盒：猎人 seat5 已死待开枪；存活 = 狼 seat0、预言家3、女巫4、村民6/7/8
  e.players.forEach(p => { p.alive = false; p.revealedRole = p.role; });
  [0,3,4,6,7,8].forEach(s => { e.players[s].alive = true; e.players[s].revealedRole = null; });
  e.pendingHunterShot = { seat: 5, kind: 'vote' };
  assert.strictEqual(e.getWinner(), null);   // 待开枪期间不判胜
  e.recordHunterShot(0);
  assert.strictEqual(e.getWinner(), 'good'); // 最后一狼死亡
});

test('recordHunterShot 非法目标不破坏待开枪状态', () => {
  const e = makeEngine();
  e.players.forEach(p => { p.alive = false; p.revealedRole = p.role; });
  [0,3,4,6,7,8].forEach(s => { e.players[s].alive = true; e.players[s].revealedRole = null; });
  e.pendingHunterShot = { seat: 5, kind: 'vote' };
  assert.throws(() => e.recordHunterShot(99), /目标无效/);
  assert.deepStrictEqual(e.pendingHunterShot, { seat: 5, kind: 'vote' });
  const shot = e.recordHunterShot(0);
  assert.deepStrictEqual(shot.deaths, [{ seat: 0, causes: ['hunter_shot'] }]);
});

test('枪杀最后一狼与屠神同时达成：判好人胜', () => {
  const e = makeEngine();
  // 存活：狼0、村民6；已死：狼1/2、预言家3、女巫4、猎人5（最后一神）、村民7/8
  e.players.forEach(p => { p.alive = false; p.revealedRole = p.role; });
  [0, 6].forEach(s => { e.players[s].alive = true; e.players[s].revealedRole = null; });
  e.pendingHunterShot = { seat: 5, kind: 'vote' };
  assert.strictEqual(e.getWinner(), null);
  e.recordHunterShot(0);
  assert.strictEqual(e.getWinner(), 'good');
});

test('结构化发言完整进入公开记忆', () => {
  const e = makeEngine();
  const order = toDiscussion(e);
  const intent = {
    claim: { role: 'seer', checkTarget: 0, checkResult: 'wolf' },
    accusation: { target: 1, strength: 'strong' },
    stance: { target: 3, kind: 'support' },
    note: '我验了他',
    text: '我验了他',
  };
  e.recordSpeech(order[0], intent);
  const last = e.memory.speeches[e.memory.speeches.length - 1];
  assert.strictEqual(last.seat, order[0]);
  assert.strictEqual(last.kind, 'speech');
  assert.deepStrictEqual(last.claim, { role: 'seer', checkTarget: 0, checkResult: 'wolf' });
  assert.deepStrictEqual(last.accusation, { target: 1, strength: 'strong' });
  assert.deepStrictEqual(last.stance, { target: 3, kind: 'support' });
  assert.strictEqual(last.note, '我验了他');
});
