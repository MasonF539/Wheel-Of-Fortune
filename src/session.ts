import type { GameActionEnvelope, GameActionResult, GameLifecycleState, GameSession, GameSessionContext, GameSettingValue, GameViewer } from "@masonf539/game-sdk";
import { randomUUID } from "node:crypto";
import { SPIN_TOTAL_MS, SPIN_VALUES, WheelEngine, type PublicState } from "./engine.js";

export class WheelOfFortuneSession implements GameSession {
  readonly #context: GameSessionContext; readonly #engine: WheelEngine;
  #paused=false; #disposed=false; #finishCalled=false; #finishTimer: ReturnType<typeof setTimeout>|undefined; #finishAt=0; #remaining=15_000; #finishing=false;
  #spinTimer: ReturnType<typeof setTimeout>|undefined;
  constructor(context:GameSessionContext,_settings:Readonly<Record<string,GameSettingValue>>) { this.#context=context;this.#engine=new WheelEngine(context.members(),context.randomInteger(22)); }
  start(){this.#engine.syncMembers(this.#context.members());this.#context.broadcastState();}
  getPublicState(viewer:GameViewer):PublicState {this.#engine.syncMembers(this.#context.members());return this.#engine.publicState(viewer.memberId,viewer.role,this.#paused,this.#context.now());}
  getLifecycleState():GameLifecycleState{return {isPaused:this.#paused,isBusy:false};}
  handleAction(memberId:string,action:GameActionEnvelope):GameActionResult {if(this.#disposed||this.#finishing)return {success:false,message:"This game has finished."};if(this.#paused)return {success:false,message:"The game is paused."};const member=this.#context.members().find(candidate=>candidate.id===memberId);if(!member||member.role!=="player"||!member.isConnected)return {success:false,message:"Only connected players can play."};let result;
    const now=this.#context.now();
    if(action.type==="spin") result=this.#engine.action(memberId,"spin",this.#context.randomInteger(SPIN_VALUES.length),{spinId:randomUUID(),now});
    else result=this.#engine.action(memberId,action.type,action.payload,{now});
    if(!result.success)return {success:false,message:result.message};if(result.event)this.#context.emitEvent(result.event);this.#syncSpinTimer();this.#context.broadcastState();if(result.completed)this.#beginFinish();return {success:true};
  }
  #clearSpinTimer(){if(this.#spinTimer){clearTimeout(this.#spinTimer);this.#spinTimer=undefined;}}
  #syncSpinTimer(){this.#clearSpinTimer();const spin=this.#engine.state.spin;if(!spin||this.#paused||this.#disposed)return;const spinId=spin.id;const remaining=Math.max(0,spin.startedAt+SPIN_TOTAL_MS-this.#context.now());this.#spinTimer=setTimeout(()=>{this.#spinTimer=undefined;if(this.#disposed||this.#paused||this.#engine.state.spin?.id!==spinId)return;const left=this.#engine.state.spin.startedAt+SPIN_TOTAL_MS-this.#context.now();if(left>0){this.#syncSpinTimer();return;}this.#context.broadcastState();},remaining);this.#spinTimer.unref?.();}
  #beginFinish(){if(this.#finishing||this.#disposed)return;this.#finishing=true;if(this.#engine.state.result?.winnerIds.length===0){this.#finishCalled=true;this.#context.finish({winnerId:null,reason:`${this.#engine.state.result.reason}. No winner.`});return;}this.#remaining=15_000;if(!this.#paused)this.#scheduleFinish();}
  #scheduleFinish(){if(this.#disposed||this.#finishCalled||this.#paused)return;this.#finishAt=this.#context.now()+this.#remaining;this.#finishTimer=setTimeout(()=>{this.#finishTimer=undefined;if(this.#disposed||this.#finishCalled||this.#paused)return;const state=this.#engine.state;const winners=state.result?.winnerIds??[];const name=winners.map(id=>state.players.find(p=>p.id===id)?.name).join(", ");const outcome=winners.length===0?"No winner.":winners.length===1?`${name} wins.`:`${name} tie.`;this.#finishCalled=true;this.#context.finish({winnerId:winners.length===1?winners[0]!:null,reason:`${state.result?.reason}. ${outcome}`});},this.#remaining);this.#finishTimer.unref?.();}
  pause():GameActionResult {if(this.#disposed||this.#finishCalled||this.#engine.state.phase==="complete"&& !this.#finishing)return {success:false,message:"This game has finished."};if(this.#paused)return {success:true};this.#paused=true;this.#engine.pauseSpin(this.#context.now());this.#clearSpinTimer();if(this.#finishTimer){clearTimeout(this.#finishTimer);this.#finishTimer=undefined;this.#remaining=Math.max(0,this.#finishAt-this.#context.now());}this.#context.broadcastState();return {success:true};}
  resume():GameActionResult {if(this.#disposed||this.#finishCalled)return {success:false,message:"This game has finished."};if(!this.#paused)return {success:true};this.#paused=false;this.#engine.resumeSpin(this.#context.now());this.#syncSpinTimer();if(this.#finishing)this.#scheduleFinish();this.#context.broadcastState();return {success:true};}
  memberDisconnected(id:string){if(this.#disposed||this.#finishCalled)return;this.#engine.syncMembers(this.#context.members());this.#engine.disconnected(id);this.#syncSpinTimer();this.#context.broadcastState();}
  memberReconnected(id:string,previous=id){if(this.#disposed||this.#finishCalled)return;this.#engine.reconnected(id,previous);this.#engine.syncMembers(this.#context.members());this.#syncSpinTimer();this.#context.broadcastState();}
  memberRemoved(id:string):GameActionResult {if(this.#disposed||this.#finishCalled)return {success:false,message:"This game has finished."};this.#engine.removed(id);this.#syncSpinTimer();this.#context.broadcastState();if(this.#engine.state.phase==="complete")this.#beginFinish();return {success:true};}
  dispose(){this.#disposed=true;this.#clearSpinTimer();if(this.#finishTimer)clearTimeout(this.#finishTimer);this.#finishTimer=undefined;}
}
