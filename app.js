(function () {
  "use strict";

  const S = window.BadmintonSchedule;
  const PLAYER_OPTIONS = [4, 5, 6];
  const POINTS = 15; // kampe spilles til 15
  const MIN_PER_ROUND = 8; // en double til 15 inkl. skift
  const MAX_ROUNDS = 24;
  const STORE = "badminton-rotation";

  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
  })();

  const state = {
    n: PLAYER_OPTIONS.includes(saved.n) ? saved.n : 5,
    rounds: null,
    roundsTouched: false,
    seed: 1,
    names: Array.isArray(saved.names) ? saved.names.slice(0, 8) : [],
  };
  state.rounds = S.DEFAULT_ROUNDS[state.n];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify({ n: state.n, names: state.names })); } catch {}
  }

  // ---------- kontroller ----------

  function renderPlayerButtons() {
    $("players").innerHTML = PLAYER_OPTIONS.map((n) =>
      `<button type="button" role="radio" aria-checked="${n === state.n}" data-n="${n}">${n}</button>`
    ).join("");
  }

  function renderNameInputs() {
    const list = $("names");
    list.innerHTML = "";
    for (let i = 0; i < state.n; i++) {
      const li = document.createElement("li");
      li.innerHTML = `<span class="num">${i + 1}</span>
        <input type="text" maxlength="18" autocomplete="off" placeholder="Spiller ${i + 1}" aria-label="Navn på spiller ${i + 1}">`;
      const input = li.querySelector("input");
      input.value = state.names[i] || "";
      input.addEventListener("input", () => {
        state.names[i] = input.value;
        persist();
        renderSheet();
      });
      list.appendChild(li);
    }
  }

  function formatDuration(min) {
    const h = Math.floor(min / 60), m = min % 60;
    if (!h) return `${m} min`;
    return m ? `${h} t ${m} min` : `${h} t`;
  }

  function renderRoundsControl() {
    $("rounds").value = state.rounds;
    $("rounds-hint").textContent =
      `Ca. ${formatDuration(state.rounds * MIN_PER_ROUND)} med kampe til ${POINTS}.`;
  }

  function setRounds(v) {
    const r = Math.max(1, Math.min(MAX_ROUNDS, Math.round(Number(v) || 1)));
    state.rounds = r;
    state.roundsTouched = true;
    renderRoundsControl();
    renderSheet();
  }

  // ---------- papiret ----------

  function nameOf(p) {
    return (state.names[p - 1] || "").trim();
  }

  function playerChip(p) {
    const name = nameOf(p);
    return `<span class="chip"><span class="num">${p}</span>${name ? `<span class="nm">${esc(name)}</span>` : ""}</span>`;
  }

  function team(t) {
    return `<div class="team">${playerChip(t[0])}<span class="amp">&amp;</span>${playerChip(t[1])}</div>`;
  }

  function renderSheet() {
    const { n, rounds } = state;
    const schedule = S.generate(n, rounds, state.seed);
    const stats = S.stats(n, schedule);
    const hasRest = n > 4;
    const anyNames = state.names.slice(0, n).some((x) => x && x.trim());

    const players = Array.from({ length: n }, (_, i) => {
      const name = nameOf(i + 1);
      return `<div class="roster-item"><span class="num big">${i + 1}</span>
        <span class="line">${name ? esc(name) : ""}</span></div>`;
    }).join("");

    const rows = schedule.map((r, i) => `
      <tr>
        <td class="rn">${i + 1}</td>
        <td>${team(r.teamA)}</td>
        <td class="vs">mod</td>
        <td>${team(r.teamB)}</td>
        ${hasRest ? `<td class="rest">${r.rest.map(playerChip).join("")}</td>` : ""}
        <td class="score"><span class="blank"></span><span class="dash">–</span><span class="blank"></span></td>
      </tr>`).join("");

    const summary = Array.from({ length: n }, (_, i) => `
      <tr>
        <td>${playerChip(i + 1)}</td>
        <td class="c">${stats.games[i]}</td>
        ${hasRest ? `<td class="c">${stats.pauses[i]}</td>` : ""}
        <td class="write"></td>
      </tr>`).join("");

    const sheet = $("sheet");
    sheet.innerHTML = `
      <header class="sheet-head">
        <div>
          <p class="kicker">Badminton · double · én bane · kampe til ${POINTS}</p>
          <h2>${n} spillere <span class="sep">/</span> ${rounds} runder</h2>
        </div>
        <div class="date">Dato <span class="line"></span></div>
      </header>

      <div class="roster" style="--cols:${n}">${players}</div>

      <table class="rounds">
        <thead>
          <tr>
            <th class="rn">#</th>
            <th>Hold</th>
            <th></th>
            <th>Hold</th>
            ${hasRest ? "<th>Pause</th>" : ""}
            <th class="score">Resultat</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <footer class="sheet-foot">
        <table class="summary">
          <thead><tr><th>Spiller</th><th class="c">Kampe</th>${hasRest ? '<th class="c">Pauser</th>' : ""}<th>Sejre</th></tr></thead>
          <tbody>${summary}</tbody>
        </table>
        <p class="credit">Skemaet fordeler kampe, pauser og makkere så jævnt som muligt.
          ${location.host ? `Lav dit eget på <strong>${esc(location.host)}</strong>` : ""}</p>
      </footer>`;

    // Vælg den luftigste opsætning, der stadig kan være på én A4-side.
    const levels = anyNames
      ? ["stack", "stack compact", "", "compact", "dense", "tiny dense"]
      : ["", "compact", "dense", "tiny dense"];
    for (const level of levels) {
      sheet.className = `sheet ${level}`;
      if (sheet.scrollHeight <= sheet.clientHeight + 1) break;
    }
  }

  // ---------- hændelser ----------

  $("players").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-n]");
    if (!btn) return;
    state.n = Number(btn.dataset.n);
    if (!state.roundsTouched) state.rounds = S.DEFAULT_ROUNDS[state.n];
    persist();
    renderPlayerButtons();
    renderNameInputs();
    renderRoundsControl();
    renderSheet();
  });

  $("rounds-minus").addEventListener("click", () => setRounds(state.rounds - 1));
  $("rounds-plus").addEventListener("click", () => setRounds(state.rounds + 1));
  $("rounds").addEventListener("change", (e) => setRounds(e.target.value));

  $("shuffle").addEventListener("click", () => {
    state.seed = Math.floor(Math.random() * 1e9) + 2;
    renderSheet();
  });

  $("print").addEventListener("click", () => window.print());

  renderPlayerButtons();
  renderNameInputs();
  renderRoundsControl();
  renderSheet();
})();
