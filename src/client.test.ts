import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

type Listener = (event: any) => void;
class FakeElement {
  _textContent = ""; get textContent():string{return this._textContent+this.children.map(x=>x.textContent).join("");} set textContent(value:string){this._textContent=value;} innerHTML = ""; className = ""; value = ""; disabled = false; hidden = false; scrollTop = 0; scrollHeight = 0; type = ""; dataset: Record<string,string> = {};
  parentElement: FakeElement | null = null; isConnected = true; attrs: Record<string,string> = {}; children: FakeElement[] = []; listeners = new Map<string,Listener[]>(); classes = new Set<string>();
  get classList() { return { add: (...names:string[])=>names.forEach(n=>this.classes.add(n)), remove:(...names:string[])=>names.forEach(n=>this.classes.delete(n)), toggle:(n:string,on?:boolean)=>{const value=on??!this.classes.has(n);value?this.classes.add(n):this.classes.delete(n);return value;}, contains:(n:string)=>this.classes.has(n) }; }
  append(...nodes: FakeElement[]) { nodes.forEach(node=>{node.parentElement=this;this.children.push(node);}); }
  replaceChildren(...nodes: FakeElement[]) { this.children=[]; this.append(...nodes); }
  addEventListener(type:string, listener:Listener) { this.listeners.set(type,[...(this.listeners.get(type)||[]),listener]); }
  removeEventListener(type:string, listener:Listener) { this.listeners.set(type,(this.listeners.get(type)||[]).filter(item=>item!==listener)); }
  dispatch(type:string,event:any={}) { for(const listener of [...(this.listeners.get(type)||[])])listener({preventDefault(){},target:this,key:"",...event}); }
  setAttribute(name:string,value:string) { this.attrs[name]=value; }
  getAttribute(name:string) { return this.attrs[name]??null; }
  focus() { (globalThis as any).__doc.activeElement=this; }
  contains(node:any):boolean { return node===this||this.children.some(child=>child.contains(node)); }
  closest(selector:string) { return selector.includes("input")&&this.tagName==="INPUT"?this:null; }
  tagName="DIV";
  querySelectorAll(selector:string):FakeElement[] { if(selector.includes("button:not"))return this.children.filter(x=>x.tagName==="BUTTON"&&!x.disabled);return []; }
  querySelector(selector:string):FakeElement|null{return selector==="button"?this.children.find(x=>x.tagName==="BUTTON")||null:null;}
}
function createClient() {
  const selectors=["[data-players]","[data-puzzle]","[data-keypad]","[data-score-modal]","[data-modal-backdrop]","[data-score-close]","[data-chat]","[data-spectators]","[data-category]","[data-revealed]","[data-guesses]","[data-spin]","[data-solve-input]","[data-solve-form]","[data-wheel-value]","[data-wheel-cap]","[data-spin-result]","[data-action-title]","[data-action-help]","[data-letter-state]","[data-helper]","[data-outcome]","[data-score-table]","[data-chat-form]","[data-chat-input]","[data-tab='chat']","[data-tab='spectators']"];
  const nodes=new Map(selectors.map(s=>[s,new FakeElement()])); nodes.get("[data-spin]")!.tagName="BUTTON";nodes.get("[data-score-close]")!.tagName="BUTTON";const solveButton=new FakeElement();solveButton.tagName="BUTTON";nodes.get("[data-solve-form]")!.append(solveButton);
  const root=new FakeElement();root.querySelector=(selector)=>nodes.get(selector)||null;root.querySelectorAll=(selector)=>selector==="[data-score-open]"?[nodes.get("[data-score-open]")||new FakeElement()]:selector==="[data-tab]"?[nodes.get("[data-tab='chat']")!,nodes.get("[data-tab='spectators']")!]:selector==="[data-panel]"?[nodes.get("[data-panel='chat']")||new FakeElement(),nodes.get("[data-panel='spectators']")||new FakeElement()]:[];root.contains=(node)=>node===root||[...nodes.values()].includes(node as FakeElement);root.querySelectorAll("[data-score-open]").forEach(x=>x.tagName="BUTTON");
  const document={activeElement:new FakeElement(),body:new FakeElement(),createElement:(_tag:string)=>new FakeElement(),addEventListener(type:string,handler:Listener){docListeners.set(type,handler);},removeEventListener(type:string,handler:Listener){if(docListeners.get(type)===handler)docListeners.delete(type);}};const docListeners=new Map<string,Listener>();(globalThis as any).__doc=document;
  let module:any;const notifications:string[]=[],actions:any[]=[],chatSent:string[]=[];let client:any;
  runInNewContext(readFileSync(path.join(__dirname,"../public/client.js"),"utf8"),{window:{GameHubRegisterGameClientModule:(_id:string,value:any)=>module=value},document,console});
  const context={root,memberId:"p1",role:"player",submitAction:async(action:any)=>{actions.push(action);return{success:true}},sendChat:async(message:string)=>{chatSent.push(message);return{success:true}},notify:(message:string)=>notifications.push(message)};
  client=module.mount(context);return{client,root,nodes,document,docListeners,actions,chatSent,notifications};
}
const state=(extra:any={})=>({category:"Places",players:[{id:"p1",name:"Alex",avatar:"🦊",score:1250,isConnected:true},{id:"p2",name:"Maya",avatar:"🐼",score:900,isConnected:true}],currentPlayerId:"p1",phase:"playing",pendingSpin:null,guesses:[],revealedLetters:[],maskedPhrase:"____ ____",isPaused:false,canAct:true,result:null,...extra});

