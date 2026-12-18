/*
 * Skema-generator til badminton-rotation (double, én bane).
 *
 * Spillere nummereres 1..n. En runde er { teamA: [a, b], teamB: [c, d], rest: [...] }.
 * Generatoren afprøver mange tilfældige (men seedede, altså reproducerbare) grådige
 * opbygninger og beholder den med lavest "ufairhed":
 *   - pauser og kampe fordeles jævnt, og ingen holder pause to runder i træk
 *   - alle spiller så jævnt som muligt med hinanden og mod hinanden
 *   - samme kamp eller samme makker gentages ikke i to runder i træk
 *
 * Virker både i browseren (window.BadmintonSchedule) og i Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BadmintonSchedule = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const W = {
    pause: 1000, // kvadratisk: holder pauser lige fordelt
    consecutivePause: 5000, // pause to runder i træk
    partner: 60, // kvadratisk: makkere fordeles jævnt
    opponent: 8, // kvadratisk: modstandere fordeles jævnt
    samePartnerInRow: 40, // samme makker to runder i træk
    sameMatchInRow: 400, // præcis samme kamp to runder i træk
  };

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
        out.push({ teamA: a, teamB: b, rest, key: a.join("") + "|" + b.join("") });
      }
    }
    return out;
  }

  const idx = (n, a, b) => (a < b ? a * n + b : b * n + a);

  function buildOnce(n, rounds, rng, cands) {
    const pauses = new Array(n).fill(0);
    const pausedLast = new Array(n).fill(false);
    const partner = new Array(n * n).fill(0);
    const opp = new Array(n * n).fill(0);
    const lastPartner = new Array(n).fill(-1);
    let lastKey = null;
    let total = 0;
    const out = [];

    for (let r = 0; r < rounds; r++) {
      let best = [];
      let bestCost = Infinity;
      for (const c of cands) {
        let cost = 0;
        for (const p of c.rest) {
          cost += W.pause * (2 * pauses[p] + 1);
          if (pausedLast[p]) cost += W.consecutivePause;
        }
        for (const [a, b] of [c.teamA, c.teamB]) {
          cost += W.partner * (2 * partner[idx(n, a, b)] + 1);
          if (lastPartner[a] === b) cost += W.samePartnerInRow;
        }
        for (const a of c.teamA)
          for (const b of c.teamB) cost += W.opponent * (2 * opp[idx(n, a, b)] + 1);
        if (c.key === lastKey) cost += W.sameMatchInRow;

        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          best = [c];
        } else if (Math.abs(cost - bestCost) < 1e-9) best.push(c);
      }
      const c = best[Math.floor(rng() * best.length)];
      total += bestCost;

      pausedLast.fill(false);
      for (const p of c.rest) {
        pauses[p]++;
        pausedLast[p] = true;
        lastPartner[p] = -1;
      }
      for (const [a, b] of [c.teamA, c.teamB]) {
        partner[idx(n, a, b)]++;
        lastPartner[a] = b;
        lastPartner[b] = a;
      }
      for (const a of c.teamA) for (const b of c.teamB) opp[idx(n, a, b)]++;
      lastKey = c.key;

      // Tilfældig side og rækkefølge inden for holdene, så papiret ikke ser mekanisk ud.
      const flip = rng() < 0.5;
      const tA = flip ? c.teamB : c.teamA;
      const tB = flip ? c.teamA : c.teamB;
      out.push({
        teamA: tA.map((x) => x + 1),
        teamB: tB.map((x) => x + 1),
        rest: c.rest.map((x) => x + 1),
      });
    }
    return { rounds: out, cost: total };
  }

  /**
   * Lav et skema.
   * @param {number} n antal spillere (4-8)
   * @param {number} rounds antal runder
   * @param {number} [seed] samme seed giver samme skema
   */
  function generate(n, rounds, seed = 1, attempts = 600) {
    if (!Number.isInteger(n) || n < 4 || n > 8) throw new Error("Antal spillere skal være 4-8");
    if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Antal runder skal være mindst 1");
    const cands = candidateMatches(n);
    const rng = mulberry32(seed * 7919 + n * 104729 + rounds);
    let best = null;
    for (let i = 0; i < attempts; i++) {
      const res = buildOnce(n, rounds, rng, cands);
      if (!best || res.cost < best.cost) best = res;
    }
    return best.rounds;
  }

  /** Optælling pr. spiller og pr. par, til oversigten og til tests. */
  function stats(n, schedule) {
    const games = new Array(n + 1).fill(0);
    const pauses = new Array(n + 1).fill(0);
    const partners = {};
    const opponents = {};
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
    return {
      games: games.slice(1),
      pauses: pauses.slice(1),
      partnerCounts: allPairs.map((k) => partners[k] || 0),
      opponentCounts: allPairs.map((k) => opponents[k] || 0),
      consecutivePauses,
    };
  }

  /** Foreslået antal runder til ca. 2 timer med kampe til 21. */
  const DEFAULT_ROUNDS = { 4: 9, 5: 10, 6: 9, 7: 9, 8: 10 };

  return { generate, stats, candidateMatches, DEFAULT_ROUNDS };
});
