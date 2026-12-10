(function (root) {
  const WW = (root.WW = root.WW || {});
  const UI = (WW.UI = WW.UI || {});

  let handlers = {};
  let lastView = null;

  const el = (id) => document.getElementById(id);

  UI.sound = (function () {
    let ctx = null;
    let droneOsc = null;
    let droneGain = null;
    const api = {
      muted: false,
      init() {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) ctx = new AC();
        }
        if (ctx && ctx.state === 'suspended') ctx.resume();
      },
      toggle() {
        api.muted = !api.muted;
        const btn = el('btn-sound');
        if (btn) btn.textContent = api.muted ? '静音' : '音效';
        if (api.muted) stopDrone();
      },
      play(name) {
        if (!ctx || api.muted) return;
        try {
          if (name === 'click') tone(620, 0.06, 'triangle', 0.025);
          else if (name === 'flip') {
            tone(440, 0.09, 'sine', 0.04);
            tone(660, 0.12, 'sine', 0.035, 0.07);
          } else if (name === 'vote') tone(880, 0.05, 'triangle', 0.02);
          else if (name === 'death') {
            tone(70, 0.5, 'sine', 0.09);
            tone(120, 0.25, 'triangle', 0.03, 0.02);
          } else if (name === 'shot') shot();
          else if (name === 'dawn') {
            stopDrone();
            tone(523, 0.18, 'sine', 0.035);
            tone(659, 0.22, 'sine', 0.03, 0.16);
          } else if (name === 'night') startDrone();
          else if (name === 'win') arp([523, 659, 784, 1047], 0.16);
          else if (name === 'lose') arp([392, 330, 262, 196], 0.2);
        } catch (err) {
          /* 音频失败不影响游戏 */
        }
      },
    };

    function tone(freq, dur, type, gain, delay = 0) {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    function arp(notes, step) {
      notes.forEach((f, i) => tone(f, step * 1.6, 'sine', 0.04, i * step));
    }

    function shot() {
      const t = ctx.currentTime;
      const len = 0.25;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      filter.frequency.exponentialRampToValueAtTime(300, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start(t);
      tone(90, 0.3, 'sine', 0.1, 0.01);
    }

    function startDrone() {
      if (droneOsc || !ctx) return;
      const t = ctx.currentTime;
      droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.0001, t);
      droneGain.gain.linearRampToValueAtTime(0.018, t + 1.2);
      droneGain.connect(ctx.destination);
      droneOsc = [55, 82.5].map((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.connect(droneGain);
        osc.start(t);
        return osc;
      });
    }

    function stopDrone() {
      if (!droneOsc || !ctx) return;
      try {
        const t = ctx.currentTime;
        droneGain.gain.cancelScheduledValues(t);
        droneGain.gain.setValueAtTime(droneGain.gain.value || 0.0001, t);
        droneGain.gain.linearRampToValueAtTime(0.0001, t + 0.8);
        droneOsc.forEach((o) => o.stop(t + 0.9));
      } catch (err) {
        /* ignore */
      }
      droneOsc = null;
      droneGain = null;
    }

    return api;
  })();

  UI.init = function (h) {
    handlers = h || {};
    makeStars();
    fillHowTo();
    el('btn-start').addEventListener('click', () => {
      UI.sound.init();
      if (handlers.onStart) handlers.onStart();
    });
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) UI.sound.play('click');
    });
    el('btn-sound').addEventListener('click', () => UI.sound.toggle());
    el('btn-speed').addEventListener('click', () => {
      if (handlers.onSpeedToggle) handlers.onSpeedToggle();
    });
    el('btn-skip').addEventListener('click', () => {
      if (handlers.onSkip) handlers.onSkip();
    });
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
    document.body.classList.toggle('is-night', isNight);
    document.body.classList.toggle('is-day', !isNight);
  };

  UI.setStageText = function (text) {
    const stage = el('stage-text');
    if (stage) stage.textContent = text;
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
    if (UI._fastForward) return Promise.resolve();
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
    el('btn-identity').classList.add('hidden');
    if (ring) ring.classList.add('spectating');
  };

  /* ================= 节奏与选人工具（Task 12） ================= */

  UI._speed = 1;
  UI._fastForward = false;
  UI.setSpeed = function (n) {
    UI._speed = Math.max(0.5, n);
  };

  function prefersReduced() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  UI.delay = function (ms) {
    const scaled = prefersReduced() ? Math.min(ms, 120) : Math.round(ms / UI._speed);
    return new Promise((resolve) => setTimeout(resolve, scaled));
  };

  function overlayWait(ms) {
    if (UI._fastForward) return Promise.resolve();
    const scaled = prefersReduced() ? Math.min(ms, 260) : Math.max(200, Math.round(ms / UI._speed));
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        el('overlay').removeEventListener('click', finish);
        closeOverlay();
        resolve();
      };
      const timer = setTimeout(finish, scaled);
      el('overlay').addEventListener('click', finish);
    });
  }

  function clearInteractiveSeats() {
    document.querySelectorAll('#seat-ring .seat').forEach((s) => {
      s.classList.remove('targetable', 'picked', 'suggested');
      s.onclick = null;
    });
  }

  function markTargets(seats, onPick) {
    seats.forEach((seat) => {
      const seatEl = UI._seatEl(seat);
      if (!seatEl) return;
      seatEl.classList.add('targetable');
      seatEl.onclick = () => onPick(seat);
    });
  }

  function highlightPick(seats, picked) {
    seats.forEach((s) => {
      const seatEl = UI._seatEl(s);
      if (seatEl) seatEl.classList.toggle('picked', s === picked);
    });
  }

  /* ================= 夜晚与黎明过场（Task 12） ================= */

  UI.playNightTransition = function (day) {
    if (UI._fastForward) return Promise.resolve();
    openOverlay(`
      <div class="night-veil">
        <div class="veil-rune">☾</div>
        <div class="veil-title">第 ${day} 夜</div>
        <div class="veil-sub">天黑请闭眼 · 村庄熄灭了最后一盏灯</div>
      </div>`);
    UI.sound.play('night');
    return overlayWait(1300);
  };

  UI.playDawnTransition = function (deaths, view) {
    if (UI._fastForward) return Promise.resolve();
    const cards = (deaths || [])
      .map((d) => {
        const p = view.players[d.seat];
        const role = p.revealedRole ? ROLE(p.revealedRole) : null;
        return `<div class="death-card">
          <div class="death-avatar">${p.name.slice(0, 1)}</div>
          <div class="death-name">${d.seat + 1}号 · ${p.name}</div>
          ${role ? `<div class="role-badge camp-${role.camp}">${role.name}</div>` : ''}
        </div>`;
      })
      .join('');
    const body =
      deaths && deaths.length
        ? `<div class="dawn-deaths">${cards}</div><div class="dawn-hint">点击任意处继续</div>`
        : `<div class="dawn-peace">昨夜的村庄异常平静。</div><div class="dawn-hint">点击任意处继续</div>`;
    openOverlay(`
      <div class="dawn-veil">
        <div class="veil-title">第 ${view.day} 天</div>
        <div class="veil-sub">天亮了</div>
        ${body}
      </div>`);
    UI.sound.play('dawn');
    return overlayWait(deaths && deaths.length ? 2400 : 1600);
  };

  /* ================= 狼人行动面板（Task 12） ================= */

  function suggestHint(view, seats) {
    const alive = (seats || []).filter((s) => view.players[s] && view.players[s].alive);
    if (!alive.length) return '点击一名头像选择今夜的目标。';
    return `同伴的意向：${alive.map((s) => `${s + 1}号 ${view.players[s].name}`).join('、')}。点击头像选择你的猎杀目标。`;
  }

  UI.askWolfKill = function (view, suggestedSeats = []) {
    const selfSeat = view.self.seat;
    const mates = new Set(view.self.teammates || []);
    const allowed = view.players
      .filter((p) => p.alive && p.seat !== selfSeat && !mates.has(p.seat))
      .map((p) => p.seat);
    let picked = null;
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">狼人行动</div>
        <p class="action-hint">${suggestHint(view, suggestedSeats)}</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-wolf-confirm" disabled>选择目标</button>
          <button class="btn" id="btn-wolf-none">空刀</button>
        </div>
      </div>`;
    suggestedSeats
      .filter((s) => allowed.includes(s))
      .forEach((s) => {
        const seatEl = UI._seatEl(s);
        if (seatEl) seatEl.classList.add('suggested');
      });
    markTargets(allowed, (seat) => {
      picked = seat;
      highlightPick(allowed, seat);
      const btn = el('btn-wolf-confirm');
      btn.disabled = false;
      btn.textContent = `猎杀 ${seat + 1} 号 ${view.players[seat].name}`;
      UI.sound.play('click');
    });
    return new Promise((resolve) => {
      const finish = (target) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(target);
      };
      el('btn-wolf-confirm').addEventListener('click', () => {
        if (picked !== null) finish(picked);
      });
      el('btn-wolf-none').addEventListener('click', () => finish(null));
    });
  };

  /* ================= 女巫行动面板（Task 12） ================= */

  function askPoisonTarget(view) {
    const allowed = view.players.filter((p) => p.alive).map((p) => p.seat);
    let picked = null;
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">选择毒杀目标</div>
        <p class="action-hint">点击一名玩家，确认后毒药立即生效。</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-poison-confirm" disabled>选择目标</button>
          <button class="btn" id="btn-poison-cancel">取消</button>
        </div>
      </div>`;
    markTargets(allowed, (seat) => {
      picked = seat;
      highlightPick(allowed, seat);
      const btn = el('btn-poison-confirm');
      btn.disabled = false;
      btn.textContent = `毒杀 ${seat + 1} 号 ${view.players[seat].name}`;
      UI.sound.play('click');
    });
    return new Promise((resolve) => {
      const finish = (t) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(t);
      };
      el('btn-poison-confirm').addEventListener('click', () => {
        if (picked !== null) finish(picked);
      });
      el('btn-poison-cancel').addEventListener('click', () => finish(null));
    });
  }

  UI.askWitchAction = function (view) {
    const witch = view.self.witch;
    const victim = witch ? witch.seenVictim : null;
    const victimText =
      victim != null
        ? `今夜被袭击的是 <b>${victim + 1} 号 ${view.players[victim].name}</b>。`
        : '今夜无人被袭击。';
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">女巫行动</div>
        <p class="action-hint">${victimText}解药：${witch && witch.antidoteLeft ? '可用' : '已用完'} · 毒药：${witch && witch.poisonLeft ? '可用' : '已用完'}</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-witch-save" ${!witch || !witch.antidoteLeft || victim == null ? 'disabled' : ''}>使用解药</button>
          <button class="btn" id="btn-witch-poison" ${!witch || !witch.poisonLeft ? 'disabled' : ''}>使用毒药</button>
          <button class="btn" id="btn-witch-none">不使用</button>
        </div>
      </div>`;
    return new Promise((resolve) => {
      const finish = (payload) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(payload);
      };
      el('btn-witch-save').addEventListener('click', () => finish({ action: 'save', poisonTarget: null }));
      el('btn-witch-none').addEventListener('click', () => finish({ action: 'none', poisonTarget: null }));
      el('btn-witch-poison').addEventListener('click', () => {
        askPoisonTarget(view).then((target) => {
          if (target === null) finish({ action: 'none', poisonTarget: null });
          else finish({ action: 'poison', poisonTarget: target });
        });
      });
    });
  };

  /* ================= 预言家行动面板（Task 12） ================= */

  UI.askSeerCheck = function (view) {
    const selfSeat = view.self.seat;
    const checked = new Set((view.self.seerChecks || []).map((c) => c.target));
    const allowed = view.players
      .filter((p) => p.alive && p.seat !== selfSeat && !checked.has(p.seat))
      .map((p) => p.seat);
    let picked = null;
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">预言家查验</div>
        <p class="action-hint">选择一名玩家查验身份。已查验过的玩家不会再次出现。</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-seer-confirm" disabled>选择目标</button>
          <button class="btn" id="btn-seer-skip">今夜不查验</button>
        </div>
      </div>`;
    markTargets(allowed, (seat) => {
      picked = seat;
      highlightPick(allowed, seat);
      const btn = el('btn-seer-confirm');
      btn.disabled = false;
      btn.textContent = `查验 ${seat + 1} 号 ${view.players[seat].name}`;
      UI.sound.play('click');
    });
    return new Promise((resolve) => {
      const finish = (t) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(t);
      };
      el('btn-seer-confirm').addEventListener('click', () => {
        if (picked !== null) finish(picked);
      });
      el('btn-seer-skip').addEventListener('click', () => finish(null));
    });
  };

  UI.showSeerResult = function (targetSeat, isWolf) {
    const name = lastView && lastView.players[targetSeat] ? lastView.players[targetSeat].name : '';
    openOverlay(`
      <div class="seer-result ${isWolf ? 'is-wolf' : 'is-good'}">
        <div class="role-kicker">查验结果 · 仅你可见</div>
        <div class="seer-target">${targetSeat + 1}号 · ${name}</div>
        <div class="seer-verdict">${isWolf ? '狼人' : '好人'}</div>
        <p class="seer-note">记住这个信息，明天它会成为你的武器。</p>
        <button class="btn btn-gold" id="btn-seer-result-close">记下了</button>
      </div>`);
    UI.sound.play('flip');
    return new Promise((resolve) => {
      el('overlay-card')
        .querySelector('#btn-seer-result-close')
        .addEventListener('click', () => {
          closeOverlay();
          resolve();
        });
    });
  };

  /* ================= 发言气泡与结构化面板（Task 13） ================= */

  UI.highlightSpeaker = function (seat) {
    document.querySelectorAll('#seat-ring .seat.speaking').forEach((s) => s.classList.remove('speaking'));
    const seatEl = UI._seatEl(seat);
    if (!seatEl) return;
    seatEl.classList.add('speaking');
    const bubble = seatEl.querySelector('.bubble');
    if (bubble) {
      bubble.classList.remove('above', 'below', 'hidden', 'visible');
      bubble.classList.add(seatEl.classList.contains('top') ? 'below' : 'above');
    }
  };

  UI.clearSpeaker = function () {
    document.querySelectorAll('#seat-ring .seat.speaking').forEach((s) => s.classList.remove('speaking'));
  };

  UI.showSpeech = function (seat, text, summary) {
    if (UI._fastForward) return Promise.resolve();
    return new Promise((resolve) => {
      const seatEl = UI._seatEl(seat);
      if (!seatEl) {
        resolve();
        return;
      }
      UI.highlightSpeaker(seat);
      const bubble = seatEl.querySelector('.bubble');
      bubble.innerHTML = '<span class="bubble-text"></span><span class="bubble-chips"></span>';
      bubble.classList.remove('hidden');
      requestAnimationFrame(() => bubble.classList.add('visible'));
      const textEl = bubble.querySelector('.bubble-text');
      const chipsEl = bubble.querySelector('.bubble-chips');
      const chars = Array.from(text || '');
      const reduced = prefersReduced();
      const perChar = reduced ? 0 : Math.max(10, Math.round(38 / UI._speed));
      let i = 0;
      const timer = setInterval(() => {
        i += reduced ? chars.length : 1;
        textEl.textContent = chars.slice(0, Math.min(i, chars.length)).join('');
        if (i >= chars.length) {
          clearInterval(timer);
          if (chipsEl && summary) chipsEl.innerHTML = chipsHtml(summary);
          const hold = reduced ? 120 : Math.max(200, Math.round(900 / UI._speed));
          setTimeout(() => {
            bubble.classList.remove('visible');
            setTimeout(() => {
              bubble.classList.add('hidden');
              bubble.innerHTML = '';
            }, 260);
            UI.clearSpeaker();
            resolve();
          }, hold);
        }
      }, perChar || 16);
    });
  };

  function privateHint(view) {
    const self = view.self;
    if (self.role === 'seer' && self.seerChecks.length) {
      const list = self.seerChecks.map((c) => `${c.target + 1}号${c.isWolf ? '狼' : '好'}`).join('、');
      return `你的验人：${list}`;
    }
    if (self.role === 'wolf') {
      const names = self.teammates.map((s) => `${s + 1}号${view.players[s].name}`).join('、');
      return `你的狼队友：${names || '无'}`;
    }
    if (self.role === 'witch' && self.witch) {
      return `解药：${self.witch.antidoteLeft ? '可用' : '已用完'} · 毒药：${self.witch.poisonLeft ? '可用' : '已用完'}`;
    }
    return '';
  }

  function optionsHtml(list, valueKey, labelFn) {
    return list
      .map((item) => `<option value="${valueKey(item)}">${labelFn(item)}</option>`)
      .join('');
  }

  function askSpeechInternal(view, { title = '发言', passLabel = '过' } = {}) {
    const selfSeat = view.self.seat;
    const others = view.players.filter((p) => p.seat !== selfSeat && p.alive);
    const panel = el('action-panel');
    const hint = privateHint(view);
    panel.innerHTML = `
      <div class="speech-panel panel">
        <div class="action-title">${title}</div>
        ${hint ? `<p class="speech-private">${hint}</p>` : ''}
        <div class="speech-grid">
          <label class="speech-field">声明身份
            <select id="sel-claim">
              <option value="">不声明</option>
              <option value="seer">预言家</option>
              <option value="witch">女巫</option>
              <option value="hunter">猎人</option>
              <option value="villager">村民</option>
            </select>
          </label>
          <div class="speech-field claim-extra hidden" id="claim-extra">查验结果
            <div class="inline-pair">
              <select id="sel-claim-target">
                ${optionsHtml(
                  view.players,
                  (p) => String(p.seat),
                  (p) => `${p.seat + 1}号 ${p.name}${p.alive ? '' : '（已出局）'}`
                )}
              </select>
              <select id="sel-claim-result">
                <option value="wolf">狼人</option>
                <option value="good">好人</option>
              </select>
            </div>
          </div>
          <div class="speech-field">态度
            <div class="inline-pair">
              <select id="sel-attitude">
                <option value="">不表态</option>
                <option value="strong">强烈怀疑</option>
                <option value="weak">有点怀疑</option>
                <option value="support">支持站边</option>
                <option value="oppose">反对</option>
              </select>
              <select id="sel-attitude-target">
                <option value="">选择对象</option>
                ${optionsHtml(
                  others,
                  (p) => String(p.seat),
                  (p) => `${p.seat + 1}号 ${p.name}`
                )}
              </select>
            </div>
          </div>
        </div>
        <div class="speech-field">补充一句话
          <input id="input-speech-note" maxlength="50" placeholder="补一句你想说的话（可选，AI 可能会引用）">
        </div>
        <div class="speech-error" id="speech-error"></div>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-speech-submit">发言</button>
          <button class="btn" id="btn-speech-pass">${passLabel}</button>
        </div>
      </div>`;
    UI.highlightSpeaker(selfSeat);

    const claimSel = el('sel-claim');
    claimSel.addEventListener('change', () => {
      el('claim-extra').classList.toggle('hidden', claimSel.value !== 'seer');
    });

    return new Promise((resolve) => {
      const finish = (intent) => {
        panel.innerHTML = '';
        UI.clearSpeaker();
        resolve(intent);
      };
      const empty = { claim: null, accusation: null, stance: null, note: '', text: '' };
      el('btn-speech-pass').addEventListener('click', () => finish({ ...empty }));

      el('btn-speech-submit').addEventListener('click', () => {
        const err = el('speech-error');
        err.textContent = '';
        const intent = { claim: null, accusation: null, stance: null, note: '', text: '' };
        const claimRole = claimSel.value;
        if (claimRole) {
          if (claimRole === 'seer') {
            intent.claim = {
              role: 'seer',
              checkTarget: Number(el('sel-claim-target').value),
              checkResult: el('sel-claim-result').value,
            };
          } else {
            intent.claim = { role: claimRole, checkTarget: null, checkResult: null };
          }
        }
        const attitude = el('sel-attitude').value;
        if (attitude) {
          const targetVal = el('sel-attitude-target').value;
          if (targetVal === '') {
            err.textContent = '选择态度时需要先指定一名玩家。';
            return;
          }
          const target = Number(targetVal);
          if (attitude === 'strong' || attitude === 'weak') {
            intent.accusation = { target, strength: attitude };
          } else {
            intent.stance = { target, kind: attitude };
          }
        }
        intent.note = el('input-speech-note').value.trim().slice(0, 50);
        intent.text = intent.note;
        finish(intent);
      });
    });
  }

  UI.askSpeech = (view) => askSpeechInternal(view, {});
  UI.askLastWords = (view) => askSpeechInternal(view, { title: '遗言', passLabel: '不说了' });

  UI.describeIntent = function (intent, view) {
    if (!intent) return '（过）';
    const parts = [];
    if (intent.claim) {
      if (intent.claim.role === 'seer') {
        const name = (view.players[intent.claim.checkTarget] || {}).name || '';
        parts.push(
          `我是预言家，${intent.claim.checkTarget + 1}号 ${name} 是${intent.claim.checkResult === 'wolf' ? '狼人' : '好人'}`
        );
      } else {
        parts.push(`我是${ROLE(intent.claim.role).name}`);
      }
    }
    if (intent.accusation) {
      const name = (view.players[intent.accusation.target] || {}).name || '';
      parts.push(
        `${intent.accusation.strength === 'strong' ? '我强烈怀疑' : '我怀疑'} ${intent.accusation.target + 1}号 ${name}`
      );
    }
    if (intent.stance) {
      const name = (view.players[intent.stance.target] || {}).name || '';
      parts.push(
        `${intent.stance.kind === 'support' ? '我支持' : '我反对'} ${intent.stance.target + 1}号 ${name}`
      );
    }
    if (intent.note) parts.push(intent.note);
    return parts.length ? `${parts.join('，')}。` : '（过）';
  };

  /* ================= 投票与结算（Task 14） ================= */

  UI.askVote = function (view) {
    const selfSeat = view.self.seat;
    const allowed = view.players.filter((p) => p.alive && p.seat !== selfSeat).map((p) => p.seat);
    let picked = null;
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">投票放逐</div>
        <p class="action-hint">选择你要放逐的玩家，或选择弃票。平票时无人出局。</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-vote-confirm" disabled>选择目标</button>
          <button class="btn" id="btn-vote-abstain">弃票</button>
        </div>
      </div>`;
    markTargets(allowed, (seat) => {
      picked = seat;
      highlightPick(allowed, seat);
      const btn = el('btn-vote-confirm');
      btn.disabled = false;
      btn.textContent = `投给 ${seat + 1} 号 ${view.players[seat].name}`;
      UI.sound.play('click');
    });
    return new Promise((resolve) => {
      const finish = (t) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(t);
      };
      el('btn-vote-confirm').addEventListener('click', () => {
        if (picked !== null) finish(picked);
      });
      el('btn-vote-abstain').addEventListener('click', () => finish(null));
    });
  };

  function addVoteFlake(seat, from) {
    const seatEl = UI._seatEl(seat);
    if (!seatEl) return;
    const flake = document.createElement('span');
    flake.className = 'vote-flake';
    flake.textContent = `${from + 1}号`;
    seatEl.appendChild(flake);
    setTimeout(() => flake.remove(), 1200);
  }

  UI.showVoteRound = function (votes) {
    if (UI._fastForward) return Promise.resolve();
    openOverlay(`
      <div class="vote-board">
        <div class="action-title">投票进行中</div>
        <div class="vote-lines" id="vote-lines"></div>
        <div class="dawn-hint">点击任意处跳过</div>
      </div>`);
    const names = (lastView && lastView.players) || [];
    const lines = el('overlay-card').querySelector('#vote-lines');
    return new Promise((resolve) => {
      let i = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        el('overlay').removeEventListener('click', finish);
        closeOverlay();
        resolve();
      };
      const next = () => {
        if (done) return;
        if (i >= votes.length) {
          setTimeout(finish, 500);
          return;
        }
        const v = votes[i++];
        const fromName = (names[v.from] || {}).name || '';
        const toName = v.to == null ? '' : (names[v.to] || {}).name || '';
        const line = document.createElement('div');
        line.className = 'vote-line';
        line.innerHTML = `<span class="vote-from">${v.from + 1}号 ${fromName}</span><span class="vote-arrow">→</span>${
          v.to == null
            ? '<span class="vote-abstain">弃票</span>'
            : `<span class="vote-to">${v.to + 1}号 ${toName}</span>`
        }`;
        lines.appendChild(line);
        if (v.to != null) addVoteFlake(v.to, v.from);
        UI.sound.play('vote');
        setTimeout(next, Math.max(80, Math.round(250 / UI._speed)));
      };
      el('overlay').addEventListener('click', finish);
      setTimeout(next, 250);
    });
  };

  UI.showVoteResult = function (tally, exiledSeat) {
    if (UI._fastForward) return Promise.resolve();
    const names = (lastView && lastView.players) || [];
    const lines =
      tally && tally.length
        ? tally
            .map(
              (t) =>
                `<div class="tally-line"><span class="tally-seat">${t.seat + 1}号 ${(names[t.seat] || {}).name || ''}</span><span class="tally-count">${t.count} 票</span><span class="tally-voters">${t.voters.map((v) => v + 1 + '号').join('、')}</span></div>`
            )
            .join('')
        : '<div class="tally-empty">本轮没有有效投票。</div>';
    const verdict =
      exiledSeat == null
        ? '平票或无人投票，本轮无人出局。'
        : `${exiledSeat + 1}号 ${(names[exiledSeat] || {}).name || ''} 被放逐。`;
    openOverlay(`
      <div class="tally-panel">
        <div class="action-title">投票结果</div>
        <div class="tally-lines">${lines}</div>
        <p class="tally-verdict">${verdict}</p>
        <button class="btn btn-gold" id="btn-tally-close">继续</button>
      </div>`);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        closeOverlay();
        resolve();
      };
      const timer = setTimeout(finish, Math.max(900, Math.round(3600 / UI._speed)));
      el('btn-tally-close').addEventListener('click', finish);
    });
  };

  UI.showExile = function (seat, role) {
    if (UI._fastForward) return Promise.resolve();
    const names = (lastView && lastView.players) || [];
    const name = (names[seat] || {}).name || '';
    const roleInfo = ROLE(role);
    const seatEl = UI._seatEl(seat);
    if (seatEl) {
      seatEl.classList.add('dead');
      seatEl.querySelectorAll('.role-badge').forEach((b) => b.remove());
      const badge = document.createElement('div');
      badge.className = `role-badge camp-${roleInfo.camp} revealed`;
      badge.textContent = roleInfo.name;
      seatEl.appendChild(badge);
    }
    openOverlay(`
      <div class="exile-card">
        <div class="role-kicker">放逐</div>
        <div class="exile-name">${seat + 1}号 · ${name}</div>
        <div class="exile-role camp-${roleInfo.camp}">${roleInfo.name}</div>
        <div class="dawn-hint">点击任意处继续</div>
      </div>`);
    UI.sound.play('death');
    return overlayWait(1700);
  };

  UI.askHunterShot = function (view) {
    const selfSeat = view.self.seat;
    const allowed = view.players.filter((p) => p.alive && p.seat !== selfSeat).map((p) => p.seat);
    let picked = null;
    const panel = el('action-panel');
    panel.innerHTML = `
      <div class="action-card panel">
        <div class="action-title">猎人开枪</div>
        <p class="action-hint">你的枪里还有最后一颗子弹。选择一名玩家带走，或选择不开枪。</p>
        <div class="action-buttons">
          <button class="btn btn-gold" id="btn-shot-confirm" disabled>选择目标</button>
          <button class="btn" id="btn-shot-none">不开枪</button>
        </div>
      </div>`;
    markTargets(allowed, (seat) => {
      picked = seat;
      highlightPick(allowed, seat);
      const btn = el('btn-shot-confirm');
      btn.disabled = false;
      btn.textContent = `开枪带走 ${seat + 1} 号 ${view.players[seat].name}`;
      UI.sound.play('click');
    });
    return new Promise((resolve) => {
      const finish = (t) => {
        clearInteractiveSeats();
        panel.innerHTML = '';
        resolve(t);
      };
      el('btn-shot-confirm').addEventListener('click', () => {
        if (picked !== null) finish(picked);
      });
      el('btn-shot-none').addEventListener('click', () => finish(null));
    });
  };

  UI.showHunterShot = function (shooterSeat, targetSeat) {
    if (UI._fastForward) return Promise.resolve();
    const names = (lastView && lastView.players) || [];
    if (targetSeat == null) {
      openOverlay(`
        <div class="shot-card">
          <div class="shot-title">枪声未响</div>
          <div class="veil-sub">猎人放下了枪。</div>
        </div>`);
      return overlayWait(1400);
    }
    const seatEl = UI._seatEl(targetSeat);
    if (seatEl) {
      seatEl.classList.add('dead', 'shot-hit');
      setTimeout(() => seatEl.classList.remove('shot-hit'), 900);
    }
    openOverlay(`
      <div class="shot-card">
        <div class="shot-bang">砰！</div>
        <div class="veil-sub">${targetSeat + 1}号 ${(names[targetSeat] || {}).name || ''} 被猎人带走。</div>
      </div>`);
    el('overlay').classList.add('shot-flash');
    setTimeout(() => el('overlay').classList.remove('shot-flash'), 700);
    UI.sound.play('shot');
    return overlayWait(1700);
  };

  UI.showPlayerDeath = function (seat) {
    openOverlay(`
      <div class="player-death">
        <div class="role-kicker">你已出局</div>
        <div class="pd-title">尘归尘，土归土</div>
        <p class="pd-text">你的身份已经揭晓。接下来，你将以旁观者的身份见证这局游戏的结局。</p>
        <button class="btn btn-gold" id="btn-spectate">进入观战</button>
      </div>`);
    return new Promise((resolve) => {
      el('btn-spectate').addEventListener('click', () => {
        closeOverlay();
        resolve();
      });
    });
  };

  UI.showGameOver = function ({ winner, reason, players }) {
    const title = winner === 'good' ? '晨光驱散了狼影' : '血月高悬，村庄陷落';
    const roles = (players || [])
      .map((p) => {
        const role = ROLE(p.role);
        return `<div class="role-tile ${p.alive ? '' : 'dead'} camp-${role.camp}">
        <div class="tile-avatar">${(p.name || '?').slice(0, 1)}</div>
        <div class="tile-name">${p.seat + 1}号 · ${p.name}</div>
        <div class="role-badge camp-${role.camp}">${role.name}</div>
      </div>`;
      })
      .join('');
    UI.showScreen('gameover');
    el('topbar').classList.add('hidden');
    const screen = el('gameover-screen');
    screen.innerHTML = `
      <div class="gameover-inner ${winner === 'good' ? 'win-good' : 'win-wolves'}">
        <h1 class="gameover-title">${title}</h1>
        <p class="gameover-reason">${reason || ''}</p>
        <div class="role-grid">${roles}</div>
        <button class="btn btn-gold btn-large" id="btn-restart">再来一局</button>
      </div>`;
    el('btn-restart').addEventListener('click', () => location.reload());
    UI.sound.play(winner === 'good' ? 'win' : 'lose');
    return Promise.resolve();
  };

  UI._setLastView = (v) => { lastView = v; };
  UI._getLastView = () => lastView;
})(typeof window !== 'undefined' ? window : globalThis);
