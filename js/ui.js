(function (root) {
  const WW = (root.WW = root.WW || {});
  const UI = (WW.UI = WW.UI || {});

  let handlers = {};
  let lastView = null;

  const el = (id) => document.getElementById(id);

  UI.sound = {
    muted: false,
    init() {},
    toggle() {
      this.muted = !this.muted;
      const btn = el('btn-sound');
      if (btn) btn.textContent = this.muted ? '静音' : '音效';
      this.play('click');
    },
    play() {},
  };

  UI.init = function (h) {
    handlers = h || {};
    makeStars();
    fillHowTo();
    el('btn-start').addEventListener('click', () => {
      UI.sound.init();
      UI.sound.play('click');
      if (handlers.onStart) handlers.onStart();
    });
    el('btn-sound').addEventListener('click', () => UI.sound.toggle());
  };

  UI.showScreen = function (name) {
    ['menu', 'game', 'gameover'].forEach((n) => {
      const screen = document.getElementById(`${n}-screen`);
      if (screen) screen.classList.toggle('active', n === name);
    });
    el('topbar').classList.toggle('hidden', name !== 'game');
  };

  UI.setPhase = function ({ day, phase, aliveCount }) {
    const isNight = typeof phase === 'string' && phase.indexOf('night') === 0;
    el('phase-day').textContent = isNight ? `第 ${day} 夜` : `第 ${day} 天 · 议事`;
    if (aliveCount != null) el('alive-count').textContent = `存活 ${aliveCount} / 9`;
  };

  function makeStars() {
    const box = el('stars');
    for (let i = 0; i < 80; i++) {
      const s = document.createElement('div');
      s.className = 'star';
      s.style.left = `${(Math.random() * 100).toFixed(2)}%`;
      s.style.top = `${(Math.random() * 100).toFixed(2)}%`;
      s.style.animationDelay = `${(Math.random() * 5).toFixed(2)}s`;
      s.style.opacity = `${(0.2 + Math.random() * 0.7).toFixed(2)}`;
      const size = 1 + Math.random() * 2;
      s.style.width = `${size.toFixed(1)}px`;
      s.style.height = `${size.toFixed(1)}px`;
      box.appendChild(s);
    }
  }

  function fillHowTo() {
    const roles = Object.entries(WW.DATA.ROLES)
      .map(([, r]) => `<li><b>${r.name}</b>：${r.desc}</li>`)
      .join('');
    el('howto-body').innerHTML = `
      <p>9 人局：3 狼人、预言家、女巫、猎人、3 村民。放逐全部狼人好人获胜；神职或村民全灭狼人获胜。</p>
      <ul>${roles}</ul>
      <p>夜晚角色依次行动；白天公布死讯后按顺序发言，再投票放逐，平票则无人出局。</p>
      <p>发言时可声明身份、指认他人、站边并补充一句话——AI 会记住你的每一句话。</p>`;
  }

  // 后续任务使用，先保持引用避免误删
  UI._setLastView = (v) => { lastView = v; };
  UI._getLastView = () => lastView;
})(typeof window !== 'undefined' ? window : globalThis);
