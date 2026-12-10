const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('模板库：22 个情境各 ≥6 条且占位符合法', () => {
  const { SPEECH } = WW.DATA;
  const keys = ['idle','accuseStrong','accuseWeak','defend','support','oppose','seerClaimWolf','seerClaimGood','seerCounter','seerDefend','witchClaim','hunterClaim','villagerClaim','pass','votePush','wolfDeflect','quotePlayer','lastWordsGeneric','lastWordsSeer','lastWordsHunter','eventDeath','eventVote'];
  const tokens = ['name','seat','self','quote','role','day','deadSeat','deadName','voteFromSeat','voteFromName','voteToSeat','voteToName'];
  keys.forEach(k => {
    assert.ok(Array.isArray(SPEECH[k]) && SPEECH[k].length >= 6, `模板池过小: ${k}`);
    SPEECH[k].forEach(t => {
      [...t.matchAll(/\{(\w+)\}/g)].forEach(m => {
        assert.ok(tokens.includes(m[1]), `${k} 非法占位符 ${m[1]}`);
      });
    });
  });
  assert.ok(SPEECH.quotePlayer.every(t => t.includes('{quote}')));
  SPEECH.eventDeath.forEach(t => assert.ok(t.includes('{deadName}'), 'eventDeath 必须引用死者'));
  SPEECH.eventVote.forEach(t => assert.ok(t.includes('{voteToName}'), 'eventVote 必须引用票型'));
});

test('预言家验到狼后跳预言家并报查杀', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'seer', personality: 'steady', seerChecks: [{ target: 3, isWolf: true, day: 1 }] },
  });
  const intent = WW.AI.decideSpeech(v, mulberry32(1));
  assert.strictEqual(intent.claim.role, 'seer');
  assert.strictEqual(intent.claim.checkTarget, 3);
  assert.strictEqual(intent.claim.checkResult, 'wolf');
  assert.ok(intent.text.length > 0);
  assert.ok(!intent.text.includes('{'));
});

test('狼人悍跳：不报队友查杀，只发金水或诬陷好人', () => {
  const v = makeView({
    day: 1,
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
  });
  const intent = WW.AI.decideSpeech(v, () => 0.1); // 恒 0.1 必然进入悍跳分支
  assert.ok(intent.claim && intent.claim.role === 'seer', '应触发悍跳');
  if (intent.claim.checkResult === 'wolf') {
    assert.ok(![0, 1, 2].includes(intent.claim.checkTarget), '不能给队友发查杀');
  } else {
    assert.ok([1, 2].includes(intent.claim.checkTarget), '金水只能发给队友');
  }
  assert.ok(intent.text.length > 0 && !intent.text.includes('{'));
});

test('引用玩家原话：quotePlayer 模板包含原话', () => {
  const v = makeView({
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: { speeches: [
      { seat: 8, day: 1, kind: 'speech', claim: null, accusation: null, stance: null, note: '我是猎人，别乱投', text: '我是猎人，别乱投' },
    ], votes: [], deaths: [] },
  });
  const text = WW.AI.renderSpeech(v, { claim: null, accusation: null, stance: null, note: '', text: '' }, () => 0.01);
  assert.ok(text.includes('我是猎人，别乱投'));
});

test('被上一轮指认后，下一轮仍会辩解', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: { speeches: [
      { seat: 8, day: 1, kind: 'speech', claim: null, accusation: { target: 0, strength: 'strong' }, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  const intent = WW.AI.decideSpeech(v, () => 0.5);
  assert.ok(intent.text.includes('P8'), intent.text);
});

test('发言会引用真实死亡与票型事件', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: {
      speeches: [],
      votes: [{ day: 1, votes: [{ from: 1, to: 6 }], tally: [], exiledSeat: null }],
      deaths: [{ seat: 2, day: 1, causes: ['wolf'], role: 'villager' }],
    },
  });
  const text = WW.AI.renderSpeech(
    v,
    { claim: null, accusation: { target: 4, strength: 'strong' }, stance: null, note: '', text: '' },
    () => 0.1
  );
  assert.ok(/P2|3\s*号|P6/.test(text), text);
});
