import type { GameMember } from "@masonf539/game-sdk";

export const SPIN_VALUES = [250, 500, 750, 1000] as const;
export const WHEEL_VALUES = [250, 500, 750, 1000, 250, 750, 500, 1000, 750, 250, 1000, 500] as const;
export const SPIN_DURATION_MS = 4_000;
export const SPIN_LANDING_MS = 1_000;
export const SPIN_TOTAL_MS = SPIN_DURATION_MS + SPIN_LANDING_MS;
export type Phase = "playing" | "solved" | "complete";
export type PlayerState = { id: string; name: string; avatar: string; score: number; isConnected: boolean; hasLeft: boolean };
export type SpinState = {
  id: string;
  sequence: number;
  playerId: string;
  value: number;
  wheelIndex: number;
  startedAt: number;
  pausedAt: number | null;
  elapsedMs: number;
  spinDurationMs: number;
  landingDurationMs: number;
  stage: "spinning" | "landing" | "complete";
};
export type EngineState = {
  category: string; phrase: string; players: PlayerState[]; currentPlayerId: string | null;
  phase: Phase; pendingSpin: number | null; spin: Omit<SpinState, "elapsedMs" | "stage"> | null; spinSequence: number; guesses: string[]; revealedLetters: string[];
  result: { winnerIds: string[]; reason: string } | null;
};
export type PublicState = Omit<EngineState, "phrase" | "spin"> & { spin: SpinState | null; maskedPhrase: string; isPaused: boolean; canAct: boolean; canGuess: boolean };
export type EngineResult = { success: boolean; message?: string; event?: { type: string; payload: unknown }; completed?: boolean };

export const PHRASES: readonly { category: string; phrase: string }[] = [
  { category: "Places", phrase: "Golden Gate Bridge" }, { category: "Food", phrase: "Peanut Butter And Jelly" },
  { category: "Movies", phrase: "The Wizard Of Oz" }, { category: "Nature", phrase: "Northern Lights" },
  { category: "Travel", phrase: "Window Seat" }, { category: "Music", phrase: "Drum Solo" },
  { category: "Things", phrase: "A Stitch In Time" }, { category: "Animals", phrase: "Red Panda" },
  { category: "Food", phrase: "Chocolate Chip Cookies" }, { category: "Places", phrase: "Grand Canyon" },
  { category: "Everyday Life", phrase: "Rainy Day Fund" }, { category: "Movies", phrase: "Back To The Future" },
  { category: "Nature", phrase: "Sandy Beach" }, { category: "Music", phrase: "Dancing In The Moonlight" },
  { category: "Things", phrase: "Piece Of Cake" }, { category: "Animals", phrase: "Busy Bee" },
  { category: "Travel", phrase: "Road Trip" }, { category: "Food", phrase: "Fresh Squeezed Lemonade" },
  { category: "Places", phrase: "City Hall" }, { category: "Everyday Life", phrase: "The Early Bird" },
  { category: "Movies", phrase: "Finding Nemo" }, { category: "Nature", phrase: "Mountain Meadow" }
];

