(function (root) {
  const WW = (root.WW = root.WW || {});

  function personalityOf(view) {
    return (WW.DATA.PERSONALITIES[view.self.personality] || { noise: 10 });
  }

  function seerClaimSeats(view) {
    const seen = new Set();
    const claims = [];
    for (const sp of view.memory.speeches) {
      if (sp.claim && sp.claim.role === 'seer' && !seen.has(sp.seat)) {
        seen.add(sp.seat);
        claims.push(sp.seat);
      }
    }
    return claims;
  }

  function computeSuspicion(view, rng = Math.random) {
    const score = {};
    view.players.forEach((p) => {
      score[p.seat] = 0;
    });

    const claimants = seerClaimSeats(view);
    let believed = null;
    if (view.self.role === 'seer') {
      believed = view.self.seat;
    } else if (claimants.length) {
      believed = claimants[0];
    }

    if (believed !== null) {
      view.memory.speeches.forEach((sp) => {
        if (sp.seat !== believed) return;
        if (!sp.claim || sp.claim.role !== 'seer') return;
        const ct = sp.claim.checkTarget;
        if (ct == null) return;
        if (sp.claim.checkResult === 'wolf') score[ct] += 45;
        else if (sp.claim.checkResult === 'good') score[ct] -= 20;
      });
    }

    if (claimants.length > 1) {
      claimants.forEach((s) => {
        if (s === view.self.seat) return;
        if (view.self.role === 'seer') score[s] += 60;
        else if (s !== believed) score[s] += 35;
      });
    }

    const accusersByTarget = {};
    view.memory.speeches.forEach((sp) => {
      if (sp.day !== view.day || !sp.accusation) return;
      const t = sp.accusation.target;
      if (!accusersByTarget[t]) accusersByTarget[t] = new Set();
      accusersByTarget[t].add(sp.seat);
    });
    Object.entries(accusersByTarget).forEach(([seat, set]) => {
      score[seat] += Math.min(15, set.size * 5);
    });

    const revealedWolf = new Set();
    const revealedGood = new Set();
    view.memory.deaths.forEach((d) => {
      if (!d.role) return;
      if (d.role === 'wolf') revealedWolf.add(d.seat);
      else revealedGood.add(d.seat);
    });
    view.memory.speeches.forEach((sp) => {
      if (sp.stance && sp.stance.kind === 'support' && revealedWolf.has(sp.stance.target)) {
        score[sp.seat] += 10;
      }
    });
    view.memory.votes.forEach((round) => {
      round.votes.forEach((v) => {
        if (v.to === null) return;
        if (revealedWolf.has(v.to)) score[v.from] -= 15;
        else if (revealedGood.has(v.to)) score[v.from] += 8;
      });
    });

    const noise = personalityOf(view).noise;
    view.players.forEach((p) => {
      score[p.seat] += noise * (rng() - 0.5);
      score[p.seat] = Math.max(0, Math.min(100, score[p.seat]));
    });
    return score;
  }

  function decideWolfKill(view, rng) {
    if (rng() < 0.02) return null;
    const excluded = new Set([view.self.seat, ...view.self.teammates]);
    const candidates = view.players.filter((p) => p.alive && !excluded.has(p.seat));
    if (!candidates.length) return null;

    const claimedRoles = {};
    view.memory.speeches.forEach((sp) => {
      if (!sp.claim || excluded.has(sp.seat)) return;
      if (!(sp.seat in claimedRoles)) claimedRoles[sp.seat] = sp.claim.role;
    });

    let best = null;
    let bestScore = -Infinity;
    candidates.forEach((c) => {
      let s = rng() * 10;
      const role = claimedRoles[c.seat];
      if (role === 'seer') s += 50;
      else if (role === 'witch') s += 35;
      else if (role === 'hunter') s += 10;
      if (s > bestScore) {
        bestScore = s;
        best = c.seat;
      }
    });
    return best;
  }

  function decideWitchAction(view, rng) {
    const self = view.self;
    if (!self.witch) return { action: 'none', poisonTarget: null };
    const { antidoteLeft, poisonLeft, seenVictim } = self.witch;

    if (seenVictim !== null && antidoteLeft) {
      const chance = view.day === 1 ? 0.85 : 0.55;
      if (rng() < chance) return { action: 'save', poisonTarget: null };
    }

    if (poisonLeft) {
      const susp = computeSuspicion(view, rng);
      let target = null;
      let best = -1;
      view.players.forEach((p) => {
        if (!p.alive || p.seat === self.seat) return;
        const s = susp[p.seat] ?? 0;
        if (s > best) {
          best = s;
          target = p.seat;
        }
      });
      if (target !== null && best >= 40 && rng() < 0.6) {
        return { action: 'poison', poisonTarget: target };
      }
    }

    return { action: 'none', poisonTarget: null };
  }

  function decideSeerCheck(view, rng) {
    const checked = new Set(view.self.seerChecks.map((c) => c.target));
    const candidates = view.players.filter(
      (p) => p.alive && p.seat !== view.self.seat && !checked.has(p.seat)
    );
    const susp = computeSuspicion(view, rng);
    let best = null;
    let bestScore = -Infinity;
    candidates.forEach((c) => {
      const s = (susp[c.seat] ?? 0) + rng() * 0.001;
      if (s > bestScore) {
        bestScore = s;
        best = c.seat;
      }
    });
    return best;
  }

  function decideHunterShot(view, rng) {
    const susp = computeSuspicion(view, rng);
    let best = null;
    let bestScore = -Infinity;
    view.players.forEach((p) => {
      if (!p.alive || p.seat === view.self.seat) return;
      const s = susp[p.seat] ?? 0;
      if (s > bestScore) {
        bestScore = s;
        best = p.seat;
      }
    });
    return best;
  }

  function pick(pool, rng) {
    return pool[Math.floor(rng() * pool.length)];
  }

  function fill(tpl, vars) {
    return tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : ''));
  }

  function buildVars(view, targetSeat, extra) {
    const target = targetSeat != null ? view.players[targetSeat] : null;
    const self = view.players[view.self.seat];
    return Object.assign(
      {
        name: target ? target.name : '大家',
        seat: target ? String(target.seat + 1) : '?',
        self: self ? self.name : '我',
        role: '',
        day: String(view.day),
        quote: '',
      },
      extra || {}
    );
  }

  function composeFromKey(view, key, targetSeat, rng) {
    const pools = WW.DATA.SPEECH;
    const pool = pools[key] || pools.pass;
    let text = fill(pick(pool, rng), buildVars(view, targetSeat));
    const pers = WW.DATA.PERSONALITIES[view.self.personality];
    if (pers && rng() < 0.15) text += ' ' + pick(pers.flavors, rng);
    const lastOther = [...view.memory.speeches]
      .reverse()
      .find((sp) => sp.seat !== view.self.seat && sp.note);
    if (lastOther && rng() < 0.15) {
      text +=
        ' ' +
        fill(
          pick(pools.quotePlayer, rng),
          buildVars(view, lastOther.seat, { quote: String(lastOther.note).slice(0, 50) })
        );
    }
    return text;
  }

  function keyForIntent(intent, view) {
    if (intent.claim && intent.claim.role === 'seer') {
      return intent.claim.checkResult === 'wolf' ? 'seerClaimWolf' : 'seerClaimGood';
    }
    if (intent.claim) {
      if (intent.claim.role === 'witch') return 'witchClaim';
      if (intent.claim.role === 'hunter') return 'hunterClaim';
      return 'villagerClaim';
    }
    if (intent.accusation) {
      return intent.accusation.strength === 'strong' ? 'accuseStrong' : 'accuseWeak';
    }
    if (intent.stance) return intent.stance.kind === 'support' ? 'support' : 'oppose';
    return view.day === 1 ? 'idle' : 'pass';
  }

  function renderSpeech(view, intent, rng = Math.random) {
    const key = keyForIntent(intent, view);
    const target =
      intent.claim && intent.claim.checkTarget != null
        ? intent.claim.checkTarget
        : intent.accusation
          ? intent.accusation.target
          : intent.stance
            ? intent.stance.target
            : null;
    return composeFromKey(view, key, target, rng);
  }

  function emptyIntent() {
    return { claim: null, accusation: null, stance: null, note: '', text: '' };
  }

  function ownSeerClaimed(view) {
    return view.memory.speeches.some(
      (sp) => sp.seat === view.self.seat && sp.claim && sp.claim.role === 'seer'
    );
  }

  function decideSpeech(view, rng = Math.random) {
    const self = view.self;
    const intent = emptyIntent();

    if (self.role === 'seer') {
      const checks = self.seerChecks || [];
      const wolfChecks = checks.filter((c) => c.isWolf);
      const latestWolf = wolfChecks[wolfChecks.length - 1];
      const latest = checks[checks.length - 1];
      const others = seerClaimSeats(view).filter((s) => s !== self.seat);
      if (!ownSeerClaimed(view) && latestWolf) {
        intent.claim = { role: 'seer', checkTarget: latestWolf.target, checkResult: 'wolf' };
        intent.text = composeFromKey(view, 'seerClaimWolf', latestWolf.target, rng);
        return intent;
      }
      if (others.length && latest) {
        intent.claim = {
          role: 'seer',
          checkTarget: latest.target,
          checkResult: latest.isWolf ? 'wolf' : 'good',
        };
        intent.text = composeFromKey(view, 'seerCounter', others[0], rng);
        return intent;
      }
    }

    if (
      self.role === 'wolf' &&
      !ownSeerClaimed(view) &&
      seerClaimSeats(view).length === 0 &&
      view.day <= 2 &&
      rng() < 0.4
    ) {
      const teammates = self.teammates || [];
      const goodTargets = view.players.filter(
        (p) => p.alive && p.seat !== self.seat && !teammates.includes(p.seat)
      );
      if (rng() < 0.5 && goodTargets.length) {
        const t = pick(goodTargets, rng).seat;
        intent.claim = { role: 'seer', checkTarget: t, checkResult: 'wolf' };
        intent.text = composeFromKey(view, 'seerClaimWolf', t, rng);
        return intent;
      }
      if (teammates.length) {
        const t = teammates[Math.floor(rng() * teammates.length)];
        intent.claim = { role: 'seer', checkTarget: t, checkResult: 'good' };
        intent.text = composeFromKey(view, 'seerClaimGood', t, rng);
        return intent;
      }
    }

    const accusedToday = view.memory.speeches
      .filter((sp) => sp.day === view.day && sp.accusation && sp.accusation.target === self.seat)
      .map((sp) => sp.seat);
    if (accusedToday.length) {
      if (self.role === 'witch' && self.witch && rng() < 0.5) {
        intent.claim = { role: 'witch', checkTarget: null, checkResult: null };
        intent.text = composeFromKey(view, 'witchClaim', null, rng);
        return intent;
      }
      if (self.role === 'hunter' && rng() < 0.6) {
        intent.claim = { role: 'hunter', checkTarget: null, checkResult: null };
        intent.text = composeFromKey(view, 'hunterClaim', null, rng);
        return intent;
      }
      if (self.role === 'seer') {
        intent.text = composeFromKey(view, 'seerDefend', accusedToday[0], rng);
        return intent;
      }
      const key = self.role === 'wolf' ? 'wolfDeflect' : 'defend';
      intent.text = composeFromKey(view, key, accusedToday[0], rng);
      return intent;
    }

    const claimants = seerClaimSeats(view);
    if (claimants.length && self.role !== 'seer') {
      const believed = claimants[0];
      const aliveClaimants = claimants.filter(
        (s) => s !== self.seat && view.players[s].alive
      );
      if (aliveClaimants.length && rng() < 0.7) {
        const target = aliveClaimants[0];
        const kind = target === believed ? 'support' : 'oppose';
        intent.stance = { target, kind };
        intent.text = composeFromKey(view, kind === 'support' ? 'support' : 'oppose', target, rng);
        return intent;
      }
    }

    const pers = personalityOf(view);
    if (rng() < pers.accuseChance) {
      const susp = computeSuspicion(view, rng);
      const excluded = new Set([self.seat, ...(self.role === 'wolf' ? self.teammates || [] : [])]);
      let target = null;
      let best = -1;
      view.players.forEach((p) => {
        if (!p.alive || excluded.has(p.seat)) return;
        const s = susp[p.seat] ?? 0;
        if (s > best) {
          best = s;
          target = p.seat;
        }
      });
      if (target !== null) {
        const strong = rng() < pers.strongBias;
        intent.accusation = { target, strength: strong ? 'strong' : 'weak' };
        const key =
          strong && self.role === 'villager' && rng() < 0.25
            ? 'votePush'
            : strong
              ? 'accuseStrong'
              : 'accuseWeak';
        intent.text = composeFromKey(view, key, target, rng);
        return intent;
      }
    }

    intent.text = composeFromKey(view, view.day === 1 ? 'idle' : 'pass', null, rng);
    return intent;
  }

  function decideLastWords(view, rng = Math.random) {
    const self = view.self;
    const intent = emptyIntent();
    const checks = self.seerChecks || [];
    const wolfChecks = checks.filter((c) => c.isWolf);
    if (self.role === 'seer' && !ownSeerClaimed(view) && wolfChecks.length) {
      const c = wolfChecks[wolfChecks.length - 1];
      intent.claim = { role: 'seer', checkTarget: c.target, checkResult: 'wolf' };
      intent.text = composeFromKey(view, 'lastWordsSeer', c.target, rng);
      return intent;
    }

    const susp = computeSuspicion(view, rng);
    let target = null;
    let best = -1;
    view.players.forEach((p) => {
      if (!p.alive || p.seat === self.seat) return;
      const s = susp[p.seat] ?? 0;
      if (s > best) {
        best = s;
        target = p.seat;
      }
    });
    if (target !== null && self.role !== 'hunter') {
      intent.accusation = { target, strength: 'strong' };
    }
    const key = self.role === 'hunter' ? 'lastWordsHunter' : 'lastWordsGeneric';
    intent.text = composeFromKey(view, key, target, rng);
    return intent;
  }

  function decideVote(view, rng = Math.random) {
    const self = view.self;
    if (self.role === 'wolf') {
      if (rng() < 0.02) return null;
      const excluded = new Set([self.seat, ...(self.teammates || [])]);
      const candidates = view.players.filter((p) => p.alive && !excluded.has(p.seat));
      if (!candidates.length) return null;
      const claimedRoles = {};
      view.memory.speeches.forEach((sp) => {
        if (sp.claim && !excluded.has(sp.seat) && !(sp.seat in claimedRoles)) {
          claimedRoles[sp.seat] = sp.claim.role;
        }
      });
      const accusedToday = {};
      view.memory.speeches.forEach((sp) => {
        if (sp.day !== view.day || !sp.accusation) return;
        const t = sp.accusation.target;
        accusedToday[t] = (accusedToday[t] || 0) + 1;
      });
      let best = null;
      let bestScore = -Infinity;
      candidates.forEach((c) => {
        let s = rng() * 5;
        const role = claimedRoles[c.seat];
        if (role === 'seer') s += 40;
        else if (role === 'witch') s += 20;
        s += (accusedToday[c.seat] || 0) * 15;
        if (s > bestScore) {
          bestScore = s;
          best = c.seat;
        }
      });
      return best;
    }

    const pers = personalityOf(view);
    if (rng() < pers.abstainChance) return null;
    const susp = computeSuspicion(view, rng);
    let best = null;
    let bestScore = -Infinity;
    view.players.forEach((p) => {
      if (!p.alive || p.seat === self.seat) return;
      const s = (susp[p.seat] ?? 0) + rng() * 0.001;
      if (s > bestScore) {
        bestScore = s;
        best = p.seat;
      }
    });
    return best;
  }

  WW.AI = {
    computeSuspicion,
    decideWolfKill,
    decideWitchAction,
    decideSeerCheck,
    decideHunterShot,
    renderSpeech,
    decideSpeech,
    decideLastWords,
    decideVote,
  };
})(typeof window !== 'undefined' ? window : globalThis);
