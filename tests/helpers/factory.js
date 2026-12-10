function makeView(overrides = {}) {
  const players = (overrides.players || Array.from({ length: 9 }, (_, i) => ({
    seat: i,
    name: `P${i}`,
    alive: true,
    revealedRole: null,
  }))).map((p) => ({ ...p }));
  const selfDefaults = {
    seat: 0,
    role: 'villager',
    alive: true,
    personality: 'steady',
    teammates: [],
    seerChecks: [],
    witch: null,
  };
  const self = { ...selfDefaults, ...(overrides.self || {}) };
  const memory = overrides.memory || {};
  return {
    day: overrides.day === undefined ? 1 : overrides.day,
    phase: overrides.phase || 'discussion',
    players,
    aliveSeats: players.filter((p) => p.alive).map((p) => p.seat),
    memory: {
      speeches: memory.speeches || [],
      votes: memory.votes || [],
      deaths: memory.deaths || [],
    },
    speakingOrder: overrides.speakingOrder || [],
    self,
  };
}

module.exports = { makeView };
