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

  WW.AI = {
    computeSuspicion,
    decideWolfKill,
    decideWitchAction,
    decideSeerCheck,
    decideHunterShot,
  };
})(typeof window !== 'undefined' ? window : globalThis);
