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
  }

  WW.GameEngine = GameEngine;
})(typeof window !== 'undefined' ? window : globalThis);
