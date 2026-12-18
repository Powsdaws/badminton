// Kør med:  node --test
const test = require("node:test");
const assert = require("node:assert");
const { generate, stats, DEFAULT_ROUNDS } = require("../schedule.js");

const spread = (arr) => Math.max(...arr) - Math.min(...arr);

test("hver runde er en gyldig kamp", () => {
  for (const n of [4, 5, 6]) {
    for (let rounds = 1; rounds <= 20; rounds++) {
      for (const r of generate(n, rounds, 3, 30)) {
        const all = [...r.teamA, ...r.teamB, ...r.rest].sort((a, b) => a - b);
        assert.deepStrictEqual(all, Array.from({ length: n }, (_, i) => i + 1));
        assert.strictEqual(r.teamA.length, 2);
        assert.strictEqual(r.teamB.length, 2);
      }
    }
  }
});

test("pauser er jævnt fordelt og aldrig to i træk, for 1-20 runder", () => {
  for (const n of [5, 6]) {
    for (let rounds = 1; rounds <= 20; rounds++) {
      const s = stats(n, generate(n, rounds, 1));
      assert.ok(spread(s.pauses) <= 1, `${n}/${rounds} pauser: ${s.pauses}`);
      assert.strictEqual(s.consecutivePauses, 0, `${n}/${rounds}`);
    }
  }
});

test("5 spillere: altid præcis 4 kampe mellem pauserne, for 1-24 runder", () => {
  for (let rounds = 1; rounds <= 24; rounds++) {
    for (const seed of [1, 2, 3]) {
      const s = stats(5, generate(5, rounds, seed));
      assert.ok(s.gapsBetweenPauses.every((g) => g === 4), `${rounds}/${seed}: ${s.gapsBetweenPauses}`);
      assert.ok(s.longestStreak <= 4, `${rounds}/${seed}: længste stime ${s.longestStreak}`);
    }
  }
});

test("6 spillere: højst 3 kampe i træk og ny pause-makker hver gang, for 1-24 runder", () => {
  for (let rounds = 1; rounds <= 24; rounds++) {
    for (const seed of [1, 2, 3]) {
      const s = stats(6, generate(6, rounds, seed));
      const where = `${rounds} runder, seed ${seed}`;
      assert.ok(s.longestStreak <= 3, `${where}: længste stime ${s.longestStreak}`);
      assert.ok(s.gapsBetweenPauses.every((g) => g >= 1), `${where}: pause to gange i træk`);
      assert.strictEqual(s.sameRestPartnerTwice, 0, `${where}: samme pause-makker to gange i træk`);
      assert.ok(spread(s.pauses) <= 1, `${where}: pauser ${s.pauses}`);
    }
  }
});

test("6 spillere, 9 runder: 9 forskellige pause-par og sjældent kun 1 kamp mellem pauser", () => {
  for (const seed of [1, 2, 3, 99]) {
    const s = stats(6, generate(6, 9, seed));
    assert.ok(s.restPairCounts.every((c) => c === 1), "pause-par: " + s.restPairCounts);
    const ones = s.gapsBetweenPauses.filter((g) => g === 1).length;
    assert.ok(ones <= 4, `${ones} gange kun 1 kamp mellem pauser (af ${s.gapsBetweenPauses.length})`);
  }
});

test("standard på 15 runder (kampe til 15) går perfekt op", () => {
  for (const seed of [1, 2, 3]) {
    const s4 = stats(4, generate(4, 15, seed));
    assert.ok(s4.partnerCounts.every((c) => c === 5), "4 spillere, makkere: " + s4.partnerCounts);

    const s5 = stats(5, generate(5, 15, seed));
    assert.ok(s5.partnerCounts.every((c) => c === 3), "5 spillere, makkere: " + s5.partnerCounts);
    assert.deepStrictEqual(s5.pauses, [3, 3, 3, 3, 3]);

    const s6 = stats(6, generate(6, 15, seed));
    assert.ok(s6.partnerCounts.every((c) => c === 2), "6 spillere, makkere: " + s6.partnerCounts);
    assert.strictEqual(s6.restPairCounts.length, 15, "alle 15 pause-par bruges");
    assert.ok(s6.restPairCounts.every((c) => c === 1), "pause-par: " + s6.restPairCounts);
  }
});

test("samme seed giver samme skema", () => {
  assert.deepStrictEqual(generate(6, 9, 42), generate(6, 9, 42));
});

for (const n of [4, 5, 6]) {
  for (const seed of [1, 2, 3, 99, 12345]) {
    test(`${n} spillere, ${DEFAULT_ROUNDS[n]} runder, seed ${seed}: fair fordeling`, () => {
      const s = stats(n, generate(n, DEFAULT_ROUNDS[n], seed));
      assert.ok(spread(s.pauses) <= 1, "pauser: " + s.pauses);
      assert.ok(spread(s.games) <= 1, "kampe: " + s.games);
      assert.strictEqual(s.consecutivePauses, 0, "pause to runder i træk");
      assert.ok(spread(s.partnerCounts) <= 1, "makkere: " + s.partnerCounts);
    });
  }
}

test("4 spillere, 9 runder: alle er makkere præcis 3 gange", () => {
  const s = stats(4, generate(4, 9, 1));
  assert.deepStrictEqual(s.partnerCounts, [3, 3, 3, 3, 3, 3]);
});

test("5 spillere, 10 runder: alle er makkere præcis 2 gange og holder 2 pauser", () => {
  const s = stats(5, generate(5, 10, 1));
  assert.ok(s.partnerCounts.every((c) => c === 2), "makkere: " + s.partnerCounts);
  assert.deepStrictEqual(s.pauses, [2, 2, 2, 2, 2]);
});

test("6 spillere, 15 runder: alle er makkere præcis 2 gange", () => {
  const s = stats(6, generate(6, 15, 1));
  assert.ok(s.partnerCounts.every((c) => c === 2), "makkere: " + s.partnerCounts);
  assert.deepStrictEqual(s.pauses, [5, 5, 5, 5, 5, 5]);
  assert.strictEqual(s.consecutivePauses, 0);
});

test("generering er hurtig nok til browseren", () => {
  const t0 = Date.now();
  generate(6, 20, 7);
  assert.ok(Date.now() - t0 < 1500, "tog " + (Date.now() - t0) + " ms");
});
