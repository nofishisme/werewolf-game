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
    el('btn-log').addEventListener('click', () => el('scroll-panel').classList.toggle('hidden'));
    el('btn-identity').addEventListener('click', () => openIdentityCard());
    el('overlay').addEventListener('click', (e) => {
      if (e.target === el('overlay') && el('overlay-card').dataset.closable === '1') {
        closeOverlay();
      }
    });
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

  /* ================= 座位环 ================= */

  let humanSeat = 0;
  let lastLogDay = -1;

  const ROLE = (r) => WW.DATA.ROLES[r] || { name: r, camp: 'good', desc: '' };

  function seatPosition(slot) {
    const angle = ((90 + slot * 40) * Math.PI) / 180;
    return { left: 50 + 40 * Math.cos(angle), top: 50 + 40 * Math.sin(angle) };
  }

  UI._seatEl = (seat) => el('seat-ring').querySelector(`.seat[data-seat="${seat}"]`);

  UI.renderTable = function (view) {
    if (!view) return;
    lastView = view;
    if (view.self && view.self.seat != null) humanSeat = view.self.seat;
    const ring = el('seat-ring');
    ring.innerHTML = '';
    const teammates = new Set((view.self && view.self.teammates) || []);
    view.players.forEach((p) => {
      const slot = (p.seat - humanSeat + 9) % 9;
      const pos = seatPosition(slot);
      const seatEl = document.createElement('div');
      seatEl.className = 'seat';
      seatEl.dataset.seat = String(p.seat);
      seatEl.style.left = `${pos.left.toFixed(2)}%`;
      seatEl.style.top = `${pos.top.toFixed(2)}%`;
      if (slot === 0) seatEl.classList.add('bottom');
      else if (slot >= 3 && slot <= 6) seatEl.classList.add('top');
      else seatEl.classList.add('side');
      if (p.seat === humanSeat) seatEl.classList.add('human');
      if (!p.alive) seatEl.classList.add('dead');
      if (teammates.has(p.seat)) seatEl.classList.add('teammate');

      const revealed = p.revealedRole ? ROLE(p.revealedRole) : null;
      seatEl.innerHTML = `
        <div class="avatar">${p.name.slice(0, 1)}</div>
        <div class="nameplate">${p.seat + 1}号 · ${p.name}${p.seat === humanSeat ? ' · 你' : ''}</div>
        ${revealed ? `<div class="role-badge camp-${revealed.camp}">${revealed.name}</div>` : ''}
        <div class="bubble hidden"></div>`;
      ring.appendChild(seatEl);
    });
  };

  UI._setHumanSeat = (seat) => { humanSeat = seat; };

  /* ================= 覆盖层工具 ================= */

  function openOverlay(html, { closable = false } = {}) {
    const card = el('overlay-card');
    card.innerHTML = html;
    card.dataset.closable = closable ? '1' : '0';
    el('overlay').classList.remove('hidden');
  }

  function closeOverlay() {
    el('overlay').classList.add('hidden');
    el('overlay-card').innerHTML = '';
    el('overlay-card').dataset.closable = '0';
  }

  /* ================= 身份翻牌 ================= */

  UI.showRoleReveal = function (view) {
    lastView = view;
    humanSeat = view.self.seat;
    const role = ROLE(view.self.role);
    const teammateNames = (view.self.teammates || [])
      .map((s) => `${s + 1}号 ${view.players[s].name}`)
      .join('、');
    openOverlay(`
      <div class="flip-card">
        <div class="flip-inner">
          <div class="flip-face flip-back">
            <div class="rune">☾</div>
            <div class="flip-hint">命运的牌背</div>
          </div>
          <div class="flip-face flip-front role-card camp-${role.camp}">
            <div class="role-kicker">你的身份</div>
            <div class="role-name">${role.name}</div>
            <div class="role-camp">${role.camp === 'wolf' ? '狼人阵营' : '好人阵营'}</div>
            <p class="role-desc">${role.desc}</p>
            ${teammateNames ? `<p class="role-teammates">同伴：${teammateNames}</p>` : ''}
            <button class="btn btn-gold" id="btn-reveal-continue">进入黑夜</button>
          </div>
        </div>
      </div>`);
    UI.sound.play('flip');
    requestAnimationFrame(() => {
      const card = el('overlay-card').querySelector('.flip-card');
      if (card) card.classList.add('flipped');
    });
    return new Promise((resolve) => {
      el('overlay-card')
        .querySelector('#btn-reveal-continue')
        .addEventListener('click', () => {
          closeOverlay();
          resolve();
        });
    });
  };

  /* ================= 身份卡 ================= */

  function privateInfoHtml(view) {
    const self = view.self;
    if (!self) return '';
    if (self.role === 'wolf') {
      const names = self.teammates.map((s) => `${s + 1}号 ${view.players[s].name}`).join('、');
      return `<p class="private-line"><b>狼队友</b>：${names || '无'}</p>`;
    }
    if (self.role === 'seer') {
      const rows = self.seerChecks.length
        ? self.seerChecks
            .map((c) => `<li>第 ${c.day} 夜 · ${c.target + 1}号 ${view.players[c.target].name} → <b class="${c.isWolf ? 'is-wolf' : 'is-good'}">${c.isWolf ? '狼人' : '好人'}</b></li>`)
            .join('')
        : '<li>尚未查验过任何人</li>';
      return `<div class="private-line"><b>验人记录</b></div><ul class="check-list">${rows}</ul>`;
    }
    if (self.role === 'witch') {
      return `<p class="private-line"><b>解药</b>：${self.witch.antidoteLeft ? '可用' : '已用完'}　<b>毒药</b>：${self.witch.poisonLeft ? '可用' : '已用完'}</p>`;
    }
    if (self.role === 'hunter') {
      return `<p class="private-line">被狼人杀害或被放逐时可开枪带走一人；被毒杀时无法开枪。</p>`;
    }
    return '';
  }

  function openIdentityCard() {
    if (!lastView || !lastView.self) return;
    const role = ROLE(lastView.self.role);
    openOverlay(`
      <div class="identity-card camp-${role.camp}">
        <div class="role-kicker">身份卡 · ${lastView.self.seat + 1}号 ${lastView.players[lastView.self.seat].name}</div>
        <div class="role-name">${role.name}</div>
        <div class="role-camp">${role.camp === 'wolf' ? '狼人阵营' : '好人阵营'}</div>
        <p class="role-desc">${role.desc}</p>
        ${privateInfoHtml(lastView)}
        <button class="btn" id="btn-identity-close">收起</button>
      </div>`, { closable: true });
    el('overlay-card')
      .querySelector('#btn-identity-close')
      .addEventListener('click', closeOverlay);
  }

  /* ================= 羊皮卷 ================= */

  function chipsHtml(summary) {
    if (!summary) return '';
    const chips = [];
    if (summary.claim) {
      const r = ROLE(summary.claim.role);
      if (summary.claim.role === 'seer' && summary.claim.checkTarget != null) {
        chips.push(`跳预言家·验${summary.claim.checkTarget + 1}号${summary.claim.checkResult === 'wolf' ? '是狼' : '好人'}`);
      } else {
        chips.push(`跳${r.name}`);
      }
    }
    if (summary.accusation) {
      chips.push(`${summary.accusation.strength === 'strong' ? '强烈怀疑' : '怀疑'}${summary.accusation.target + 1}号`);
    }
    if (summary.stance) {
      chips.push(`${summary.stance.kind === 'support' ? '支持' : '反对'}${summary.stance.target + 1}号`);
    }
    if (summary.note) chips.push(`原话：${summary.note}`);
    return chips.map((c) => `<span class="chip">${c}</span>`).join('');
  }

  const LOG_TAGS = {
    speech: '发言', vote: '投票', death: '死亡', phase: '阶段',
    night: '夜晚', result: '结果', system: '提示', private: '密',
  };

  UI.log = function (entry, kind = 'public') {
    const list = el('log-list');
    const day = entry.day == null ? (lastView ? lastView.day : 0) : entry.day;
    if (day !== lastLogDay) {
      lastLogDay = day;
      const head = document.createElement('div');
      head.className = 'log-day';
      head.textContent = day === 0 ? '序章' : `第 ${day} 轮`;
      list.appendChild(head);
    }
    const div = document.createElement('div');
    div.className = `log-entry${kind === 'private' ? ' private' : ''}`;
    const tag = LOG_TAGS[kind === 'private' ? 'private' : entry.type] || '';
    div.innerHTML = `${tag ? `<span class="log-tag">${tag}</span>` : ''}<span class="log-text">${entry.text || ''}</span>${chipsHtml(entry.summary)}`;
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
  };

  UI.resetLog = function () {
    el('log-list').innerHTML = '';
    lastLogDay = -1;
  };

  /* ================= 事件横幅 ================= */

  UI.showEventBanner = function (text) {
    openOverlay(`<div class="event-banner">${text}</div>`);
    return new Promise((resolve) => {
      setTimeout(() => {
        if (el('overlay-card').querySelector('.event-banner')) closeOverlay();
        resolve();
      }, 1200);
    });
  };

  /* ================= 观战 ================= */

  UI.setSpectator = function (view) {
    lastView = lastView;
    const ring = el('seat-ring');
    (view.players || []).forEach((p) => {
      const seatEl = UI._seatEl(p.seat);
      if (!seatEl) return;
      seatEl.classList.toggle('dead', !p.alive);
      seatEl.querySelectorAll('.role-badge').forEach((b) => b.remove());
      const role = ROLE(p.role);
      const badge = document.createElement('div');
      badge.className = `role-badge camp-${role.camp} revealed`;
      badge.textContent = role.name;
      seatEl.appendChild(badge);
    });
    el('table-center').querySelector('#stage-text').textContent = '你已出局 · 正在观战';
    el('btn-speed').classList.remove('hidden');
    el('btn-skip').classList.remove('hidden');
    if (ring) ring.classList.add('spectating');
  };

  UI._setLastView = (v) => { lastView = v; };
  UI._getLastView = () => lastView;
})(typeof window !== 'undefined' ? window : globalThis);
