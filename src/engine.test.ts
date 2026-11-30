import assert from "node:assert/strict";
import test from "node:test";
import type { GameMember } from "@masonf539/game-sdk";
import { SPIN_TOTAL_MS, WheelEngine, WHEEL_VALUES } from "./engine.js";
const players:GameMember[]=[{id:"a",name:"Ada",avatar:"🦊",role:"player",isConnected:true},{id:"b",name:"Bo",avatar:"🐼",role:"player",isConnected:true},{id:"c",name:"Cy",avatar:"🐨",role:"player",isConnected:true},{id:"s",name:"Sam",avatar:"🐸",role:"spectator",isConnected:true}];
const setup=()=>new WheelEngine(players,0); // Golden Gate Bridge
const clocks=new WeakMap<WheelEngine,number>();
const act=(e:WheelEngine,id:string,type:string,payload?:unknown)=>{let now=clocks.get(e)??0;if(type==="guess-letter")now+=SPIN_TOTAL_MS;clocks.set(e,now);return e.action(id,type,payload,{now});};
test("spin, correct letter scoring, and missed letter turn changes",()=>{const e=setup();assert.equal(e.state.currentPlayerId,"a");assert.equal(act(e,"a","spin",1).success,true);assert.equal(act(e,"a","guess-letter","g").success,true);assert.equal(e.state.players[0]!.score,1500);assert.equal(e.state.currentPlayerId,"a");act(e,"a","spin",0);act(e,"a","guess-letter","z");assert.equal(e.state.currentPlayerId,"b");});
test("solve adds points, reveals answer only upon completion and ties are retained",()=>{const e=setup();const before=e.publicState("a","player",false);assert.equal("phrase" in before,false);assert.equal(before.maskedPhrase,"______ ____ ______");act(e,"a","solve","nope");assert.equal(e.state.currentPlayerId,"b");act(e,"b","solve","Golden Gate Bridge");assert.equal(e.state.phase,"complete");assert.equal(e.state.players[1]!.score,1000);assert.deepEqual(e.state.result?.winnerIds,["b"]);assert.equal(e.publicState("a","player",false).maskedPhrase,"Golden Gate Bridge");});
test("invalid, duplicate, out of turn, and spectator actions do not mutate",()=>{const e=setup();const snap=JSON.stringify(e.state);assert.equal(act(e,"s","spin",0).success,false);assert.equal(act(e,"b","spin",0).success,false);assert.equal(act(e,"a","guess-letter","g").success,false);assert.equal(act(e,"a","spin",9).success,false);assert.equal(JSON.stringify(e.state),snap);act(e,"a","spin",0);act(e,"a","guess-letter","g");const after=JSON.stringify(e.state);assert.equal(act(e,"a","spin",0).success,true);assert.equal(act(e,"a","guess-letter","G").success,false);assert.equal(e.state.guesses.length,1);assert.notEqual(JSON.stringify(e.state),after);});
test("reconnect preserves identity and score; disconnected active turn is discarded",()=>{const e=setup();act(e,"a","spin",2);e.disconnected("a");assert.equal(e.state.pendingSpin,null);assert.equal(e.state.currentPlayerId,"b");e.reconnected("a-new","a");assert.equal(e.state.players[0]!.id,"a-new");});
test("removed players remain scored but cannot win; all removed completes without winner",()=>{const e=setup();e.state.players[0]!.score=9999;e.removed("a");act(e,"b","solve","Golden Gate Bridge");assert.deepEqual(e.state.result?.winnerIds,["b"]);assert.equal(e.state.players[0]!.hasLeft,true);const x=setup();x.removed("a");x.removed("b");x.removed("c");assert.deepEqual(x.state.result?.winnerIds,[]);});
test("revealing every letter ends the game with tied high scores",()=>{const e=setup();const letters=[...new Set([...e.state.phrase.toLowerCase()].filter(c=>/[a-z]/.test(c)))];for(const letter of letters.slice(0,-1)){act(e,e.state.currentPlayerId!,"spin",0);act(e,e.state.currentPlayerId!,"guess-letter",letter);}const finalLetter=letters.at(-1)!;const occurrences=[...e.state.phrase.toLowerCase()].filter(c=>c===finalLetter).length;e.state.players[1]!.score=e.state.players[0]!.score+occurrences*250;act(e,e.state.currentPlayerId!,"spin",0);act(e,e.state.currentPlayerId!,"guess-letter",finalLetter);assert.equal(e.state.phase,"complete");assert.deepEqual(e.state.result?.winnerIds,["a","b"]);assert.equal(e.maskedPhrase(),"Golden Gate Bridge");});
test("each server value maps to a matching wheel wedge and guesses unlock only after the landing",()=>{
  for(let valueIndex=0;valueIndex<4;valueIndex++){
    const e=setup();
    const result=e.action("a","spin",valueIndex,{spinId:`spin-${valueIndex}`,now:10_000});
    const event=result.event?.payload as {id:string;value:number;wheelIndex:number;sequence:number};
    assert.equal(event.value,[250,500,750,1000][valueIndex]);
    assert.equal(WHEEL_VALUES[event.wheelIndex],event.value);
    assert.equal(e.state.spin?.id,event.id);
    assert.equal(e.publicState("a","player",false,10_000).canGuess,false);
    assert.equal(e.action("a","guess-letter","g",{now:10_000}).success,false);
    assert.equal(e.publicState("a","player",false,10_000+SPIN_TOTAL_MS-1).canGuess,false);
    assert.equal(e.action("a","guess-letter","g",{now:10_000+SPIN_TOTAL_MS}).success,true);
  }
});
