/*
 * Skema-generator til badminton-rotation (double, én bane).
 *
 * Spillere nummereres 1..n. En runde er { teamA: [a, b], teamB: [c, d], rest: [...] }.
 *
 * Skemaet findes med en "beam search": runde for runde udvides de bedste delvise
 * skemaer med alle mulige kampe, og kun de mindst "ufaire" beholdes. Det lader
 * søgningen planlægge frem, fx skift af pause-makker, som en grådig opbygning ikke kan.
 *
 * Regler, i prioriteret rækkefølge (se vægtene i W):
 *   - lige mange pauser til alle, aldrig to pauser i træk
 *   - grænser for kampe i træk (se streakRule)
 *   - ny pause-makker hver gang, og pause-par spredes
 *   - makkere og modstandere fordeles jævnt
 *
 * Samme seed giver altid samme skema. Virker både i browseren
 * (window.BadmintonSchedule) og i Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BadmintonSchedule = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const W = {
    pause: 10000, // kvadratisk: holder pauser lige fordelt (vigtigst)
    consecutivePause: 50000, // pause to runder i træk
    streakTooLong: 60000, // flere kampe i træk end reglen tillader
    gapTooShort: 8000, // for få kampe mellem to pauser, når reglen er fast
    gapTooShortSoft: 2000, // for få kampe mellem to pauser, når det må ske af og til
    sameRestPartner: 6000, // samme pause-makker som sidste pause
    restPair: 1500, // kvadratisk: samme to holder pause sammen igen og igen
    partner: 60, // kvadratisk: makkere fordeles jævnt
    opponent: 8, // kvadratisk: modstandere fordeles jævnt
    samePartnerInRow: 40, // samme makker to runder i træk
    sameMatchInRow: 400, // præcis samme kamp to runder i træk
    noise: 20, // lidt tilfældighed, så forskellige seeds giver forskellige skemaer
  };

  /**
   * Hvor mange kampe man spiller mellem to pauser.
   * 5 spillere: præcis 4 (én holder pause, så hver får pause hver 5. runde).
   * 6 spillere: helst 2-3 og aldrig over 3 i træk. Ny pause-makker hver gang
   *   kræver matematisk, at nogen af og til kun får 1 kamp mellem pauserne,
   *   så det er tilladt, men undgås så vidt muligt (softMin).
   */
  function streakRule(n) {
    const resting = n - 4;
    if (resting <= 0) return null;
    if (n === 6) return { min: 2, max: 3, softMin: true };
    const ideal = 4 / resting;
    const min = Math.floor(ideal);
    return { min, max: Math.max(min, Math.ceil(ideal)), softMin: false };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function combinations(arr, k) {
    const out = [];
    (function rec(start, acc) {
      if (acc.length === k) return void out.push(acc.slice());
      for (let i = start; i < arr.length; i++) {
        acc.push(arr[i]);
        rec(i + 1, acc);
        acc.pop();
      }
    })(0, []);
    return out;
  }

  /** Alle mulige kampe for n spillere (0-indekseret internt). */
  function candidateMatches(n) {
    const players = Array.from({ length: n }, (_, i) => i);
    const out = [];
    for (const [p, q, r, s] of combinations(players, 4)) {
      const rest = players.filter((x) => x !== p && x !== q && x !== r && x !== s);
      for (const [a, b] of [
        [[p, q], [r, s]],
        [[p, r], [q, s]],
        [[p, s], [q, r]],
      ]) {
        out.push({ teamA: a, teamB: b, playing: [...a, ...b], rest, key: a.join("") + "|" + b.join("") });
      }
    }
    return out;
  }

  const idx = (n, a, b) => (a < b ? a * n + b : b * n + a);

  function initialState(n) {
    return {
      total: 0,
      pauses: new Array(n).fill(0),
      pausedLast: new Array(n).fill(false),
      streak: new Array(n).fill(0), // kampe siden sidste pause
      hasPaused: new Array(n).fill(false),
      lastRestPartner: new Array(n).fill(-1),
      lastPartner: new Array(n).fill(-1),
      partner: new Array(n * n).fill(0),
      opp: new Array(n * n).fill(0),
      restPair: new Array(n * n).fill(0),
      lastKey: null,
      history: [],
    };
  }

  /** Hvad det koster at spille kamp c som næste runde, givet tilstanden s. */
  function stepCost(n, s, c, w, rule) {
    let cost = 0;
    for (const p of c.rest) {
      cost += w.pause * (2 * s.pauses[p] + 1);
      if (s.pausedLast[p]) cost += w.consecutivePause;
      if (rule && s.hasPaused[p] && s.streak[p] < rule.min)
        cost += (rule.softMin ? w.gapTooShortSoft : w.gapTooShort) * (rule.min - s.streak[p]);
    }
    if (rule) for (const p of c.playing) if (s.streak[p] + 1 > rule.max) cost += w.streakTooLong;
    if (c.rest.length === 2) {
      const [a, b] = c.rest;
      cost += w.restPair * (2 * s.restPair[idx(n, a, b)] + 1);
      if (s.lastRestPartner[a] === b) cost += w.sameRestPartner;
    }
    for (const [a, b] of [c.teamA, c.teamB]) {
      cost += w.partner * (2 * s.partner[idx(n, a, b)] + 1);
      if (s.lastPartner[a] === b) cost += w.samePartnerInRow;
    }
    for (const a of c.teamA) for (const b of c.teamB) cost += w.opponent * (2 * s.opp[idx(n, a, b)] + 1);
    if (c.key === s.lastKey) cost += w.sameMatchInRow;
    return cost;
  }

  function applyMatch(n, s, c, cost) {
    const t = {
      total: s.total + cost,
      pauses: s.pauses.slice(),
      pausedLast: new Array(n).fill(false),
      streak: s.streak.slice(),
      hasPaused: s.hasPaused.slice(),
      lastRestPartner: s.lastRestPartner.slice(),
      lastPartner: s.lastPartner.slice(),
      partner: s.partner.slice(),
      opp: s.opp.slice(),
      restPair: s.restPair.slice(),
      lastKey: c.key,
      history: s.history.concat([c]),
    };
    for (const p of c.rest) {
      t.pauses[p]++;
      t.pausedLast[p] = true;
      t.streak[p] = 0;
      t.hasPaused[p] = true;
      t.lastPartner[p] = -1;
    }
    for (const p of c.playing) t.streak[p]++;
    if (c.rest.length === 2) {
      const [a, b] = c.rest;
      t.restPair[idx(n, a, b)]++;
      t.lastRestPartner[a] = b;
      t.lastRestPartner[b] = a;
    }
    for (const [a, b] of [c.teamA, c.teamB]) {
      t.partner[idx(n, a, b)]++;
      t.lastPartner[a] = b;
      t.lastPartner[b] = a;
    }
    for (const a of c.teamA) for (const b of c.teamB) t.opp[idx(n, a, b)]++;
    return t;
  }

  function beamSearch(n, rounds, rng, cands, w, rule, width) {
    let beam = [initialState(n)];
    for (let r = 0; r < rounds; r++) {
      const next = [];
      for (let i = 0; i < beam.length; i++) {
        const s = beam[i];
        for (const c of cands) {
          const cost = stepCost(n, s, c, w, rule);
          next.push({ i, c, cost, score: s.total + cost + rng() * w.noise });
        }
      }
      next.sort((a, b) => a.score - b.score);
      // Behold kun det bedste delskema pr. "situation" (hvor længe hver har spillet,
      // hvem man sidst holdt pause med), så søgningen ikke låser sig fast i ét mønster.
      const seen = new Set();
      const kept = [];
      for (const x of next) {
        if (kept.length >= width) break;
        const t = applyMatch(n, beam[x.i], x.c, x.cost);
        const sig = t.streak.join(",") + "|" + t.lastRestPartner.join(",") + "|" + t.pauses.join(",");
        if (seen.has(sig)) continue;
        seen.add(sig);
        kept.push(t);
      }
      beam = kept;
    }
    let best = beam[0];
    for (const s of beam) if (s.total < best.total) best = s;
    return best.history;
  }

  /**
   * Lav et skema.
   * @param {number} n antal spillere (4-8)
   * @param {number} rounds antal runder
   * @param {number} [seed] samme seed giver samme skema
   * @param {number} [width] hvor mange delvise skemaer søgningen holder i gang
   * @param {{weights?: object, rule?: object}} [opts] til eksperimenter
   */
  function generate(n, rounds, seed = 1, width = 300, opts = {}) {
    if (!Number.isInteger(n) || n < 4 || n > 8) throw new Error("Antal spillere skal være 4-8");
    if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Antal runder skal være mindst 1");
    const rng = mulberry32(seed * 7919 + n * 104729 + rounds);
    const w = Object.assign({}, W, opts.weights);
    const rule = opts.rule || streakRule(n);
    const history = beamSearch(n, rounds, rng, candidateMatches(n), w, rule, width);

    // Tilfældig side for holdene, så papiret ikke ser mekanisk ud.
    return history.map((c) => {
      const flip = rng() < 0.5;
      const tA = flip ? c.teamB : c.teamA;
      const tB = flip ? c.teamA : c.teamB;
      return { teamA: tA.map((x) => x + 1), teamB: tB.map((x) => x + 1), rest: c.rest.map((x) => x + 1) };
    });
  }

  /** Optælling pr. spiller og pr. par, til oversigten og til tests. */
  function stats(n, schedule) {
    const games = new Array(n + 1).fill(0);
    const pauses = new Array(n + 1).fill(0);
    const partners = {};
    const opponents = {};
    const restPairs = {};
    let consecutivePauses = 0;
    const key = (a, b) => (a < b ? a + "-" + b : b + "-" + a);
    let prevRest = [];
    for (const r of schedule) {
      for (const p of [...r.teamA, ...r.teamB]) games[p]++;
      for (const p of r.rest) {
        pauses[p]++;
        if (prevRest.includes(p)) consecutivePauses++;
      }
      prevRest = r.rest;
      if (r.rest.length === 2) {
        const k = key(r.rest[0], r.rest[1]);
        restPairs[k] = (restPairs[k] || 0) + 1;
      }
      for (const t of [r.teamA, r.teamB]) {
        const k = key(t[0], t[1]);
        partners[k] = (partners[k] || 0) + 1;
      }
      for (const a of r.teamA)
        for (const b of r.teamB) {
          const k = key(a, b);
          opponents[k] = (opponents[k] || 0) + 1;
        }
    }
    const allPairs = [];
    for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) allPairs.push(key(a, b));

    // Stimer: kampe mellem to pauser, og den længste række kampe i træk overhovedet.
    const gapsBetweenPauses = [];
    let longestStreak = 0;
    let sameRestPartnerTwice = 0;
    for (let p = 1; p <= n; p++) {
      let run = 0;
      let seenPause = false;
      let lastMate = null;
      for (const r of schedule) {
        if (r.rest.includes(p)) {
          if (seenPause) gapsBetweenPauses.push(run);
          seenPause = true;
          run = 0;
          const mate = r.rest.find((x) => x !== p);
          if (mate !== undefined && mate === lastMate) sameRestPartnerTwice++;
          lastMate = mate === undefined ? null : mate;
        } else {
          run++;
          longestStreak = Math.max(longestStreak, run);
        }
      }
    }

    return {
      games: games.slice(1),
      pauses: pauses.slice(1),
      partnerCounts: allPairs.map((k) => partners[k] || 0),
      opponentCounts: allPairs.map((k) => opponents[k] || 0),
      consecutivePauses,
      gapsBetweenPauses,
      longestStreak,
      sameRestPartnerTwice,
      restPairCounts: Object.values(restPairs),
    };
  }

  /** Foreslået antal runder til ca. 2 timer med kampe til 15 (ca. 8 min pr. runde). */
  const DEFAULT_ROUNDS = { 4: 15, 5: 15, 6: 15, 7: 15, 8: 15 };

  return { generate, stats, candidateMatches, streakRule, DEFAULT_ROUNDS };
});
