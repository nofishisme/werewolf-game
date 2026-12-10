const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('模板库：20 个情境各 ≥6 条且占位符合法', () => {
  const { SPEECH } = WW.DATA;
  const keys = ['idle','accuseStrong','accuseWeak','defend','support','oppose','seerClaimWolf','seerClaimGood','seerCounter','seerDefend','witchClaim','hunterClaim','villagerClaim','pass','votePush','wolfDeflect','quotePlayer','lastWordsGeneric','lastWordsSeer','lastWordsHunter'];
  keys.forEach(k => {
    assert.ok(Array.isArray(SPEECH[k]) && SPEECH[k].length >= 6, `模板池过小: ${k}`);
    SPEECH[k].forEach(t => {
      [...t.matchAll(/\{(\w+)\}/g)].forEach(m => {
        assert.ok(['name','seat','self','quote','role','day'].includes(m[1]), `${k} 非法占位符 ${m[1]}`);
      });
    });
  });
  assert.ok(SPEECH.quotePlayer.every(t => t.includes('{quote}')));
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
