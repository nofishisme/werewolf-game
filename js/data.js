(function (root) {
  const WW = (root.WW = root.WW || {});

  WW.DATA = {
    ROLES: {
      wolf: { name: '狼人', camp: 'wolf', desc: '每夜与同伴共同袭击一名村民，白天伪装成好人，屠杀神职或村民即可获胜。' },
      seer: { name: '预言家', camp: 'good', desc: '每夜可以查验一名玩家的身份，得知其是好人还是狼人。' },
      witch: { name: '女巫', camp: 'good', desc: '拥有一瓶解药和一瓶毒药，每夜最多使用一瓶；可以救下被袭击者或毒杀一人。' },
      hunter: { name: '猎人', camp: 'good', desc: '被狼人袭击或被投票放逐时，可以开枪带走一名玩家；被毒杀时无法开枪。' },
      villager: { name: '村民', camp: 'good', desc: '没有特殊能力，凭借发言与推理找出隐藏的狼人。' },
    },

    ROLE_SETUP: ['wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager'],

    AI_PROFILES: [
      { name: '墨鸦', personality: 'aggressive' },
      { name: '青灯', personality: 'steady' },
      { name: '霜降', personality: 'suspicious' },
      { name: '白鸢', personality: 'silent' },
      { name: '知秋', personality: 'steady' },
      { name: '夜航', personality: 'aggressive' },
      { name: '铁牛', personality: 'silent' },
      { name: '阿岚', personality: 'suspicious' },
    ],

    PERSONALITIES: {
      aggressive: {
        accuseChance: 0.85, strongBias: 0.75, noise: 18, abstainChance: 0,
        flavors: ['别磨叽，直接投。', '我的耐心有限，这轮就归他。', '这一票我很坚决，错了算我的。', '都别和稀泥，总得有人出局。'],
      },
      steady: {
        accuseChance: 0.5, strongBias: 0.4, noise: 10, abstainChance: 0.05,
        flavors: ['大家再想想。', '先把逻辑盘清楚再说。', '不急，按顺序一个个来。', '我倾向于稳妥一点。'],
      },
      suspicious: {
        accuseChance: 0.65, strongBias: 0.55, noise: 22, abstainChance: 0.02,
        flavors: ['我怎么想都不对劲。', '这里面肯定有问题。', '你越解释，我越怀疑。', '事情没这么简单。'],
      },
      silent: {
        accuseChance: 0.3, strongBias: 0.3, noise: 8, abstainChance: 0.1,
        flavors: ['我就一句话。', '听你们的。', '嗯，我记下了。', '先听着，不急着站。'],
      },
    },

    HUMAN_NAME: '旅人',
  };
})(typeof window !== 'undefined' ? window : globalThis);
