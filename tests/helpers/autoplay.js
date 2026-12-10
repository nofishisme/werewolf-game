const WW = require('./load.js');
const { mulberry32 } = require('./rng.js');

function handleHunter(e, rng) {
  while (e.pendingHunterShot) {
    const seat = e.pendingHunterShot.seat;
    e.recordHunterShot(WW.AI.decideHunterShot(e.getViewFor(seat), rng));
  }
}

function handleLastWords(e, rng) {
  while (e.pendingLastWords.length) {
    const seat = e.pendingLastWords[0];
    e.recordLastWords(seat, WW.AI.decideLastWords(e.getViewFor(seat), rng));
  }
}

function playGame(seed) {
  const rng = mulberry32(seed);
  const aiRng = mulberry32((seed * 7919 + 1) >>> 0);
  const e = new WW.GameEngine({ rng });
  e.setup({ humanSeat: null });

  let guard = 0;
  while (!e.isGameOver()) {
    guard += 1;
    if (guard > 60) throw new Error('对局未终止');

    e.beginNight();
    e.players
      .filter((p) => p.alive && p.role === 'wolf')
      .forEach((w) => {
        e.recordWolfVote(w.seat, WW.AI.decideWolfKill(e.getViewFor(w.seat), aiRng));
      });
    e.resolveWolfKill();

    const witch = e.players.find((p) => p.role === 'witch');
    if (witch && witch.alive) {
      e.recordWitchAction(WW.AI.decideWitchAction(e.getViewFor(witch.seat), aiRng));
    }
    const seer = e.players.find((p) => p.role === 'seer');
    if (seer && seer.alive) {
      const target = WW.AI.decideSeerCheck(e.getViewFor(seer.seat), aiRng);
      if (target !== null) e.recordSeerCheck(target);
    }
    e.resolveNight();
    handleHunter(e, aiRng);
    if (e.isGameOver()) break;
    handleLastWords(e, aiRng);

    e.beginDiscussion();
    e.speakingOrder.forEach((seat) => {
      e.recordSpeech(seat, WW.AI.decideSpeech(e.getViewFor(seat), aiRng));
    });

    e.beginVote();
    e.getAliveSeats().forEach((seat) => {
      e.recordVote(seat, WW.AI.decideVote(e.getViewFor(seat), aiRng));
    });
    e.resolveVote();
    handleHunter(e, aiRng);
    if (e.isGameOver()) break;
    handleLastWords(e, aiRng);
  }

  const winner = e.getWinner();
  if (!winner) throw new Error('对局未产生胜者');
  return { winner, day: e.day, engine: e };
}

module.exports = { playGame };
