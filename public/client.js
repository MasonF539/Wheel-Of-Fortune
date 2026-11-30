(function registerWheelOfFortune() {
  window.GameHubRegisterGameClientModule("wheel-of-fortune", {
    mount(context) {
      const root = context.root;
      const $ = (selector) => root.querySelector(selector);
      const playersEl = $("[data-players]"), puzzleEl = $("[data-puzzle]"), keypad = $("[data-keypad]");
      const modal = $("[data-score-modal]"), backdrop = $("[data-modal-backdrop]"), closeButton = $("[data-score-close]");
      const chat = $("[data-chat]"), spectatorsEl = $("[data-spectators]");
      if (!playersEl || !puzzleEl || !keypad || !modal || !backdrop) throw new Error("Wheel of Fortune markup is incomplete.");
      let state = null, latestSpin = null, destroyed = false, submitting = false, previousFocus = null, modalOpen = false;
      let spectators = [], chatHistory = [], selectedPanel = "chat", panelBeforeScoreboard = "chat";
      const buttons = [];
      document.body.classList.add("wheel-game-mounted");
      const safe = (value) => String(value == null ? "" : value);
      const money = (value) => `$${Number(value || 0).toLocaleString("en-US")}`;
      function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; }
      function disabledPlug() { const span=el("span","ping-missing"); span.setAttribute("role","img"); span.setAttribute("aria-label","No ping supplied"); span.innerHTML='<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1 8h3M4 5h4v6H4zM8 6h3M8 10h3M23 8h-3M20 5h-4v6h-4zM16 6h-3M16 10h-3"/></svg>'; return span; }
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
        const ownTurn=!!state?.canAct, active=ownTurn&&!state.isPaused&&state.phase==="playing", spinning=state?.pendingSpin!==null&&state?.pendingSpin!==undefined;
        const spin=$("[data-spin]"), solveInput=$("[data-solve-input]"), solveButton=$("[data-solve-form] button");
        spin.disabled=!active||spinning||submitting; solveInput.disabled=!active||spinning||submitting; solveButton.disabled=!active||spinning||submitting;
        $("[data-action-title]").textContent=state?.phase==="complete"?"Game complete":active?(spinning?"Choose a letter":"Ready to spin"):"Waiting for your turn";
        $("[data-action-help]").textContent=state?.isPaused?"The game is paused.":active?(spinning?"Your spin is ready. Choose any letter.":"Spin, then guess a letter."):"Watch the board and cheer on the current player.";
        $("[data-wheel-value]").textContent=spinning?money(state.pendingSpin):latestSpin?money(latestSpin.value):"READY";
        $("[data-wheel-cap]").textContent=spinning?"SPIN RESULT":latestSpin?`${safe(latestSpin.playerName).toUpperCase()} SPUN`:"WHEEL READY";
        $("[data-spin-result]").hidden=!spinning; $("[data-spin-result]").textContent=spinning?`${money(state.pendingSpin)} · Pick a letter`:"";
        $("[data-letter-state]").textContent=spinning?(active?"Choose now":"Unavailable"):"After spin";
        $("[data-helper]").textContent=state?.phase==="complete"?(state.result?.winnerIds?.length?"Final scores are shown in the scoreboard.":"The game ended without a winner."):active?(spinning?"Choose any unused letter; solve after your guess.":"Spin to guess a letter, or solve the phrase now."):"Letter and solve controls are unavailable";
        keypad.replaceChildren(); buttons.length=0; "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach(letter=>{const used=(state.guesses||[]).includes(letter.toLowerCase()); const b=el("button",`letter${used?" used":""}`,letter); b.type="button"; b.disabled=!active||!spinning||used||submitting; b.setAttribute("aria-label",used?`${letter}, already guessed`: `Guess ${letter}`); b.addEventListener("click",()=>submit({type:"guess-letter",payload:letter})); keypad.append(b); buttons.push(b);});
        const outcome=$("[data-outcome]"); outcome.hidden=state?.phase!=="complete"; outcome.textContent=state?.phase==="complete"?(state.result?.winnerIds?.length?`🏆 ${state.players.filter(p=>state.result.winnerIds.includes(p.id)).map(p=>`${p.avatar} ${p.name}`).join(" · ")} ${state.result.winnerIds.length===1?"wins":"tie"}!`:"Game complete · no winner"):"";
      }
      function renderChat() { if(!chat)return; chat.replaceChildren(); chatHistory.slice(-8).forEach(message=>{const line=el("p"),name=el("b","",safe(message.senderName||message.name||"Player")),text=el("span","",safe(message.message||""));line.append(name,text);chat.append(line);});chat.scrollTop=chat.scrollHeight; }
      function renderSpectators() { if(!spectatorsEl)return; spectatorsEl.replaceChildren(); if(!spectators.length){spectatorsEl.textContent="No spectators yet";return;} spectators.forEach(person=>{const item=el("span","spectator");item.textContent=`${safe(person.avatar)} ${safe(person.name)}`;spectatorsEl.append(item);}); }
      function render() { if(!state)return; renderPlayers(); renderPhrase(); renderControls(); scoreRows(); }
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
      $("[data-spin]").addEventListener("click",()=>submit({type:"spin",payload:null}));
      $("[data-solve-form]").addEventListener("submit",event=>{event.preventDefault();const input=$("[data-solve-input]");const value=input.value.trim();if(value)submit({type:"solve",payload:value});});
      $("[data-chat-form]").addEventListener("submit",async event=>{event.preventDefault();const input=$("[data-chat-input]"),message=input.value.trim();if(!message)return;input.disabled=true;try{const result=await context.sendChat(message);if(!result.success&&result.message)context.notify(result.message);else input.value="";}catch{context.notify("Chat message could not be sent.");}finally{if(!destroyed)input.disabled=false;}});
      $("[data-tab='chat']").addEventListener("click",()=>switchPanel("chat"));$("[data-tab='spectators']").addEventListener("click",()=>switchPanel("spectators"));
      root.querySelectorAll("[data-score-open]").forEach(button=>button.addEventListener("click",()=>openModal()));closeButton.addEventListener("click",closeModal);backdrop.addEventListener("click",closeModal);document.addEventListener("keydown",onKeyDown);
      return {
        receiveState(next) { state=next; if(next.pendingSpin==null)latestSpin=null;render(); },
        receiveEvent(event) { if(event.type==="spin-result")latestSpin={value:event.payload?.value,playerName:state?.players?.find(p=>p.id===event.payload?.playerId)?.name||"Player"}; if(event.type==="letter-guessed"&&event.payload?.hitCount===0)latestSpin=null;render(); },
        receivePlatformEvent(event) { if(event.type==="chat-message"){chatHistory.push(event.payload);renderChat();} if(event.type==="spectators"){spectators=Array.isArray(event.payload)?event.payload:[];renderSpectators();} },
        setPaused(isPaused) {if(state){state={...state,isPaused};renderControls();}},
        destroy() {destroyed=true;document.removeEventListener("keydown",onKeyDown);if(modalOpen)closeModal();document.body.classList.remove("wheel-game-mounted", "wheel-scoreboard-open");playersEl.replaceChildren();puzzleEl.replaceChildren();keypad.replaceChildren();chat?.replaceChildren();}
      };
    }
  });
})();