export class WheelEngine {
  readonly state: EngineState;
  #order: string[];
  #fallbackSpinId = 0;
  constructor(members: readonly GameMember[], choice: number) {
    const selected = PHRASES[((choice % PHRASES.length) + PHRASES.length) % PHRASES.length]!;
    this.#order = members.filter(m => m.role === "player").map(m => m.id);
    this.state = { category: selected.category, phrase: selected.phrase, players: members.filter(m => m.role === "player").map(m => ({ id:m.id,name:m.name,avatar:m.avatar,score:0,isConnected:m.isConnected,hasLeft:false })), currentPlayerId: null, phase:"playing", pendingSpin:null, spin:null, spinSequence:0, guesses:[], revealedLetters:[], result:null };
    this.#setFirstConnected();
  }
  #player(id: string) { return this.state.players.find(p => p.id === id); }
  #eligible() { return this.state.players.filter(p => !p.hasLeft); }
  #clearSpin() { this.state.pendingSpin=null;this.state.spin=null; }
  #setFirstConnected() { this.state.currentPlayerId = this.#order.find(id => { const p=this.#player(id); return p && !p.hasLeft && p.isConnected; }) ?? null; this.#clearSpin(); }
  #next(from: string) { const start=this.#order.indexOf(from); for(let step=1;step<=this.#order.length;step++){const id=this.#order[(start+step+this.#order.length)%this.#order.length]!;const p=this.#player(id);if(p&&!p.hasLeft&&p.isConnected){this.state.currentPlayerId=id;this.#clearSpin();return;}} this.state.currentPlayerId=null;this.#clearSpin(); }
  #complete(reason:string) { this.state.phase="complete";this.#clearSpin();const eligible=this.#eligible();const high=Math.max(-1,...eligible.map(p=>p.score));const winnerIds=high<0?[]:eligible.filter(p=>p.score===high).map(p=>p.id);this.state.result={winnerIds,reason}; }
  #publicMasked() { return [...this.state.phrase].map(c=>!/[a-z]/i.test(c)||this.state.revealedLetters.includes(c.toLowerCase())?c:"_" ).join(""); }
  #spinElapsed(now:number) { const spin=this.state.spin;if(!spin)return 0;return Math.max(0,(spin.pausedAt??now)-spin.startedAt); }
  #spinReady(now:number) { return !!this.state.spin&&this.#spinElapsed(now)>=SPIN_TOTAL_MS; }
  publicState(viewerId:string,role:string,isPaused:boolean,now=Date.now()):PublicState { const p=this.#player(viewerId);const elapsedMs=Math.min(SPIN_TOTAL_MS,this.#spinElapsed(now));const internalSpin=this.state.spin;const spin:SpinState|null=internalSpin?{...internalSpin,elapsedMs,spinDurationMs:SPIN_DURATION_MS,landingDurationMs:SPIN_LANDING_MS,stage:elapsedMs<SPIN_DURATION_MS?"spinning":elapsedMs<SPIN_TOTAL_MS?"landing":"complete"}:null;const canAct=!isPaused&&this.state.phase==="playing"&&role==="player"&&!!p&&!p.hasLeft&&p.isConnected&&viewerId===this.state.currentPlayerId;return {category:this.state.category,players:this.state.players.map(x=>({...x})),currentPlayerId:this.state.currentPlayerId,phase:this.state.phase,pendingSpin:this.state.pendingSpin,spin,spinSequence:this.state.spinSequence,guesses:[...this.state.guesses],revealedLetters:[...this.state.revealedLetters],result:this.state.result?{winnerIds:[...this.state.result.winnerIds],reason:this.state.result.reason}:null,maskedPhrase:this.#publicMasked(),isPaused,canAct,canGuess:canAct&&this.state.pendingSpin!==null&&this.#spinReady(now)}; }
  action(id:string, type:string, payload:unknown, options:{spinId?:string;now?:number}={}):EngineResult { const now=options.now??Date.now();const player=this.#player(id);if(this.state.phase!=="playing")return {success:false,message:"This game has finished."};if(!player||player.hasLeft||!player.isConnected)return {success:false,message:"Only connected players can play."};if(id!==this.state.currentPlayerId)return {success:false,message:"It is not your turn."};
    if(type==="spin"){if(this.state.pendingSpin!==null)return {success:false,message:"Guess a letter from your spin first."};if(!Number.isInteger(payload)||Number(payload)<0||Number(payload)>=SPIN_VALUES.length)return {success:false,message:"Invalid spin."};const value=SPIN_VALUES[Number(payload)]!;const sequence=this.state.spinSequence+1;const valueIndexes=WHEEL_VALUES.flatMap((segment,index)=>segment===value?[index]:[]);const wheelIndex=valueIndexes[(sequence-1)%valueIndexes.length]!;const spin={id:options.spinId??`engine-spin-${++this.#fallbackSpinId}`,sequence,playerId:id,value,wheelIndex,startedAt:now,pausedAt:null,spinDurationMs:SPIN_DURATION_MS,landingDurationMs:SPIN_LANDING_MS};this.state.spinSequence=sequence;this.state.pendingSpin=value;this.state.spin=spin;return {success:true,event:{type:"spin-result",payload:{...spin,elapsedMs:0,stage:"spinning"}}};}
    if(type==="guess-letter"){if(this.state.pendingSpin===null)return {success:false,message:"Spin before guessing a letter."};if(!this.#spinReady(now))return {success:false,message:"Wait for the wheel to finish landing."};if(typeof payload!=="string"||!/^[a-z]$/i.test(payload))return {success:false,message:"Choose one letter."};const letter=payload.toLowerCase();if(this.state.guesses.includes(letter))return {success:false,message:"That letter was already guessed."};this.state.guesses.push(letter);const hits=[...this.state.phrase].filter(c=>c.toLowerCase()===letter).length;const points=this.state.pendingSpin;const finishedSpin=this.state.spin;this.#clearSpin();if(hits){player.score+=hits*points;this.state.revealedLetters.push(letter);if(!/[a-z]/i.test(this.state.phrase)||[...this.state.phrase].every(c=>!/[a-z]/i.test(c)||this.state.revealedLetters.includes(c.toLowerCase())))this.#complete("All letters revealed");}else this.#next(id);return {success:true,event:{type:"letter-guessed",payload:{playerId:id,letter,hitCount:hits,pointsEarned:hits*points,spinId:finishedSpin?.id,spinSequence:finishedSpin?.sequence}},completed:this.state.result!==null};}
    if(type==="solve"){if(this.state.pendingSpin!==null)return {success:false,message:"Guess a letter from your spin first."};if(typeof payload!=="string"||payload.trim().length===0||payload.length>120)return {success:false,message:"Enter a complete phrase."};const correct=payload.trim().toLowerCase()===this.state.phrase.toLowerCase();if(correct){player.score+=1000;this.state.revealedLetters=[...new Set([...this.state.phrase.toLowerCase()].filter(c=>/[a-z]/.test(c)))];this.#complete("Phrase solved");}else this.#next(id);return {success:true,event:{type:"solution-attempted",payload:{playerId:id,correct}},completed:this.state.result!==null};}
    return {success:false,message:"That action is not supported."}; }
  syncMembers(members:readonly GameMember[]) { for(const p of this.state.players){const m=members.find(x=>x.id===p.id);p.isConnected=!!m?.isConnected;} }
  disconnected(id:string) { const p=this.#player(id);if(p)p.isConnected=false;if(this.state.phase==="complete")return;if(id===this.state.currentPlayerId)this.#next(id); }
  reconnected(id:string,previousId=id) { const old=this.#player(previousId);const m=this.state.players.find(p=>p.id===id);if(this.state.phase==="complete"){if(m)m.isConnected=true;return;}if(old&&previousId!==id){old.id=id;old.isConnected=true;const i=this.#order.indexOf(previousId);if(i>=0)this.#order[i]=id;if(this.state.currentPlayerId===previousId)this.state.currentPlayerId=id;}else if(m)m.isConnected=true;else if(this.state.currentPlayerId===null&&!this.state.players.some(p=>p.isConnected&&!p.hasLeft))this.#setFirstConnected();if(this.state.currentPlayerId===null&&this.#eligible().some(p=>p.isConnected))this.#setFirstConnected(); }
  removed(id:string) { if(this.state.phase==="complete")return;const p=this.#player(id);if(!p)return;const wasCurrent=id===this.state.currentPlayerId;p.hasLeft=true;p.isConnected=false;if(this.#eligible().length===0)this.#complete("All players left");else if(wasCurrent)this.#next(id);else if(this.state.currentPlayerId===null)this.#setFirstConnected(); }
  maskedPhrase() { return this.#publicMasked(); }
  pauseSpin(now:number) { const spin=this.state.spin;if(spin&&spin.pausedAt===null)spin.pausedAt=now; }
  resumeSpin(now:number) { const spin=this.state.spin;if(spin&&spin.pausedAt!==null){spin.startedAt+=Math.max(0,now-spin.pausedAt);spin.pausedAt=null;} }
}