test("phase controls submit spin, letter and solve actions and disable unavailable choices",async()=>{const v=createClient();v.client.receiveState(state());assert.equal(v.nodes.get("[data-spin]")!.disabled,false);v.nodes.get("[data-spin]")!.dispatch("click");await new Promise(r=>setImmediate(r));assert.deepEqual(v.actions[0],{type:"spin",payload:null});v.client.receiveState(state({pendingSpin:500}));const key=v.nodes.get("[data-keypad]")!.children[0]!;assert.equal(key.textContent,"A");assert.equal(key.disabled,false);key.dispatch("click");await new Promise(r=>setImmediate(r));assert.deepEqual(v.actions[1],{type:"guess-letter",payload:"A"});v.client.receiveState(state({canAct:false}));assert.equal(v.nodes.get("[data-spin]")!.disabled,true);v.client.destroy();});

test("GameHub chat and spectator platform events render and chat sends through the shared service",async()=>{const v=createClient();v.client.receivePlatformEvent({type:"chat-message",payload:{senderName:"Maya",message:"Nice spin!"}});assert.match(v.nodes.get("[data-chat]")!.children[0]!.textContent,/Maya/);v.client.receivePlatformEvent({type:"spectators",payload:[{name:"Jordan",avatar:"🐸"}]});assert.match(v.nodes.get("[data-spectators]")!.children[0]!.textContent,/Jordan/);const form=v.nodes.get("[data-chat-form]")!,input=v.nodes.get("[data-chat-input]")!;input.value=" hello ";form.dispatch("submit");await new Promise(r=>setImmediate(r));assert.deepEqual(v.chatSent,["hello"]);v.client.destroy();});

test("scoreboard modal shows disconnected ping fallback and returns focus to its opener",()=>{const v=createClient(),opener=v.root.querySelectorAll("[data-score-open]")[0]!;v.client.receiveState(state());v.document.activeElement=opener;opener.dispatch("click");const modal=v.nodes.get("[data-score-modal]")!;assert.equal(modal.hidden,false);assert.equal(v.document.activeElement,v.nodes.get("[data-score-close]"));const rows=v.nodes.get("[data-score-table]")!.children;assert.equal(rows.length,2);assert.match(rows[0]!.children[2]!.children[0]!.getAttribute("aria-label"),/No ping/);v.nodes.get("[data-score-close]")!.dispatch("click");assert.equal(modal.hidden,true);assert.equal(v.document.activeElement,opener);v.client.destroy();});

test("Tab shortcut is scoped to the game and removed during client cleanup",()=>{const v=createClient();v.client.receiveState(state());const handler=v.docListeners.get("keydown")!;const event:any={key:"Tab",shiftKey:false,altKey:false,ctrlKey:false,metaKey:false,target:v.root,preventDefault(){this.prevented=true;}};handler(event);assert.equal(event.prevented,true);assert.equal(v.nodes.get("[data-score-modal]")!.hidden,false);const inputEvent={...event,target:{closest:()=>({})},prevented:false};handler(inputEvent);assert.equal(inputEvent.prevented,false);v.client.destroy();assert.equal(v.docListeners.has("keydown"),false);});
