(function () {
  let engine = null;
  let humanSeat = 0;
  let spectatorMode = false;
  let speed = 1;
  let started = false;

  const roleParam = new URLSearchParams(location.search).get('role');
  const debugRole = roleParam && WW.DATA.ROLES[roleParam] ? roleParam : null;

  const nameOf = (seat) => engine.players[seat].name;
  const roleNameOf = (role) => (WW.DATA.ROLES[role] || { name: role }).name;

  function logPublic(type, text, summary) {
    WW.UI.log({ day: engine.day, type, text, summary });
  }

  function logPrivate(text) {
    WW.UI.log({ day: engine.day, type: 'private', text }, 'private');
  }

  function renderSeats() {
    if (!engine) return;
    if (spectatorMode) {
      const sv = engine.getSpectatorView();
      WW.UI.renderTable({
        day: sv.day,
        phase: sv.phase,
        players: sv.players.map((p) => ({
          seat: p.seat,
          name: p.name,
          alive: p.alive,
          revealedRole: p.role,
        })),
        self: { seat: humanSeat, teammates: [] },
      });
    } else {
      WW.UI.renderTable(engine.getViewFor(humanSeat));
    }
  }

  async function startGame() {
    if (started) return;
    started = true;
    engine = new WW.GameEngine();
    engine.setup(debugRole ? { humanRole: debugRole } : {});
    humanSeat = engine.players.find((p) => p.isHuman).seat;
    spectatorMode = false;
    speed = 1;
    WW.UI._fastForward = false;
    WW.UI.setSpeed(1);
    WW.UI.showScreen('game');
    WW.UI.resetLog();
    document.getElementById('btn-speed').textContent = '加速 ×1';
    WW.UI.setPhase({ day: 1, phase: 'night_wolves', aliveCount: engine.getAliveSeats().length });
    renderSeats();
    WW.UI.log({ day: 0, type: 'system', text: '身份已分配。夜幕降临，村庄的命运悬于一线。' });
    await WW.UI.showRoleReveal(engine.getViewFor(humanSeat));
    try {
      await runLoop();
    } catch (err) {
      console.error(err);
      WW.UI.showEventBanner('出现意外错误，请刷新页面重开。');
    }
  }

  async function runLoop() {
    while (!engine.isGameOver()) {
      await runNight();
      if (engine.isGameOver()) break;
      await runDay();
    }
    finishGame();
  }

  async function runNight() {
    const nextDay = engine.day + 1;
    WW.UI.setPhase({ day: nextDay, phase: 'night_wolves', aliveCount: engine.getAliveSeats().length });
    WW.UI.setStageText('夜色笼罩村庄……');
    await WW.UI.playNightTransition(nextDay);
    engine.beginNight();

    // 狼人
    const wolfSuggestions = [];
    for (const w of engine.players.filter((p) => p.alive && p.role === 'wolf')) {
      if (w.isHuman) continue;
      const target = WW.AI.decideWolfKill(engine.getViewFor(w.seat), Math.random);
      if (target !== null) wolfSuggestions.push(target);
      engine.recordWolfVote(w.seat, target);
    }
    const human = engine.players[humanSeat];
    if (human.alive && human.role === 'wolf') {
      const choice = await WW.UI.askWolfKill(
        engine.getViewFor(humanSeat),
        [...new Set(wolfSuggestions)]
      );
      engine.recordWolfVote(humanSeat, choice);
      logPrivate(choice == null ? '你选择了今夜空刀。' : `你选择猎杀 ${choice + 1}号 ${nameOf(choice)}。`);
    }
    engine.resolveWolfKill();

    // 女巫
    const witch = engine.players.find((p) => p.role === 'witch');
    if (witch && witch.alive) {
      let action;
      if (witch.isHuman) {
        action = await WW.UI.askWitchAction(engine.getViewFor(witch.seat));
      } else {
        action = WW.AI.decideWitchAction(engine.getViewFor(witch.seat), Math.random);
      }
      engine.recordWitchAction(action);
      if (witch.isHuman) {
        if (action.action === 'save') logPrivate('你使用了解药，救下了今夜被袭击的人。');
        else if (action.action === 'poison') logPrivate(`你对 ${action.poisonTarget + 1}号 ${nameOf(action.poisonTarget)} 使用了毒药。`);
        else logPrivate('你今夜没有用药。');
      }
    }

    // 预言家
    const seer = engine.players.find((p) => p.role === 'seer');
    if (seer && seer.alive) {
      let target;
      if (seer.isHuman) {
        target = await WW.UI.askSeerCheck(engine.getViewFor(seer.seat));
      } else {
        target = WW.AI.decideSeerCheck(engine.getViewFor(seer.seat), Math.random);
      }
      if (target !== null) {
        engine.recordSeerCheck(target);
        if (seer.isHuman) {
          const checks = engine.players[seer.seat].seerChecks;
          const check = checks[checks.length - 1];
          await WW.UI.showSeerResult(target, check.isWolf);
          logPrivate(`你查验了 ${target + 1}号 ${nameOf(target)}：${check.isWolf ? '狼人' : '好人'}。`);
        }
      }
    }

    // 黎明
    const dawn = engine.resolveNight();
    await WW.UI.playDawnTransition(dawn.deaths, engine.getViewFor(humanSeat));
    renderSeats();
    dawn.deaths.forEach((d) => {
      logPublic('death', `${d.seat + 1}号 ${nameOf(d.seat)} 昨夜死亡，身份是「${roleNameOf(engine.players[d.seat].role)}」。`);
    });
    if (!dawn.deaths.length) logPublic('night', '昨夜的村庄异常平静，没有伤亡。');

    await handleHunterShot();
    if (engine.isGameOver()) return;
    await handleLastWords();
    await maybeEnterSpectator();
  }

  async function runDay() {
    const order = engine.beginDiscussion();
    WW.UI.setPhase({ day: engine.day, phase: 'discussion', aliveCount: engine.getAliveSeats().length });
    WW.UI.setStageText('白天 · 轮流发言');
    renderSeats();
    logPublic('phase', '天亮了，村庄开始议事。');

    for (const seat of order) {
      const p = engine.players[seat];
      let intent;
      if (p.isHuman) {
        intent = await WW.UI.askSpeech(engine.getViewFor(seat));
      } else {
        await WW.UI.delay(500 + Math.random() * 500);
        intent = WW.AI.decideSpeech(engine.getViewFor(seat), Math.random);
      }
      const text = p.isHuman ? WW.UI.describeIntent(intent, engine.getViewFor(seat)) : intent.text;
      await WW.UI.showSpeech(seat, text, intent);
      engine.recordSpeech(seat, intent);
      logPublic('speech', `${seat + 1}号 ${p.name}：${text}`, intent);
    }

    // 投票
    WW.UI.setPhase({ day: engine.day, phase: 'voting', aliveCount: engine.getAliveSeats().length });
    WW.UI.setStageText('投票放逐');
    engine.beginVote();
    const aliveSeats = engine.getAliveSeats();
    const humanAlive = engine.players[humanSeat].alive;
    let humanVote = null;
    if (humanAlive) humanVote = await WW.UI.askVote(engine.getViewFor(humanSeat));
    const voteList = [];
    for (const seat of aliveSeats) {
      let target;
      if (seat === humanSeat && humanAlive) target = humanVote;
      else target = WW.AI.decideVote(engine.getViewFor(seat), Math.random);
      engine.recordVote(seat, target);
      voteList.push({ from: seat, to: target });
    }
    await WW.UI.showVoteRound(voteList);
    const voteRes = engine.resolveVote();
    await WW.UI.showVoteResult(voteRes.tally, voteRes.exiledSeat);
    if (voteRes.exiledSeat !== null) {
      const exiled = engine.players[voteRes.exiledSeat];
      await WW.UI.showExile(voteRes.exiledSeat, exiled.role);
      logPublic('vote', `${voteRes.exiledSeat + 1}号 ${exiled.name} 被放逐，身份是「${roleNameOf(exiled.role)}」。`);
    } else {
      logPublic('vote', '投票平票，本轮无人出局。');
    }
    renderSeats();

    await handleHunterShot();
    if (engine.isGameOver()) return;
    await handleLastWords();
    await maybeEnterSpectator();
  }

  async function handleHunterShot() {
    while (engine.pendingHunterShot) {
      const seat = engine.pendingHunterShot.seat;
      let target;
      if (engine.players[seat].isHuman) {
        target = await WW.UI.askHunterShot(engine.getViewFor(seat));
      } else {
        target = WW.AI.decideHunterShot(engine.getViewFor(seat), Math.random);
      }
      engine.recordHunterShot(target);
      await WW.UI.showHunterShot(seat, target);
      renderSeats();
      logPublic(
        'death',
        target === null
          ? `${seat + 1}号 猎人放下枪，没有开枪。`
          : `${seat + 1}号 猎人开枪带走了 ${target + 1}号 ${nameOf(target)}。`
      );
    }
  }

  async function handleLastWords() {
    while (engine.pendingLastWords.length) {
      const seat = engine.pendingLastWords[0];
      const p = engine.players[seat];
      let intent;
      if (p.isHuman) {
        intent = await WW.UI.askLastWords(engine.getViewFor(seat));
      } else {
        intent = WW.AI.decideLastWords(engine.getViewFor(seat), Math.random);
      }
      const text = p.isHuman ? WW.UI.describeIntent(intent, engine.getViewFor(seat)) : intent.text;
      await WW.UI.showSpeech(seat, text, intent);
      engine.recordLastWords(seat, intent);
      logPublic('speech', `${seat + 1}号 ${p.name}（遗言）：${text}`, intent);
    }
  }

  async function maybeEnterSpectator() {
    if (spectatorMode) return;
    if (engine.players[humanSeat].alive) return;
    if (engine.isGameOver()) return;
    await WW.UI.showPlayerDeath(humanSeat);
    spectatorMode = true;
    WW.UI.setSpectator(engine.getSpectatorView());
    renderSeats();
  }

  function finishGame() {
    const winner = engine.getWinner();
    const sv = engine.getSpectatorView();
    let reason;
    if (winner === 'good') {
      reason = '所有狼人都已被放逐，晨光重新照进村庄。';
    } else {
      const alive = sv.players.filter((p) => p.alive);
      const godsAlive = alive.filter((p) => ['seer', 'witch', 'hunter'].includes(p.role)).length;
      reason = godsAlive === 0 ? '神职全部阵亡，村庄陷入血月之下。' : '村民全部阵亡，村庄陷入血月之下。';
    }
    WW.UI.showGameOver({ winner, reason, players: sv.players });
  }

  function toggleSpeed() {
    speed = speed === 1 ? 3 : 1;
    WW.UI.setSpeed(speed);
    document.getElementById('btn-speed').textContent = `加速 ×${speed}`;
  }

  function skipToEnd() {
    if (!spectatorMode || WW.UI._fastForward) return;
    WW.UI._fastForward = true;
    WW.UI.setSpeed(50);
    document.getElementById('btn-skip').textContent = '快进中…';
  }

  window.addEventListener('DOMContentLoaded', () => {
    WW.UI.init({
      onStart: startGame,
      onSpeedToggle: toggleSpeed,
      onSkip: skipToEnd,
    });
  });
})();
