(function (root) {
  const WW = (root.WW = root.WW || {});

  class GameEngine {
    constructor({ rng = Math.random } = {}) {
      this.rng = rng;
      this.players = [];
      this.day = 0;
      this.phase = 'setup';
      this.memory = { speeches: [], votes: [], deaths: [] };
      this.pendingHunterShot = null;
      this.pendingLastWords = [];
      this.speakingOrder = [];
      this.speechIndex = 0;
      this.night = null;
      this.votes = {};
    }

    setup(opts = {}) {
      const { humanRole = null, names = null } = opts;
      let humanSeat = opts.humanSeat === undefined ? Math.floor(this.rng() * 9) : opts.humanSeat;
      if (humanSeat !== null && (!Number.isInteger(humanSeat) || humanSeat < 0 || humanSeat > 8)) {
        throw new Error('humanSeat 无效');
      }
      if (humanRole && humanSeat === null) throw new Error('humanRole 无效');

      let roles;
      if (opts.roles) {
        roles = opts.roles.slice();
        if (roles.length !== 9) throw new Error('roles 长度必须为 9');
      } else {
        roles = WW.DATA.ROLE_SETUP.slice();
        for (let i = roles.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1));
          [roles[i], roles[j]] = [roles[j], roles[i]];
        }
      }
      if (humanRole) {
        const idx = roles.indexOf(humanRole);
        if (idx < 0) throw new Error('humanRole 无效');
        [roles[humanSeat], roles[idx]] = [roles[idx], roles[humanSeat]];
      }

      this.players = [];
      let aiIndex = 0;
      for (let seat = 0; seat < 9; seat++) {
        const isHuman = seat === humanSeat;
        let name, personality;
        if (isHuman) {
          name = WW.DATA.HUMAN_NAME;
          personality = null;
        } else if (aiIndex < WW.DATA.AI_PROFILES.length) {
          const profile = WW.DATA.AI_PROFILES[aiIndex];
          name = profile.name;
          personality = profile.personality;
        } else {
          name = `玩家${seat + 1}`;
          personality = 'steady';
        }
        if (names && names[seat]) name = names[seat];
        if (!isHuman) aiIndex++;

        this.players.push({
          seat,
          name,
          personality,
          isHuman,
          role: roles[seat],
          alive: true,
          deathDay: null,
          deathCauses: [],
          revealedRole: null,
          seerChecks: [],
          antidoteLeft: true,
          poisonLeft: true,
        });
      }

      this.day = 0;
      this.phase = 'setup';
      this.memory = { speeches: [], votes: [], deaths: [] };
      this.pendingHunterShot = null;
      this.pendingLastWords = [];
      this.speakingOrder = [];
      this.speechIndex = 0;
      this.night = null;
      this.votes = {};
    }

    getAliveSeats() {
      return this.players.filter((p) => p.alive).map((p) => p.seat);
    }

    getViewFor(seat) {
      if (!Number.isInteger(seat) || seat < 0 || seat > 8) throw new Error('座位无效');
      const p = this.players[seat];
      return {
        day: this.day,
        phase: this.phase,
        players: this.players.map((q) => ({
          seat: q.seat,
          name: q.name,
          alive: q.alive,
          revealedRole: q.revealedRole,
        })),
        aliveSeats: this.getAliveSeats(),
        memory: structuredClone(this.memory),
        speakingOrder: this.speakingOrder.slice(),
        self: {
          seat: p.seat,
          role: p.role,
          alive: p.alive,
          personality: p.personality,
          teammates:
            p.role === 'wolf'
              ? this.players.filter((q) => q.role === 'wolf' && q.seat !== p.seat).map((q) => q.seat)
              : [],
          seerChecks:
            p.role === 'seer'
              ? p.seerChecks.map((c) => ({ target: c.target, isWolf: c.isWolf, day: c.day }))
              : [],
          witch:
            p.role === 'witch'
              ? {
                  antidoteLeft: p.antidoteLeft,
                  poisonLeft: p.poisonLeft,
                  seenVictim: this.night ? this.night.wolfTarget : null,
                }
              : null,
        },
      };
    }

    getSpectatorView() {
      return {
        day: this.day,
        phase: this.phase,
        players: this.players.map((p) => ({
          seat: p.seat,
          name: p.name,
          alive: p.alive,
          role: p.role,
        })),
        memory: structuredClone(this.memory),
      };
    }

    beginNight() {
      if (this.getWinner()) throw new Error('游戏已结束');
      if (!['setup', 'dawn', 'exile'].includes(this.phase)) {
        throw new Error('阶段错误：现在不能进入夜晚');
      }
      this.day += 1;
      this.night = {
        wolfVotes: {},
        wolfTarget: null,
        savedSeat: null,
        poisonTarget: null,
        seerCheck: null,
        usedPotion: false,
      };
      this.votes = {};
      this.pendingLastWords = [];
      this.phase = 'night_wolves';
    }

    recordWolfVote(seat, target) {
      if (this.phase !== 'night_wolves') throw new Error('阶段错误：当前阶段不允许此操作');
      const p = this.players[seat];
      if (!p || !p.alive || p.role !== 'wolf') throw new Error('角色不允许此操作');
      if (target !== null) {
        const t = this.players[target];
        if (!Number.isInteger(target) || !t || !t.alive || t.role === 'wolf') {
          throw new Error('目标无效');
        }
      }
      this.night.wolfVotes[seat] = target;
    }

    resolveWolfKill() {
      if (this.phase !== 'night_wolves') throw new Error('阶段错误：当前阶段不允许此操作');
      const wolves = this.players.filter((p) => p.alive && p.role === 'wolf');
      if (wolves.some((p) => !(p.seat in this.night.wolfVotes))) {
        throw new Error('阶段错误：仍有狼人未选择目标');
      }
      let target = null;
      const humanWolf = wolves.find((p) => p.isHuman);
      if (humanWolf) {
        target = this.night.wolfVotes[humanWolf.seat];
      } else {
        const counts = {};
        wolves.forEach((p) => {
          const t = this.night.wolfVotes[p.seat];
          if (t !== null) counts[t] = (counts[t] || 0) + 1;
        });
        const entries = Object.entries(counts).map(([s, c]) => [Number(s), c]);
        if (entries.length) {
          const max = Math.max(...entries.map(([, c]) => c));
          const top = entries.filter(([, c]) => c === max).map(([s]) => s);
          target = top[Math.floor(this.rng() * top.length)];
        }
      }
      this.night.wolfTarget = target;
      const witchAlive = this.players.some((p) => p.role === 'witch' && p.alive);
      this.phase = witchAlive ? 'night_witch' : 'night_seer';
      return { target };
    }

    recordWitchAction({ action, poisonTarget = null } = {}) {
      if (this.night && this.night.usedPotion) throw new Error('同一晚只能使用一瓶药');
      if (this.phase !== 'night_witch') throw new Error('阶段错误：当前阶段不允许此操作');
      const witch = this.players.find((p) => p.role === 'witch');
      if (!witch || !witch.alive) throw new Error('女巫不在场');
      if (action === 'save') {
        if (!witch.antidoteLeft) throw new Error('解药已用完');
        if (this.night.wolfTarget === null) throw new Error('目标无效：今夜无人被袭击');
        witch.antidoteLeft = false;
        this.night.savedSeat = this.night.wolfTarget;
        this.night.usedPotion = true;
      } else if (action === 'poison') {
        if (!witch.poisonLeft) throw new Error('毒药已用完');
        const t = this.players[poisonTarget];
        if (!Number.isInteger(poisonTarget) || !t || !t.alive) throw new Error('目标无效');
        witch.poisonLeft = false;
        this.night.poisonTarget = poisonTarget;
        this.night.usedPotion = true;
      } else if (action !== 'none') {
        throw new Error('目标无效');
      }
      this.phase = 'night_seer';
    }

    recordSeerCheck(target) {
      if (this.phase !== 'night_seer') throw new Error('阶段错误：当前阶段不允许此操作');
      const seer = this.players.find((p) => p.role === 'seer');
      if (!seer || !seer.alive) throw new Error('角色不允许此操作');
      if (!Number.isInteger(target) || target === seer.seat) throw new Error('目标无效');
      const t = this.players[target];
      if (!t || !t.alive) throw new Error('目标无效');
      if (seer.seerChecks.some((c) => c.target === target)) throw new Error('该目标已查验过');
      seer.seerChecks.push({ target, isWolf: t.role === 'wolf', day: this.day });
      this.night.seerCheck = target;
    }

    resolveNight() {
      if (!['night_witch', 'night_seer'].includes(this.phase)) {
        throw new Error('阶段错误：当前阶段不允许此操作');
      }
      const deathMap = new Map();
      const addCause = (seat, cause) => {
        if (!deathMap.has(seat)) deathMap.set(seat, []);
        deathMap.get(seat).push(cause);
      };
      if (this.night.wolfTarget !== null && this.night.savedSeat === null) {
        addCause(this.night.wolfTarget, 'wolf');
      }
      if (this.night.poisonTarget !== null) addCause(this.night.poisonTarget, 'poison');

      const deaths = [];
      for (const [seat, causes] of deathMap) {
        const p = this.players[seat];
        p.alive = false;
        p.deathDay = this.day;
        p.deathCauses = causes.slice();
        p.revealedRole = p.role;
        this.memory.deaths.push({ seat, day: this.day, causes: causes.slice(), role: p.role });
        deaths.push({ seat, causes: causes.slice() });
      }

      this.pendingLastWords = this.day === 1 ? deaths.map((d) => d.seat) : [];

      const hunterDeath = deaths.find(
        (d) => this.players[d.seat].role === 'hunter' && !d.causes.includes('poison')
      );
      this.pendingHunterShot = hunterDeath ? { seat: hunterDeath.seat, kind: 'night' } : null;
      this.phase = this.pendingHunterShot ? 'hunter_shot' : 'dawn';

      return {
        deaths,
        wolfTarget: this.night.wolfTarget,
        savedSeat: this.night.savedSeat,
        poisonTarget: this.night.poisonTarget,
      };
    }

    getWinner() {
      if (this.pendingHunterShot) return null;
      const alive = this.players.filter((p) => p.alive);
      if (alive.every((p) => p.role !== 'wolf')) return 'good';
      const gods = alive.filter((p) => ['seer', 'witch', 'hunter'].includes(p.role)).length;
      const villagers = alive.filter((p) => p.role === 'villager').length;
      if (gods === 0 || villagers === 0) return 'wolves';
      return null;
    }

    isGameOver() {
      return this.getWinner() !== null;
    }

    _validateSpeechIntent(intent, seat) {
      const bad = () => {
        throw new Error('发言不合法');
      };
      if (!intent || typeof intent !== 'object') bad();
      const { claim, accusation, stance, note, text } = intent;
      if (claim !== null) {
        if (!claim || typeof claim !== 'object') bad();
        if (!WW.DATA.ROLES[claim.role]) bad();
        if (claim.role === 'seer') {
          if (!Number.isInteger(claim.checkTarget) || claim.checkTarget < 0 || claim.checkTarget > 8) bad();
          if (!['wolf', 'good'].includes(claim.checkResult)) bad();
        } else if (claim.checkTarget != null || claim.checkResult != null) {
          bad();
        }
      }
      if (accusation !== null) {
        if (!accusation || typeof accusation !== 'object') bad();
        const t = this.players[accusation.target];
        if (!Number.isInteger(accusation.target) || !t || !t.alive || accusation.target === seat) bad();
        if (!['strong', 'weak'].includes(accusation.strength)) bad();
      }
      if (stance !== null) {
        if (!stance || typeof stance !== 'object') bad();
        const t = this.players[stance.target];
        if (!Number.isInteger(stance.target) || !t || !t.alive || stance.target === seat) bad();
        if (!['support', 'oppose'].includes(stance.kind)) bad();
      }
      if (typeof note !== 'string' || note.length > 50) bad();
      if (typeof text !== 'string') bad();
    }

    _pushSpeech(seat, intent, kind) {
      this.memory.speeches.push({
        seat,
        day: this.day,
        kind,
        claim: intent.claim
          ? {
              role: intent.claim.role,
              checkTarget: intent.claim.checkTarget ?? null,
              checkResult: intent.claim.checkResult ?? null,
            }
          : null,
        accusation: intent.accusation
          ? { target: intent.accusation.target, strength: intent.accusation.strength }
          : null,
        stance: intent.stance
          ? { target: intent.stance.target, kind: intent.stance.kind }
          : null,
        note: intent.note,
        text: intent.text,
      });
    }

    beginDiscussion() {
      if (this.pendingHunterShot) throw new Error('阶段错误：等待猎人开枪');
      if (!['dawn', 'exile'].includes(this.phase)) {
        throw new Error('阶段错误：当前阶段不允许进入讨论');
      }
      const todaysDeaths = this.memory.deaths.filter((d) => d.day === this.day);
      let start;
      if (todaysDeaths.length) {
        const dead = todaysDeaths[0].seat;
        start = dead;
        for (let i = 1; i <= 9; i++) {
          const s = (dead + i) % 9;
          if (this.players[s].alive) {
            start = s;
            break;
          }
        }
      } else {
        const alive = this.getAliveSeats();
        start = alive[Math.floor(this.rng() * alive.length)];
      }
      const order = [];
      for (let i = 0; i < 9; i++) {
        const s = (start + i) % 9;
        if (this.players[s].alive) order.push(s);
      }
      this.speakingOrder = order;
      this.speechIndex = 0;
      this.phase = 'discussion';
      return order.slice();
    }

    recordSpeech(seat, intent) {
      if (this.phase !== 'discussion') throw new Error('发言不合法：当前不在讨论阶段');
      const expected = this.speakingOrder[this.speechIndex];
      if (expected === undefined) throw new Error('发言不合法：所有玩家已发言');
      if (seat !== expected) throw new Error('发言不合法：未轮到该玩家');
      this._validateSpeechIntent(intent, seat);
      this._pushSpeech(seat, intent, 'speech');
      this.speechIndex += 1;
    }

    beginVote() {
      if (this.phase !== 'discussion') throw new Error('阶段错误：当前不在讨论阶段');
      if (this.speechIndex < this.speakingOrder.length) {
        throw new Error('阶段错误：仍有玩家未发言');
      }
      this.votes = {};
      this.phase = 'voting';
    }

    recordVote(seat, target) {
      if (this.phase !== 'voting') throw new Error('阶段错误：当前不在投票阶段');
      const p = this.players[seat];
      if (!p || !p.alive) throw new Error('角色不允许此操作');
      if (target !== null) {
        const t = this.players[target];
        if (!Number.isInteger(target) || !t || !t.alive || target === seat) {
          throw new Error('目标无效');
        }
      }
      this.votes[seat] = target;
    }

    resolveVote() {
      if (this.phase !== 'voting') throw new Error('阶段错误：当前不在投票阶段');
      const aliveSeats = this.getAliveSeats();
      if (aliveSeats.some((s) => !(s in this.votes))) {
        throw new Error('阶段错误：仍有玩家未投票');
      }

      const counts = new Map();
      aliveSeats.forEach((s) => {
        const t = this.votes[s];
        if (t !== null) {
          if (!counts.has(t)) counts.set(t, []);
          counts.get(t).push(s);
        }
      });
      const tally = [...counts.entries()]
        .map(([seat, voters]) => ({ seat, count: voters.length, voters: voters.slice().sort((a, b) => a - b) }))
        .sort((a, b) => b.count - a.count || a.seat - b.seat);

      let exiledSeat = null;
      if (tally.length) {
        const top = tally[0].count;
        const contenders = tally.filter((t) => t.count === top);
        if (contenders.length === 1) exiledSeat = contenders[0].seat;
      }

      this.memory.votes.push({
        day: this.day,
        votes: aliveSeats.map((s) => ({ from: s, to: this.votes[s] })),
        tally: structuredClone(tally),
        exiledSeat,
      });

      this.pendingLastWords = [];
      if (exiledSeat !== null) {
        const p = this.players[exiledSeat];
        p.alive = false;
        p.deathDay = this.day;
        p.deathCauses = ['vote'];
        p.revealedRole = p.role;
        this.memory.deaths.push({ seat: exiledSeat, day: this.day, causes: ['vote'], role: p.role });
        this.pendingLastWords = [exiledSeat];
        if (p.role === 'hunter') {
          this.pendingHunterShot = { seat: exiledSeat, kind: 'vote' };
          this.phase = 'hunter_shot';
        } else {
          this.phase = 'exile';
        }
      } else {
        this.phase = 'exile';
      }

      return { tally, exiledSeat };
    }

    recordHunterShot(target) {
      if (!this.pendingHunterShot) throw new Error('阶段错误：现在不是开枪时机');
      if (target !== null) {
        const t = this.players[target];
        if (!Number.isInteger(target) || !t || !t.alive) throw new Error('目标无效');
      }
      const kind = this.pendingHunterShot.kind;
      this.pendingHunterShot = null;
      const deaths = [];
      if (target !== null) {
        const t = this.players[target];
        t.alive = false;
        t.deathDay = this.day;
        t.deathCauses = ['hunter_shot'];
        t.revealedRole = t.role;
        this.memory.deaths.push({ seat: target, day: this.day, causes: ['hunter_shot'], role: t.role });
        deaths.push({ seat: target, causes: ['hunter_shot'] });
      }
      this.phase = kind === 'vote' ? 'exile' : 'dawn';
      return { deaths };
    }

    recordLastWords(seat, intent) {
      if (!this.pendingLastWords.includes(seat)) {
        throw new Error('阶段错误：该玩家没有遗言机会');
      }
      this._validateSpeechIntent(intent, seat);
      this.pendingLastWords = this.pendingLastWords.filter((s) => s !== seat);
      this._pushSpeech(seat, intent, 'lastWords');
    }
  }

  WW.GameEngine = GameEngine;
})(typeof window !== 'undefined' ? window : globalThis);
