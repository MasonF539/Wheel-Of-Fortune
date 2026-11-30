(function registerWheelOfFortune() {
  window.GameHubRegisterGameClientModule("wheel-of-fortune", {
    mount(context) {
      const root = context.root;
      const $ = (selector) => root.querySelector(selector);
      const playersEl = $("[data-players]"), puzzleEl = $("[data-puzzle]"), keypad = $("[data-keypad]"), board = $("[data-board]");
      const gameRoot = $("[data-wheel-game]");
      const categoryEl = $("[data-category]"), boardFoot = $("[data-board-foot]");
      const spinView = $("[data-spin-view]"), spinWheel = $("[data-spin-wheel]"), wheelRotor = $("[data-wheel-rotor]");
      const spinPointer = $("[data-spin-pointer]"), spinCaption = $("[data-spin-caption]"), spinTitle = $("[data-spin-title]");
      const spinSubtitle = $("[data-spin-subtitle]"), spinStatus = $("[data-spin-status]"), spinStatusText = $("[data-spin-status-text]");
      const landedDot = $("[data-landed-dot]"), spinZoom = $("[data-spin-zoom]"), spinZoomValue = $("[data-spin-zoom-value]"), spinZoomWheel = $("[data-spin-zoom-wheel]");
      const spinAnnouncement = $("[data-spin-announcement]"), pulseDot = $("[data-pulse-dot]");
      const modal = $("[data-score-modal]"), backdrop = $("[data-modal-backdrop]"), closeButton = $("[data-score-close]");
      const chat = $("[data-chat]"), spectatorsEl = $("[data-spectators]");
      if (!playersEl || !puzzleEl || !keypad || !modal || !backdrop || !board || !spinView || !wheelRotor) throw new Error("Wheel of Fortune markup is incomplete.");
      let state = null, latestSpin = null, presentation = null, latestSpinSequence = 0, presentationTimer = null, pegTimer = null;
      let wheelSectors = [], wheelLabels = [], discardedSpinSequence = 0;
      let destroyed = false, submitting = false, previousFocus = null, modalOpen = false, announcedSpinId = null;
      let spectators = [], chatHistory = [], selectedPanel = "chat", panelBeforeScoreboard = "chat";
      const buttons = [];
      document.body.classList.add("wheel-game-mounted");
      const safe = (value) => String(value == null ? "" : value);
      const money = (value) => `$${Number(value || 0).toLocaleString("en-US")}`;
      const spinDurationMs = 4000, landingDurationMs = 1000, totalSpinMs = spinDurationMs + landingDurationMs;
      const wheelValues = [250, 500, 750, 1000, 250, 750, 500, 1000, 750, 250, 1000, 500];
      const wheelLabelAngles = [15, 45, 75, -75, -45, -15, 15, 45, 75, 105, 135, 165];
      const wheelColors = ["#e8493e", "#f4c84b", "#35a866", "#35a8cf", "#f6f0dc", "#df58a5", "#f08a32", "#70bd45", "#43b3ba", "#ef6541", "#f7d856", "#9364c2"];
      const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)") || { matches: false, addEventListener() {}, removeEventListener() {} };
      const clockNow = () => window.performance?.now?.() ?? performance.now();
      function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; }
      function disabledPlug() { const span=el("span","ping-missing"); span.setAttribute("role","img"); span.setAttribute("aria-label","No ping supplied"); span.innerHTML='<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1 8h3M4 5h4v6H4zM8 6h3M8 10h3M23 8h-3M20 5h-4v6h-4zM16 6h-3M16 10h-3"/></svg>'; return span; }
      function svgElement(tag, attributes = {}) {
        const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
        return node;
      }
      function wheelPoint(degrees, radius) {
        const radians = degrees * Math.PI / 180;
        return { x: 220 + Math.cos(radians) * radius, y: 220 + Math.sin(radians) * radius };
      }
      function buildWheel() {
        if (!wheelRotor) return;
        wheelRotor.replaceChildren();
        wheelSectors = [];
        wheelLabels = [];
        wheelRotor.append(svgElement("circle", { cx: 220, cy: 220, r: 190, fill: "url(#wheel-wood)", stroke: "#ffdf8a", "stroke-width": 3 }));
        wheelValues.forEach((value, index) => {
          const start = -90 + index * 30, end = start + 30, center = start + 15;
          const first = wheelPoint(start, 184), last = wheelPoint(end, 184), label = wheelPoint(center, 137);
          const path = svgElement("path", {
            d: `M 220 220 L ${first.x.toFixed(2)},${first.y.toFixed(2)} A 184 184 0 0 1 ${last.x.toFixed(2)},${last.y.toFixed(2)} Z`,
            fill: wheelColors[index], stroke: "#fff1bd", "stroke-width": 2, "data-wheel-index": index, "data-wheel-value": value, class: "wheel-sector", "aria-hidden": "true"
          });
          const labelText = svgElement("text", {
            x: label.x.toFixed(2), y: label.y.toFixed(2), transform: `rotate(${center + 90} ${label.x.toFixed(2)} ${label.y.toFixed(2)})`,
            "text-anchor": "middle", "dominant-baseline": "middle", fill: "#241d20", "font-size": 16, "font-weight": 1000,
            stroke: "#fff7de", "stroke-width": 1.4, "paint-order": "stroke", "data-wheel-label-index": index, "data-wheel-value": value, "aria-hidden": "true"
          });
          labelText.textContent = money(value);
          wheelRotor.append(path, labelText);
          wheelSectors.push(path);
          wheelLabels.push(labelText);
        });
        for (let degrees = -90; degrees < 270; degrees += 10) {
          const point = wheelPoint(degrees, 202);
          wheelRotor.append(svgElement("circle", { cx: point.x.toFixed(2), cy: point.y.toFixed(2), r: 4.1, fill: "#fff2bd", stroke: "#8b531b", "stroke-width": 2, class: "wheel-peg", "aria-hidden": "true" }));
        }
      }
      function presentationElapsed() {
        if (!presentation) return 0;
        const elapsed = presentation.baseElapsedMs + (presentation.paused ? 0 : Math.max(0, clockNow() - presentation.receivedAt));
        return Math.min(totalSpinMs, Math.max(0, elapsed));
      }
      function syncPresentation(spin, paused = false) {
        const id = String(spin.id || `spin-${spin.sequence || 0}`);
        const sequence = Number(spin.sequence || 0);
        const incomingElapsed = Number(spin.elapsedMs || 0);
        const sameSpin = presentation?.spin.id === id;
        const elapsed = sameSpin ? Math.max(presentationElapsed(), incomingElapsed) : incomingElapsed;
        presentation = {
          spin: { ...spin, id, sequence, value: Number(spin.value), wheelIndex: Number(spin.wheelIndex) },
          baseElapsedMs: elapsed,
          receivedAt: clockNow(),
          paused: !!paused || spin.pausedAt != null
        };
        latestSpin = {
          value: Number(spin.value),
          playerName: state?.players?.find(player => player.id === spin.playerId)?.name || "Player"
        };
        if (!sameSpin) {
          buildWheel();
        }
      }
      function validWheelIndex(spin) {
        const index = Number(spin.wheelIndex);
        if (Number.isInteger(index) && wheelValues[index] === Number(spin.value)) return index;
        return wheelValues.findIndex(value => value === Number(spin.value));
      }
      function renderZoomWheel(selectedIndex) {
        if (!spinZoomWheel) return;
        spinZoomWheel.replaceChildren();
        const center = { x: 50, y: 116 }, radius = 170;
        // Three enlarged 30-degree wedges meet beneath the fixed pointer. The
        // center segment always comes from the authoritative selected index.
        [-1, 0, 1].forEach(offset => {
          const index = (selectedIndex + offset + wheelValues.length) % wheelValues.length;
          const middle = -90 + offset * 30;
          const point = angle => ({ x: center.x + Math.cos(angle * Math.PI / 180) * radius, y: center.y + Math.sin(angle * Math.PI / 180) * radius });
          const first = point(middle - 15), last = point(middle + 15);
          const path = svgElement("path", {
            d: `M ${center.x} ${center.y} L ${first.x.toFixed(2)} ${first.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${last.x.toFixed(2)} ${last.y.toFixed(2)} Z`,
            fill: wheelColors[index], "data-zoom-index": index, "data-zoom-value": wheelValues[index],
            class: offset === 0 ? "zoom-wedge is-selected" : "zoom-wedge"
          });
          const label = svgElement("text", {
            x: String(50 + offset * 31), y: "43",
            "text-anchor": "middle", "dominant-baseline": "middle", "data-zoom-label-index": index,
            class: offset === 0 ? "zoom-label is-selected" : "zoom-label"
          });
          label.textContent = money(wheelValues[index]);
          spinZoomWheel.append(path, label);
        });
      }
      function clearPresentationTimer() {
        if (presentationTimer !== null) clearTimeout(presentationTimer);
        presentationTimer = null;
      }
      function clearPegTimer() {
        if (pegTimer !== null) clearTimeout(pegTimer);
        pegTimer = null;
      }
      // The rotor uses cubic-bezier(.12,.72,.16,1); invert its x and y
      // coordinates to find the time at which each 10-degree peg reaches the pointer.
      function bezier(t, a, b) {
        return 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
      }
      function inverseBezier(value, a, b) {
        let low = 0, high = 1;
        for (let i = 0; i < 40; i++) {
          const middle = (low + high) / 2;
          if (bezier(middle, a, b) < value) low = middle; else high = middle;
        }
        return (low + high) / 2;
      }
      function nextPegTime(elapsed, endAngle) {
        const parameter = inverseBezier(elapsed / spinDurationMs, .12, .16);
        const angle = endAngle * bezier(parameter, .72, 1);
        const nextAngle = (Math.floor(angle / 10 + 1e-9) + 1) * 10;
        if (nextAngle >= endAngle) return null;
        const crossingParameter = inverseBezier(nextAngle / endAngle, .72, 1);
        return spinDurationMs * bezier(crossingParameter, .12, .16);
      }
      function schedulePegClick(elapsed, endAngle) {
        clearPegTimer();
        if (!presentation || presentation.paused || state?.isPaused || reducedMotion.matches || elapsed >= spinDurationMs) return;
        const crossing = nextPegTime(elapsed, endAngle);
        if (crossing === null) return;
        const spinId = presentation.spin.id;
        pegTimer = setTimeout(() => {
          pegTimer = null;
          if (destroyed || !presentation || presentation.spin.id !== spinId || presentation.paused || state?.isPaused || reducedMotion.matches) return;
          const now = presentationElapsed();
          if (now < spinDurationMs && spinPointer?.style) {
            spinPointer.style.animationName = "none";
            void spinPointer.offsetWidth;
            spinPointer.style.animationName = "pointerClick";
          }
          schedulePegClick(now, 2880 - validWheelIndex(presentation.spin) * 30 - 15);
        }, Math.max(1, Math.ceil(crossing - elapsed)));
      }
      function schedulePresentationRender(elapsed) {
        clearPresentationTimer();
        if (!presentation || presentation.paused || elapsed >= totalSpinMs) return;
        const boundary = elapsed < spinDurationMs ? spinDurationMs : totalSpinMs;
        presentationTimer = setTimeout(() => {
          presentationTimer = null;
          if (!destroyed) render();
        }, Math.max(1, boundary - elapsed));
      }
      function renderSpin() {
        if (!spinView || !board) return;
        const elapsed = presentationElapsed();
        const visible = !!presentation && elapsed < totalSpinMs;
        spinView.hidden = !visible;
        spinView.setAttribute("aria-hidden", String(!visible));
        gameRoot.classList.toggle("is-spinning", visible);
        categoryEl.hidden = visible;
        puzzleEl.hidden = visible;
        if (boardFoot) boardFoot.hidden = visible;
        board.classList.toggle("spin-board", visible);
        if (!presentation) {
          clearPresentationTimer();
          clearPegTimer();
          if (spinPointer?.style) spinPointer.style.animationName = "none";
          return;
        }
        const spin = presentation.spin;
        const index = validWheelIndex(spin);
        const endAngle = 2880 - index * 30 - 15;
        const spinning = elapsed < spinDurationMs && !reducedMotion.matches;
        const landed = !spinning;
        wheelSectors.forEach((sector, i) => sector.classList.toggle("winning-wedge", landed && i === index));
        wheelLabels.forEach((label, i) => {
          label.classList.toggle("winning-label", landed && i === index);
          const center = -75 + i * 30;
          const point = wheelPoint(center, 137);
          const rotationFromMockup = ((endAngle - 285 + 180) % 360 + 360) % 360 - 180;
          label.setAttribute("transform", `rotate(${wheelLabelAngles[i] + rotationFromMockup} ${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
        });
        const paused = presentation.paused || !!state?.isPaused;
        if (spinCaption) spinCaption.textContent = spinning ? "YOUR SPIN" : "SPIN COMPLETE";
        if (spinTitle) spinTitle.textContent = spinning ? "The wheel is turning" : "The wheel has stopped";
        if (spinSubtitle) spinSubtitle.textContent = spinning ? "Cash wedges · pointer clicks over each peg" : "Winning wedge locked beneath the pointer";
        if (spinStatusText) spinStatusText.textContent = spinning ? "SPINNING · WAIT FOR THE POINTER" : `STOPPED · ${money(spin.value)} AT THE POINTER`;
        if (landedDot) landedDot.hidden = spinning;
        if (pulseDot) pulseDot.hidden = !spinning;
        if (spinZoom) spinZoom.hidden = !visible || spinning;
        if (spinZoomValue) spinZoomValue.textContent = money(spin.value);
        if (landed) renderZoomWheel(index);
        if (spinWheel) spinWheel.setAttribute("aria-label", spinning ? "Twelve wedge cash wheel spinning" : `Wheel stopped on ${money(spin.value)} at the pointer`);
        spinView.classList.toggle("is-landed", landed);
        if (wheelRotor?.style) {
          // Restart at the current presentation time: changing a negative delay on
          // an existing animation otherwise also retains its original start time.
          wheelRotor.style.animationName = "none";
          void wheelRotor.offsetWidth;
          wheelRotor.style.setProperty("--wheel-end-angle", `${endAngle}deg`);
          wheelRotor.style.animationDuration = `${spinDurationMs}ms`;
          wheelRotor.style.animationDelay = `-${Math.min(elapsed, spinDurationMs)}ms`;
          wheelRotor.style.animationTimingFunction = "cubic-bezier(.12,.72,.16,1)";
          wheelRotor.style.animationFillMode = "both";
          wheelRotor.style.animationName = spinning ? "wheelSpin" : "none";
          wheelRotor.style.animationPlayState = paused ? "paused" : "running";
          wheelRotor.style.transform = spinning ? "" : `rotate(${endAngle}deg)`;
        }
        if (spinPointer?.style) {
          spinPointer.style.animationDuration = "160ms";
          spinPointer.style.animationDelay = "0ms";
          spinPointer.style.animationIterationCount = "1";
          if (!spinning || paused || !spinPointer.style.animationName) spinPointer.style.animationName = "none";
        }
        if (spinning && !paused) schedulePegClick(elapsed, endAngle); else clearPegTimer();
        if (landed && announcedSpinId !== spin.id) {
          announcedSpinId = spin.id;
          if (spinAnnouncement) spinAnnouncement.textContent = `The wheel landed on ${money(spin.value)}.`;
        }
        if (visible) schedulePresentationRender(elapsed);
        else clearPresentationTimer();
      }
      function scoreRows() {
        const body=$("[data-score-table]"); if(!body)return; body.replaceChildren();
        (state?.players||[]).forEach(player=>{const tr=el("tr"),name=el("td", "", `${safe(player.avatar)} ${safe(player.name)}`),score=el("td","",money(player.score)),ping=el("td","ping"); const value=player.pingMs; if(Number.isFinite(value)) ping.textContent=`${Math.round(value)} ms`; else ping.append(disabledPlug()); tr.append(name,score,ping); body.append(tr);});
      }
      function renderPlayers() {
        playersEl.replaceChildren(); (state?.players||[]).forEach(player=>{const card=el("div",`player-card${player.id===state.currentPlayerId?" is-active":""}`); card.append(el("span","player-name",`${safe(player.avatar)} ${safe(player.name)}`),el("strong","player-score",money(player.score))); if(player.hasLeft) card.append(el("span","player-left","LEFT")); playersEl.append(card);});
      }
      function renderPhrase() {
        $("[data-category]").textContent=`Phrase · ${safe(state.category)}`; puzzleEl.replaceChildren();
        const phrase=state.maskedPhrase||""; const words=phrase.split(/ +/).filter(Boolean);
        words.forEach(word=>{ const row=el("span","word"); [...word].forEach(char=>{const kind=char==="_"?"tile blank":/[A-Za-z]/.test(char)?"tile":"tile punctuation"; row.append(el("span",kind,char==="_"?"":char));}); puzzleEl.append(row); });
        const letters=(phrase.match(/[A-Za-z_]/g)||[]).length, revealed=(phrase.match(/[A-Za-z]/g)||[]).length; $("[data-revealed]").textContent=`${revealed} of ${letters} revealed`;
        $("[data-guesses]").textContent=`Guessed: ${(state.guesses||[]).map(x=>x.toUpperCase()).join(" · ")||"—"}`;
      }
      function renderControls() {
        const ownTurn=!!state?.canAct, active=ownTurn&&!state.isPaused&&state.phase==="playing";
        const hasPendingSpin=state?.pendingSpin!==null&&state?.pendingSpin!==undefined;
        const showingWheelBoard=!!presentation&&presentationElapsed()<totalSpinMs;
        const canGuess=hasPendingSpin&&(state?.canGuess===true||(state?.canGuess==null&&!presentation));
        const spinning=hasPendingSpin&&!canGuess;
        const spin=$("[data-spin]"), solveInput=$("[data-solve-input]"), solveButton=$("[data-solve-form] button");
        spin.disabled=!active||hasPendingSpin||submitting; solveInput.disabled=!active||hasPendingSpin||submitting; solveButton.disabled=!active||hasPendingSpin||submitting;
        $("[data-action-title]").textContent=state?.phase==="complete"?"Game complete":active?(showingWheelBoard?"Ready to spin":hasPendingSpin?(canGuess?"Choose a letter":"Wheel is spinning"):"Ready to spin"):"Waiting for your turn";
        $("[data-action-help]").textContent=state?.isPaused?"The game is paused.":active?(showingWheelBoard||!hasPendingSpin?"Spin, then guess any unused letter.":canGuess?"Your spin is ready. Choose any unused letter.":"Wait for the wheel to stop before guessing."):"Watch the board and cheer on the current player.";
        $("[data-wheel-value]").textContent=showingWheelBoard?"READY":hasPendingSpin?money(state.pendingSpin):latestSpin?money(latestSpin.value):"READY";
        $("[data-wheel-cap]").textContent=showingWheelBoard?"WHEEL READY":hasPendingSpin?"SPIN RESULT":latestSpin?`${safe(latestSpin.playerName).toUpperCase()} SPUN`:"WHEEL READY";
        $("[data-spin-result]").hidden=!hasPendingSpin||showingWheelBoard; $("[data-spin-result]").textContent=hasPendingSpin?`${money(state.pendingSpin)} · ${canGuess?"Pick a letter":"Landing"}`:"";
        $("[data-letter-state]").textContent=showingWheelBoard?"After spin":hasPendingSpin?(canGuess?(active?"Choose now":"Unavailable"):"After landing"):"After spin";
        $("[data-helper]").textContent=state?.phase==="complete"?(state.result?.winnerIds?.length?"Final scores are shown in the scoreboard.":"The game ended without a winner."):active?(showingWheelBoard?"Wait for the landing; any unused letter, including vowels, will be valid.":hasPendingSpin?(canGuess?"Choose any unused letter, including vowels; solve after your guess.":"Wait for the wheel to stop; any unused letter will be valid."):"Spin to guess any unused letter, including vowels, or solve the phrase now."):"Letter and solve controls are unavailable";
        keypad.replaceChildren(); buttons.length=0; "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach(letter=>{const used=(state.guesses||[]).includes(letter.toLowerCase()); const b=el("button",`letter${used?" used":""}`,letter); b.type="button"; b.disabled=!active||!canGuess||used||submitting; b.setAttribute("aria-label",used?`${letter}, already guessed`: `Guess ${letter}`); b.addEventListener("click",()=>submit({type:"guess-letter",payload:letter})); keypad.append(b); buttons.push(b);});
        const outcome=$("[data-outcome]"); outcome.hidden=state?.phase!=="complete"; outcome.textContent=state?.phase==="complete"?(state.result?.winnerIds?.length?`🏆 ${state.players.filter(p=>state.result.winnerIds.includes(p.id)).map(p=>`${p.avatar} ${p.name}`).join(" · ")} ${state.result.winnerIds.length===1?"wins":"tie"}!`:"Game complete · no winner"):"";
      }
      function renderChat() { if(!chat)return; chat.replaceChildren(); chatHistory.slice(-8).forEach(message=>{const line=el("p"),name=el("b","",safe(message.senderName||message.name||"Player")),text=el("span","",safe(message.message||""));line.append(name,text);chat.append(line);});chat.scrollTop=chat.scrollHeight; }
      function renderSpectators() { if(!spectatorsEl)return; spectatorsEl.replaceChildren(); if(!spectators.length){spectatorsEl.textContent="No spectators yet";return;} spectators.forEach(person=>{const item=el("span","spectator");item.textContent=`${safe(person.avatar)} ${safe(person.name)}`;spectatorsEl.append(item);}); }
      function render() { if(!state)return; renderPlayers(); renderPhrase(); renderSpin(); renderControls(); scoreRows(); }
      async function submit(action) { if(destroyed||submitting)return; submitting=true; renderControls(); try {const result=await context.submitAction(action); if(!destroyed&&!result.success&&result.message)context.notify(result.message);} catch {if(!destroyed)context.notify("The action could not be sent. Try again.");} finally {if(!destroyed){submitting=false;renderControls();}} }
      function openModal() { if(destroyed||modalOpen)return; previousFocus=document.activeElement; panelBeforeScoreboard=selectedPanel; switchPanel("scoreboard"); modalOpen=true; modal.hidden=false;backdrop.hidden=false;modal.classList.add("show");backdrop.classList.add("show");document.body.classList.add("modal-open", "wheel-scoreboard-open");closeButton.focus(); }
      function closeModal() { if(!modalOpen)return;modalOpen=false;modal.hidden=true;backdrop.hidden=true;modal.classList.remove("show");backdrop.classList.remove("show");document.body.classList.remove("modal-open", "wheel-scoreboard-open");switchPanel(panelBeforeScoreboard);if(previousFocus?.isConnected)previousFocus.focus();previousFocus=null; }
      function onKeyDown(event) {
        if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey)return;
        const target=event.target;
        const targetModal=target?.closest?.(".modal,[role='dialog'],[role='alertdialog'],dialog");
        if(targetModal&&targetModal!==modal)return;
        const insideModal=modalOpen&&modal.contains(target);
        if(event.key==="Escape"&&insideModal){event.preventDefault();closeModal();return;}
        if(event.key!=="Tab")return;
        if(target?.isContentEditable||target?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable='false']),[role='textbox']"))return;
        if(insideModal){
          if(!event.shiftKey){event.preventDefault();closeModal();return;}
          const items=[...modal.querySelectorAll("button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex='-1'])")];
          if(!items.length)return;
          const first=items[0],last=items[items.length-1];
          if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
          else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
          return;
        }
        if(event.shiftKey||modalOpen||!root.contains(target))return;
        event.preventDefault();openModal();
      }
      function switchPanel(name) { selectedPanel=name; root.querySelectorAll("[data-tab]").forEach(tab=>{const on=tab.dataset.tab===name;tab.classList.toggle("is-active",on);tab.setAttribute("aria-selected",String(on));});root.querySelectorAll("[data-panel]").forEach(panel=>panel.hidden=panel.dataset.panel!==name); }
      function receiveState(next) {
        const incomingSequence = Number(next.spinSequence || next.spin?.sequence || 0);
        if (incomingSequence < latestSpinSequence) {
          if (!state && presentation) {
            state = { ...next, pendingSpin: presentation.spin.value, spin: presentation.spin, spinSequence: latestSpinSequence, canGuess: false };
            render();
          }
          return;
        }
        if (next.spin && incomingSequence <= discardedSpinSequence) return;
        state = next;
        latestSpinSequence = Math.max(latestSpinSequence, incomingSequence);
        if (next.spin) {
          syncPresentation(next.spin, !!next.isPaused);
        } else {
          discardedSpinSequence = Math.max(discardedSpinSequence, incomingSequence);
          presentation = null;
          clearPresentationTimer();
          latestSpin = next.pendingSpin == null ? null : { value: Number(next.pendingSpin), playerName: "Player" };
        }
        render();
      }
      function receiveSpinEvent(payload) {
        const sequence = Number(payload?.sequence || payload?.spinSequence || latestSpinSequence + 1);
        if (sequence <= latestSpinSequence) return;
        latestSpinSequence = sequence;
        const spin = { ...payload, sequence, id: payload?.id || payload?.spinId || `spin-${sequence}`, elapsedMs: Number(payload?.elapsedMs || 0) };
        syncPresentation(spin, !!state?.isPaused);
        if (state) state = { ...state, pendingSpin: Number(spin.value), spin: presentation.spin, spinSequence: sequence, canGuess: false };
        render();
      }
      function receiveGuessEvent(payload) {
        const sequence = Number(payload?.spinSequence || latestSpinSequence);
        if (sequence < latestSpinSequence) return;
        latestSpinSequence = Math.max(latestSpinSequence, sequence);
        discardedSpinSequence = Math.max(discardedSpinSequence, sequence);
        if (presentation && presentation.spin.sequence <= sequence) presentation = null;
        latestSpin = null;
        clearPresentationTimer();
        if (state && Number(state.spinSequence || 0) <= sequence) state = { ...state, pendingSpin: null, spin: null, canGuess: false, spinSequence: latestSpinSequence };
        render();
      }
      function onMotionPreferenceChange() { render(); }
      buildWheel();
      reducedMotion.addEventListener?.("change", onMotionPreferenceChange);
      $("[data-spin]").addEventListener("click",()=>submit({type:"spin",payload:null}));
      $("[data-solve-form]").addEventListener("submit",event=>{event.preventDefault();const input=$("[data-solve-input]");const value=input.value.trim();if(value)submit({type:"solve",payload:value});});
      $("[data-chat-form]").addEventListener("submit",async event=>{event.preventDefault();const input=$("[data-chat-input]"),message=input.value.trim();if(!message)return;input.disabled=true;try{const result=await context.sendChat(message);if(!result.success&&result.message)context.notify(result.message);else input.value="";}catch{context.notify("Chat message could not be sent.");}finally{if(!destroyed)input.disabled=false;}});
      $("[data-tab='chat']").addEventListener("click",()=>switchPanel("chat"));$("[data-tab='spectators']").addEventListener("click",()=>switchPanel("spectators"));
      root.querySelectorAll("[data-score-open]").forEach(button=>button.addEventListener("click",()=>openModal()));closeButton.addEventListener("click",closeModal);backdrop.addEventListener("click",closeModal);document.addEventListener("keydown",onKeyDown);
      return {
        receiveState,
        receiveEvent(event) { if(event.type==="spin-result")receiveSpinEvent(event.payload||{}); else if(event.type==="letter-guessed")receiveGuessEvent(event.payload||{}); },
        receivePlatformEvent(event) { if(event.type==="chat-message"){chatHistory.push(event.payload);renderChat();} if(event.type==="spectators"){spectators=Array.isArray(event.payload)?event.payload:[];renderSpectators();} },
        setPaused(isPaused) {if(state){state={...state,isPaused};if(presentation){if(isPaused)presentation.baseElapsedMs=presentationElapsed();presentation.paused=!!isPaused;presentation.receivedAt=clockNow();}render();}},
        destroy() {destroyed=true;clearPresentationTimer();clearPegTimer();reducedMotion.removeEventListener?.("change",onMotionPreferenceChange);document.removeEventListener("keydown",onKeyDown);if(modalOpen)closeModal();document.body.classList.remove("wheel-game-mounted", "wheel-scoreboard-open");playersEl.replaceChildren();puzzleEl.replaceChildren();keypad.replaceChildren();chat?.replaceChildren();spinView?.replaceChildren();}
      };
    }
  });
})();
