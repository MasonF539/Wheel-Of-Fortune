(function registerWheelOfFortune() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const vowels = "AEIOU";
  const playerColors = ["#ed5058", "#efc84c", "#4a9dec", "#45bd7b", "#b179e2", "#f09249", "#39c2bb", "#ed78ad"];
  const segmentColors = ["#c73250", "#df3738", "#121827", "#f3c74b", "#218ac2", "#151b2b", "#49b54b", "#de5ca9", "#15894e", "#ee8738", "#6340a4", "#24a1ab"];
  const zoomDuration = 320;
  const specialNames = { "bankrupt": "Bankrupt", "lose-turn": "Lose a Turn", "free-play": "Free Play" };
  const money = value => `$${Number(value || 0).toLocaleString("en-US")}`;
  const wedgeName = wedge => wedge.type === "cash" ? money(wedge.value) : specialNames[wedge.type];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const normalize = angle => (angle % 360 + 360) % 360;
  const now = () => performance.now();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function svg(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }

  function point(angle, radius) {
    const radians = angle * Math.PI / 180;
    return `${(220 + Math.cos(radians) * radius).toFixed(3)} ${(220 + Math.sin(radians) * radius).toFixed(3)}`;
  }

  function elapsed(clock) {
    return clock.base + (clock.paused ? 0 : Math.max(0, now() - clock.receivedAt));
  }

  function syncClock(clock, item, paused) {
    if (!item) return null;
    const continuous = clock?.item.id === item.id && clock.paused === paused && clock.item.pausedAt === item.pausedAt;
    // Equal-revision updates can carry a newer sample. A pause boundary uses the server's frozen sample.
    const base = continuous ? Math.max(item.elapsedMs, elapsed(clock)) : item.elapsedMs;
    return { item, base, paused, receivedAt: now() };
  }

  function spinAngle(spin, time, handoff = null) {
    const progress = clamp(time / spin.spinDurationMs, 0, 1);
    const eased = 1 - (1 - progress) ** 3;
    const shift = handoff?.id === spin.id ? handoff.shift : 0;
    const correction = handoff?.id === spin.id ? handoff.correction : 0;
    return spin.startAngle + spin.dragDistanceDegrees + shift
      + (spin.travelDegrees - spin.dragDistanceDegrees) * eased + correction * (1 - eased);
  }

  function phraseRows(phrase) {
    const words = [];
    [...phrase].forEach((char, index, characters) => {
      if (/\s/.test(char)) return;
      if (index === 0 || /\s/.test(characters[index - 1]) || words.at(-1).length === 12) words.push([]);
      words.at(-1).push(index);
    });
    // Center short phrases over the two widest rows. Keep whole words together when possible.
    if (words.length === 1 && words[0].length <= 12) return [[], words[0], [], []];
    if (words.length > 1) {
      let split = 0, imbalance = Infinity;
      for (let i = 1; i < words.length; i++) {
        const lengths = [words.slice(0, i), words.slice(i)].map(group => group.flat().length + group.length - 1);
        if (Math.max(...lengths) <= 12 && Math.abs(lengths[0] - lengths[1]) < imbalance) {
          split = i;
          imbalance = Math.abs(lengths[0] - lengths[1]);
        }
      }
      const join = group => group.flatMap((word, i) => i ? [null, ...word] : word);
      if (split) return [[], join(words.slice(0, split)), join(words.slice(split)), []];
    }
    const rows = [[], [], [], []];
    words.forEach(word => {
      const row = rows.findLastIndex(line => line.length > 0);
      const index = Math.max(0, row);
      const capacity = index === 0 || index === 3 ? 10 : 12;
      if (!rows[index].length && word.length <= capacity) rows[index].push(...word);
      else if (rows[index].length + word.length + 1 <= capacity) rows[index].push(null, ...word);
      else rows[index + 1]?.push(...word);
    });
    return rows;
  }

  window.GameHubRegisterGameClientModule("wheel-of-fortune", {
    mount(context) {
      const root = context.root;
      const $ = selector => root.querySelector(selector);
      const find = name => $("[data-" + name + "]");
      const game = find("wheel-game");
      const gameContext = find("game-context");
      const board = find("board");
      const puzzle = find("puzzle");
      const wheelView = find("spin-view");
      const wheelSvg = find("spin-wheel");
      const rotor = find("wheel-rotor");
      const hub = find("hub-rotor");
      const flipper = find("spin-pointer");
      const spinButton = find("spin");
      const cancelSpin = find("cancel-spin");
      const wheelSlot = find("wheel-slot");
      const wheelHome = wheelView.parentElement;
      const purchase = find("buy-vowel");
      const chooseVowel = find("choose-vowel");
      const solveInput = find("solve-input");
      const solveButton = $("[data-solve-form] button");
      const modal = find("score-modal");
      const backdrop = find("modal-backdrop");
      const closeButton = find("score-close");
      const chat = find("chat");
      const spectatorsEl = find("spectators");
      const announcement = find("announcement");
      const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      const mobileLayout = window.matchMedia?.("(max-width: 850px)");
      const buttons = new Map();
      const vowelButtons = new Map();
      const quickButtons = [];
      const chatHistory = [];
      let state;
      let wheelKey;
      let winningOutline;
      let spinClock;
      let spinHandoff;
      let revealClock;
      let earlySpin;
      let highestEventSequence = 0;
      let hostPaused;
      let request;
      let preview = false;
      let drag;
      let frame;
      let boundary;
      let idleTimer;
      let idleDeadline;
      let idleRemaining = 2000;
      let selectedVowel;
      let selectedPanel = "chat";
      let previousFocus;
      let modalOpen = false;
      let destroyed = false;
      let lastAnnouncement;
      const cleanup = [];

      function listen(target, type, handler) {
        target.addEventListener(type, handler);
        cleanup.push(() => target.removeEventListener(type, handler));
      }

      const isPaused = () => hostPaused ?? state?.isPaused;
      const ownTurn = () => state?.currentPlayerId === context.memberId && context.role !== "spectator";
      const canControl = () => ownTurn() && state.canAct && state.phase === "playing" && !isPaused()
        && state.players.some(player => player.id === context.memberId && player.isConnected && !player.hasLeft);
      const active = () => canControl() && !state.reveal && !earlySpin && !request;
      const normalChoice = () => active() && !state.choice;
      const usableLetter = letter => !state.guesses.includes(letter.toLowerCase());
      const currentPlayer = () => state?.players.find(player => player.id === state.currentPlayerId);
      const playerName = () => currentPlayer()?.name || "The current player";
      const updateText = (node, value) => {
        if (node.textContent !== value) node.textContent = value;
      };

      function announce(message, key) {
        if (key === lastAnnouncement) return;
        lastAnnouncement = key;
        updateText(announcement, message);
      }

      function buildWheel(wheel) {
        const key = JSON.stringify(wheel);
        if (key === wheelKey) return;
        wheelKey = key;
        rotor.replaceChildren();
        wheel.forEach((wedge, index) => {
          const start = index * 30 - 90;
          const middle = start + 15;
          const [x, y] = point(middle, 131).split(" ");
          const special = wedge.type !== "cash";
          rotor.append(svg("path", {
            d: `M220 220 L${point(start, 188)} A188 188 0 0 1 ${point(start + 30, 188)} Z`,
            fill: wedge.type === "bankrupt" || wedge.type === "lose-turn" ? "#121827"
              : wedge.type === "free-play" ? "#15894e" : segmentColors[index],
            stroke: "#fff1bd", "stroke-width": 2, "data-wheel-index": index,
            "data-wedge-type": wedge.type, "aria-hidden": true
          }));
          // A radial baseline travels from the inner part of the sector toward its rim.
          const label = svg("text", {
            x, y, transform: `rotate(${middle} ${x} ${y})`, "text-anchor": "middle",
            "dominant-baseline": "central", class: special ? "wheel-label special" : "wheel-label",
            "data-wheel-label-index": index, "aria-hidden": true
          });
          label.textContent = wedgeName(wedge).toUpperCase();
          rotor.append(label);
        });
        winningOutline = svg("path", {
          class: "landing-highlight", "data-winning-highlight": "", fill: "none", stroke: "#fff7ca",
          "stroke-width": 3.4, "stroke-linejoin": "round", "aria-hidden": true
        });
        rotor.append(winningOutline);
        for (let i = 0; i < 36; i++) {
          const [cx, cy] = point(-90 + i * 10, 203).split(" ");
          rotor.append(svg("circle", {
            cx, cy, r: 4.1, class: i % 3 === 0 ? "wheel-peg boundary-peg" : "wheel-peg interior-peg",
            fill: "#fff0ae", stroke: "#754d21", "stroke-width": 1.7, "aria-hidden": true
          }));
        }
      }

      function showOutline(index) {
        if (index == null) {
          winningOutline.removeAttribute("d");
          return;
        }
        const start = index * 30 - 90;
        const end = start + 30;
        const inner = 56.5;
        winningOutline.setAttribute("data-selected-index", String(index));
        winningOutline.setAttribute("d", `M${point(start, inner)} L${point(start, 188)} A188 188 0 0 1 ${point(end, 188)} L${point(end, inner)} A${inner} ${inner} 0 0 0 ${point(start, inner)} Z`);
      }

      function orientWheel(angle, moving) {
        const rotation = `rotate(${angle} 220 220)`;
        rotor.setAttribute("transform", rotation);
        hub.setAttribute("transform", rotation);
        // The nearest peg is at the tip when phase is zero. It pushes the tip
        // aside and the flipper returns before the next peg, from the same angle.
        const offset = (normalize(angle + 5) % 10) - 5;
        const width = offset < 0 ? 1.2 : 2.8;
        const contact = clamp(1 - Math.abs(offset) / width, 0, 1);
        const deflection = moving && !motion?.matches ? -14 * contact : 0;
        flipper.setAttribute("transform", `rotate(${deflection} 210 -17)`);
      }

      function buildRays() {
        const layer = find("ray-layer");
        // Two clear, rounded fans match the reference: a wide soft halo behind
        // a narrower bright fan. Vary ray length and opacity, not placement.
        [96, 52].forEach((count, index) => {
          const group = svg("g", { class: index ? "ray-bright" : "ray-soft" });
          const reach = index ? 115 : 104;
          const spread = index ? 205 : 250;
          for (let i = 0; i < count; i++) {
            const t = i / (count - 1);
            const x = 300 - spread + 2 * spread * t;
            const edge = Math.abs(2 * t - 1);
            const length = reach * (1 - .58 * edge * edge) * (.82 + ((i * 37 + index * 13) % 17) / 100);
            const bend = (t - .5) * (index ? 20 : 30);
            const opacity = (index ? .66 : .34) * (1 - .72 * edge);
            group.append(svg("path", {
              d: `M300 110 Q${(300 + (x - 300) * .42).toFixed(1)} ${(110 - length * .55 + bend).toFixed(1)} ${x.toFixed(1)} ${(110 - length).toFixed(1)}`,
              opacity
            }));
          }
          layer.append(group);
        });
      }

      function renderPlayers() {
        const rows = [find("players"), find("players-bottom")];
        updateText(gameContext, `GAMEHUB · ${state.players.length} PLAYERS`);
        rows.forEach(row => row.replaceChildren());
        state.players.forEach((player, index) => {
          const current = player.id === state.currentPlayerId;
          const card = el("div", `player-card${current ? " is-active" : ""}`);
          const name = `${player.avatar || ""} ${player.id === context.memberId ? "You" : player.name}`.trim();
          card.style.setProperty("--player-color", playerColors[index % playerColors.length]);
          if (current) card.setAttribute("aria-current", "true");
          card.append(el("span", "player-name", current ? `${name} · Up now` : name),
            el("strong", "player-score", money(player.score)),
            el("span", "player-status", player.hasLeft ? "Left" : !player.isConnected ? "Disconnected" : current ? "Playing" : "Waiting"));
          rows[index < 4 ? 0 : 1].append(card);
        });
        rows[1].hidden = state.players.length < 5;
      }

      function renderPhrase(revealTime) {
        const phrase = [...state.maskedPhrase];
        const reveal = revealClock?.item;
        const completed = reveal ? Math.min(reveal.positions.length, Math.floor(revealTime / reveal.stepDurationMs)) : 0;
        const revealPositions = new Map(reveal?.positions.map((position, step) => [position, step]));
        const cells = [];
        phraseRows(state.maskedPhrase).forEach((row, rowIndex) => {
          const narrow = rowIndex === 0 || rowIndex === 3;
          const offset = Math.floor((12 - row.length) / 2);
          for (let col = 0; col < 12; col++) {
            const corner = narrow && (col === 0 || col === 11) && row.length <= 10;
            const index = row[col - offset];
            if (index == null) {
              const unused = el("span", corner ? "tile corner" : "tile rosette", "✺");
              unused.setAttribute("aria-hidden", "true");
              cells.push(unused);
              continue;
            }
            const step = revealPositions.get(index);
            const flipping = step === completed;
            const letter = step == null ? phrase[index] : step < completed
              ? (phrase[index] === "_" ? reveal.letter.toUpperCase() : phrase[index]) : "_";
            const tile = el("span", flipping ? "tile flipping" : letter === "_" ? "tile blank" : "tile", letter === "_" ? "" : letter.toUpperCase());
            tile.setAttribute("data-position", String(index));
            if (letter === "_") {
              tile.setAttribute("role", "img");
              tile.setAttribute("aria-label", flipping ? "Revealing a letter" : "Blank");
            }
            cells.push(tile);
          }
        });
        puzzle.replaceChildren(...cells);
        updateText(find("category"), state.category);
        if (state.noMoreVowels) find("no-vowels").removeAttribute("hidden");
        else find("no-vowels").setAttribute("hidden", "");
      }

      function renderControls(stage) {
        const canAct = active() && stage !== "spinning" && stage !== "landing";
        const canSpin = canAct && !state.choice;
        const buying = state.choice === "vowel";
        const freePlay = state.choice === "free-play";
        const selectingVowel = buying || freePlay;
        const balance = currentPlayer()?.score ?? 0;
        const cost = freePlay ? 0 : 250;
        const pause = isPaused();
        const reveal = revealClock?.item;
        const spin = spinClock?.item;
        const visibleResult = spin && (stage === "landing" || state.choice === "cash" || freePlay);
        let title = ownTurn() ? "Choose an action" : `${playerName()}'s turn`;
        let help = ownTurn() ? "Spin, buy a vowel, or solve the phrase." : "Watch the puzzle as the turn plays out.";
        let kicker = ownTurn() ? "Your turn" : "";
        let statusKey = `turn:${state.currentPlayerId}:${state.choice || ""}:${state.spinSequence}:${state.revealSequence}`;
        if (state.phase === "complete") {
          title = "Game complete";
          help = state.result?.winnerIds?.length ? "Final scores are in the scoreboard." : "The game ended without a winner.";
        } else if (pause) {
          title = "Game paused";
          help = "Play will continue when the game resumes.";
          statusKey += ":paused";
        } else if (stage === "spinning" && !motion?.matches) {
          title = "Wheel spinning…";
          help = "Hold tight — your result is on the way.";
          kicker = spin.dragDistanceDegrees ? "Spin · in progress" : "Auto spin · in progress";
          statusKey = `spin:${spin.id}`;
        } else if (stage === "landing" || stage === "spinning") {
          title = spin.wedge.type === "cash" ? "Choose a consonant" : wedgeName(spin.wedge);
          help = spin.wedge.type === "cash"
            ? `After landing, guess an unused consonant for ${wedgeName(spin.wedge)} per match.`
            : "The result takes effect when the landing completes.";
          kicker = "";
          statusKey = `landing:${spin.id}`;
        } else if (reveal) {
          const step = Math.min(reveal.positions.length, Math.floor(elapsed(revealClock) / reveal.stepDurationMs) + 1);
          title = `${reveal.letter.toUpperCase()} · ${step} of ${reveal.positions.length}`;
          help = "One tile turns blue at a time.";
          kicker = "Letter reveal";
          statusKey = `reveal:${reveal.id}`;
        } else if (buying) {
          title = ownTurn() ? "Want to buy a vowel?" : `${playerName()} is buying a vowel`;
          help = "Choose any unused vowel for $250.";
          kicker = ownTurn() ? `Your turn · ${money(balance)} available` : "Vowel purchase";
          statusKey = `purchase:${state.currentPlayerId}:${state.revision}`;
        } else if (state.choice === "cash") {
          title = "Choose a consonant";
          help = `Guess one unused consonant for ${money(state.pendingSpin)} per match.`;
        } else if (freePlay) {
          title = "Free Play";
          help = "Guess a consonant for $500 per match, choose a free vowel, or solve. A miss keeps the turn.";
        } else if (preview) {
          title = "Drag to spin";
          help = "Drag clockwise and release, or wait for the automatic spin.";
          statusKey += ":drag";
        } else if (state.noMoreVowels) {
          title = "All vowels used";
          help = ownTurn() ? "Spin or solve the phrase." : `${playerName()} can spin or solve.`;
          kicker = "Vowels";
        } else if (!state.currentPlayerId) {
          title = "Waiting for players";
          help = "Play resumes when a player reconnects.";
          kicker = "";
        }

        game.classList.toggle("is-vowel", buying);
        game.classList.toggle("is-reveal", !!reveal);
        game.classList.toggle("is-no-vowels", state.noMoreVowels && !state.choice && !reveal && !pause);
        game.classList.toggle("is-turning", stage === "spinning" && !pause && !motion?.matches);
        updateText(find("action-title"), title);
        updateText(find("action-help"), help);
        updateText(find("action-kicker"), kicker.toUpperCase());
        find("reveal-cadence").hidden = !reveal || pause;
        find("balance").hidden = !buying || !ownTurn();
        if (buying && ownTurn()) updateText(find("balance"), `Balance after purchase: ${money(balance - 250)}. You can buy again or spin after a hit.`);
        const cash = (stage === "landing" && spin.wedge.type === "cash") || state.choice === "cash";
        find("quick-letters").hidden = !cash;
        if (cash) {
          const candidates = [...new Set("RSTLN" + alphabet)].filter(letter => !vowels.includes(letter) && usableLetter(letter));
          quickButtons.forEach((button, index) => {
            button.hidden = !candidates[index];
            button.disabled = !canAct;
            updateText(button, candidates[index] || "");
          });
        }
        updateText(find("letter-state"), reveal ? "During reveal" : state.choice === "cash" || freePlay ? "One guess per spin" : "After spin");
        const result = find("spin-result");
        result.hidden = !visibleResult && !(stage === "spinning" && motion?.matches);
        if (!result.hidden) {
          updateText(find("result-value"), wedgeName(spin.wedge));
          updateText(find("result-effect"), {
            cash: "Cash wedge at the flipper",
            bankrupt: "Lose your winnings and pass the turn",
            "lose-turn": "Pass the turn",
            "free-play": "One protected choice"
          }[spin.wedge.type]);
        }
        const announceText = reveal && !pause ? `Revealing ${reveal.positions.length} matches for ${reveal.letter.toUpperCase()}.`
          : statusKey.startsWith("landing:") ? `The wheel landed on ${wedgeName(spin.wedge)}.`
          : buying && !pause ? `${playerName()} is buying a vowel.`
          : !state.choice && !stage && !preview && state.currentPlayerId && state.phase === "playing" && !pause
            ? `${ownTurn() ? "Your turn." : `${playerName()}'s turn.`}${state.noMoreVowels ? " No more vowels." : ""}`
            : title;
        announce(announceText, statusKey + (state.noMoreVowels ? ":no-vowels" : ""));

        spinButton.hidden = preview || !!state.choice || !!reveal || !!stage || state.phase === "complete";
        spinButton.disabled = !canSpin;
        updateText(spinButton, stage === "spinning" ? "Spin locked" : state.noMoreVowels ? "Spin again" : "Spin the wheel");
        purchase.hidden = preview || !!stage || !!state.choice || !!reveal || state.noMoreVowels || state.phase === "complete";
        purchase.disabled = !canSpin || balance < 250;
        cancelSpin.hidden = !preview;
        solveInput.disabled = solveButton.disabled = !canAct || preview || (!!state.choice && !freePlay);
        find("vowels").hidden = !selectingVowel;
        for (const [letter, button] of vowelButtons) {
          button.disabled = !canAct || !selectingVowel || !usableLetter(letter);
          button.setAttribute("aria-pressed", String(selectedVowel === letter));
          updateText(button.querySelector("small"), cost ? "$250" : "Free");
        }
        chooseVowel.hidden = !selectingVowel;
        chooseVowel.disabled = !canAct || !selectedVowel || !usableLetter(selectedVowel);
        updateText(chooseVowel, selectedVowel ? (cost ? `Buy ${selectedVowel} · $250` : `Choose ${selectedVowel} · Free`) : "Choose a vowel");
        for (const [letter, button] of buttons) {
          const used = !usableLetter(letter);
          button.classList.toggle("is-vowel-key", vowels.includes(letter));
          button.disabled = !canAct || preview || (!freePlay && state.choice !== "cash") || used || vowels.includes(letter);
          button.classList.toggle("used", used);
          button.setAttribute("aria-label", used ? `${letter}, already guessed` : `Guess ${letter}`);
        }
        const outcome = find("outcome");
        outcome.hidden = state.phase !== "complete";
        const winners = state.players.filter(player => state.result?.winnerIds.includes(player.id));
        if (!outcome.hidden) updateText(outcome, winners.length ? `🏆 ${winners.map(p => `${p.avatar || ""} ${p.name}`.trim()).join(" · ")} ${winners.length === 1 ? "wins" : "tie"}!` : "Game complete · no winner");
      }

      function clearMotion() {
        if (frame != null) window.cancelAnimationFrame(frame);
        frame = undefined;
        clearTimeout(boundary);
        boundary = undefined;
      }

      function drawZoom(time) {
        const progress = clamp(time / zoomDuration, 0, 1);
        wheelView.style.setProperty("--landing-progress", String(1 - (1 - progress) ** 3));
      }

      function drawZoomFrame() {
        frame = undefined;
        const time = elapsed(spinClock) - spinClock.item.spinDurationMs;
        if (time >= zoomDuration) {
          renderPresentation();
          return;
        }
        drawZoom(time);
        frame = window.requestAnimationFrame(drawZoomFrame);
      }

      function renderPresentation() {
        clearMotion();
        const spin = spinClock?.item;
        const time = spin ? elapsed(spinClock) : 0;
        const duration = spin?.spinDurationMs;
        const total = duration + spin?.landingDurationMs;
        const stage = !spin || time >= total ? "" : time < duration ? "spinning" : "landing";
        const staticResult = stage && motion?.matches;
        const viewing = !!(preview || stage);
        const mobileIdleWheel = !!mobileLayout?.matches && !viewing && state.phase === "playing";
        if ((viewing || mobileIdleWheel) && wheelView.parentElement !== wheelSlot) wheelSlot.append(wheelView);
        else if (!viewing && !mobileIdleWheel && wheelView.parentElement !== wheelHome) wheelHome.append(wheelView);
        wheelView.hidden = !viewing && !mobileIdleWheel;
        wheelView.tabIndex = viewing ? 0 : -1;
        find("phrase-board").hidden = false;
        board.classList.toggle("spin-board", viewing);
        game.classList.toggle("is-spinning", viewing);
        game.classList.toggle("is-active-spin", !!stage || preview);
        game.classList.toggle("is-landing", stage === "landing" || !!staticResult);
        wheelView.classList.toggle("is-ready", preview);
        const zoomed = stage === "landing" && !motion?.matches;
        wheelView.classList.toggle("is-zoomed", zoomed);
        if (zoomed) drawZoom(time - duration);
        wheelSvg.setAttribute("aria-label", stage === "landing" || staticResult
          ? `Wheel landed on ${wedgeName(spin.wedge)}`
          : stage === "spinning" ? "Wheel spinning" : "Wheel. Drag clockwise to spin, press Enter or Space to spin automatically, or Escape to cancel.");
        if (spin && stage) {
          const moving = stage === "spinning" && !staticResult && !isPaused() && !spinClock.paused;
          orientWheel(staticResult ? spin.endAngle : spinAngle(spin, time, spinHandoff), moving);
          showOutline(stage === "landing" || staticResult ? spin.wheelIndex : null);
          if (moving) {
            frame = window.requestAnimationFrame(drawSpinFrame);
          } else if (!spinClock.paused && !isPaused()) {
            if (zoomed && time < duration + zoomDuration) frame = window.requestAnimationFrame(drawZoomFrame);
            else boundary = setTimeout(renderPresentation, Math.max(1, (stage === "spinning" ? duration : total) - time));
          }
        } else {
          showOutline(null);
          const waitingAngle = preview && request?.type === "spin" ? request.previewAngle : null;
          orientWheel(drag ? state.wheelAngle + drag.distance : waitingAngle ?? state.wheelAngle, !!drag && !isPaused());
        }

        renderControls(stage);
        const revealTime = revealClock ? elapsed(revealClock) : 0;
        renderPhrase(revealTime);
        if (revealClock && !revealClock.paused && !isPaused()) {
          const { item } = revealClock;
          const step = Math.floor(revealTime / item.stepDurationMs) + 1;
          if (step <= item.positions.length) {
            boundary = setTimeout(renderPresentation, Math.max(1, step * item.stepDurationMs - revealTime));
          }
        }
      }

      function drawSpinFrame() {
        frame = undefined;
        const spin = spinClock.item;
        const time = elapsed(spinClock);
        if (time >= spin.spinDurationMs) {
          renderPresentation();
          return;
        }
        orientWheel(spinAngle(spin, time, spinHandoff), true);
        frame = window.requestAnimationFrame(drawSpinFrame);
      }

      function clearDrag() {
        if (!drag) return;
        const { id } = drag;
        drag = undefined;
        wheelView.classList.remove("is-dragging");
        if (wheelView.hasPointerCapture(id)) wheelView.releasePointerCapture(id);
      }

      function pointerAngle(event, bounds) {
        return Math.atan2(event.clientY - bounds.y, event.clientX - bounds.x) * 180 / Math.PI;
      }

      function beginDrag(event) {
        if (!preview || !normalChoice() || drag || event.isPrimary === false || event.button !== 0) return;
        const rect = wheelSvg.getBoundingClientRect();
        const bounds = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        const radius = Math.hypot(event.clientX - bounds.x, event.clientY - bounds.y);
        if (radius < rect.width * .12 || radius > rect.width * .51) return;
        event.preventDefault();
        pauseIdleTimer();
        wheelView.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, bounds, angle: pointerAngle(event, bounds), distance: 0, swept: 0, started: now() };
        wheelView.classList.add("is-dragging");
      }

      function moveDrag(event) {
        if (drag?.id !== event.pointerId) return;
        const angle = pointerAngle(event, drag.bounds);
        const delta = normalize(angle - drag.angle + 180) - 180;
        drag.swept += Math.max(0, delta);
        drag.distance = drag.swept;
        drag.angle = angle;
        orientWheel(state.wheelAngle + drag.distance, true);
      }

      function endDrag(event) {
        if (drag?.id !== event.pointerId) return;
        moveDrag(event);
        const { distance, started } = drag;
        clearDrag();
        if (normalChoice() && distance >= 8) {
          clearIdleTimer();
          submit("spin", { dragDistanceDegrees: clamp(distance, 0, 180), dragDurationMs: clamp(now() - started, 100, 3000) }, state.wheelAngle + distance);
        } else { resumeIdleTimer(); renderPresentation(); }
      }

      function cancelDrag(event) {
        if (drag?.id !== event.pointerId) return;
        clearDrag();
        resumeIdleTimer();
        renderPresentation();
      }

      function clearIdleTimer() {
        clearTimeout(idleTimer);
        idleTimer = idleDeadline = undefined;
      }

      function pauseIdleTimer() {
        if (idleTimer == null) return;
        idleRemaining = Math.max(0, idleDeadline - now());
        clearIdleTimer();
      }

      function resumeIdleTimer() {
        if (!preview || drag || request || destroyed || isPaused()) return;
        clearIdleTimer();
        idleDeadline = now() + idleRemaining;
        idleTimer = setTimeout(() => {
          idleTimer = idleDeadline = undefined;
          if (preview && normalChoice() && !drag && !request) submit("spin");
        }, idleRemaining);
      }

      function handoffTo(spin, visualAngle) {
        if (!spin || visualAngle == null) return;
        const authoritativeStart = spin.startAngle + spin.dragDistanceDegrees;
        // Shift by complete turns so the authoritative trajectory starts at or ahead
        // of the released hand. The fading correction then only moves forward.
        const shift = Math.ceil((visualAngle - authoritativeStart) / 360) * 360;
        spinHandoff = { id: spin.id, shift, correction: visualAngle - authoritativeStart - shift };
      }

      async function submit(type, fields = {}, previewAngle = null) {
        if (destroyed || !active() || !Number.isSafeInteger(state.revision)) return;
        clearIdleTimer();
        const token = { type, revision: state.revision, previewAngle };
        request = token;
        renderPresentation();
        try {
          const result = await context.submitAction({ type, payload: { ...fields, revision: token.revision } });
          if (!result.success && !destroyed) {
            if (request === token) request = undefined;
            if (result.message) context.notify(result.message);
          }
        } catch {
          if (!destroyed) {
            if (request === token) request = undefined;
            context.notify("The action could not be sent. Try again.");
          }
        }
        if (!destroyed) renderPresentation();
      }

      function renderScoreboard() {
        const body = find("score-table");
        body.replaceChildren();
        for (const player of state?.players || []) {
          const row = el("tr");
          const ping = el("td", "ping");
          if (Number.isFinite(player.pingMs)) ping.textContent = `${Math.round(player.pingMs)} ms`;
          else {
            const plug = el("span", "ping-missing");
            plug.setAttribute("role", "img");
            plug.setAttribute("aria-label", "No ping supplied");
            const icon = svg("svg", { viewBox: "0 0 24 16", "aria-hidden": true });
            icon.append(svg("path", { d: "M1 8h3M4 5h4v6H4zM8 6h3M8 10h3M23 8h-3M20 5h-4v6h4zM16 6h-3M16 10h-3" }));
            plug.append(icon);
            ping.append(plug);
          }
          row.append(el("td", "", `${player.avatar || ""} ${player.name}`.trim()), el("td", "", money(player.score)), ping);
          body.append(row);
        }
      }

      function selectPanel(name) {
        selectedPanel = name;
        root.querySelectorAll("[data-tab]").forEach(tab => {
          const on = tab.dataset.tab === name && !modalOpen;
          tab.classList.toggle("is-active", on);
          tab.setAttribute("aria-pressed", String(on));
        });
        root.querySelectorAll("[data-panel]").forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
        find("score-open").classList.toggle("is-active", modalOpen);
      }

      function openScoreboard(event) {
        if (destroyed || modalOpen) return;
        const focused = document.activeElement;
        previousFocus = game.contains(focused) ? focused : event.currentTarget;
        modalOpen = true;
        selectPanel(selectedPanel);
        modal.hidden = backdrop.hidden = false;
        modal.classList.add("show");
        backdrop.classList.add("show");
        document.body.classList.add("modal-open", "wheel-scoreboard-open");
        game.inert = true;
        closeButton.focus();
      }

      function closeScoreboard() {
        if (!modalOpen) return;
        modalOpen = false;
        modal.hidden = backdrop.hidden = true;
        modal.classList.remove("show");
        backdrop.classList.remove("show");
        document.body.classList.remove("modal-open", "wheel-scoreboard-open");
        game.inert = false;
        selectPanel(selectedPanel);
        const fallback = find("score-open");
        const restore = previousFocus?.isConnected && !previousFocus.disabled ? previousFocus : fallback;
        restore.focus();
        if (document.activeElement !== restore) fallback.focus();
        previousFocus = undefined;
      }

      function receiveState(next) {
        if (destroyed || !Number.isSafeInteger(next.revision) || (state && next.revision < state.revision)) return;
        const old = state;
        const isNewRevision = !old || next.revision > old.revision;
        if (old && (next.spinSequence < old.spinSequence || next.revealSequence < old.revealSequence)) return;
        const matchedSpinRequest = request?.type === "spin" && next.spin
          && next.spin.sequence === (old?.spinSequence ?? 0) + 1
          && next.spin.playerId === old?.currentPlayerId;
        if (matchedSpinRequest) handoffTo(next.spin, request.previewAngle);
        state = next;
        hostPaused = undefined;
        if (isNewRevision) {
          clearIdleTimer();
          idleRemaining = 2000;
          preview = false;
          request = undefined;
          if (drag) clearDrag();
          if (next.choice !== old?.choice || next.currentPlayerId !== old?.currentPlayerId
            || (next.choice === "free-play" && next.spin?.id !== old?.spin?.id)) selectedVowel = undefined;
        }
        if (earlySpin && (next.spinSequence >= earlySpin.sequence || next.currentPlayerId !== earlySpin.playerId || next.isPaused || next.reveal)) {
          earlySpin = undefined;
        }
        if (next.spin || earlySpin || !canControl() || next.choice) preview = false;
        if (next.isPaused || next.spin || !canControl() || next.choice) {
          clearIdleTimer();
          idleRemaining = 2000;
        }
        buildWheel(next.wheel);
        const spin = next.spin ?? earlySpin;
        spinClock = syncClock(spinClock, spin, next.isPaused || spin?.pausedAt != null);
        revealClock = syncClock(revealClock, next.reveal, next.isPaused || next.reveal?.pausedAt != null);
        if ((next.choice === "vowel" || next.choice === "free-play") && !selectedVowel) {
          selectedVowel = [...vowels].find(usableLetter);
        }
        renderPlayers();
        renderScoreboard();
        renderPresentation();
      }

      function receiveEvent({ type, payload }) {
        if (destroyed || !state || !payload) return;
        if (type === "spin-result" && payload.sequence === state.spinSequence + 1
          && payload.sequence > highestEventSequence && payload.playerId === state.currentPlayerId && !isPaused()) {
          highestEventSequence = payload.sequence;
          if (request?.type === "spin" && request.revision === state.revision && request.previewAngle != null) {
            handoffTo(payload, request.previewAngle);
          }
          clearDrag();
          preview = false;
          earlySpin = payload;
          spinClock = syncClock(null, payload, false);
          renderPresentation();
        } else if (type === "spin-landed" && spinClock?.item.id === payload.id && spinClock.item.sequence === payload.sequence && !isPaused()) {
          // The boundary event may beat the local frame, especially in a background tab.
          if (elapsed(spinClock) < spinClock.item.spinDurationMs) {
            spinClock = { ...spinClock, base: spinClock.item.spinDurationMs, receivedAt: now() };
            renderPresentation();
          }
        }
      }

      function onKeyDown(event) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.key !== "Escape") return;
        if (modalOpen && modal.contains(event.target)) {
          event.preventDefault();
          closeScoreboard();
        } else if (preview && (event.target === board || event.target === wheelView || event.target === cancelSpin)) {
          event.preventDefault();
          closePreview();
        }
      }

      function closePreview() {
        clearIdleTimer();
        idleRemaining = 2000;
        clearDrag();
        preview = false;
        renderPresentation();
        if (!spinButton.disabled) spinButton.focus();
      }

      function receivePlatformEvent(event) {
        if (destroyed) return;
        if (event.type === "chat-message") {
          chatHistory.push(event.payload);
          if (chatHistory.length > 50) chatHistory.shift();
          chat.replaceChildren();
          chatHistory.forEach(message => {
            const senderId = message.senderId ?? message.memberId ?? message.playerId;
            const local = senderId != null && String(senderId) === String(context.memberId);
            const line = el("p", `chat-bubble ${local ? "local" : "other"}`);
            line.append(el("b", "", message.senderName || message.name || "Player"), el("span", "", message.message || ""));
            chat.append(line);
          });
          chat.scrollTop = chat.scrollHeight;
        }
        if (event.type === "spectators") {
          const people = Array.isArray(event.payload) ? event.payload : [];
          spectatorsEl.replaceChildren();
          if (!people.length) spectatorsEl.textContent = "No spectators yet";
          people.forEach(person => spectatorsEl.append(el("span", "spectator", `${person.avatar || ""} ${person.name || ""}`.trim())));
        }
      }

      for (const letter of alphabet) {
        const button = el("button", "letter", letter);
        button.type = "button";
        button.disabled = true;
        buttons.set(letter, button);
        find("keypad").append(button);
        listen(button, "click", () => {
          if (!button.disabled) submit("guess-letter", { letter });
        });
      }
      for (let i = 0; i < 6; i++) {
        const button = el("button", "letter");
        button.type = "button";
        button.disabled = true;
        quickButtons.push(button);
        find("quick-letters").append(button);
        listen(button, "click", () => {
          if (!button.hidden && !button.disabled) submit("guess-letter", { letter: button.textContent });
        });
      }
      for (const letter of vowels) {
        const button = el("button", "vowel-key", letter);
        button.type = "button";
        button.append(el("small", "", "$250"));
        vowelButtons.set(letter, button);
        find("vowels").append(button);
        listen(button, "click", () => {
          if (button.disabled) return;
          selectedVowel = letter;
          renderPresentation();
        });
      }
      buildRays();
      document.body.classList.add("wheel-game-mounted");
      listen(spinButton, "click", () => {
        if (!normalChoice()) return;
        preview = true;
        idleRemaining = 2000;
        resumeIdleTimer();
        renderPresentation();
        wheelView.focus({ preventScroll: true });
      });
      listen(wheelView, "keydown", event => {
        if (!preview || !normalChoice()) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          submit("spin");
        } else if (event.key === "Escape") {
          event.preventDefault();
          closePreview();
        }
      });
      listen(cancelSpin, "click", closePreview);
      listen(purchase, "click", () => { if (!purchase.disabled && normalChoice()) submit("buy-vowel"); });
      listen(chooseVowel, "click", () => { if (!chooseVowel.disabled) submit("choose-vowel", { letter: selectedVowel }); });
      listen(find("solve-form"), "submit", event => {
        event.preventDefault();
        const phrase = solveInput.value.trim();
        if (!solveInput.disabled && phrase) {
          solveInput.value = "";
          submit("solve", { phrase });
        }
      });
      listen(wheelView, "pointerdown", beginDrag);
      listen(wheelView, "pointermove", moveDrag);
      listen(wheelView, "pointerup", endDrag);
      listen(wheelView, "pointercancel", cancelDrag);
      listen(wheelView, "lostpointercapture", cancelDrag);
      if (motion?.addEventListener) listen(motion, "change", () => { if (state) renderPresentation(); });
      if (mobileLayout?.addEventListener) listen(mobileLayout, "change", () => { if (state) renderPresentation(); });

      listen($("[data-tab='chat']"), "click", () => selectPanel("chat"));
      listen($("[data-tab='spectators']"), "click", () => selectPanel("spectators"));
      listen(find("score-open"), "click", openScoreboard);
      listen(closeButton, "click", closeScoreboard);
      listen(backdrop, "click", closeScoreboard);
      listen(modal, "click", event => { if (event.target === modal) closeScoreboard(); });
      listen(document, "keydown", onKeyDown);
      listen(find("chat-form"), "submit", async event => {
        event.preventDefault();
        const input = find("chat-input");
        const message = input.value.trim();
        if (!message || input.disabled) return;
        input.disabled = true;
        try {
          const result = await context.sendChat(message);
          if (!destroyed && result.success) input.value = "";
          else if (!destroyed && result.message) context.notify(result.message);
        } catch {
          if (!destroyed) context.notify("Chat message could not be sent.");
        } finally {
          if (!destroyed) input.disabled = false;
        }
      });

      return {
        receiveState, receiveEvent, receivePlatformEvent,
        setPaused(paused) {
          if (!state || destroyed || paused === isPaused()) return;
          for (const clock of [spinClock, revealClock]) {
            if (!clock) continue;
            clock.base = elapsed(clock);
            clock.receivedAt = now();
            clock.paused = paused;
          }
          hostPaused = paused;
          if (paused) {
            clearIdleTimer();
            idleRemaining = 2000;
            clearDrag();
            preview = false;
          }
          renderPresentation();
        },
        destroy() {
          if (destroyed) return;
          destroyed = true;
          clearMotion();
          clearIdleTimer();
          clearDrag();
          cleanup.forEach(remove => remove());
          preview = false;
          request = undefined;
          idleRemaining = 2000;
          if (wheelView.parentElement !== wheelHome) wheelHome.append(wheelView);
          wheelView.hidden = true;
          wheelView.classList.remove("is-ready", "is-dragging", "is-zoomed");
          if (wheelView.style.removeProperty) wheelView.style.removeProperty("--landing-progress");
          else wheelView.style.setProperty("--landing-progress", "0");
          board.classList.remove("spin-board");
          game.classList.remove("is-vowel", "is-reveal", "is-no-vowels", "is-turning", "is-spinning", "is-active-spin", "is-landing");
          orientWheel(state?.wheelAngle ?? 0, false);
          showOutline(null);
          flipper.setAttribute("transform", "rotate(0 210 -17)");
          if (modalOpen) closeScoreboard();
          document.body.classList.remove("wheel-game-mounted", "wheel-scoreboard-open");
        }
      };
    }
  });
})();
